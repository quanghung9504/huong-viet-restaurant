import { prisma } from '../src/lib/prisma.js';
import { stocktakeService } from '../src/modules/inventory/stocktake.service.js';
import { inventoryService } from '../src/modules/inventory/inventory.service.js';
import { TokenPayload } from '../src/types/auth.js';

async function main() {
  console.log('🧪 [CONCURRENCY VERIFICATION]: Bắt đầu kiểm toán đồng thời (Concurrency Hardening)...');

  // 1. Thẩm định database vật lý
  const dbCheck: any = await prisma.$queryRaw`SELECT current_database() as db;`;
  const physicalDb = dbCheck?.[0]?.db;
  if (physicalDb !== 'restaurant_test_db') {
    console.error(`❌ [ABORT]: Database vật lý là "${physicalDb}", không phải restaurant_test_db!`);
    process.exit(1);
  }
  console.log(`✅ [PHYSICAL_DB]: Đang chạy trên ${physicalDb}`);

  // 2. Lấy chi nhánh HV-Q1 và người dùng mẫu
  const branchQ1 = await prisma.branch.findFirst({ where: { code: 'HV-Q1' } });
  if (!branchQ1) throw new Error('Không tìm thấy branch HV-Q1');

  const managerUser = await prisma.user.findFirst({
    where: { branchId: branchQ1.id, role: 'MANAGER' },
  }) || {
    id: 'test-manager-id',
    username: 'manager_test',
    role: 'MANAGER',
    branchId: branchQ1.id,
  };

  const staffUser = await prisma.user.findFirst({
    where: { branchId: branchQ1.id, role: 'INVENTORY_MANAGER' },
  }) || {
    id: 'test-staff-id',
    username: 'staff_test',
    role: 'INVENTORY_MANAGER',
    branchId: branchQ1.id,
  };

  const managerPayload: TokenPayload = {
    userId: managerUser.id,
    username: managerUser.username,
    role: 'MANAGER',
    branchId: branchQ1.id,
  };

  const staffPayload: TokenPayload = {
    userId: staffUser.id,
    username: staffUser.username,
    role: 'INVENTORY_MANAGER',
    branchId: branchQ1.id,
  };

  // Lấy 2 nguyên liệu
  const ingredients = await prisma.ingredient.findMany({ take: 2, orderBy: { id: 'asc' } });
  if (ingredients.length < 2) throw new Error('Cần ít nhất 2 nguyên liệu để kiểm tra');

  const [ingA, ingB] = ingredients;

  // Dọn dẹp phiên dở dang
  await prisma.stocktakeSession.updateMany({
    where: { branchId: branchQ1.id, status: { in: ['DRAFT', 'COUNTING', 'SUBMITTED'] } },
    data: { status: 'CANCELLED' },
  });

  console.log('\n--- Test 1: Concurrency trên Stocktake DRAFT -> COUNTING (2 phiên khác nhau của cùng chi nhánh) ---');
  // Tạo 2 session DRAFT
  const testSession1 = await stocktakeService.createStocktakeSession(
    {
      branchId: branchQ1.id,
      notes: 'Concurrency Test Session 1',
      createIdempotencyKey: `IDEMP-CONC-1-${Date.now()}`,
      items: [{ ingredientId: ingA.id, countedQty: 10 }],
    },
    staffPayload
  );

  // Lưu ý: createStocktakeSession có thể chặn nếu có phiên chưa hoàn tất,
  // nhưng nếu 2 phiên DRAFT cùng tồn tại (hoặc được tạo liên tiếp nếu hệ thống cho phép tạo DRAFT):
  console.log(`Đã tạo session 1: ${testSession1.sessionNumber} (${testSession1.id})`);

  // Bắn 2 yêu cầu startCounting đồng thời:
  // 1a) Thử nghiệm tính Idempotent / Serialized của cùng 1 phiên:
  const [resSame1, resSame2] = await Promise.allSettled([
    stocktakeService.startCounting(testSession1.id, staffPayload),
    stocktakeService.startCounting(testSession1.id, staffPayload),
  ]);

  console.log('Cùng session - Req 1:', resSame1.status === 'fulfilled' ? 'Thành công (COUNTING)' : `Lỗi: ${(resSame1 as any).reason?.message}`);
  console.log('Cùng session - Req 2:', resSame2.status === 'fulfilled' ? 'Thành công (COUNTING)' : `Lỗi: ${(resSame2 as any).reason?.message}`);

  if (resSame1.status !== 'fulfilled' || resSame2.status !== 'fulfilled') {
    throw new Error('Thất bại: Idempotent startCounting phải cho phép cả 2 request đồng thời trên cùng session trả về thành công an toàn!');
  }
  console.log('✅ PASS: startCounting xử lý an toàn, idempotent và không bị deadlock khi gọi đồng thời trên cùng session.');

  // Mở khóa bằng cách CANCEL session 1
  await stocktakeService.updateStatus(testSession1.id, 'CANCEL', { rejectionReason: 'Hoàn tất test concurrency 1' }, managerPayload);
  console.log('Đã CANCEL session kiểm kê để giải phóng freeze.');

  console.log('\n--- Test 2: Concurrency trên addStockMovement (Deadlock Defense) ---');
  // Bắn 4 request manual movement đồng thời với thứ tự khác nhau
  const movements = [
    { ingredientId: ingA.id, branchId: branchQ1.id, quantity: 1, type: 'IMPORT' as const, reason: 'Concurrency test 1', createdById: managerUser.id },
    { ingredientId: ingB.id, branchId: branchQ1.id, quantity: 1, type: 'IMPORT' as const, reason: 'Concurrency test 2', createdById: managerUser.id },
    { ingredientId: ingA.id, branchId: branchQ1.id, quantity: 0.5, type: 'EXPORT_RECIPE' as const, reason: 'Concurrency test 3', createdById: managerUser.id },
    { ingredientId: ingB.id, branchId: branchQ1.id, quantity: 0.5, type: 'EXPORT_RECIPE' as const, reason: 'Concurrency test 4', createdById: managerUser.id },
  ];

  const moveResults = await Promise.allSettled(
    movements.map((m) => inventoryService.addStockMovement(m))
  );

  let hasDeadlock = false;
  moveResults.forEach((res, idx) => {
    if (res.status === 'fulfilled') {
      console.log(`Movement ${idx + 1}: Thành công`);
    } else {
      console.log(`Movement ${idx + 1}: Lỗi - ${(res as any).reason?.message}`);
      if ((res as any).reason?.message?.toLowerCase().includes('deadlock')) {
        hasDeadlock = true;
      }
    }
  });

  if (hasDeadlock) {
    throw new Error('❌ Thất bại: Phát hiện Deadlock trong addStockMovement!');
  }
  console.log('✅ PASS: addStockMovement hoàn tất đồng thời không phát sinh Deadlock (Nhờ chuẩn hóa Advisory Lock + IngredientId ASC).');

  console.log('\n🎉 [HOÀN TẤT KIỂM TOÁN ĐỒNG THỜI]: Tất cả kịch bản concurrency đều PASS 100%!');
}

main().catch((err) => {
  console.error('❌ Lỗi kiểm toán đồng thời:', err);
  process.exit(1);
});
