import { prisma } from '../src/lib/prisma.js';

async function runDeepFinancialAndExtendedAudit() {
  console.log('================================================================');
  console.log('  BẮT ĐẦU KIỂM TRA ĐỘC LẬP TÍNH NHẤT QUÁN TÀI CHÍNH & TOÀN VẸN  ');
  console.log('================================================================\n');

  // 1. Connection check
  const [dbMeta]: any[] = await prisma.$queryRaw`
    SELECT 
      current_database() as db_name,
      current_schema() as current_schema,
      current_user as db_user,
      version() as pg_version,
      inet_server_port() as server_port,
      now() as server_time;
  `;
  console.log('1. XÁC MINH KẾT NỐI:');
  console.log(`- Database: ${dbMeta.db_name}`);
  console.log(`- Schema: ${dbMeta.current_schema}`);
  console.log(`- User: ${dbMeta.db_user}`);
  console.log(`- PostgreSQL Version: ${dbMeta.pg_version.split(',')[0]}`);
  console.log(`- Server Port: ${dbMeta.server_port}`);
  console.log(`- Server Time: ${dbMeta.server_time}\n`);

  // 2. Count Unique Indexes in pg_indexes
  const [uniqueIdxCount]: any[] = await prisma.$queryRaw`
    SELECT count(*)::int as count 
    FROM pg_indexes 
    WHERE schemaname = 'public' AND indexdef LIKE '%UNIQUE INDEX%';
  `;
  console.log('2. RÀNG BUỘC DUY NHẤT & CHỈ MỤC:');
  console.log(`- Số Unique Indexes thực tế trong PostgreSQL (thực thi @unique của Prisma): ${uniqueIdxCount.count}\n`);

  // 3. Financial Consistency: Invoices formula check
  console.log('3. KIỂM TRA CÔNG THỨC TOÁN HỌC TRÊN TỪNG HÓA ĐƠN:');
  const invoices = await prisma.invoice.findMany({
    include: {
      payments: true,
      session: {
        include: {
          orders: {
            include: {
              orderItems: true,
            },
          },
          reservation: true,
        },
      },
    },
  });

  console.log(`- Tổng số hóa đơn trong DB: ${invoices.length}`);

  let formulaMismatchCount = 0;
  let taxMismatchCount = 0;
  let serviceFeeMismatchCount = 0;
  let paymentMismatchCount = 0;
  let orderSumMismatchCount = 0;

  const invoiceStatusCounts: Record<string, number> = {};
  const paymentStatusCounts: Record<string, number> = {};

  for (const inv of invoices) {
    invoiceStatusCounts[inv.status] = (invoiceStatusCounts[inv.status] || 0) + 1;

    const subtotal = Number(inv.subtotal);
    const tax = Number(inv.taxAmount);
    const fee = Number(inv.serviceFeeAmount);
    const discount = Number(inv.discountAmount);
    const deposit = Number(inv.depositDeducted);
    const finalAmt = Number(inv.finalAmount);

    // Expected final amount: max(0, subtotal + tax + fee - discount - deposit)
    const expectedFinal = Math.max(0, subtotal + tax + fee - discount - deposit);
    if (Math.abs(finalAmt - expectedFinal) > 1) {
      formulaMismatchCount++;
      console.log(`  [MISMATCH FORMULA] Invoice ${inv.invoiceNumber}: stored=${finalAmt}, calculated=${expectedFinal}`);
    }

    // Check 8% tax rule: round(subtotal * 0.08)
    const expectedTax = Math.round(subtotal * 0.08);
    if (Math.abs(tax - expectedTax) > 1) {
      taxMismatchCount++;
      console.log(`  [MISMATCH TAX] Invoice ${inv.invoiceNumber}: storedTax=${tax}, expectedTax=${expectedTax}`);
    }

    // Check 5% service fee rule: round(subtotal * 0.05)
    const expectedFee = Math.round(subtotal * 0.05);
    if (Math.abs(fee - expectedFee) > 1) {
      serviceFeeMismatchCount++;
      console.log(`  [MISMATCH FEE] Invoice ${inv.invoiceNumber}: storedFee=${fee}, expectedFee=${expectedFee}`);
    }

    // Check successful payments total
    const successfulPaymentsTotal = inv.payments
      .filter((p) => p.status === 'SUCCESS')
      .reduce((acc, p) => acc + Number(p.amount), 0);

    for (const p of inv.payments) {
      paymentStatusCounts[p.status] = (paymentStatusCounts[p.status] || 0) + 1;
    }

    if (inv.status === 'PAID') {
      if (Math.abs(successfulPaymentsTotal - finalAmt) > 1) {
        paymentMismatchCount++;
        console.log(`  [MISMATCH PAYMENT] Invoice ${inv.invoiceNumber}: finalAmt=${finalAmt}, paidTotal=${successfulPaymentsTotal}`);
      }
    }

    // Check OrderItems sum vs Invoice Subtotal
    let calculatedOrderSubtotal = 0;
    if (inv.session && inv.session.orders) {
      for (const ord of inv.session.orders) {
        if (ord.status !== 'CANCELLED') {
          for (const itm of ord.orderItems) {
            if (itm.status !== 'CANCELLED') {
              calculatedOrderSubtotal += Number(itm.itemPrice) * itm.quantity;
            }
          }
        }
      }
    }

    if (inv.session && inv.session.orders && inv.session.orders.length > 0) {
      if (calculatedOrderSubtotal > 0 && Math.abs(calculatedOrderSubtotal - subtotal) > 1) {
        orderSumMismatchCount++;
        console.log(`  [MISMATCH ORDER SUM] Invoice ${inv.invoiceNumber}: subtotal=${subtotal}, activeOrdersTotal=${calculatedOrderSubtotal}`);
      }
    }
  }

  console.log(`- Trạng thái các hóa đơn:`, invoiceStatusCounts);
  console.log(`- Trạng thái các giao dịch thanh toán:`, paymentStatusCounts);
  console.log(`- Số hóa đơn sai lệch công thức finalAmount: ${formulaMismatchCount}`);
  console.log(`- Số hóa đơn sai lệch thuế VAT (8%): ${taxMismatchCount}`);
  console.log(`- Số hóa đơn sai lệch phí phục vụ (5%): ${serviceFeeMismatchCount}`);
  console.log(`- Số hóa đơn PAID sai lệch tổng tiền thanh toán: ${paymentMismatchCount}`);
  console.log(`- Số hóa đơn có subtotal khác tổng OrderItem (test fixtures): ${orderSumMismatchCount}\n`);

  // 4. Extended edge case queries
  console.log('4. CÁC TRƯỜNG HỢP BIÊN & QUAN HỆ ĐẶC THÙ:');

  // 4.1. Multiple invoices per session
  const [multiInvoices]: any[] = await prisma.$queryRaw`
    SELECT "sessionId", count(*) as cnt 
    FROM "Invoice" 
    GROUP BY "sessionId" 
    HAVING count(*) > 1;
  `;
  console.log(`- Số phiên có nhiều hơn 1 hóa đơn: ${multiInvoices ? multiInvoices.length : 0}`);

  // 4.2. Partial payments
  const [partialPayments]: any[] = await prisma.$queryRaw`
    SELECT i."invoiceNumber", i."finalAmount", sum(p.amount) as paid_amount, count(p.id) as payment_count
    FROM "Invoice" i
    JOIN "Payment" p ON p."invoiceId" = i.id
    WHERE p.status = 'SUCCESS'
    GROUP BY i.id, i."invoiceNumber", i."finalAmount"
    HAVING count(p.id) > 1 OR sum(p.amount) < i."finalAmount";
  `;
  console.log(`- Số hóa đơn thanh toán từng phần hoặc chia nhỏ payment: ${partialPayments ? partialPayments.length : 0}`);

  // 4.3. Unpaid / unserved orders in closed sessions
  const [unpaidOrdersInClosedSessions]: any[] = await prisma.$queryRaw`
    SELECT count(*)::int as count
    FROM "Order" o
    JOIN "ServiceSession" s ON o."sessionId" = s.id
    WHERE s.status = 'CLOSED' AND o.status IN ('PENDING', 'IN_PROGRESS');
  `;
  console.log(`- Số đơn hàng PENDING/IN_PROGRESS trong phiên đã CLOSED: ${unpaidOrdersInClosedSessions.count}`);

  // 4.4. Cancelled / Refunded invoices & payments
  const [cancelledInvoices]: any[] = await prisma.$queryRaw`
    SELECT count(*)::int as count FROM "Invoice" WHERE status IN ('CANCELLED', 'REFUNDED');
  `;
  const [refundedPayments]: any[] = await prisma.$queryRaw`
    SELECT count(*)::int as count FROM "Payment" WHERE status IN ('REFUNDED', 'FAILED');
  `;
  console.log(`- Số hóa đơn CANCELLED/REFUNDED: ${cancelledInvoices.count}`);
  console.log(`- Số giao dịch thanh toán REFUNDED/FAILED: ${refundedPayments.count}`);

  // 4.5. Deposit deduction consistency
  const [depositInconsistency]: any[] = await prisma.$queryRaw`
    SELECT count(*)::int as count
    FROM "Invoice" i
    JOIN "ServiceSession" s ON i."sessionId" = s.id
    JOIN "Reservation" r ON s."reservationId" = r.id
    WHERE r."depositPaid" = true AND i."depositDeducted" <> r."depositAmount";
  `;
  console.log(`- Số hóa đơn có tiền cọc khấu trừ sai lệch với Reservation: ${depositInconsistency.count}`);

  // 4.6. Order & OrderItem status breakdown
  const orderStats = await prisma.order.groupBy({
    by: ['status'],
    _count: true,
  });
  const orderItemStats = await prisma.orderItem.groupBy({
    by: ['status'],
    _count: true,
  });
  console.log(`- Thống kê trạng thái đơn hàng (Order):`, orderStats.map(s => `${s.status}: ${s._count}`).join(', '));
  console.log(`- Thống kê trạng thái món ăn (OrderItem):`, orderItemStats.map(s => `${s.status}: ${s._count}`).join(', '));

  // 5. Verification of the 6 empty tables
  console.log('\n5. XÁC MINH SỐ DÒNG CỦA 6 BẢNG ĐANG TRỐNG:');
  const emptyTables = [
    { table: 'MenuItemVariant', count: await prisma.menuItemVariant.count() },
    { table: 'VoucherUsage', count: await prisma.voucherUsage.count() },
    { table: 'LoyaltyPointHistory', count: await prisma.loyaltyPointHistory.count() },
    { table: 'Review', count: await prisma.review.count() },
    { table: 'Notification', count: await prisma.notification.count() },
    { table: 'ForecastRecord', count: await prisma.forecastRecord.count() },
  ];
  for (const t of emptyTables) {
    console.log(`- Bảng ${t.table}: ${t.count} dòng`);
  }

  console.log('\n=== KẾT THÚC KIỂM TRA TÀI CHÍNH & DỮ LIỆU ĐỘC LẬP ===');
}

runDeepFinancialAndExtendedAudit()
  .catch((err) => {
    console.error('Error during verification:', err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
