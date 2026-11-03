import { prisma } from '../src/lib/prisma.js';

async function checkDetails() {
  const users = await prisma.user.findMany({ select: { id: true, email: true, phone: true, fullName: true, role: true } });
  console.log('Total users:', users.length);
  const testUsers = users.filter(u => u.email.includes('test') || u.email.includes('hack') || u.email.includes('lockout'));
  console.log('Test users count:', testUsers.length, testUsers.map(u => u.email));

  const items = await prisma.menuItem.findMany();
  const realItems = items.filter(i => !i.code.startsWith('ITEM-') && !i.name.includes('Test'));
  const testItems = items.filter(i => i.code.startsWith('ITEM-') || i.name.includes('Test'));
  console.log('\nReal dishes count:', realItems.length);
  console.log(realItems.map(r => ({ code: r.code, name: r.name, price: Number(r.basePrice) })));
  console.log('Test fixtures count:', testItems.length);

  const res = await prisma.reservation.findMany();
  console.log('\nTotal reservations:', res.length);
  const realRes = res.filter(r => !r.guestName.includes('Test') && !r.reservationCode.includes('TEST') && !r.reservationCode.includes('CONCUR'));
  const testRes = res.filter(r => r.guestName.includes('Test') || r.reservationCode.includes('TEST') || r.reservationCode.includes('CONCUR'));
  console.log('Real reservations count:', realRes.length, realRes.map(r => ({ code: r.reservationCode, name: r.guestName })));
  console.log('Test reservations count:', testRes.length);

  const orders = await prisma.order.findMany();
  console.log('\nTotal orders:', orders.length);
  const realOrders = orders.filter(o => !o.orderNumber.includes('TEST') && !o.orderNumber.includes('CONCUR'));
  const testOrders = orders.filter(o => o.orderNumber.includes('TEST') || o.orderNumber.includes('CONCUR'));
  console.log('Real orders count:', realOrders.length, realOrders.map(o => o.orderNumber));
  console.log('Test orders count:', testOrders.length);
}

checkDetails().catch(console.error).finally(() => process.exit(0));
