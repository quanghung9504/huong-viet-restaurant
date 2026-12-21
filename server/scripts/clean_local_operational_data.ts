import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { PrismaClient } from '@prisma/client';

const candidatePaths = [
  path.resolve(process.cwd(), '.env.local'),
  path.resolve(process.cwd(), 'server/.env.local'),
];

let loadedPath: string | null = null;
for (const p of candidatePaths) {
  if (fs.existsSync(p)) {
    dotenv.config({ path: p, override: true });
    loadedPath = p;
    break;
  }
}

if (!loadedPath) {
  console.error('❌ FATAL [CLEAN_LOCAL]: Không tìm thấy server/.env.local!');
  process.exit(1);
}

const localUrl = process.env.DATABASE_URL_LOCAL || process.env.DATABASE_URL || '';
let dbName = '';
try {
  dbName = new URL(localUrl).pathname.replace(/^\//, '');
} catch {
  console.error('❌ FATAL [CLEAN_LOCAL]: DATABASE_URL_LOCAL không hợp lệ.');
  process.exit(1);
}

if (dbName !== 'restaurant_local_db') {
  console.error(
    `❌ FATAL [CLEAN_LOCAL]: CHỈ CHO PHÉP thao tác trên "restaurant_local_db", KHÔNG BAO GIỜ chạm vào "${dbName}".`
  );
  process.exit(1);
}

const prisma = new PrismaClient({ datasources: { db: { url: localUrl } } });

async function getCounts() {
  const [
    restaurant,
    branch,
    area,
    restaurantTable,
    user,
    employeeProfile,
    shift,
    menuCategory,
    menuItem,
    menuItemVariant,
    supplier,
    ingredient,
    recipeItem,
    branchInventory,
    voucher,
    voucherUsage,
    reservation,
    serviceSession,
    order,
    orderItem,
    invoice,
    payment,
    inventoryMovement,
    purchaseOrder,
    purchaseOrderItem,
    purchaseOrderReceipt,
    purchaseOrderReceiptItem,
    stocktakeSession,
    stocktakeItem,
    loyaltyPointHistory,
    review,
    notification,
    auditLog,
    forecastRecord,
  ] = await Promise.all([
    prisma.restaurant.count(),
    prisma.branch.count(),
    prisma.area.count(),
    prisma.restaurantTable.count(),
    prisma.user.count(),
    prisma.employeeProfile.count(),
    prisma.shift.count(),
    prisma.menuCategory.count(),
    prisma.menuItem.count(),
    prisma.menuItemVariant.count(),
    prisma.supplier.count(),
    prisma.ingredient.count(),
    prisma.recipeItem.count(),
    prisma.branchInventory.count(),
    prisma.voucher.count(),
    prisma.voucherUsage.count(),
    prisma.reservation.count(),
    prisma.serviceSession.count(),
    prisma.order.count(),
    prisma.orderItem.count(),
    prisma.invoice.count(),
    prisma.payment.count(),
    prisma.inventoryMovement.count(),
    prisma.purchaseOrder.count(),
    prisma.purchaseOrderItem.count(),
    prisma.purchaseOrderReceipt.count(),
    prisma.purchaseOrderReceiptItem.count(),
    prisma.stocktakeSession.count(),
    prisma.stocktakeItem.count(),
    prisma.loyaltyPointHistory.count(),
    prisma.review.count(),
    prisma.notification.count(),
    prisma.auditLog.count(),
    prisma.forecastRecord.count(),
  ]);

  return {
    restaurant,
    branch,
    area,
    restaurantTable,
    user,
    employeeProfile,
    shift,
    menuCategory,
    menuItem,
    menuItemVariant,
    supplier,
    ingredient,
    recipeItem,
    branchInventory,
    voucher,
    voucherUsage,
    reservation,
    serviceSession,
    order,
    orderItem,
    invoice,
    payment,
    inventoryMovement,
    purchaseOrder,
    purchaseOrderItem,
    purchaseOrderReceipt,
    purchaseOrderReceiptItem,
    stocktakeSession,
    stocktakeItem,
    loyaltyPointHistory,
    review,
    notification,
    auditLog,
    forecastRecord,
  };
}

async function main() {
  const isExecute = process.argv.includes('--execute');

  const rows = await prisma.$queryRawUnsafe<
    Array<{ current_database: string; current_user: string; inet_server_port: number }>
  >('SELECT current_database(), current_user, inet_server_port()');
  const physicalDb = rows[0]?.current_database;

  if (physicalDb !== 'restaurant_local_db') {
    throw new Error(`Physical DB guard mismatch: expected "restaurant_local_db", got "${physicalDb}"`);
  }
  console.log(`🛡️ Đã xác minh PostgreSQL: ${JSON.stringify(rows[0])}`);

  const before = await getCounts();
  console.log('\n📊 Số bản ghi TRƯỚC khi dọn dẹp:');
  for (const [k, v] of Object.entries(before)) {
    console.log(`  - ${k.padEnd(28)}: ${v}`);
  }

  const testMenuItems = await prisma.menuItem.findMany({
    where: { OR: [{ name: { equals: 'test', mode: 'insensitive' } }, { code: 'MNU-175' }] },
    select: { id: true, code: true, name: true },
  });
  console.log('\n🔍 Món thử nghiệm phát hiện:', testMenuItems);

  const nonSeedUsers = await prisma.user.findMany({
    where: { NOT: { email: { endsWith: '@huongviet.vn' } } },
    select: { id: true, email: true, fullName: true, role: true },
  });
  console.log('👤 Tài khoản ngoài @huongviet.vn:', nonSeedUsers);

  const vouchers = await prisma.voucher.findMany({
    select: { id: true, code: true, description: true, usedCount: true, isActive: true },
  });
  console.log('🎟️ Danh sách Voucher hiện có:', vouchers);

  const tablesStatus = await prisma.restaurantTable.groupBy({
    by: ['status'],
    _count: true,
  });
  console.log('🪑 Trạng thái bàn hiện tại:', tablesStatus);

  if (!isExecute) {
    console.log('\nℹ️ Chế độ --dry-run hoàn tất. Chưa có dữ liệu nào bị xóa.');
    return;
  }

  console.log('\n🧹 Đang làm sạch toàn bộ dữ liệu giao dịch/vận hành mẫu trên restaurant_local_db...');

  await prisma.$transaction(async (tx) => {
    // 1. Giao dịch thanh toán, hóa đơn & sử dụng voucher
    await tx.voucherUsage.deleteMany({});
    await tx.payment.deleteMany({});
    await tx.invoice.deleteMany({});

    // 2. Đánh giá, thông báo, lịch sử điểm thưởng, log kiểm toán, dự báo đã lưu
    await tx.review.deleteMany({});
    await tx.notification.deleteMany({});
    await tx.loyaltyPointHistory.deleteMany({});
    await tx.auditLog.deleteMany({});
    await tx.forecastRecord.deleteMany({});

    // 3. Đơn gọi món, phiên phục vụ & đặt bàn
    await tx.orderItem.deleteMany({});
    await tx.order.deleteMany({});
    await tx.serviceSession.deleteMany({});
    await tx.reservation.deleteMany({});

    // 4. Phiếu nhập kho, nhận hàng, kiểm kê & lịch sử biến động kho
    await tx.purchaseOrderReceiptItem.deleteMany({});
    await tx.purchaseOrderReceipt.deleteMany({});
    await tx.purchaseOrderItem.deleteMany({});
    await tx.purchaseOrder.deleteMany({});
    await tx.stocktakeItem.deleteMany({});
    await tx.stocktakeSession.deleteMany({});
    await tx.inventoryMovement.deleteMany({});

    // 5. Lịch phân ca mẫu
    await tx.shift.deleteMany({});

    // 6. Voucher test (EXHAUSTED100) & reset usedCount các voucher dùng lại
    await tx.voucher.deleteMany({});

    // 7. Xóa món test (MNU-175 / test) nếu có
    if (testMenuItems.length > 0) {
      await tx.menuItem.deleteMany({
        where: { id: { in: testMenuItems.map((m) => m.id) } },
      });
    }

    // 8. Reset toàn bộ bàn về trạng thái AVAILABLE (Trống)
    await tx.restaurantTable.updateMany({
      data: { status: 'AVAILABLE' },
    });

    // 9. Đưa tồn kho mẫu về số lượng chẵn ban đầu (tránh số lẻ từ các lượt nấu UAT trước)
    const cleanStocks: Array<{ id: string; q1: string; q3: string }> = [
      { id: 'ing-001', q1: '25.0000', q3: '18.0000' },
      { id: 'ing-002', q1: '30.0000', q3: '22.0000' },
      { id: 'ing-003', q1: '15.0000', q3: '12.0000' },
      { id: 'ing-004', q1: '60.0000', q3: '45.0000' },
      { id: 'ing-005', q1: '40.0000', q3: '30.0000' },
      { id: 'ing-006', q1: '20.0000', q3: '15.0000' },
      { id: 'ing-007', q1: '24.0000', q3: '16.0000' },
      { id: 'ing-008', q1: '0.8000', q3: '1.2000' },
    ];
    for (const s of cleanStocks) {
      await tx.branchInventory.updateMany({
        where: { branchId: 'branch-001', ingredientId: s.id },
        data: { currentStock: s.q1 },
      });
      await tx.branchInventory.updateMany({
        where: { branchId: 'branch-002', ingredientId: s.id },
        data: { currentStock: s.q3 },
      });
      await tx.ingredient.updateMany({
        where: { id: s.id },
        data: { currentStock: (Number(s.q1) + Number(s.q3)).toFixed(4) },
      });
    }

    // 10. Reset điểm tích lũy & mở khóa các tài khoản demo
    await tx.user.updateMany({
      data: {
        loyaltyPoints: 0,
        membershipTier: 'BRONZE',
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
    });
  });

  const after = await getCounts();
  console.log('\n✅ Số bản ghi SAU khi làm sạch:');
  for (const [k, v] of Object.entries(after)) {
    console.log(`  - ${k.padEnd(28)}: ${v}`);
  }
}

main()
  .catch((err) => {
    console.error('❌ [CLEAN_LOCAL ERROR]:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
