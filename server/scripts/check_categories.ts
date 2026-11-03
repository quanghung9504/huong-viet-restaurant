import { prisma } from '../src/lib/prisma.js';

async function main() {
  const cats = await prisma.menuCategory.findMany();
  console.log('Categories:', cats);
  await prisma.$disconnect();
}
main();
