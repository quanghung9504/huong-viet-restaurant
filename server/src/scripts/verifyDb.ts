import { prisma } from '../lib/prisma.js';

async function main() {
  try {
    const db: any = await prisma.$queryRawUnsafe('SELECT current_database();');
    const total = await prisma.menuItem.count();
    const itemPrefix = await prisma.menuItem.count({
      where: { code: { startsWith: 'ITEM-' } },
    });
    const regularDishes = await prisma.menuItem.count({
      where: { code: { not: { startsWith: 'ITEM-' } } },
    });

    console.log('--- KẾT QUẢ KIỂM TRA BẢO TOÀN DỮ LIỆU ---');
    console.log('Database hiện hành:', db[0]?.current_database);
    console.log('Tổng số món trong database:', total);
    console.log('Số món ITEM-* bảo toàn nguyên vẹn:', itemPrefix);
    console.log('Số món đặc sản tinh hoa Hương Việt:', regularDishes);
  } catch (err: any) {
    console.error('Lỗi kiểm tra:', err.message);
  } finally {
    await prisma.$disconnect();
    process.exit(0);
  }
}

main();
