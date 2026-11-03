import { prisma } from '../src/lib/prisma.js';

async function inspect() {
  console.log('=== KIỂM TRA TOÀN BỘ BẢNG TRONG POSTGRESQL ===');
  
  const counts = {
    restaurant: await prisma.restaurant.count(),
    branch: await prisma.branch.count(),
    area: await prisma.area.count(),
    restaurantTable: await prisma.restaurantTable.count(),
    user: await prisma.user.count(),
    employeeProfile: await prisma.employeeProfile.count(),
    shift: await prisma.shift.count(),
    reservation: await prisma.reservation.count(),
    serviceSession: await prisma.serviceSession.count(),
    menuCategory: await prisma.menuCategory.count(),
    menuItem: await prisma.menuItem.count(),
    menuItemVariant: await prisma.menuItemVariant.count(),
    order: await prisma.order.count(),
    orderItem: await prisma.orderItem.count(),
    invoice: await prisma.invoice.count(),
    payment: await prisma.payment.count(),
    voucher: await prisma.voucher.count(),
    voucherUsage: await prisma.voucherUsage.count(),
    supplier: await prisma.supplier.count(),
    ingredient: await prisma.ingredient.count(),
    recipeItem: await prisma.recipeItem.count(),
    inventoryMovement: await prisma.inventoryMovement.count(),
    loyaltyPointHistory: await prisma.loyaltyPointHistory.count(),
    review: await prisma.review.count(),
    notification: await prisma.notification.count(),
    auditLog: await prisma.auditLog.count(),
    forecastRecord: await prisma.forecastRecord.count(),
  };

  console.log('Row counts:', JSON.stringify(counts, null, 2));

  // Check Users and Roles
  const users = await prisma.user.findMany({
    select: { id: true, email: true, role: true, branchId: true, fullName: true },
  });
  console.log('\nUsers in DB:', users.length);
  for (const u of users) {
    console.log(`- [${u.role}] ${u.email} (${u.fullName}) | branchId: ${u.branchId}`);
  }

  // Check Employees
  const employees = await prisma.employeeProfile.findMany({
    include: { user: { select: { email: true } }, branch: { select: { code: true } } },
  });
  console.log('\nEmployees in DB:', employees.length);
  for (const e of employees) {
    console.log(`- code: ${e.employeeCode} | pos: ${e.position} | user: ${e.user?.email} | branch: ${e.branch?.code}`);
  }

  // Check Tables and Area links
  const tables = await prisma.restaurantTable.findMany({
    include: { branch: { select: { code: true } }, area: { select: { name: true } } },
  });
  console.log('\nTables in DB:', tables.length);
  for (const t of tables) {
    console.log(`- table: ${t.code} (${t.capacity} chỗ, ${t.status}) | branch: ${t.branch?.code} | area: ${t.area?.name}`);
  }

  // Check Menu Items and Category links
  const items = await prisma.menuItem.findMany({
    include: { category: { select: { name: true } } },
  });
  console.log('\nMenuItems in DB:', items.length);
  for (const m of items) {
    console.log(`- [${m.code}] ${m.name} : ${m.basePrice}đ | cat: ${m.category?.name}`);
  }

  // Check Recipes
  const recipes = await prisma.recipeItem.findMany({
    include: { menuItem: { select: { name: true } }, ingredient: { select: { name: true } } },
  });
  console.log('\nRecipe Items (BOM) in DB:', recipes.length);

  // Check Shifts
  const shifts = await prisma.shift.findMany();
  console.log('\nShifts in DB:', shifts.length);

  // Check Invoices & Payments
  const invoices = await prisma.invoice.findMany({
    include: { payments: true },
  });
  console.log('\nInvoices in DB:', invoices.length);

  // Check Audit Logs
  const auditLogs = await prisma.auditLog.findMany({
    take: 5,
    orderBy: { createdAt: 'desc' },
  });
  console.log('\nRecent Audit Logs in DB:', auditLogs.length);
  for (const log of auditLogs) {
    console.log(`- [${log.action}] entity: ${log.entity} | email: ${log.userEmail} | userId: ${log.userId}`);
  }
}

inspect()
  .catch(console.error)
  .finally(async () => {
    await prisma.$disconnect();
  });
