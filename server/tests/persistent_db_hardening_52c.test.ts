import { describe, it, expect, vi, afterEach } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { prisma, isPersistentDatabaseRequired } from '../src/lib/prisma.js';
import { inMemoryDB } from '../src/lib/mockData.js';
import { generateToken } from '../src/lib/jwt.js';
import { shiftsService, isShiftTimeConflicting } from '../src/modules/shifts/shifts.service.js';
import { branchesService } from '../src/modules/branches/branches.service.js';
import { tablesService } from '../src/modules/tables/tables.service.js';
import { sessionService } from '../src/modules/sessions/session.service.js';
import { usersService } from '../src/modules/users/users.service.js';
import { promotionsService } from '../src/modules/promotions/promotions.service.js';
import { reportsService } from '../src/modules/reports/reports.service.js';
import { tableCapacityEngine } from '../src/modules/reservations/tableCapacityEngine.js';
import { inventoryService } from '../src/modules/inventory/inventory.service.js';
import { invoiceService } from '../src/modules/invoices/invoice.service.js';
import { menuService } from '../src/modules/menu/menu.service.js';
import { orderService } from '../src/modules/orders/order.service.js';
import { reservationService } from '../src/modules/reservations/reservation.service.js';
import { recordAuditLog } from '../src/lib/audit.js';

