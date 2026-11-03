import { prisma } from '../src/lib/prisma.js';

async function main() {
  const items = await prisma.menuItem.findMany({
    where: { code: { not: { startsWith: 'ITEM-' } } },
    select: { id: true, code: true, name: true, basePrice: true, status: true },
    orderBy: { code: 'asc' }
  });
  console.log('REAL DISHES IN DB:');
  console.table(items);

  const fixtureCount = await prisma.menuItem.count({
    where: { code: { startsWith: 'ITEM-' } }
  });
  console.log('FIXTURE ITEMS COUNT (ITEM-*):', fixtureCount);

  // Check where ITEM-* are referenced
  const fixtureItems = await prisma.menuItem.findMany({
    where: { code: { startsWith: 'ITEM-' } },
    select: { id: true }
  });
  const fixtureIds = fixtureItems.map(f => f.id);

  const orderItemCount = await prisma.orderItem.count({
    where: { menuItemId: { in: fixtureIds } }
  });
  console.log('ORDER ITEMS REFERENCING FIXTURE ITEMS:', orderItemCount);

  const recipeItemCount = await prisma.recipeItem.count({
    where: { menuItemId: { in: fixtureIds } }
  });
  console.log('RECIPE ITEMS (BOM) REFERENCING FIXTURE ITEMS:', recipeItemCount);

  const tables = await prisma.restaurantTable.findMany({
    select: { id: true, code: true, capacity: true, status: true, area: { select: { name: true } } },
    orderBy: { code: 'asc' }
  });
  console.log('TABLES IN DB:');
  console.table(tables.map(t => ({ code: t.code, capacity: t.capacity, status: t.status, area: t.area?.name })));

  await prisma.$disconnect();
}

main().catch(e => {
  console.error(e);
  process.exit(1);
});
