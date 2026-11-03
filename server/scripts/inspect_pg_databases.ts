import { prisma } from '../src/lib/prisma.js';

async function main() {
  try {
    const userResult: any = await prisma.$queryRaw`SELECT current_user, current_database(), version();`;
    console.log('Current DB context:', JSON.stringify(userResult));

    const rolesResult: any = await prisma.$queryRaw`
      SELECT rolname, rolsuper, rolcreatedb, rolcreaterole 
      FROM pg_roles 
      WHERE rolname = current_user;
    `;
    console.log('Current user roles & privileges:', JSON.stringify(rolesResult));

    const dbList: any = await prisma.$queryRaw`
      SELECT datname, pg_size_pretty(pg_database_size(datname)) as size 
      FROM pg_database 
      ORDER BY datname;
    `;
    console.log('All databases on PostgreSQL server:', JSON.stringify(dbList));

    const testDbExists = dbList.some((d: any) => d.datname === 'restaurant_test_db');
    console.log(`Does restaurant_test_db exist? -> ${testDbExists}`);

    // Check count of ITEM-* records in current restaurant_db
    const itemRecords = await prisma.menuItem.count({
      where: { code: { startsWith: 'ITEM-' } }
    });
    const orderItems = await prisma.orderItem.count({
      where: { menuItem: { code: { startsWith: 'ITEM-' } } }
    });
    const recipeItems = await prisma.recipeItem.count({
      where: { menuItem: { code: { startsWith: 'ITEM-' } } }
    });
    const officialItems = await prisma.menuItem.count({
      where: { NOT: { code: { startsWith: 'ITEM-' } } }
    });

    console.log(`Operational DB Status:`);
    console.log(`  ITEM-* count: ${itemRecords}`);
    console.log(`  OrderItem (ITEM-*) count: ${orderItems}`);
    console.log(`  RecipeItem (ITEM-*) count: ${recipeItems}`);
    console.log(`  Official MenuItems count: ${officialItems}`);

  } catch (error) {
    console.error('Error during inspection:', error);
  } finally {
    await prisma.$disconnect();
  }
}

main();
