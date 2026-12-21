import dotenv from 'dotenv';
import path from 'path';
import { PrismaClient } from '@prisma/client';

dotenv.config({ path: path.resolve(process.cwd(), '.env.local'), override: true });

const localDbUrl = process.env.DATABASE_URL_LOCAL || process.env.DATABASE_URL;
if (!localDbUrl || !localDbUrl.includes('restaurant_local_db')) {
  throw new Error(`❌ ABORT: localDbUrl must point to restaurant_local_db, got "${localDbUrl}"`);
}

const prisma = new PrismaClient({
  datasources: { db: { url: localDbUrl } },
});

async function main() {
  const dbRes: any = await prisma.$queryRaw`SELECT current_database();`;
  const currentDb = dbRes[0]?.current_database;
  if (currentDb !== 'restaurant_local_db') {
    throw new Error(`❌ ABORT: Expected restaurant_local_db, got "${currentDb}"`);
  }
  console.log(`🛡️ Verified database: ${currentDb}`);

  const cashierQ1 = await prisma.user.findUnique({ where: { email: 'cashier.q1@huongviet.vn' } });
  const cashierQ3 = await prisma.user.findUnique({ where: { email: 'cashier.q3@huongviet.vn' } });
  const tblQ1 = await prisma.restaurantTable.findFirst({ where: { branchId: 'branch-001', isActive: true }, orderBy: { code: 'asc' } });
  const tblQ3 = await prisma.restaurantTable.findFirst({ where: { branchId: 'branch-002', isActive: true }, orderBy: { code: 'asc' } });
  const dishes = await prisma.menuItem.findMany({ where: { status: 'AVAILABLE' }, take: 8, orderBy: { code: 'asc' } });

  if (!cashierQ1 || !cashierQ3 || !tblQ1 || !tblQ3 || dishes.length < 4) {
    throw new Error('❌ Missing required branch/table/user/menu fixtures in restaurant_local_db');
  }

  // 14 days ending yesterday (test 1 = 14 days ago ... test 14 = yesterday)
  const branchSpecs = [
    { key: 'Q1', branchId: 'branch-001', tableId: tblQ1.id, cashierId: cashierQ1.id, scale: 1.0 },
    { key: 'Q3', branchId: 'branch-002', tableId: tblQ3.id, cashierId: cashierQ3.id, scale: 0.78 },
  ];

  // Realistic base revenue profiles per day index 0..13 (with higher weekend multipliers)
  const baseAmounts = [
    2450000, 2180000, 2640000, 2890000, 3550000, 4820000, 4490000,
    2560000, 2320000, 2790000, 3040000, 3780000, 5150000, 4760000,
  ];
  const baseGuests = [12, 10, 14, 15, 18, 24, 22, 13, 11, 14, 16, 20, 26, 23];

  let createdCount = 0;
  const now = new Date();

  for (let i = 0; i < 14; i++) {
    const testNum = i + 1; // test 1 -> test 14
    const daysAgo = 14 - i; // 14 down to 1
    const targetDate = new Date(now.getTime() - daysAgo * 24 * 60 * 60 * 1000);
    // Set to 19:30 Vietnam time cleanly (12:30 UTC)
    targetDate.setUTCHours(12, 30, 0, 0);

    for (const b of branchSpecs) {
      const token = `fcst-${b.key.toLowerCase()}-test-${String(testNum).padStart(2, '0')}`;
      const invNo = `INV-FCST-${b.key}-T${String(testNum).padStart(2, '0')}`;

      const existingInv = await prisma.invoice.findUnique({ where: { invoiceNumber: invNo } });
      if (existingInv) continue;

      const d1 = dishes[i % dishes.length];
      const d2 = dishes[(i + 2) % dishes.length];
      const qty1 = Math.max(2, Math.round((3 + (i % 4)) * b.scale));
      const qty2 = Math.max(2, Math.round((2 + ((i + 1) % 3)) * b.scale));

      // Compute subtotal aligned closely with realistic daily revenue curve
      const rawSubtotal = Math.round((baseAmounts[i] * b.scale) / 1.13);
      const taxAmount = Math.round(rawSubtotal * 0.08);
      const serviceFeeAmount = Math.round(rawSubtotal * 0.05);
      const finalAmount = rawSubtotal + taxAmount + serviceFeeAmount;
      const guestCount = Math.max(4, Math.round(baseGuests[i] * b.scale));

      await prisma.$transaction(async (tx) => {
        const session = await tx.serviceSession.create({
          data: {
            branchId: b.branchId,
            tableId: b.tableId,
            openedById: b.cashierId,
            sessionToken: token,
            status: 'CLOSED',
            guestCount,
            openedAt: new Date(targetDate.getTime() - 90 * 60 * 1000),
            closedAt: targetDate,
            notes: `Dữ liệu lịch sử Dự báo test ${testNum}`,
          },
        });

        await tx.order.create({
          data: {
            sessionId: session.id,
            orderNumber: `ORD-FCST-${b.key}-T${String(testNum).padStart(2, '0')}`,
            status: 'SERVED',
            createdById: b.cashierId,
            totalEstimatedAmount: rawSubtotal,
            notes: `Dự báo test ${testNum}`,
            createdAt: new Date(targetDate.getTime() - 75 * 60 * 1000),
            orderItems: {
              create: [
                {
                  menuItemId: d1.id,
                  itemName: d1.name,
                  itemPrice: d1.basePrice,
                  quantity: qty1,
                  status: 'SERVED',
                  servedAt: targetDate,
                },
                {
                  menuItemId: d2.id,
                  itemName: d2.name,
                  itemPrice: d2.basePrice,
                  quantity: qty2,
                  status: 'SERVED',
                  servedAt: targetDate,
                },
              ],
            },
          },
        });

        const invoice = await tx.invoice.create({
          data: {
            sessionId: session.id,
            invoiceNumber: invNo,
            subtotal: rawSubtotal,
            taxAmount,
            serviceFeeAmount,
            discountAmount: 0,
            depositDeducted: 0,
            finalAmount,
            status: 'PAID',
            cashierId: b.cashierId,
            paymentMethod: testNum % 2 === 0 ? 'VNPAY' : 'CASH',
            paidAt: targetDate,
            createdAt: targetDate,
          },
        });

        await tx.payment.create({
          data: {
            invoiceId: invoice.id,
            amount: finalAmount,
            paymentMethod: testNum % 2 === 0 ? 'VNPAY' : 'CASH',
            transactionCode: `PAY-FCST-${b.key}-T${String(testNum).padStart(2, '0')}`,
            status: 'SUCCESS',
            createdAt: targetDate,
          },
        });
      });

      createdCount++;
    }
  }

  console.log(`✅ Created ${createdCount} historical PAID invoices (test 1 -> test 14 across Q1 & Q3)`);
}

main()
  .catch((e) => {
    console.error('❌ Seed error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
