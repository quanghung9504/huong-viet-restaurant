import { prisma } from '../src/lib/prisma.js';

async function main() {
  const areas = await prisma.area.findMany();
  console.log('--- AREAS IN DB (count=' + areas.length + ') ---');
  console.dir(areas, { depth: null });

  const tables = await prisma.restaurantTable.findMany({
    include: {
      area: true,
      serviceSessions: { where: { status: { in: ['OPEN', 'PAYMENT_PENDING'] } } },
      reservations: { where: { status: { in: ['CONFIRMED', 'PENDING'] } } },
    },
    orderBy: { code: 'asc' }
  });
  console.log('--- TABLES IN DB (count=' + tables.length + ') ---');
  tables.forEach(t => {
    console.log(`Table ID=${t.id}, Code=${t.code}, Capacity=${t.capacity}, Status=${t.status}, Area=${t.area?.name}, Branch=${t.branchId}, ActiveSessions=${t.serviceSessions.length}, ActiveRes=${t.reservations.length}`);
  });

  await prisma.$disconnect();
}
main();
