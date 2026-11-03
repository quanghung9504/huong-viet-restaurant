import { prisma } from '../src/lib/prisma.js';
import { TableCapacityEngine } from '../src/modules/reservations/tableCapacityEngine.js';
import { menuService } from '../src/modules/menu/menu.service.js';
import { searchService } from '../src/modules/search/search.service.js';

async function main() {
  console.log('===============================================================');
  console.log('ĐIỂM 1: XÁC MINH SỨC CHỨA GHÉP BÀN VIP-01 + VIP-02 (16 vs 20)');
  console.log('===============================================================');
  
  const vipTables = await prisma.restaurantTable.findMany({
    where: { code: { in: ['VIP-01', 'VIP-02'] } },
    select: { code: true, capacity: true, area: { select: { name: true } } },
    orderBy: { code: 'asc' }
  });
  console.log('Thông số thực tế của bàn VIP trong PostgreSQL:');
  console.table(vipTables.map(t => ({ 'Mã bàn': t.code, 'Sức chứa': t.capacity, 'Khu vực': t.area?.name })));

  const engine = new TableCapacityEngine();
  const futureTime = new Date(Date.now() + 86400000 * 30).toISOString();

  // Test case 1: 16 guests
  const result16 = await engine.checkCapacity({
    branchId: 'branch-001',
    guestCount: 16,
    reservationTime: futureTime,
  });
  console.log('Kết quả kiểm tra sức chứa cho 16 khách:');
  console.log(`- Loại phương án: Plan ${result16.planType}`);
  console.log(`- Phương án ghép: ${result16.mergedTableOptions[0]?.description}`);
  console.log(`- Bàn thành viên: ${result16.mergedTableOptions[0]?.tableCodes.join(' + ')}`);
  console.log(`- Tổng sức chứa của cụm ghép: ${result16.mergedTableOptions[0]?.totalCapacity} người`);

  // Test case 2: 20 guests
  const result20 = await engine.checkCapacity({
    branchId: 'branch-001',
    guestCount: 20,
    reservationTime: futureTime,
  });
  console.log('\nKết quả kiểm tra sức chứa cho 20 khách (kịch trần cụm VIP):');
  console.log(`- Loại phương án: Plan ${result20.planType}`);
  console.log(`- Phương án ghép: ${result20.mergedTableOptions[0]?.description}`);
  console.log(`- Tổng sức chứa của cụm ghép: ${result20.mergedTableOptions[0]?.totalCapacity} người`);

  // Test case 3: 21 guests
  try {
    const result21 = await engine.checkCapacity({
      branchId: 'branch-001',
      guestCount: 21,
      reservationTime: futureTime,
    });
    console.log(`\nKết quả cho 21 khách: Plan ${result21.planType} - ${result21.message}`);
  } catch (err: any) {
    console.log(`\nKết quả cho 21 khách (vượt sức chứa): ${err.message}`);
  }

  console.log('\n===============================================================');
  console.log('ĐIỂM 3: CHỨNG MINH 219 BẢN GHI ITEM-* KHÔNG LỌT VÀO HỆ THỐNG');
  console.log('===============================================================');

  // 1. Kiểm tra MenuService
  const menuItems = await menuService.getAllItems();
  const fixtureInMenu = menuItems.filter((i: any) => i.code.startsWith('ITEM-'));
  console.log(`1. Thực đơn bán hàng (MenuService.getAllItems): Có ${menuItems.length} món. Số món ITEM-*: ${fixtureInMenu.length} món.`);

  const categories = await menuService.getCategories();
  let fixtureInCats = 0;
  for (const c of categories) {
    fixtureInCats += (c.menuItems || []).filter((i: any) => i.code.startsWith('ITEM-')).length;
  }
  console.log(`2. Danh mục thực đơn (MenuService.getCategories): Số món ITEM-*: ${fixtureInCats} món.`);

  // 2. Kiểm tra SearchService
  const searchResult = await searchService.search('ITEM');
  console.log(`3. Tìm kiếm toàn cục (SearchService.search('ITEM')): Số món ITEM-* trả về: ${searchResult.groups.menuItems.length} món.`);

  // 3. Kiểm tra Hóa đơn PAID (Doanh thu thực tế)
  const paidInvoices = await prisma.invoice.findMany({
    where: { status: 'PAID' },
    include: {
      session: {
        include: {
          orders: {
            include: {
              orderItems: true
            }
          }
        }
      }
    }
  });
  let paidItemFixtureCount = 0;
  for (const inv of paidInvoices) {
    if (inv.session?.orders) {
      for (const ord of inv.session.orders) {
        for (const oi of ord.orderItems) {
          if (oi.menuItemId) {
            const item = await prisma.menuItem.findUnique({ where: { id: oi.menuItemId } });
            if (item?.code.startsWith('ITEM-')) paidItemFixtureCount++;
          }
        }
      }
    }
  }
  console.log(`4. Hóa đơn đã thanh toán (PAID Invoices): Tổng số ${paidInvoices.length} hóa đơn. Số món ITEM-* xuất hiện trong hóa đơn PAID: ${paidItemFixtureCount}.`);

  // 4. Kiểm tra kho nguyên liệu chính thức
  const realIngredients = await prisma.ingredient.findMany({
    select: { name: true, currentStock: true, unit: true, minStockAlert: true },
    orderBy: { name: 'asc' }
  });
  console.log('\n5. Tồn kho nguyên liệu chính thức:');
  console.table(realIngredients.map(ing => ({
    'Tên nguyên liệu': ing.name,
    'Tồn kho': `${ing.currentStock} ${ing.unit}`,
    'Cảnh báo mức thấp': `${ing.minStockAlert} ${ing.unit}`
  })));

  await prisma.$disconnect();
}

main().catch(e => {
  console.error(e);
  process.exit(1);
});
