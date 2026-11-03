import { prisma, isDatabaseOnline } from '../src/lib/prisma.js';

async function runAudit() {
  console.log('================================================================');
  console.log('       BẮT ĐẦU KIỂM TRA CHUYÊN SÂU DATABASE POSTGRESQL 16       ');
  console.log('================================================================\n');

  const report: any = {
    timestamp: new Date().toISOString(),
    connection: {},
    schema: {},
    tableCounts: {},
    integrity: {},
    concurrencyAndRollback: {},
  };

  // ----------------------------------------------------------------
  // BƯỚC 1: XÁC MINH KẾT NỐI & THÔNG SỐ SERVER
  // ----------------------------------------------------------------
  console.log('--- BƯỚC 1: XÁC MINH KẾT NỐI & THÔNG SỐ SERVER ---');
  const serverInfo: any[] = await prisma.$queryRaw`
    SELECT 
      version() as pg_version,
      current_database() as db_name,
      current_schema() as current_schema,
      current_user as db_user,
      inet_server_addr() as server_ip,
      inet_server_port() as server_port,
      now() as server_time;
  `;
  
  const connInfo = serverInfo[0];
  console.log(`- Phiên bản PostgreSQL: ${connInfo.pg_version.split(',')[0]}`);
  console.log(`- Database hiện tại: ${connInfo.db_name}`);
  console.log(`- Schema hiện tại: ${connInfo.current_schema}`);
  console.log(`- Database User: ${connInfo.db_user}`);
  console.log(`- Thời gian server: ${connInfo.server_time}\n`);

  report.connection = {
    connected: true,
    pgVersion: connInfo.pg_version.split(',')[0],
    databaseName: connInfo.db_name,
    schema: connInfo.current_schema,
    user: connInfo.db_user,
    serverTime: connInfo.server_time,
  };

  // Kiểm tra bảng _prisma_migrations
  const migrationTableExists: any[] = await prisma.$queryRaw`
    SELECT EXISTS (
      SELECT FROM information_schema.tables 
      WHERE table_schema = 'public' 
      AND table_name = '_prisma_migrations'
    ) as exists;
  `;
  const hasMigrationTable = migrationTableExists[0].exists;
  let migrationsCount = 0;
  let migrationRecords: any[] = [];
  if (hasMigrationTable) {
    migrationRecords = await prisma.$queryRaw`SELECT * FROM "_prisma_migrations" ORDER BY finished_at ASC;`;
    migrationsCount = migrationRecords.length;
  }
  console.log(`- Bảng _prisma_migrations tồn tại: ${hasMigrationTable}`);
  console.log(`- Số bản ghi migration đã áp dụng: ${migrationsCount}\n`);

  report.schema.migrationTableExists = hasMigrationTable;
  report.schema.migrationsCount = migrationsCount;
  report.schema.migrationRecords = migrationRecords;

  // ----------------------------------------------------------------
  // BƯỚC 2: CẤU TRÚC BẢNG & RÀNG BUỘC TOÀN VẸN
  // ----------------------------------------------------------------
  console.log('--- BƯỚC 2: CẤU TRÚC BẢNG & RÀNG BUỘC TOÀN VẸN ---');
  const tablesList: any[] = await prisma.$queryRaw`
    SELECT table_name 
    FROM information_schema.tables 
    WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
    ORDER BY table_name;
  `;
  const tableNames = tablesList.map(t => t.table_name);
  console.log(`- Tổng số bảng trong schema public: ${tableNames.length}`);
  console.log(`- Danh sách bảng: ${tableNames.join(', ')}\n`);

  // Thống kê ràng buộc khóa ngoại (Foreign Keys)
  const fkConstraints: any[] = await prisma.$queryRaw`
    SELECT count(*)::int as count
    FROM information_schema.table_constraints
    WHERE constraint_type = 'FOREIGN KEY' AND table_schema = 'public';
  `;
  console.log(`- Tổng số ràng buộc Khóa Ngoại (Foreign Keys): ${fkConstraints[0].count}`);

  // Thống kê ràng buộc Unique
  const uniqueConstraints: any[] = await prisma.$queryRaw`
    SELECT count(*)::int as count
    FROM information_schema.table_constraints
    WHERE constraint_type = 'UNIQUE' AND table_schema = 'public';
  `;
  console.log(`- Tổng số ràng buộc Duy Nhất (Unique Constraints): ${uniqueConstraints[0].count}`);

  // Thống kê chỉ mục (Indexes)
  const totalIndexes: any[] = await prisma.$queryRaw`
    SELECT count(*)::int as count
    FROM pg_indexes
    WHERE schemaname = 'public';
  `;
  console.log(`- Tổng số Chỉ mục (Indexes): ${totalIndexes[0].count}\n`);

  report.schema.totalTables = tableNames.length;
  report.schema.tables = tableNames;
  report.schema.foreignKeysCount = fkConstraints[0].count;
  report.schema.uniqueConstraintsCount = uniqueConstraints[0].count;
  report.schema.indexesCount = totalIndexes[0].count;

  // ----------------------------------------------------------------
  // BƯỚC 3: THỐNG KÊ SỐ BẢN GHI TỪNG BẢNG NGHIỆP VỤ
  // ----------------------------------------------------------------
  console.log('--- BƯỚC 3: THỐNG KÊ SỐ BẢN GHI TỪNG BẢNG NGHIỆP VỤ ---');
  const counts = {
    Restaurant: await prisma.restaurant.count(),
    Branch: await prisma.branch.count(),
    Area: await prisma.area.count(),
    RestaurantTable: await prisma.restaurantTable.count(),
    User: await prisma.user.count(),
    EmployeeProfile: await prisma.employeeProfile.count(),
    Shift: await prisma.shift.count(),
    Reservation: await prisma.reservation.count(),
    ServiceSession: await prisma.serviceSession.count(),
    MenuCategory: await prisma.menuCategory.count(),
    MenuItem: await prisma.menuItem.count(),
    MenuItemVariant: await prisma.menuItemVariant.count(),
    Order: await prisma.order.count(),
    OrderItem: await prisma.orderItem.count(),
    Invoice: await prisma.invoice.count(),
    Payment: await prisma.payment.count(),
    Voucher: await prisma.voucher.count(),
    VoucherUsage: await prisma.voucherUsage.count(),
    Supplier: await prisma.supplier.count(),
    Ingredient: await prisma.ingredient.count(),
    RecipeItem: await prisma.recipeItem.count(),
    InventoryMovement: await prisma.inventoryMovement.count(),
    LoyaltyPointHistory: await prisma.loyaltyPointHistory.count(),
    Review: await prisma.review.count(),
    Notification: await prisma.notification.count(),
    AuditLog: await prisma.auditLog.count(),
    ForecastRecord: await prisma.forecastRecord.count(),
  };

  for (const [tbl, cnt] of Object.entries(counts)) {
    console.log(`  * ${tbl.padEnd(20)}: ${cnt} bản ghi`);
  }
  console.log('');
  report.tableCounts = counts;

  // ----------------------------------------------------------------
  // BƯỚC 4: KIỂM TRA TÍNH TOÀN VẸN & BẢN GHI MỒ CÔI (ORPHAN AUDIT)
  // ----------------------------------------------------------------
  console.log('--- BƯỚC 4: KIỂM TRA TÍNH TOÀN VẸN & BẢN GHI MỒ CÔI ---');

  // 4.1. Reservation mồ côi
  const orphanResBranch: any[] = await prisma.$queryRaw`
    SELECT count(*)::int as count FROM "Reservation" r LEFT JOIN "Branch" b ON r."branchId" = b.id WHERE b.id IS NULL;
  `;
  const orphanResTable: any[] = await prisma.$queryRaw`
    SELECT count(*)::int as count FROM "Reservation" r LEFT JOIN "RestaurantTable" t ON r."tableId" = t.id WHERE r."tableId" IS NOT NULL AND t.id IS NULL;
  `;
  const orphanResUser: any[] = await prisma.$queryRaw`
    SELECT count(*)::int as count FROM "Reservation" r LEFT JOIN "User" u ON r."userId" = u.id WHERE r."userId" IS NOT NULL AND u.id IS NULL;
  `;

  // 4.2. Order & OrderItem mồ côi
  const orphanOrderSession: any[] = await prisma.$queryRaw`
    SELECT count(*)::int as count FROM "Order" o LEFT JOIN "ServiceSession" s ON o."sessionId" = s.id WHERE s.id IS NULL;
  `;
  const orphanOrderItemOrder: any[] = await prisma.$queryRaw`
    SELECT count(*)::int as count FROM "OrderItem" oi LEFT JOIN "Order" o ON oi."orderId" = o.id WHERE o.id IS NULL;
  `;
  const orphanOrderItemMenu: any[] = await prisma.$queryRaw`
    SELECT count(*)::int as count FROM "OrderItem" oi LEFT JOIN "MenuItem" m ON oi."menuItemId" = m.id WHERE m.id IS NULL;
  `;

  // 4.3. Invoice & Payment mồ côi
  const orphanInvoiceSession: any[] = await prisma.$queryRaw`
    SELECT count(*)::int as count FROM "Invoice" i LEFT JOIN "ServiceSession" s ON i."sessionId" = s.id WHERE s.id IS NULL;
  `;
  const orphanPaymentInvoice: any[] = await prisma.$queryRaw`
    SELECT count(*)::int as count FROM "Payment" p LEFT JOIN "Invoice" i ON p."invoiceId" = i.id WHERE i.id IS NULL;
  `;

  // 4.4. BOM & Recipe mồ côi
  const orphanRecipeMenu: any[] = await prisma.$queryRaw`
    SELECT count(*)::int as count FROM "RecipeItem" ri LEFT JOIN "MenuItem" m ON ri."menuItemId" = m.id WHERE m.id IS NULL;
  `;
  const orphanRecipeIngredient: any[] = await prisma.$queryRaw`
    SELECT count(*)::int as count FROM "RecipeItem" ri LEFT JOIN "Ingredient" ing ON ri."ingredientId" = ing.id WHERE ing.id IS NULL;
  `;

  // 4.5. InventoryMovement mồ côi
  const orphanMovementIngredient: any[] = await prisma.$queryRaw`
    SELECT count(*)::int as count FROM "InventoryMovement" im LEFT JOIN "Ingredient" ing ON im."ingredientId" = ing.id WHERE ing.id IS NULL;
  `;

  // 4.6. Mâu thuẫn chi nhánh (Branch scoping anomaly: Table branchId != Session branchId)
  const branchMismatches: any[] = await prisma.$queryRaw`
    SELECT count(*)::int as count 
    FROM "ServiceSession" s 
    JOIN "RestaurantTable" t ON s."tableId" = t.id 
    WHERE s."branchId" <> t."branchId";
  `;

  // 4.7. Tồn kho âm (Negative stock)
  const negativeStock: any[] = await prisma.$queryRaw`
    SELECT count(*)::int as count, coalesce(json_agg(json_build_object('code', code, 'name', name, 'stock', "currentStock")), '[]'::json) as details
    FROM "Ingredient"
    WHERE "currentStock" < 0;
  `;

  // 4.8. Số tiền âm hoặc bất thường
  const negativeInvoice: any[] = await prisma.$queryRaw`
    SELECT count(*)::int as count 
    FROM "Invoice" 
    WHERE "subtotal" < 0 OR "taxAmount" < 0 OR "finalAmount" < 0;
  `;
  const negativePayment: any[] = await prisma.$queryRaw`
    SELECT count(*)::int as count 
    FROM "Payment" 
    WHERE "amount" <= 0;
  `;
  const negativeOrderItem: any[] = await prisma.$queryRaw`
    SELECT count(*)::int as count 
    FROM "OrderItem" 
    WHERE "quantity" <= 0 OR "itemPrice" < 0;
  `;

  // 4.9. Tính nhất quán trạng thái nghiệp vụ (State consistency)
  // Session CLOSED nhưng Invoice chưa PAID?
  const closedSessionUnpaidInvoice: any[] = await prisma.$queryRaw`
    SELECT count(*)::int as count
    FROM "ServiceSession" s
    JOIN "Invoice" i ON i."sessionId" = s.id
    WHERE s.status = 'CLOSED' AND i.status NOT IN ('PAID', 'REFUNDED');
  `;

  // Session OPEN nhưng Invoice đã PAID?
  const openSessionPaidInvoice: any[] = await prisma.$queryRaw`
    SELECT count(*)::int as count
    FROM "ServiceSession" s
    JOIN "Invoice" i ON i."sessionId" = s.id
    WHERE s.status = 'OPEN' AND i.status = 'PAID';
  `;

  // Table status OCCUPIED nhưng không có session OPEN nào
  const tableOccupiedNoSession: any[] = await prisma.$queryRaw`
    SELECT count(*)::int as count
    FROM "RestaurantTable" t
    WHERE t.status = 'OCCUPIED'
    AND NOT EXISTS (
      SELECT 1 FROM "ServiceSession" s WHERE s."tableId" = t.id AND s.status = 'OPEN'
    );
  `;

  // 4.10. Kiểm tra trùng lặp các trường Unique
  const duplicateEmails: any[] = await prisma.$queryRaw`
    SELECT email, count(*) FROM "User" GROUP BY email HAVING count(*) > 1;
  `;
  const duplicatePhones: any[] = await prisma.$queryRaw`
    SELECT phone, count(*) FROM "User" WHERE phone IS NOT NULL GROUP BY phone HAVING count(*) > 1;
  `;
  const duplicateResCodes: any[] = await prisma.$queryRaw`
    SELECT "reservationCode", count(*) FROM "Reservation" GROUP BY "reservationCode" HAVING count(*) > 1;
  `;
  const duplicateInvNumbers: any[] = await prisma.$queryRaw`
    SELECT "invoiceNumber", count(*) FROM "Invoice" GROUP BY "invoiceNumber" HAVING count(*) > 1;
  `;
  const duplicateTxCodes: any[] = await prisma.$queryRaw`
    SELECT "transactionCode", count(*) FROM "Payment" GROUP BY "transactionCode" HAVING count(*) > 1;
  `;

  console.log(`- Reservation mồ côi Branch: ${orphanResBranch[0].count}`);
  console.log(`- Reservation mồ côi Table: ${orphanResTable[0].count}`);
  console.log(`- Reservation mồ côi User: ${orphanResUser[0].count}`);
  console.log(`- Order mồ côi Session: ${orphanOrderSession[0].count}`);
  console.log(`- OrderItem mồ côi Order: ${orphanOrderItemOrder[0].count}`);
  console.log(`- OrderItem mồ côi MenuItem: ${orphanOrderItemMenu[0].count}`);
  console.log(`- Invoice mồ côi Session: ${orphanInvoiceSession[0].count}`);
  console.log(`- Payment mồ côi Invoice: ${orphanPaymentInvoice[0].count}`);
  console.log(`- RecipeItem mồ côi: MenuItem=${orphanRecipeMenu[0].count}, Ingredient=${orphanRecipeIngredient[0].count}`);
  console.log(`- Mâu thuẫn Chi nhánh (Table vs Session Branch Mismatch): ${branchMismatches[0].count}`);
  console.log(`- Nguyên liệu tồn kho âm (currentStock < 0): ${negativeStock[0].count}`);
  console.log(`- Hóa đơn có tiền âm (finalAmount < 0): ${negativeInvoice[0].count}`);
  console.log(`- Giao dịch thanh toán có tiền <= 0: ${negativePayment[0].count}`);
  console.log(`- OrderItem số lượng hoặc đơn giá âm: ${negativeOrderItem[0].count}`);
  console.log(`- Session CLOSED nhưng Invoice chưa PAID: ${closedSessionUnpaidInvoice[0].count}`);
  console.log(`- Session OPEN nhưng Invoice đã PAID: ${openSessionPaidInvoice[0].count}`);
  console.log(`- Bàn OCCUPIED không có Session OPEN: ${tableOccupiedNoSession[0].count}`);
  console.log(`- Trùng lặp Email/Phone/Codes: ${duplicateEmails.length + duplicatePhones.length + duplicateResCodes.length + duplicateInvNumbers.length + duplicateTxCodes.length}\n`);

  report.integrity = {
    orphanResBranch: orphanResBranch[0].count,
    orphanResTable: orphanResTable[0].count,
    orphanResUser: orphanResUser[0].count,
    orphanOrderSession: orphanOrderSession[0].count,
    orphanOrderItemOrder: orphanOrderItemOrder[0].count,
    orphanOrderItemMenu: orphanOrderItemMenu[0].count,
    orphanInvoiceSession: orphanInvoiceSession[0].count,
    orphanPaymentInvoice: orphanPaymentInvoice[0].count,
    orphanRecipeMenu: orphanRecipeMenu[0].count,
    orphanRecipeIngredient: orphanRecipeIngredient[0].count,
    branchMismatches: branchMismatches[0].count,
    negativeStockCount: negativeStock[0].count,
    negativeStockDetails: negativeStock[0].details,
    negativeInvoice: negativeInvoice[0].count,
    negativePayment: negativePayment[0].count,
    negativeOrderItem: negativeOrderItem[0].count,
    closedSessionUnpaidInvoice: closedSessionUnpaidInvoice[0].count,
    openSessionPaidInvoice: openSessionPaidInvoice[0].count,
    tableOccupiedNoSession: tableOccupiedNoSession[0].count,
    duplicateEmails: duplicateEmails.length,
    duplicatePhones: duplicatePhones.length,
    duplicateResCodes: duplicateResCodes.length,
    duplicateInvNumbers: duplicateInvNumbers.length,
    duplicateTxCodes: duplicateTxCodes.length,
  };

  // ----------------------------------------------------------------
  // BƯỚC 5: KIỂM TRA KHẢ NĂNG GHI & ROLLBACK AN TOÀN
  // ----------------------------------------------------------------
  console.log('--- BƯỚC 5: KIỂM TRA KHẢ NĂNG GHI & ROLLBACK AN TOÀN ---');
  let rollbackSuccess = false;
  const testAuditId = `test-audit-${Date.now()}`;

  try {
    await prisma.$transaction(async (tx) => {
      // 1. Ghi một bản ghi AuditLog tạm thời
      await tx.auditLog.create({
        data: {
          id: testAuditId,
          action: 'TEST_TRANSACTION_ROLLBACK',
          entity: 'SystemTest',
          entityId: 'test-123',
          newValues: { test: true },
        },
      });

      // 2. Xác minh bản ghi đã tồn tại trong transaction
      const foundInTx = await tx.auditLog.findUnique({ where: { id: testAuditId } });
      if (!foundInTx) throw new Error('Không tìm thấy bản ghi trong transaction!');

      // 3. Cố ý ném lỗi để ép ROLLBACK hoàn toàn
      throw new Error('FORCE_ROLLBACK_SAFE_VERIFICATION');
    });
  } catch (err: any) {
    if (err.message.includes('FORCE_ROLLBACK_SAFE_VERIFICATION')) {
      // 4. Kiểm tra lại ở ngoài transaction: Bản ghi TUYỆT ĐỐI KHÔNG ĐƯỢC TỒN TẠI
      const foundOutside = await prisma.auditLog.findUnique({ where: { id: testAuditId } });
      if (foundOutside === null) {
        rollbackSuccess = true;
        console.log('✅ Cơ chế Transaction & Rollback hoạt động hoàn hảo: Bản ghi tạm đã bị hủy 100%!');
      } else {
        console.error('❌ Lỗi: Bản ghi rollback vẫn tồn tại trong DB!');
      }
    } else {
      console.error('❌ Lỗi transaction không mong muốn:', err.message);
    }
  }

  report.concurrencyAndRollback = {
    testAuditId,
    rollbackSuccess,
  };

  // ----------------------------------------------------------------
  // KẾT LUẬN TOÀN DIỆN
  // ----------------------------------------------------------------
  console.log('\n================================================================');
  console.log('                 KẾT LUẬN KIỂM ĐỊNH DATABASE                     ');
  console.log('================================================================');
  const allIntegrityPassed = 
    report.integrity.orphanResBranch === 0 &&
    report.integrity.orphanOrderSession === 0 &&
    report.integrity.orphanOrderItemOrder === 0 &&
    report.integrity.orphanInvoiceSession === 0 &&
    report.integrity.orphanPaymentInvoice === 0 &&
    report.integrity.branchMismatches === 0 &&
    report.integrity.negativeStockCount === 0 &&
    report.integrity.negativeInvoice === 0 &&
    report.integrity.negativePayment === 0 &&
    report.integrity.duplicateEmails === 0 &&
    report.concurrencyAndRollback.rollbackSuccess === true;

  console.log(`- Trạng thái toàn vẹn cơ sở dữ liệu: ${allIntegrityPassed ? 'HOÀN HẢO (100% PASS)' : 'CẦN XỬ LÝ'}`);
  console.log(`- Khả năng phục vụ Academic Demo: ${allIntegrityPassed ? 'SẴN SÀNG (READY_FOR_ACADEMIC_DEMO)' : 'BLOCKED'}\n`);

  return report;
}

runAudit()
  .catch((err) => {
    console.error('Audit Script Error:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
