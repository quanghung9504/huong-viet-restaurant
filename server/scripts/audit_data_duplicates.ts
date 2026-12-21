import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function runDetailedAudit() {
  console.log('--- PHÂN TÍCH CHI TIẾT DỮ LIỆU THỰC TẾ vs DỮ LIỆU TEST PHÁT SINH ---\n');

  // 1. Menu Items
  const allItems = await prisma.menuItem.findMany({
    select: { id: true, code: true, name: true, basePrice: true, status: true, createdAt: true },
  });
  const testItems = allItems.filter(
    (i) =>
      i.code.startsWith('ITEM-SCARCE') ||
      i.code.startsWith('ITEM-SHARED') ||
      i.code.startsWith('ITEM-TEST') ||
      i.name.toLowerCase().includes('test') ||
      i.name.toLowerCase().includes('hiếm')
  );
  const realItems = allItems.filter((i) => !testItems.some((t) => t.id === i.id));

  console.log('1. THỰC ĐƠN (MenuItem):');
  console.log(`   - Tổng số món: ${allItems.length}`);
  console.log(`   - Món thực đơn chuẩn nhà hàng (Menu chính): ${realItems.length} món`);
  console.log(`   - Món phát sinh từ các đợt test concurrency/rollback cũ: ${testItems.length} món`);
  console.log('   - Danh sách món chuẩn nhà hàng mẫu (10 món đầu):');
  realItems.slice(0, 10).forEach((item) => {
    console.log(`     * [${item.code}] ${item.name} - Giá: ${item.basePrice.toLocaleString()} VND (${item.status})`);
  });

  // 2. Ingredients
  const allIngs = await prisma.ingredient.findMany({
    select: { id: true, code: true, name: true, unit: true, currentStock: true, costPrice: true },
  });
  const testIngs = allIngs.filter(
    (i) =>
      i.code.startsWith('ING-ROLLBACK') ||
      i.code.startsWith('ING-RACE') ||
      i.code.startsWith('ING-TEST') ||
      i.name.toLowerCase().includes('test') ||
      i.name.toLowerCase().includes('hiếm')
  );
  const realIngs = allIngs.filter((i) => !testIngs.some((t) => t.id === i.id));

  console.log('\n2. NGUYÊN LIỆU KHO (Ingredient):');
  console.log(`   - Tổng số nguyên liệu: ${allIngs.length}`);
  console.log(`   - Nguyên liệu chuẩn nhà hàng: ${realIngs.length}`);
  console.log(`   - Nguyên liệu rác từ các đợt test cũ: ${testIngs.length}`);
  console.log('   - Danh sách nguyên liệu chuẩn (10 nguyên liệu đầu):');
  realIngs.slice(0, 10).forEach((ing) => {
    console.log(`     * [${ing.code}] ${ing.name} | Tồn: ${ing.currentStock} ${ing.unit} | Giá vốn: ${ing.costPrice.toLocaleString()} VND`);
  });

  // 3. BOM Recipes
  const allBOM = await prisma.recipeItem.findMany({
    include: {
      menuItem: { select: { name: true, code: true } },
      ingredient: { select: { name: true, code: true, unit: true } },
    },
  });
  const realBOM = allBOM.filter(
    (b) => !testItems.some((t) => t.id === b.menuItemId) && !testIngs.some((t) => t.id === b.ingredientId)
  );
  const testBOM = allBOM.filter((b) => !realBOM.some((r) => r.id === b.id));

  console.log('\n3. ĐỊNH LƯỢNG MÓN ĂN (BOM RecipeItem):');
  console.log(`   - Tổng số liên kết BOM: ${allBOM.length}`);
  console.log(`   - BOM của món chuẩn nhà hàng: ${realBOM.length}`);
  console.log(`   - BOM liên kết với món/nguyên liệu test cũ: ${testBOM.length}`);
  console.log('   - Mẫu định lượng món chuẩn (5 món đầu):');
  realBOM.slice(0, 5).forEach((b) => {
    console.log(`     * Món [${b.menuItem.name}] cần: ${b.quantityNeeded} ${b.ingredient.unit} [${b.ingredient.name}]`);
  });

  // 4. Orders Analysis
  const allOrders = await prisma.order.findMany({
    select: { id: true, orderNumber: true, sessionId: true, status: true, totalEstimatedAmount: true, createdAt: true },
    orderBy: { createdAt: 'desc' },
  });
  const testOrders = allOrders.filter(
    (o) => o.orderNumber.startsWith('ORD-CONCUR-') || o.orderNumber.startsWith('ORD-ROLLBACK-') || o.orderNumber.startsWith('ORD-TEST-')
  );
  const normalOrders = allOrders.filter((o) => !testOrders.some((t) => t.id === o.id));

  console.log('\n4. ĐƠN HÀNG (Order):');
  console.log(`   - Tổng số đơn hàng: ${allOrders.length}`);
  console.log(`   - Đơn hàng test cũ có tiền tố đặc biệt: ${testOrders.length}`);
  console.log(`   - Đơn hàng vận hành thông thường: ${normalOrders.length}`);

  // 5. Inventory Movements
  const allMovements = await prisma.inventoryMovement.findMany({
    select: { id: true, type: true, quantity: true, referenceId: true, reason: true, createdAt: true },
  });
  const importMovements = allMovements.filter((m) => m.type === 'IMPORT');
  const exportRecipeMovements = allMovements.filter((m) => m.type === 'EXPORT_RECIPE');
  const otherMovements = allMovements.filter((m) => m.type !== 'IMPORT' && m.type !== 'EXPORT_RECIPE');

  console.log('\n5. BIẾN ĐỘNG KHO (InventoryMovement):');
  console.log(`   - Tổng số giao dịch kho: ${allMovements.length}`);
  console.log(`   - Giao dịch NHẬP HÀNG (IMPORT): ${importMovements.length}`);
  console.log(`   - Giao dịch XUẤT NẤU MÓN (EXPORT_RECIPE): ${exportRecipeMovements.length}`);
  console.log(`   - Giao dịch khác (Hủy hỏng, Cân chỉnh): ${otherMovements.length}`);

  await prisma.$disconnect();
}

runDetailedAudit().catch(console.error);