describe('CHECKPOINT 5.2C — Persistent Database Hardening & Zero RAM Fallback Verification', () => {
  const originalRequirePersistent = process.env.REQUIRE_PERSISTENT_DB;

  const adminToken = generateToken({
    userId: '9835de7f-2dbf-492b-8805-412579d1fc92',
    email: 'admin@huongviet.com',
    role: 'SUPER_ADMIN',
    fullName: 'Võ Minh Quân (Admin)',
    branchId: null,
  });

  afterEach(() => {
    vi.restoreAllMocks();
    if (originalRequirePersistent === undefined) {
      delete process.env.REQUIRE_PERSISTENT_DB;
    } else {
      process.env.REQUIRE_PERSISTENT_DB = originalRequirePersistent;
    }
  });

  /**
   * Helper an toàn để spy trên Prisma Proxy delegate mà không làm mất prototype getter sau khi restore
   */
  function spyPrismaMethod<T extends object, K extends keyof T>(target: T, method: K) {
    const hadOwn = Object.prototype.hasOwnProperty.call(target, method);
    const original = target[method];
    const spy = vi.spyOn(target as any, method as any);
    const origRestore = spy.mockRestore.bind(spy);
    spy.mockRestore = () => {
      origRestore();
      if (!hadOwn) {
        delete (target as any)[method];
      } else {
        target[method] = original;
      }
      return spy;
    };
    return spy;
  }

  it('1. PostgreSQL physical DB verification & data returned when REQUIRE_PERSISTENT_DB=true', async () => {
    process.env.REQUIRE_PERSISTENT_DB = 'true';
    expect(isPersistentDatabaseRequired()).toBe(true);

    const dbRows: any[] = await prisma.$queryRawUnsafe('SELECT current_database() as db');
    expect(dbRows[0]?.db).toBe('restaurant_test_db');

    const branches = await branchesService.getAllBranches();
    expect(branches.length).toBeGreaterThanOrEqual(2);
    expect(branches.some((b: any) => b.code === 'HV-Q1')).toBe(true);

    const tables = await tablesService.getTables('branch-001', true);
    expect(tables.length).toBeGreaterThan(0);

    const vouchers = await promotionsService.getActiveVouchers();
    expect(Array.isArray(vouchers)).toBe(true);

    const ingredients = await inventoryService.getIngredients('branch-001');
    expect(ingredients.length).toBeGreaterThan(0);
  });

  it('2. PostgreSQL returns 0 rows -> MUST return empty array [] and NEVER read inMemoryDB in persistent mode', async () => {
    process.env.REQUIRE_PERSISTENT_DB = 'true';

    // Inject canary data into inMemoryDB.shifts to prove it is NEVER returned
    const prevShifts = (inMemoryDB as any).shifts;
    (inMemoryDB as any).shifts = [
      {
        id: 'canary-ram-shift',
        employeeProfileId: 'emp-01',
        shiftName: 'CANARY_RAM_SHIFT',
        date: '2026-12-01',
        startTime: '08:00',
        endTime: '12:00',
        status: 'SCHEDULED',
      },
    ];

    try {
      spyPrismaMethod(prisma.shift, 'findMany').mockResolvedValueOnce([] as any);
      const shifts = await shiftsService.getShifts({ branchId: 'branch-001' });
      expect(shifts).toEqual([]);

      spyPrismaMethod(prisma.branch, 'findMany').mockResolvedValueOnce([] as any);
      expect(await branchesService.getAllBranches()).toEqual([]);

      spyPrismaMethod(prisma.voucher, 'findMany').mockResolvedValueOnce([] as any);
      expect(await promotionsService.getActiveVouchers()).toEqual([]);

      spyPrismaMethod(prisma.restaurantTable, 'findMany').mockResolvedValueOnce([] as any);
      expect(await tablesService.getPublicTableStatus('branch-001')).toEqual([]);

      spyPrismaMethod(prisma.ingredient, 'findMany').mockResolvedValueOnce([] as any);
      expect(await inventoryService.getIngredients('branch-001')).toEqual([]);

      spyPrismaMethod(prisma.inventoryMovement, 'findMany').mockResolvedValueOnce([] as any);
      expect(await inventoryService.getMovements('non-existent')).toEqual([]);

      spyPrismaMethod(prisma.invoice, 'findMany').mockResolvedValueOnce([] as any);
      expect(await invoiceService.getInvoices('branch-001')).toEqual([]);

      spyPrismaMethod(prisma.menuCategory, 'findMany').mockResolvedValueOnce([] as any);
      expect(await menuService.getCategories()).toEqual([]);

      spyPrismaMethod(prisma.recipeItem, 'findMany').mockResolvedValueOnce([] as any);
      expect(await menuService.getRecipeItems('non-existent')).toEqual([]);

      spyPrismaMethod(prisma.order, 'findMany').mockResolvedValueOnce([] as any);
      expect(await orderService.getSessionOrders('non-existent')).toEqual([]);

      spyPrismaMethod(prisma.reservation, 'findMany').mockResolvedValueOnce([] as any);
      expect(await reservationService.getReservations('branch-001')).toEqual([]);
    } finally {
      (inMemoryDB as any).shifts = prevShifts;
    }
  });

  it('3. shiftsService.getShifts returns [] even in non-persistent mode when PostgreSQL is online with 0 rows', async () => {
    delete process.env.REQUIRE_PERSISTENT_DB;
    const prevShifts = (inMemoryDB as any).shifts;
    (inMemoryDB as any).shifts = [
      { id: 'ram-only-shift', employeeProfileId: 'emp-01', shiftName: 'RAM_SHIFT', date: '2026-12-01', startTime: '08:00', endTime: '12:00', status: 'SCHEDULED' },
    ];
    try {
      spyPrismaMethod(prisma.shift, 'findMany').mockResolvedValueOnce([] as any);
      const shifts = await shiftsService.getShifts({ branchId: 'branch-001' });
      expect(shifts).toEqual([]);
    } finally {
      (inMemoryDB as any).shifts = prevShifts;
    }
  });

  it('4. Prisma query throws exception / DB connection lost -> MUST throw in persistent mode across all hardened services', async () => {
    process.env.REQUIRE_PERSISTENT_DB = 'true';
    const dbDownErr = new Error("Can't reach database server at localhost:5432");

    spyPrismaMethod(prisma.branch, 'findMany').mockRejectedValueOnce(dbDownErr);
    await expect(branchesService.getAllBranches()).rejects.toThrow(/Can't reach database/);

    spyPrismaMethod(prisma.voucher, 'findMany').mockRejectedValueOnce(dbDownErr);
    await expect(promotionsService.getActiveVouchers()).rejects.toThrow(/Can't reach database/);

    spyPrismaMethod(prisma.restaurantTable, 'findMany').mockRejectedValueOnce(dbDownErr);
    await expect(tablesService.getTables('branch-001', true)).rejects.toThrow(/Can't reach database/);

    spyPrismaMethod(prisma.shift, 'findMany').mockRejectedValueOnce(dbDownErr);
    await expect(shiftsService.getShifts({})).rejects.toThrow(/Can't reach database/);

    spyPrismaMethod(prisma.user, 'findMany').mockRejectedValueOnce(dbDownErr);
    await expect(usersService.getUsers({}, 'SUPER_ADMIN')).rejects.toThrow(/Can't reach database/);

    spyPrismaMethod(prisma.invoice, 'findMany').mockRejectedValueOnce(dbDownErr);
    await expect(reportsService.getDashboardSummary('branch-001')).rejects.toThrow(/Can't reach database/);

    spyPrismaMethod(prisma.restaurantTable, 'findMany').mockRejectedValueOnce(dbDownErr);
    await expect(
      tableCapacityEngine.checkCapacity({
        branchId: 'branch-001',
        guestCount: 4,
        reservationTime: new Date(Date.now() + 86400000).toISOString(),
      })
    ).rejects.toThrow(/Can't reach database/);

    spyPrismaMethod(prisma.serviceSession, 'findFirst').mockRejectedValueOnce(dbDownErr);
    await expect(sessionService.getMyActiveSession('user-id')).rejects.toThrow(/Can't reach database/);

    spyPrismaMethod(prisma.ingredient, 'findMany').mockRejectedValueOnce(dbDownErr);
    await expect(inventoryService.getIngredients('branch-001')).rejects.toThrow(/Can't reach database/);

    spyPrismaMethod(prisma.invoice, 'findMany').mockRejectedValueOnce(dbDownErr);
    await expect(invoiceService.getInvoices('branch-001')).rejects.toThrow(/Can't reach database/);

    spyPrismaMethod(prisma.menuCategory, 'findMany').mockRejectedValueOnce(dbDownErr);
    await expect(menuService.getCategories()).rejects.toThrow(/Can't reach database/);

    spyPrismaMethod(prisma.orderItem, 'findMany').mockRejectedValueOnce(dbDownErr);
    await expect(orderService.getKitchenActiveItems('branch-001')).rejects.toThrow(/Can't reach database/);

    spyPrismaMethod(prisma.reservation, 'findUnique').mockRejectedValueOnce(dbDownErr);
    await expect(reservationService.getReservationByCode('HV-TEST')).rejects.toThrow(/Can't reach database/);
  });

  it('5. Audit route & recordAuditLog do NOT fall back to inMemoryDB when REQUIRE_PERSISTENT_DB=true', async () => {
    process.env.REQUIRE_PERSISTENT_DB = 'true';
    const beforeMemLen = ((inMemoryDB as any).auditLogs || []).length;

    spyPrismaMethod(prisma.auditLog, 'create').mockRejectedValueOnce(new Error('DB write error'));
    const res = await recordAuditLog({
      action: 'TEST_NON_CRITICAL',
      entity: 'Test',
      critical: false,
    });
    expect(res).toBeNull();
    expect(((inMemoryDB as any).auditLogs || []).length).toBe(beforeMemLen);

    spyPrismaMethod(prisma.auditLog, 'findMany').mockRejectedValueOnce(new Error('DB read error'));
    const apiRes = await request(app)
      .get('/api/v1/audit-logs')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(apiRes.status).toBe(500);
  });

  it('6. Single-entity lookup/mutation throws 404 NotFoundError (not RAM fallback) when not found in PostgreSQL', async () => {
    process.env.REQUIRE_PERSISTENT_DB = 'true';

    // Even if code exists in inMemoryDB, persistent mode must throw 404 when absent in PostgreSQL
    await expect(reservationService.getReservationByCode('NON-EXISTENT-RES-CODE')).rejects.toThrow(/Không tìm thấy/);
    await expect(sessionService.callStaff('NON-EXISTENT-TABLE-999')).rejects.toThrow(/không tồn tại/);
  });

  it('7. Independent pure unit logic works without DB dependency', () => {
    delete process.env.REQUIRE_PERSISTENT_DB;
    expect(isPersistentDatabaseRequired()).toBe(false);
    expect(isShiftTimeConflicting('08:00', '14:00', '13:00', '18:00')).toBe(true);
    expect(isShiftTimeConflicting('08:00', '12:00', '13:00', '17:00')).toBe(false);
  });
});
