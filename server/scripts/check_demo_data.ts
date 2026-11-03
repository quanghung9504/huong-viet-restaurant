import { prisma } from '../src/lib/prisma.js';

async function main() {
  const resDemo = await prisma.reservation.findFirst({
    where: { reservationCode: 'RES-DEMO-001' },
    select: { reservationCode: true, guestPhone: true, status: true },
  });
  console.log('RES-DEMO-001:', resDemo ? JSON.stringify({ ...resDemo, guestPhone: resDemo.guestPhone.slice(0, 3) + '****' }) : 'KHÔNG TỒN TẠI');

  const sampleRes = await prisma.reservation.findMany({
    take: 3,
    orderBy: { createdAt: 'desc' },
    select: { reservationCode: true, status: true },
  });
  console.log('Mẫu mã đặt bàn gần nhất:', sampleRes);

  const vouchers = await prisma.voucher.findMany({
    select: { code: true, isActive: true, discountPercent: true, discountAmount: true, startDate: true, endDate: true, usedCount: true, maxUsage: true },
  });
  console.log('Vouchers:', JSON.stringify(vouchers));

  const demoEmails = ['admin@huongviet.com','quanly@huongviet.com','letan@huongviet.com','phucvu@huongviet.com','bep@huongviet.com','thungan@huongviet.com','kho@huongviet.com','khachhang@gmail.com'];
  const users = await prisma.user.findMany({
    where: { email: { in: demoEmails } },
    select: { email: true, role: true, isActive: true, branchId: true },
  });
  console.log('Tài khoản demo tồn tại:', users.length, '/', demoEmails.length);
  for (const u of users) console.log(`  - ${u.email} [${u.role}] active=${u.isActive} branch=${u.branchId ? 'yes' : 'none'}`);

  const demoItems = await prisma.menuItem.findMany({
    where: { name: { in: ['Phở Bò Tái Lăn', 'Gỏi Cuốn Tôm Thịt', 'Trà Đào Cam Sả'] } },
    select: { name: true, basePrice: true, status: true, _count: { select: { recipeItems: true } } },
  });
  console.log('Món demo:', JSON.stringify(demoItems));

  const movTypes = await prisma.inventoryMovement.groupBy({ by: ['type'], _count: true });
  console.log('Loại thẻ kho thực tế:', movTypes.map((m) => `${m.type}: ${m._count}`).join(', '));

  const tables = await prisma.restaurantTable.groupBy({ by: ['status'], _count: true });
  console.log('Trạng thái bàn:', tables.map((t) => `${t.status}: ${t._count}`).join(', '));

  const openSessions = await prisma.serviceSession.count({ where: { status: 'OPEN' } });
  console.log('Phiên OPEN hiện tại:', openSessions);

  const paidToday = await prisma.invoice.count({
    where: { status: 'PAID', paidAt: { gte: new Date(new Date().setHours(0, 0, 0, 0)) } },
  });
  console.log('Hóa đơn PAID hôm nay:', paidToday);
}

main()
  .catch((e) => { console.error(e.message); process.exit(1); })
  .finally(() => prisma.$disconnect());
