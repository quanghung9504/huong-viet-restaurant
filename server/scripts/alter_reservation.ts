import { prisma } from '../src/lib/prisma.js';

async function main() {
  try {
    await prisma.$executeRawUnsafe(`
      ALTER TABLE "Reservation" ADD COLUMN IF NOT EXISTS "mergedTableIds" TEXT;
    `);
    console.log('Column "mergedTableIds" is confirmed in table "Reservation".');
  } catch (err: any) {
    console.error('Migration error:', err.message);
  } finally {
    await prisma.$disconnect();
  }
}

main();
