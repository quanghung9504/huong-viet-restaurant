import { prisma } from '../src/lib/prisma.js';

async function main() {
  const items = await prisma.menuItem.findMany({
    where: { NOT: { code: { startsWith: 'ITEM-' } } },
    select: { code: true, name: true, basePrice: true, status: true, _count: { select: { recipeItems: true } } },
    orderBy: { code: 'asc' },
    take: 25,
  });
  console.log('Món (25 đầu, theo code):');
  for (const m of items) console.log(`  ${m.code} | ${m.name} | ${m.basePrice} | ${m.status} | BOM=${m._count.recipeItems}`);

  const codePrefixes: any[] = await prisma.$queryRaw`
    SELECT split_part(code, '-', 1) as prefix, count(*)::int as cnt FROM "MenuItem" GROUP BY 1 ORDER BY 2 DESC;
  `;
  console.log('Tiền tố mã món:', codePrefixes);

  const tables = await prisma.restaurantTable.findMany({
    select: { code: true, status: true, isActive: true, branch: { select: { code: true } },
      _count: { select: { serviceSessions: { where: { status: 'OPEN' } } } } },
    orderBy: { code: 'asc' },
  });
  console.log('Bàn:');
  for (const t of tables) console.log(`  ${t.code} | ${t.branch.code} | ${t.status} | active=${t.isActive} | OPEN serviceSessions=${t._count.serviceSessions}`);

  const openToday = await prisma.serviceSession.count({ where: { status: 'OPEN', openedAt: { gte: new Date(new Date().setHours(0,0,0,0)) } } });
  console.log('Phiên OPEN mở hôm nay:', openToday);

  const invToday: any[] = await prisma.$queryRaw`
    SELECT split_part("invoiceNumber", '-', 2) as kind, count(*)::int as cnt, sum("finalAmount")::bigint as total
    FROM "Invoice" WHERE "createdAt" >= date_trunc('day', now()) GROUP BY 1 ORDER BY 2 DESC;
  `;
  console.log('Hóa đơn tạo hôm nay theo loại:', invToday.map(r => ({ ...r, total: String(r.total) })));

  const invOld = await prisma.invoice.count({ where: { createdAt: { lt: new Date(new Date().setHours(0,0,0,0)) } } });
  console.log('Hóa đơn tạo trước hôm nay:', invOld);
}

main().catch((e) => { console.error(e.message); process.exit(1); }).finally(() => prisma.$disconnect());
