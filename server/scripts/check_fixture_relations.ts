import { prisma } from '../src/lib/prisma.js';

async function checkFixtureRelations() {
  const testItems = await prisma.menuItem.findMany({
    where: {
      OR: [
        { code: { startsWith: 'ITEM-' } },
        { name: { contains: 'Test' } },
      ],
    },
    select: { id: true, code: true, name: true },
  });

  console.log(`Found ${testItems.length} synthetic test items.`);

  const testItemIds = testItems.map((i) => i.id);

  const orderItemsCount = await prisma.orderItem.count({
    where: { menuItemId: { in: testItemIds } },
  });
  console.log(`OrderItems referencing synthetic items: ${orderItemsCount}`);

  const recipeItemsCount = await prisma.recipeItem.count({
    where: { menuItemId: { in: testItemIds } },
  });
  console.log(`RecipeItems referencing synthetic items: ${recipeItemsCount}`);

  const variantsCount = await prisma.menuItemVariant.count({
    where: { menuItemId: { in: testItemIds } },
  });
  console.log(`MenuItemVariants referencing synthetic items: ${variantsCount}`);
}

checkFixtureRelations().catch(console.error).finally(() => process.exit(0));
