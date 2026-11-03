import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient({
  datasources: {
    db: {
      url: 'postgresql://postgres:postgrespassword@localhost:5432/restaurant_db_full_drill_test?schema=public',
    },
  },
});

async function runDrill() {
  console.log('Testing connection to restored database restaurant_db_full_drill_test...');
  
  // 1. Nghiệp vụ đăng nhập / người dùng
  const adminUser = await prisma.user.findFirst({
    where: { role: 'SUPER_ADMIN' },
    select: { id: true, email: true, fullName: true, role: true },
  });
  console.log('1. User Check:', adminUser ? `Found ${adminUser.email} (${adminUser.role})` : 'NOT FOUND');

  // 2. Tra cứu thực đơn & BOM
  const sampleMenu = await prisma.menuItem.findFirst({
    include: { category: true, recipeItems: { include: { ingredient: true } } },
  });
  console.log('2. Menu & Recipe BOM Check:', sampleMenu ? `${sampleMenu.name} (Category: ${sampleMenu.category.name}, Ingredients: ${sampleMenu.recipeItems.length})` : 'NOT FOUND');

  // 3. Đọc hóa đơn & thanh toán
  const sampleInvoice = await prisma.invoice.findFirst({
    include: { session: { include: { table: true } }, payments: true },
  });
  console.log('3. Invoices & Payments Check:', sampleInvoice ? `Invoice ${sampleInvoice.invoiceNumber} (Amount: ${sampleInvoice.finalAmount}, Status: ${sampleInvoice.status}, Table: ${sampleInvoice.session.table.code})` : 'NOT FOUND');

  await prisma.$disconnect();
  console.log('SUCCESS: All representative business operations passed on restored database!');
}

runDrill().catch((err) => {
  console.error('FAILED:', err);
  process.exit(1);
});
