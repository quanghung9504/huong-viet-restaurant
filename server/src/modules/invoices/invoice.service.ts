import crypto from 'crypto';
import { Prisma } from '@prisma/client';
import { prisma, isPersistentDatabaseRequired } from '../../lib/prisma.js';
import { inMemoryDB } from '../../lib/mockData.js';
import { BadRequestError, NotFoundError, ForbiddenError, ConflictError, UnauthorizedError } from '../../lib/errors.js';
import { assertStaffBranchAccess } from '../../lib/branchScope.js';
import { realtimeEvents } from '../../realtime/socket.js';
import { recordAuditLog } from '../../lib/audit.js';
import { logger } from '../../lib/logger.js';
import {
  getPaymentGateway,
  getVNPayPublicGatewayStatus,
  validateVNPayEnvironment,
  VNPAY_SANDBOX_NOTICE,
  parseStrictExactVndAmount,
  normalizeExactDecimalString,
  formatVNPayDateGMT7,
} from './paymentGateway.js';
import { notificationService } from '../notifications/notification.service.js';
import { awardLoyaltyPointsInTx, clawbackLoyaltyPointsOnRefundInTx } from './loyaltyHelper.js';

const reconcileLastCallByTxn = new Map<string, number>();

export class InvoiceService {
  getVNPayGatewayStatus() {
    return getVNPayPublicGatewayStatus();
  }

  private getGatewayModeMetadata(gatewayName: string): { gatewayMode: 'sandbox' | 'production'; isSandbox: boolean } {
    const normalized = (gatewayName || '').trim().toUpperCase();
    if (normalized === 'MOCK' || normalized === 'MOCK_SANDBOX' || normalized === 'SANDBOX') {
      return { gatewayMode: 'sandbox', isSandbox: true };
    }
    if (normalized === 'VNPAY') {
      const check = validateVNPayEnvironment({
        requirePaymentUrl: false,
        requireReturnUrl: false,
        requireApiUrl: false,
      });
      if (!check.valid) {
        throw new BadRequestError(check.reason);
      }
      return { gatewayMode: check.config.mode, isSandbox: check.config.isSandbox };
    }
    return { gatewayMode: 'production', isSandbox: false };
  }

  private mergeGatewayResponse(
    existingGw: unknown,
    incomingRaw: unknown,
    modeMeta: { gatewayMode: 'sandbox' | 'production'; isSandbox: boolean }
  ): Record<string, any> {
    const base =
      existingGw && typeof existingGw === 'object' && !Array.isArray(existingGw)
        ? { ...(existingGw as Record<string, any>) }
        : {};
    const incoming =
      incomingRaw && typeof incomingRaw === 'object' && !Array.isArray(incomingRaw)
        ? (incomingRaw as Record<string, any>)
        : incomingRaw !== undefined && incomingRaw !== null
          ? { raw: incomingRaw }
          : {};
    return {
      ...base,
      ...incoming,
      gatewayMode: modeMeta.gatewayMode,
      isSandbox: modeMeta.isSandbox,
    };
  }

  private async getBranchRates(
    client: Pick<typeof prisma, 'branch'>,
    branchId?: string | null
  ): Promise<{ taxRate: Prisma.Decimal; serviceFeeRate: Prisma.Decimal }> {
    const defaultTax = new Prisma.Decimal('0.08');
    const defaultFee = new Prisma.Decimal('0.05');
    if (!branchId) return { taxRate: defaultTax, serviceFeeRate: defaultFee };
    try {
      const br = await client.branch.findUnique({
        where: { id: branchId },
        include: { restaurant: { select: { taxRate: true, serviceFeeRate: true } } },
      });
      if (br?.restaurant) {
        return {
          taxRate: new Prisma.Decimal(br.restaurant.taxRate.toString()),
          serviceFeeRate: new Prisma.Decimal(br.restaurant.serviceFeeRate.toString()),
        };
      }
    } catch {
      // Fallback to default statutory rates if restaurant lookup fails
    }
    return { taxRate: defaultTax, serviceFeeRate: defaultFee };
  }

  async calculateBill(sessionId: string, voucherCode?: string, user?: any, sessionToken?: string) {
    let subtotal = 0;
    let depositDeducted = 0;
    let tableCode = 'B01';
    let branchId = 'branch-001';
    let sessionFound = false;
    let dbError: any = null;

    try {
      const session = await prisma.serviceSession.findUnique({
        where: { id: sessionId },
        include: {
          table: true,
          reservation: true,
          orders: {
            include: {
              orderItems: {
                where: { status: { not: 'CANCELLED' } },
              },
            },
          },
        },
      });

      if (session) {
        sessionFound = true;
        // DEF-SEC-03 & DEF-SEC-04: Xác minh sessionToken / quyền sở hữu CUSTOMER / phạm vi chi nhánh Staff
        if (user || sessionToken) {
          if (!user) {
            if (!sessionToken || session.sessionToken !== sessionToken) {
              throw new UnauthorizedError('Session token không hợp lệ hoặc không khớp phiên phục vụ');
            }
            if (session.status === 'CLOSED') {
              throw new ForbiddenError('Phiên phục vụ đã kết thúc, mã QR không còn hiệu lực xem tạm tính.');
            }
          } else if (user.role === 'CUSTOMER') {
            const isOwner =
              session.openedById === user.userId ||
              (session.reservation && session.reservation.userId === user.userId) ||
              (!!sessionToken && session.sessionToken === sessionToken);
            if (!isOwner) {
              throw new ForbiddenError(
                'Bạn không có quyền tính toán hoặc xem hóa đơn của bàn/phiên phục vụ khác'
              );
            }
          } else {
            assertStaffBranchAccess(
              user,
              session.branchId,
              'Bạn không có quyền tính toán hoặc xem hóa đơn của chi nhánh khác'
            );
          }
        }

        tableCode = session.table.code;
        branchId = session.branchId;
        if (session.reservation && session.reservation.depositPaid) {
          depositDeducted = Number(session.reservation.depositAmount);
        }

        for (const ord of session.orders) {
          for (const itm of ord.orderItems) {
            subtotal += Number(itm.itemPrice) * itm.quantity;
          }
        }
      } else if (!user && sessionToken) {
        throw new UnauthorizedError('Session token không hợp lệ hoặc phiên không tồn tại');
      }
    } catch (err: any) {
      if (err instanceof ForbiddenError || err instanceof UnauthorizedError) throw err;
      dbError = err;
      logger.warn('Prisma calculate bill error: ' + err);
      if (isPersistentDatabaseRequired()) {
        throw err;
      }
    }

    // In-memory fallback if not found in Prisma
    if (!sessionFound) {
      const memSession = inMemoryDB.sessions.find((s) => s.id === sessionId);
      if (memSession) {
        sessionFound = true;
        if (user?.role === 'CUSTOMER') {
          const isOwner =
            memSession.openedById === user.userId ||
            (memSession as any).customerId === user.userId;
          if (!isOwner) {
            throw new ForbiddenError(
              'Bạn không có quyền tính toán hoặc xem hóa đơn của bàn/phiên phục vụ khác'
            );
          }
        }

        const tbl = inMemoryDB.tables.find((t) => t.id === memSession.tableId);
        if (tbl) tableCode = tbl.code;

        const res = inMemoryDB.reservations.find((r) => r.id === memSession.reservationId);
        if (res && res.depositPaid) {
          depositDeducted = res.depositAmount;
        }

        const ords = inMemoryDB.orders.filter((o) => o.sessionId === sessionId);
        for (const ord of ords) {
          for (const itm of ord.items || []) {
            if (itm.status !== 'CANCELLED') {
              subtotal += itm.itemPrice * itm.quantity;
            }
          }
        }
      }
    }

    if (!sessionFound) {
      if (dbError) {
        throw dbError;
      }
      throw new NotFoundError('Không tìm thấy phiên phục vụ tại bàn');
    }

    // Taxes & Fees: Read from Restaurant config via Decimal (default VAT 8%, Service Fee 5%)
    const rates = await this.getBranchRates(prisma, branchId);
    const subtotalDec = new Prisma.Decimal(subtotal);
    const taxAmount = Math.round(Number(subtotalDec.mul(rates.taxRate).toString()));
    const serviceFeeAmount = Math.round(Number(subtotalDec.mul(rates.serviceFeeRate).toString()));

    // Voucher discount (preview — kiểm tra cả maxUsage)
    let discountAmount = 0;
    let voucherDetail: {
      code: string;
      type: 'PERCENT' | 'FIXED_AMOUNT';
      discountPercent: number | null;
      discountAmount: number | null;
    } | null = null;
    if (voucherCode) {
      const codeUpper = voucherCode.trim().toUpperCase();
      try {
        const dbVoucher = await prisma.voucher.findFirst({
          where: {
            code: codeUpper,
            isActive: true,
            startDate: { lte: new Date() },
            endDate: { gte: new Date() },
          },
        });
        if (
          dbVoucher &&
          dbVoucher.usedCount < dbVoucher.maxUsage &&
          subtotal >= Number(dbVoucher.minOrderValue)
        ) {
          if (dbVoucher.discountPercent) {
            discountAmount = Math.min(
              Math.round((subtotal * dbVoucher.discountPercent) / 100),
              dbVoucher.maxDiscount ? Number(dbVoucher.maxDiscount) : Infinity
            );
            voucherDetail = {
              code: dbVoucher.code,
              type: 'PERCENT',
              discountPercent: dbVoucher.discountPercent,
              discountAmount,
            };
          } else if (dbVoucher.discountAmount) {
            discountAmount = Number(dbVoucher.discountAmount);
            voucherDetail = {
              code: dbVoucher.code,
              type: 'FIXED_AMOUNT',
              discountPercent: null,
              discountAmount,
            };
          }
        }
      } catch (err: any) {
        if (isPersistentDatabaseRequired()) {
          throw err;
        }
        // Fallback to in-memory vouchers
        const voucher = inMemoryDB.vouchers.find((v) => v.code === codeUpper && v.isActive);
        if (voucher && subtotal >= voucher.minOrderValue) {
          if (voucher.discountPercent) {
            discountAmount = Math.min(
              Math.round((subtotal * voucher.discountPercent) / 100),
              voucher.maxDiscount || Infinity
            );
            voucherDetail = {
              code: voucher.code,
              type: 'PERCENT',
              discountPercent: voucher.discountPercent,
              discountAmount,
            };
          } else if (voucher.discountAmount) {
            discountAmount = voucher.discountAmount;
            voucherDetail = {
              code: voucher.code,
              type: 'FIXED_AMOUNT',
              discountPercent: null,
              discountAmount,
            };
          }
        }
      }
    }

    const finalAmount = Math.max(
      0,
      subtotal + taxAmount + serviceFeeAmount - discountAmount - depositDeducted
    );

    return {
      sessionId,
      tableCode,
      subtotal,
      taxRate: Number(rates.taxRate.toString()),
      taxBase: subtotal,
      taxAmount,
      serviceFeeRate: Number(rates.serviceFeeRate.toString()),
      serviceFeeBase: subtotal,
      serviceFeeAmount,
      discountAmount,
      voucherDetail,
      depositDeducted,
      finalAmount,
      formulaNote:
        'Thanh toán = Tiền món + VAT (Tiền món × Thuế suất) + Phí phục vụ (Tiền món × Phí DV) - Giảm giá - Tiền cọc',
    };
  }

  async processPayment(
    data: {
      sessionId: string;
      paymentMethod: 'CASH' | 'BANK_TRANSFER' | 'VNPAY' | 'MOMO' | 'CREDIT_CARD';
      cashierId?: string;
      voucherCode?: string;
      idempotencyKey?: string;
    },
    authUser?: { role: string; branchId?: string | null; email?: string }
  ) {
    // 1. Idempotency Check: if idempotencyKey is supplied and already processed, return existing invoice
    if (data.idempotencyKey) {
      try {
        const existingPayment = await prisma.payment.findFirst({
          where: { idempotencyKey: data.idempotencyKey },
          include: { invoice: true },
        });
        if (existingPayment?.invoice) {
          if (existingPayment.invoice.sessionId !== data.sessionId) {
            throw new BadRequestError(
              'Idempotency key không hợp lệ hoặc đã được sử dụng cho một phiên thanh toán khác'
            );
          }
          if (data.paymentMethod && existingPayment.paymentMethod !== data.paymentMethod) {
            throw new BadRequestError(
              'Idempotency key đã được sử dụng với payload khác (sai lệch phương thức thanh toán)'
            );
          }
          if (data.cashierId && existingPayment.invoice.cashierId && existingPayment.invoice.cashierId !== data.cashierId) {
            throw new BadRequestError(
              'Idempotency key không hợp lệ: Người khởi tạo giao dịch không khớp'
            );
          }
          logger.info(`Idempotent payment re-hit with key: ${data.idempotencyKey}`);
          return existingPayment.invoice;
        }
      } catch (err: any) {
        if (err instanceof BadRequestError) throw err;
        if (isPersistentDatabaseRequired()) throw err;
        logger.warn('Prisma check idempotency fallback: ' + err.message);
      }

      const existingMemPayment = (inMemoryDB as any).payments?.find(
        (p: any) => p.idempotencyKey === data.idempotencyKey
      );
      if (existingMemPayment) {
        const existingInv = inMemoryDB.invoices.find((inv) => inv.id === existingMemPayment.invoiceId);
        if (existingInv) {
          if (existingInv.sessionId !== data.sessionId) {
            throw new BadRequestError(
              'Idempotency key không hợp lệ hoặc đã được sử dụng cho một phiên thanh toán khác'
            );
          }
          if (data.paymentMethod && existingMemPayment.paymentMethod !== data.paymentMethod) {
            throw new BadRequestError(
              'Idempotency key đã được sử dụng với payload khác (sai lệch phương thức thanh toán)'
            );
          }
          if (data.cashierId && (existingInv as any).cashierId && (existingInv as any).cashierId !== data.cashierId) {
            throw new BadRequestError(
              'Idempotency key không hợp lệ: Người khởi tạo giao dịch không khớp'
            );
          }
          logger.info(`In-memory idempotent payment re-hit with key: ${data.idempotencyKey}`);
          return existingInv;
        }
      }
    }

    // 2. Session Integrity: Prevent double billing on already CLOSED sessions & enforce branch isolation (DEF-SEC-04)
    try {
      const dbSession = await prisma.serviceSession.findUnique({
        where: { id: data.sessionId },
      });
      if (dbSession) {
        if (authUser) {
          assertStaffBranchAccess(
            authUser,
            dbSession.branchId,
            'Bạn không có quyền thanh toán cho phiên phục vụ thuộc chi nhánh khác'
          );
        }
        if (dbSession.status === 'CLOSED') {
          throw new BadRequestError('Phiên phục vụ tại bàn này đã được thanh toán và đóng');
        }
      }
    } catch (err: any) {
      if (err instanceof BadRequestError || err instanceof ForbiddenError) throw err;
      if (isPersistentDatabaseRequired()) throw err;
    }

    const memSessionCheck = inMemoryDB.sessions.find((s) => s.id === data.sessionId);
    if (memSessionCheck && memSessionCheck.status === 'CLOSED') {
      throw new BadRequestError('Phiên phục vụ tại bàn này đã được thanh toán và đóng');
    }

    const invoiceNumber = `INV-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;
    const transactionCode = `TXN-${Math.floor(10000000 + Math.random() * 90000000)}`;

    try {
      let validCashierId: string | null = null;
      if (data.cashierId) {
        const u = await prisma.user.findUnique({
          where: { id: data.cashierId },
          select: { id: true },
        });
        if (u) validCashierId = u.id;
      }

      // Execute invoice creation, atomic voucher redemption, payment recording, session close, and table reset atomically
      const { invoice, session, tableCode } = await prisma.$transaction(async (tx) => {
        // Khóa độc quyền bản ghi ServiceSession (FOR UPDATE) để ngăn chặn 2 request thanh toán hoặc gọi món đồng thời
        let lockedSession: any = null;
        try {
          const rows: any[] = await tx.$queryRaw`
            SELECT id, status, "tableId", "branchId", "openedById", "reservationId"
            FROM "ServiceSession"
            WHERE id = ${data.sessionId}
            FOR UPDATE
          `;
          if (rows && rows.length > 0) {
            lockedSession = rows[0];
          }
        } catch (lockErr: any) {
          if (isPersistentDatabaseRequired()) throw lockErr;
          lockedSession = await tx.serviceSession.findUnique({
            where: { id: data.sessionId },
          });
        }

        if (!lockedSession) {
          if (isPersistentDatabaseRequired()) {
            throw new NotFoundError('Không tìm thấy phiên phục vụ tại bàn');
          }
          throw new Error('Record to lock not found in database');
        }

        if (lockedSession.status === 'CLOSED') {
          if (data.idempotencyKey) {
            const existingPay = await tx.payment.findFirst({
              where: { idempotencyKey: data.idempotencyKey },
              include: { invoice: true },
            });
            if (existingPay?.invoice && existingPay.invoice.sessionId === data.sessionId) {
              const tblRow = await tx.restaurantTable.findUnique({
                where: { id: lockedSession.tableId },
                select: { code: true },
              });
              return { invoice: existingPay.invoice, session: lockedSession, tableCode: tblRow?.code || 'B01' };
            }
          }
          throw new BadRequestError('Phiên phục vụ tại bàn này đã được thanh toán và đóng');
        }

        // DEF-POS-01: Đọc tươi toàn bộ orders/orderItems BÊN TRONG khóa ServiceSession (FOR UPDATE)
        const [tblRow, resRow, sessionOrders] = await Promise.all([
          tx.restaurantTable.findUnique({
            where: { id: lockedSession.tableId },
            select: { code: true },
          }),
          lockedSession.reservationId
            ? tx.reservation.findUnique({
                where: { id: lockedSession.reservationId },
                select: { depositPaid: true, depositAmount: true },
              })
            : Promise.resolve(null),
          tx.order.findMany({
            where: { sessionId: data.sessionId },
            include: { orderItems: true },
          }),
        ]);

        // DEF-POS-01 (Section 6.2): Không tự ý hủy món PENDING cũng không tự ý thu tiền món chưa chế biến!
        const pendingItems = sessionOrders.flatMap((o) =>
          o.orderItems.filter((it) => it.status === 'PENDING')
        );
        if (pendingItems.length > 0) {
          throw new BadRequestError(
            `Phiên phục vụ vẫn còn ${pendingItems.length} món đang ở trạng thái PENDING (chờ chế biến). Vui lòng xác nhận chế biến hoặc hủy các món PENDING trước khi thanh toán.`
          );
        }

        let subtotal = 0;
        let activeItemCount = 0;
        for (const ord of sessionOrders) {
          for (const itm of ord.orderItems) {
            if (itm.status !== 'CANCELLED') {
              activeItemCount += itm.quantity;
              subtotal += Number(itm.itemPrice) * itm.quantity;
            }
          }
        }
        if (sessionOrders.length === 0 || activeItemCount === 0) {
          throw new BadRequestError('Không thể thanh toán cho đơn hàng trống chưa có món hợp lệ');
        }

        const rates = await this.getBranchRates(tx as any, lockedSession.branchId);
        const subtotalDec = new Prisma.Decimal(subtotal);
        const depositDeducted =
          resRow && resRow.depositPaid ? Number(resRow.depositAmount) : 0;
        const taxAmount = Math.round(Number(subtotalDec.mul(rates.taxRate).toString()));
        const serviceFeeAmount = Math.round(Number(subtotalDec.mul(rates.serviceFeeRate).toString()));

        // DEF-POS-02: Atomic Voucher Claim (UPDATE ... WHERE usedCount < maxUsage) chống race condition
        let discountAmount = 0;
        let claimedVoucherId: string | null = null;
        if (data.voucherCode && data.voucherCode.trim()) {
          const codeUpper = data.voucherCode.trim().toUpperCase();
          const now = new Date();
          const dbVoucher = await tx.voucher.findFirst({
            where: {
              code: codeUpper,
              isActive: true,
              startDate: { lte: now },
              endDate: { gte: now },
            },
          });

          if (!dbVoucher) {
            throw new BadRequestError(`Mã giảm giá "${codeUpper}" không tồn tại hoặc đã hết hạn`);
          }
          if (subtotal < Number(dbVoucher.minOrderValue)) {
            throw new BadRequestError(
              `Giá trị đơn hàng chưa đạt mức tối thiểu (${Number(dbVoucher.minOrderValue).toLocaleString('vi-VN')}đ) để áp dụng mã "${codeUpper}"`
            );
          }

          const claimedCount = await tx.$executeRaw`
            UPDATE "Voucher"
            SET "usedCount" = "usedCount" + 1
            WHERE id = ${dbVoucher.id}
              AND "isActive" = true
              AND "usedCount" < "maxUsage"
          `;

          if (Number(claimedCount) === 0) {
            throw new BadRequestError(
              `Mã giảm giá "${codeUpper}" đã hết lượt sử dụng (vượt quá giới hạn maxUsage)`
            );
          }

          claimedVoucherId = dbVoucher.id;
          if (dbVoucher.discountPercent) {
            discountAmount = Math.min(
              Math.round((subtotal * dbVoucher.discountPercent) / 100),
              dbVoucher.maxDiscount ? Number(dbVoucher.maxDiscount) : Infinity
            );
          } else if (dbVoucher.discountAmount) {
            discountAmount = Number(dbVoucher.discountAmount);
          }
        }

        const finalAmount = Math.max(
          0,
          subtotal + taxAmount + serviceFeeAmount - discountAmount - depositDeducted
        );

        const existingSessionInvoice = await tx.invoice.findUnique({
          where: { sessionId: data.sessionId },
          include: { payments: true },
        });

        if (existingSessionInvoice && existingSessionInvoice.status === 'PAID') {
          throw new BadRequestError('Phiên phục vụ tại bàn này đã có hóa đơn đã thanh toán');
        }

        const directModeMeta =
          data.paymentMethod === 'VNPAY' ? this.getGatewayModeMetadata('VNPAY') : null;

        let inv;
        if (existingSessionInvoice) {
          // Hủy các giao dịch cổng thanh toán PENDING cũ (ví dụ khách bỏ ngang VNPay chuyển sang Tiền mặt/VietQR)
          await tx.payment.updateMany({
            where: {
              invoiceId: existingSessionInvoice.id,
              status: 'PENDING',
            },
            data: {
              status: 'FAILED',
            },
          });

          inv = await tx.invoice.update({
            where: { id: existingSessionInvoice.id },
            data: {
              subtotal,
              taxAmount,
              serviceFeeAmount,
              discountAmount,
              depositDeducted,
              finalAmount,
              status: 'PAID',
              cashierId: validCashierId,
              paymentMethod: data.paymentMethod,
              paidAt: new Date(),
              payments: {
                create: {
                  transactionCode,
                  amount: finalAmount,
                  paymentMethod: data.paymentMethod,
                  status: 'SUCCESS',
                  idempotencyKey: data.idempotencyKey || null,
                  ...(directModeMeta ? { gatewayResponse: directModeMeta } : {}),
                },
              },
            },
            include: {
              cashier: { select: { id: true, fullName: true } },
              session: {
                include: {
                  table: true,
                  orders: { include: { orderItems: true } },
                },
              },
            },
          });
        } else {
          inv = await tx.invoice.create({
            data: {
              sessionId: data.sessionId,
              invoiceNumber,
              subtotal,
              taxAmount,
              serviceFeeAmount,
              discountAmount,
              depositDeducted,
              finalAmount,
              status: 'PAID',
              cashierId: validCashierId,
              paymentMethod: data.paymentMethod,
              paidAt: new Date(),
              payments: {
                create: {
                  transactionCode,
                  amount: finalAmount,
                  paymentMethod: data.paymentMethod,
                  status: 'SUCCESS',
                  idempotencyKey: data.idempotencyKey || null,
                  ...(directModeMeta ? { gatewayResponse: directModeMeta } : {}),
                },
              },
            },
            include: {
              cashier: { select: { id: true, fullName: true } },
              session: {
                include: {
                  table: true,
                  orders: { include: { orderItems: true } },
                },
              },
            },
          });
        }

        if (claimedVoucherId) {
          await tx.voucherUsage.create({
            data: {
              voucherId: claimedVoucherId,
              invoiceId: inv.id,
              userId: validCashierId || lockedSession.openedById || null,
            },
          });
        }

        // Bảo toàn nguyên tắc tách biệt thanh toán và KDS (Section 6.1): KHÔNG tự động sửa Order/OrderItem sang SERVED/CANCELLED

        // Close session
        const ses = await tx.serviceSession.update({
          where: { id: data.sessionId },
          data: {
            status: 'CLOSED',
            closedAt: new Date(),
          },
        });

        // Change table status to CLEANING
        await tx.restaurantTable.update({
          where: { id: ses.tableId },
          data: { status: 'CLEANING' },
        });

        // Hoàn tất đặt bàn gắn với phiên ăn nếu có
        if (lockedSession.reservationId) {
          await tx.reservation.updateMany({
            where: { id: lockedSession.reservationId, status: 'CHECKED_IN' },
            data: { status: 'COMPLETED' },
          });
        }

        // Wave 5: Tự động cộng điểm thành viên nguyên tử & idempotent trong cùng transaction
        const loyaltyResult = await awardLoyaltyPointsInTx(tx, {
          invoiceId: inv.id,
          invoiceNumber: inv.invoiceNumber,
          sessionId: data.sessionId,
          eligibleAmountVnd: Number(inv.finalAmount),
        });

        // Ghi AuditLog nguyên tử cho giao dịch POS thành công
        await tx.auditLog.create({
          data: {
            userId: validCashierId,
            userEmail: authUser?.email || null,
            action: 'POS_PAYMENT_SUCCESS',
            entity: 'Invoice',
            entityId: inv.id,
            newValues: {
              invoiceNumber: inv.invoiceNumber,
              paymentMethod: data.paymentMethod,
              subtotal: Number(inv.subtotal),
              taxRate: Number(rates.taxRate.toString()),
              taxAmount: Number(inv.taxAmount),
              serviceFeeRate: Number(rates.serviceFeeRate.toString()),
              serviceFeeAmount: Number(inv.serviceFeeAmount),
              discountAmount: Number(inv.discountAmount),
              depositDeducted: Number(inv.depositDeducted),
              finalAmount: Number(inv.finalAmount),
              loyaltyAwarded: loyaltyResult?.pointsDelta || 0,
              branchId: lockedSession.branchId,
            },
          },
        });

        return { invoice: inv, session: ses, tableCode: tblRow?.code || 'B01' };
      });

      realtimeEvents.notifyPaymentCompleted({
        invoice,
        branchId: session.branchId,
        tableId: session.tableId,
        tableCode,
        userId: session.openedById,
      });

      void notificationService.dispatch({
        branchId: session.branchId,
        roles: ['CASHIER', 'WAITER', 'MANAGER'],
        recipientUserIds: session.openedById ? [session.openedById] : [],
        excludeUserId: data.cashierId || null,
        type: 'PAYMENT',
        title: `Thanh toán thành công: ${invoice.invoiceNumber}`,
        message: `Bàn ${tableCode} đã thanh toán ${Number(invoice.finalAmount).toLocaleString('vi-VN')} đ (${data.paymentMethod}).`,
        link: `/cashier`,
        dedupKey: `pay-ok:${invoice.id}`,
      });

      return invoice;
    } catch (err: any) {
      if (err?.code === 'P2002' && data.idempotencyKey) {
        const existingPay = await prisma.payment.findFirst({
          where: { idempotencyKey: data.idempotencyKey },
          include: { invoice: true },
        });
        if (existingPay?.invoice) {
          if (existingPay.invoice.sessionId !== data.sessionId) {
            throw new BadRequestError(
              'Idempotency key không hợp lệ hoặc đã được sử dụng cho một phiên thanh toán khác'
            );
          }
          if (data.paymentMethod && existingPay.paymentMethod !== data.paymentMethod) {
            throw new BadRequestError(
              'Idempotency key đã được sử dụng với payload khác (sai lệch phương thức thanh toán)'
            );
          }
          return existingPay.invoice;
        }
      }
      if (err instanceof BadRequestError || err instanceof NotFoundError || err instanceof ForbiddenError || err instanceof ConflictError) throw err;
      if (isPersistentDatabaseRequired()) {
        logger.error('Lỗi thanh toán trên cơ sở dữ liệu bền vững: ' + err.message);
        throw new Error(
          'Chế độ bảo đảm dữ liệu bền vững (Production): Giao dịch thanh toán bị từ chối do cơ sở dữ liệu không khả dụng.'
        );
      }
      logger.warn('Prisma process payment fallback: ' + err.message);
    }

    const bill = await this.calculateBill(data.sessionId, data.voucherCode);

    // In-memory fallback
    const memInvoice = {
      id: `inv-${Date.now()}`,
      sessionId: data.sessionId,
      invoiceNumber,
      subtotal: bill.subtotal,
      taxAmount: bill.taxAmount,
      serviceFeeAmount: bill.serviceFeeAmount,
      discountAmount: bill.discountAmount,
      depositDeducted: bill.depositDeducted,
      finalAmount: bill.finalAmount,
      status: 'PAID',
      cashierId: data.cashierId || null,
      paymentMethod: data.paymentMethod,
      paidAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
    };
    inMemoryDB.invoices.unshift(memInvoice as any);

    if (!(inMemoryDB as any).payments) (inMemoryDB as any).payments = [];
    (inMemoryDB as any).payments.push({
      id: `pay-${Date.now()}`,
      invoiceId: memInvoice.id,
      transactionCode,
      amount: bill.finalAmount,
      paymentMethod: data.paymentMethod,
      status: 'SUCCESS',
      idempotencyKey: data.idempotencyKey || null,
      createdAt: new Date().toISOString(),
    });

    const memSession: any = inMemoryDB.sessions.find((s) => s.id === data.sessionId);
    if (memSession) {
      memSession.status = 'CLOSED';
      memSession.closedAt = new Date().toISOString();
      const tbl = inMemoryDB.tables.find((t) => t.id === memSession.tableId);
      if (tbl) tbl.status = 'CLEANING';

      const memOrders = inMemoryDB.orders.filter((o) => o.sessionId === data.sessionId);
      for (const ord of memOrders) {
        for (const itm of ord.items || []) {
          if (itm.status === 'PENDING') {
            itm.status = 'CANCELLED';
            (itm as any).cancelReason = 'Tự động hủy khi khách thanh toán và đóng phiên';
          } else if (['COOKING', 'READY'].includes(itm.status)) {
            itm.status = 'SERVED';
            itm.servedAt = new Date().toISOString();
          }
        }
        ord.status = 'SERVED';
      }
    }

    realtimeEvents.notifyPaymentCompleted({
      invoice: memInvoice,
      tableId: memSession?.tableId || '',
      tableCode: bill.tableCode,
      userId: memSession?.openedById,
    });

    return memInvoice;
  }

  async getInvoices(branchId?: string) {
    try {
      const list = await prisma.invoice.findMany({
        where: branchId ? { session: { branchId } } : {},
        include: {
          session: { include: { table: true } },
          cashier: { select: { fullName: true } },
          payments: true,
        },
        orderBy: { createdAt: 'desc' },
        take: 50,
      });
      if (isPersistentDatabaseRequired() || list.length > 0) return list;
    } catch (err: any) {
      if (isPersistentDatabaseRequired()) {
        logger.error('Prisma getInvoices failed in persistent DB mode: ' + err.message);
        throw err;
      }
      logger.warn('Prisma get invoices fallback: ' + err.message);
    }

    return inMemoryDB.invoices;
  }

  async refundInvoice(
    id: string,
    reason: string,
    callerUserId?: string,
    callerEmail?: string,
    callerRole?: string,
    callerBranchId?: string | null
  ) {
    let dbRecordLocked = false;
    try {
      const { updated } = await prisma.$transaction(async (tx) => {
        // 1. Khóa bi quan bản ghi Invoice để chống hoàn tiền đồng thời (Pessimistic Lock FOR UPDATE)
        const lockedInvoices: any[] = await tx.$queryRaw`
          SELECT i.id, i.status, i."finalAmount", i."sessionId", s."branchId"
          FROM "Invoice" i
          JOIN "ServiceSession" s ON s.id = i."sessionId"
          WHERE i.id = ${id}
          FOR UPDATE OF i
        `;

        if (!lockedInvoices || lockedInvoices.length === 0) {
          throw new NotFoundError('Không tìm thấy hóa đơn');
        }

        dbRecordLocked = true;
        const existing = lockedInvoices[0];

        if (callerRole) {
          assertStaffBranchAccess(
            { role: callerRole, branchId: callerBranchId },
            existing.branchId,
            'Bạn không có quyền hoàn tiền hóa đơn của chi nhánh khác'
          );
        }

        if (existing.status === 'REFUNDED') {
          throw new BadRequestError('Hóa đơn đã được hoàn tiền trước đó, không thể hoàn tiền lần hai');
        }
        if (existing.status !== 'PAID') {
          throw new BadRequestError('Chỉ có thể hoàn tiền cho hóa đơn đã thanh toán thành công (PAID)');
        }

        const inv = await tx.invoice.update({
          where: { id },
          data: { status: 'REFUNDED' },
        });

        await tx.payment.updateMany({
          where: { invoiceId: id, status: 'SUCCESS' },
          data: { status: 'REFUNDED' },
        });

        // Wave 5: Tự động thu hồi điểm thành viên đã tích từ hóa đơn bị hoàn tiền (chống thu hồi lặp & chạm sàn 0)
        const loyaltyClawback = await clawbackLoyaltyPointsOnRefundInTx(tx, {
          invoiceId: inv.id,
          invoiceNumber: inv.invoiceNumber,
          refundedAmountVnd: Number(existing.finalAmount),
          originalFinalAmountVnd: Number(existing.finalAmount),
          reason,
          refundReference: `POS-REFUND-${inv.id}`,
        });

        // Wave 2C: Ghi AuditLog nguyên tử TRONG CÙNG prisma.$transaction (lỗi AuditLog -> rollback toàn bộ hoàn tiền)
        let validCallerId: string | null = null;
        if (callerUserId) {
          const u = await tx.user.findUnique({ where: { id: callerUserId }, select: { id: true } });
          if (u) validCallerId = u.id;
        }
        await tx.auditLog.create({
          data: {
            userId: validCallerId,
            userEmail: callerEmail || null,
            action: 'REFUND_INVOICE',
            entity: 'Invoice',
            entityId: id,
            oldValues: { status: existing.status, finalAmount: Number(existing.finalAmount) },
            newValues: {
              status: 'REFUNDED',
              reason,
              branchId: existing.branchId,
              loyaltyPointsAdjusted: loyaltyClawback?.pointsDelta || 0,
            },
          },
        });

        return {
          updated: inv,
          existingStatus: existing.status,
          existingAmount: Number(existing.finalAmount),
          branchId: existing.branchId,
        };
      });

      void notificationService.dispatch({
        branchId: (updated as any).branchId || callerBranchId || null,
        roles: ['CASHIER', 'MANAGER', 'SUPER_ADMIN'],
        excludeUserId: callerUserId,
        type: 'PAYMENT',
        title: `Hoàn tiền hóa đơn ${updated.invoiceNumber}`,
        message: `Hóa đơn ${updated.invoiceNumber} (${Number(updated.finalAmount).toLocaleString('vi-VN')} đ) đã được hoàn tiền. Lý do: ${reason}`,
        link: `/cashier?tab=refunds`,
        dedupKey: `pay-refund:${updated.id}`,
      });

      return updated;
    } catch (err: any) {
      if (err instanceof NotFoundError || err instanceof BadRequestError || err instanceof ForbiddenError) throw err;
      if (dbRecordLocked || isPersistentDatabaseRequired()) {
        throw err;
      }
      logger.warn('Prisma refund invoice fallback: ' + err.message);
    }

    const memInv = inMemoryDB.invoices.find((i) => i.id === id);
    if (!memInv) throw new NotFoundError('Không tìm thấy hóa đơn');
    if (memInv.status === 'REFUNDED') {
      throw new BadRequestError('Hóa đơn đã được hoàn tiền trước đó, không thể hoàn tiền lần hai');
    }
    memInv.status = 'REFUNDED';

    await recordAuditLog({
      userId: callerUserId,
      userEmail: callerEmail,
      action: 'REFUND_INVOICE',
      entity: 'Invoice',
      entityId: id,
      newValues: { status: 'REFUNDED', reason },
    });

    return memInv;
  }

  async processGatewayWebhook(gatewayName: string, payload: any, signature?: string) {
    const normalizedGateway = (gatewayName || '').trim().toUpperCase();
    const gateway = getPaymentGateway(normalizedGateway);
    const verification = gateway.verifyWebhook(payload, signature);

    if (!verification.isValid) {
      logger.warn(`⚠️ Webhook chữ ký không hợp lệ từ cổng [${normalizedGateway}]: ${verification.reason || 'Signature mismatch'}`);
      throw new BadRequestError(verification.reason || 'Chữ ký webhook không hợp lệ (Signature mismatch)');
    }

    const txnCode = (verification.transactionCode || '').trim();
    const invNumber = (verification.invoiceNumber || payload?.vnp_TxnRef || payload?.invoiceNumber || '').trim();

    if (!invNumber || !txnCode) {
      throw new BadRequestError('Thiếu thông tin nhận diện hóa đơn (invoiceNumber/vnp_TxnRef) hoặc mã giao dịch (transactionCode/vnp_TransactionNo) trong webhook');
    }

    try {
      const outcome = await prisma.$transaction(async (tx) => {
        // 1. Khóa bi quan dòng Invoice bằng SELECT ... FOR UPDATE chống xử lý đồng thời / replay race condition
        const lockedInvoices: any[] = await tx.$queryRaw`
          SELECT id, "invoiceNumber", "sessionId", "finalAmount", status, "paymentMethod"
          FROM "Invoice"
          WHERE "invoiceNumber" = ${invNumber}
          FOR UPDATE
        `;

        if (!lockedInvoices || lockedInvoices.length === 0) {
          throw new NotFoundError('Không tìm thấy hóa đơn tương ứng với webhook thanh toán');
        }

        const lockedInv = lockedInvoices[0];

        // 1b. Đối chiếu cổng thanh toán tin cậy (gateway.name) với Invoice.paymentMethod (C-3 — Fail-Closed)
        // Mapping theo schema PaymentMethod & hợp đồng hiện hành:
        // - VNPAY -> VNPAY
        // - MOCK_SANDBOX (chỉ khả dụng ngoài Production vì getPaymentGateway đã chặn ở Production) -> BANK_TRANSFER
        // - CASH / MOMO / CREDIT_CARD / null / unknown -> từ chối
        if (!this.isGatewayMatchingPaymentMethod(gateway.name, lockedInv.paymentMethod)) {
          logger.warn(
            `Webhook gateway mismatch: Cổng [${gateway.name}] không khớp với phương thức thanh toán hóa đơn [${lockedInv.paymentMethod || 'NULL'}]`
          );
          throw new BadRequestError(
            `Cổng thanh toán (${gateway.name}) không khớp với phương thức thanh toán của hóa đơn (${lockedInv.paymentMethod || 'UNKNOWN'})`
          );
        }

        // 2. Chống Replay / Sai tham chiếu giao dịch: txnCode không được thuộc về một hóa đơn khác
        const existingByTxn = await tx.payment.findUnique({
          where: { transactionCode: txnCode },
          select: { id: true, invoiceId: true, status: true },
        });
        if (existingByTxn && existingByTxn.invoiceId !== lockedInv.id) {
          throw new BadRequestError('Mã giao dịch trong webhook không khớp với hóa đơn (Transaction reference mismatch / Replay detected)');
        }

        // 2b. Khóa và đọc toàn bộ bản ghi Payment thuộc hóa đơn này (chống race condition cập nhật trạng thái Payment)
        const invoicePayments: Array<{
          id: string;
          invoiceId: string;
          transactionCode: string;
          idempotencyKey: string | null;
          paymentMethod: string;
          status: string;
          gatewayResponse: any;
        }> = await tx.$queryRaw`
          SELECT id, "invoiceId", "transactionCode", "idempotencyKey", "paymentMethod", status, "gatewayResponse"
          FROM "Payment"
          WHERE "invoiceId" = ${lockedInv.id}
          FOR UPDATE
        `;
        const exactMatchingPayment = invoicePayments.find((p) => p.transactionCode === txnCode);
        const pendingPayments = invoicePayments.filter((p) => p.status === 'PENDING');
        const successPayments = invoicePayments.filter((p) => p.status === 'SUCCESS');
        const terminalPayments = invoicePayments.filter(
          (p) => p.status === 'FAILED' || p.status === 'REFUNDED'
        );
        // Với luồng VNPay 2.1.0 (MCH-01 -> MCH-02): Payment PENDING được tạo với mã nội bộ VNPAY-INIT-* trước khi VNPay cấp vnp_TransactionNo.
        // Khi IPN về với vnp_TxnRef khớp hóa đơn và vnp_TransactionNo từ VNPay, tự động liên kết với Payment PENDING duy nhất đó.
        const unboundVNPayPending =
          !exactMatchingPayment &&
          normalizedGateway === 'VNPAY' &&
          pendingPayments.length === 1 &&
          pendingPayments[0].paymentMethod === 'VNPAY' &&
          typeof pendingPayments[0].idempotencyKey === 'string' &&
          pendingPayments[0].idempotencyKey.startsWith('VNPAY-INIT-')
            ? pendingPayments[0]
            : undefined;
        const matchingPayment = exactMatchingPayment || unboundVNPayPending;

        // 3. Xử lý lệch thứ tự trên Invoice terminal (Out-of-order Guard)
        if (lockedInv.status === 'REFUNDED' || lockedInv.status === 'CANCELLED') {
          logger.warn(`Webhook out-of-order: Hóa đơn ${lockedInv.invoiceNumber} đang ở trạng thái ${lockedInv.status}`);
          return {
            notify: false as const,
            response: {
              success: false,
              code: '02',
              message: `Hóa đơn đã ở trạng thái ${lockedInv.status}, từ chối cập nhật trạng thái từ webhook`,
              invoiceId: lockedInv.id,
            },
          };
        }

        // 4. Chặn hồi sinh Payment terminal (FAILED / REFUNDED) — không phụ thuộc Invoice.status
        if (
          matchingPayment &&
          (matchingPayment.status === 'FAILED' || matchingPayment.status === 'REFUNDED')
        ) {
          logger.warn(
            `Webhook rejected (terminal payment): Giao dịch ${txnCode} đang ở trạng thái ${matchingPayment.status}, từ chối chuyển đổi.`
          );
          throw new BadRequestError(
            `Giao dịch thanh toán đang ở trạng thái kết thúc (${matchingPayment.status}), từ chối cập nhật từ webhook`
          );
        }

        // 5. Xử lý Idempotent khi Payment đã SUCCESS & kiểm tra đồng bộ Invoice/Payment
        if (matchingPayment && matchingPayment.status === 'SUCCESS') {
          if (lockedInv.status === 'PAID') {
            logger.info(`Webhook re-hit: Hóa đơn ${lockedInv.invoiceNumber} đã được thanh toán trước đó.`);
            return {
              notify: false as const,
              response: {
                success: true,
                code: '00',
                message: 'Hóa đơn đã được xác nhận thanh toán trước đó (Idempotent confirmed)',
                invoiceId: lockedInv.id,
                invoiceNumber: lockedInv.invoiceNumber,
              },
            };
          }
          // Payment đã SUCCESS nhưng Invoice chưa PAID -> trạng thái không đồng bộ, từ chối an toàn
          throw new BadRequestError(
            `Trạng thái hóa đơn (${lockedInv.status}) và giao dịch thanh toán (SUCCESS) không đồng bộ, từ chối tự động sửa dữ liệu`
          );
        }

        // 6. Invoice đã PAID nhưng không khớp Payment SUCCESS cùng transactionCode -> từ chối
        if (lockedInv.status === 'PAID') {
          if (successPayments.length === 0) {
            throw new BadRequestError(
              'Trạng thái hóa đơn (PAID) và giao dịch thanh toán không đồng bộ, từ chối tự động sửa dữ liệu'
            );
          }
          throw new BadRequestError(
            'Mã giao dịch trong webhook không khớp với giao dịch đã thanh toán của hóa đơn (Transaction reference mismatch)'
          );
        }

        // 7. Phát hiện không đồng bộ khi Invoice chưa PAID nhưng đã có Payment SUCCESS khác
        if (successPayments.length > 0) {
          throw new BadRequestError(
            `Trạng thái hóa đơn (${lockedInv.status}) và giao dịch thanh toán (SUCCESS) không đồng bộ, từ chối tự động sửa dữ liệu`
          );
        }

        // 8. Xác minh số tiền thanh toán khớp chính xác với hóa đơn (B-2 — Zero Tolerance, không dùng Math.round)
        const receivedRaw = Number(verification.amount);
        if (isNaN(receivedRaw) || receivedRaw <= 0) {
          logger.error(`Webhook số tiền không hợp lệ: [${verification.amount}]`);
          return {
            notify: false as const,
            response: {
              success: false,
              code: '04',
              message: 'Số tiền thanh toán không hợp lệ hoặc nhỏ hơn/bằng 0 (Invalid Amount)',
              invoiceId: lockedInv.id,
            },
          };
        }

        const parsedReceived = parseStrictExactVndAmount(verification.amount);
        if (!parsedReceived.valid) {
          logger.error(`Webhook số tiền không hợp lệ: [${verification.amount}] — ${parsedReceived.reason}`);
          return {
            notify: false as const,
            response: {
              success: false,
              code: '04',
              message: parsedReceived.reason || 'Số tiền thanh toán không hợp lệ (Invalid Amount)',
              invoiceId: lockedInv.id,
            },
          };
        }

        const expectedExactStr = normalizeExactDecimalString(lockedInv.finalAmount);
        const receivedExactStr = String(parsedReceived.amountVND);

        if (!expectedExactStr || receivedExactStr !== expectedExactStr) {
          logger.error(
            `Webhook sai lệch số tiền: Cổng gửi ${receivedExactStr} VND, Hóa đơn yêu cầu ${expectedExactStr} VND`
          );
          return {
            notify: false as const,
            response: {
              success: false,
              code: '04',
              message: `Số tiền thanh toán không khớp với hóa đơn (Nhận ${receivedExactStr} VND, yêu cầu ${expectedExactStr} VND)`,
              invoiceId: lockedInv.id,
            },
          };
        }

        const receivedVND = parsedReceived.amountVND;

        // 9. Ràng buộc mã giao dịch & không tạo Payment thay thế Payment terminal đã tồn tại
        if (pendingPayments.length > 0 && !matchingPayment) {
          throw new BadRequestError(
            'Mã giao dịch trong webhook không khớp với giao dịch đang chờ của hóa đơn (Transaction reference mismatch)'
          );
        }
        if (!matchingPayment && terminalPayments.length > 0) {
          throw new BadRequestError(
            'Hóa đơn đã có giao dịch ở trạng thái kết thúc (FAILED/REFUNDED), không tạo giao dịch mới thay thế trực tiếp qua webhook'
          );
        }

        // Thứ tự khóa nhất quán (Invoice -> Payment -> ServiceSession) để giảm deadlock & đọc dữ liệu mới nhất sau khóa
        const lockedSessions: Array<{
          id: string;
          branchId: string;
          tableId: string;
          openedById: string;
          reservationId: string | null;
          status: string;
        }> = await tx.$queryRaw`
          SELECT id, "branchId", "tableId", "openedById", "reservationId", status
          FROM "ServiceSession"
          WHERE id = ${lockedInv.sessionId}
          FOR UPDATE
        `;
        const lockedSession = lockedSessions[0] || null;
        const lockedTable = lockedSession?.tableId
          ? await tx.restaurantTable.findUnique({
              where: { id: lockedSession.tableId },
              select: { id: true, code: true },
            })
          : null;

        if (verification.status === 'SUCCESS') {
          if (matchingPayment && matchingPayment.status !== 'PENDING') {
            throw new BadRequestError(
              `Chỉ cho phép chuyển giao dịch từ PENDING sang SUCCESS (hiện tại: ${matchingPayment.status})`
            );
          }

          // Quy tắc D-1: Payment và KDS độc lập — KHÔNG tự động đổi trạng thái Order/OrderItem; chỉ đếm món còn mở để ghi audit
          const pendingKitchenItemCount = await tx.orderItem.count({
            where: {
              order: { sessionId: lockedInv.sessionId },
              status: { in: ['PENDING', 'COOKING', 'READY'] },
            },
          });

          const updatedInvoice = await tx.invoice.update({
            where: { id: lockedInv.id },
            data: { status: 'PAID', paidAt: new Date() },
          });

          const modeMeta = this.getGatewayModeMetadata(gateway.name);
          let savedPaymentId: string;
          if (matchingPayment) {
            await tx.payment.update({
              where: { id: matchingPayment.id },
              data: {
                status: 'SUCCESS',
                ...(unboundVNPayPending ? { transactionCode: txnCode } : {}),
                gatewayResponse: this.mergeGatewayResponse(
                  matchingPayment.gatewayResponse,
                  verification.rawResponse,
                  modeMeta
                ),
              },
            });
            savedPaymentId = matchingPayment.id;
          } else {
            const createdPayment = await tx.payment.create({
              data: {
                invoiceId: lockedInv.id,
                transactionCode: txnCode,
                amount: receivedVND,
                paymentMethod: normalizedGateway === 'VNPAY' ? 'VNPAY' : 'BANK_TRANSFER',
                status: 'SUCCESS',
                gatewayResponse: this.mergeGatewayResponse(null, verification.rawResponse, modeMeta),
              },
            });
            savedPaymentId = createdPayment.id;
          }

          await tx.serviceSession.update({
            where: { id: lockedInv.sessionId },
            data: { status: 'CLOSED', closedAt: new Date() },
          });

          if (lockedSession?.tableId) {
            await tx.restaurantTable.update({
              where: { id: lockedSession.tableId },
              data: { status: 'CLEANING' },
            });
          }

          if (lockedSession?.reservationId) {
            await tx.reservation.updateMany({
              where: { id: lockedSession.reservationId, status: 'CHECKED_IN' },
              data: { status: 'COMPLETED' },
            });
          }

          // Wave 5: Tự động cộng điểm thành viên trong cùng transaction webhook PAID (idempotent khi webhook lặp)
          const loyaltyResult = await awardLoyaltyPointsInTx(tx, {
            invoiceId: lockedInv.id,
            invoiceNumber: lockedInv.invoiceNumber,
            sessionId: lockedInv.sessionId,
            eligibleAmountVnd: receivedVND,
          });

          // D-1 & D-2: Ghi AuditLog nguyên tử TRONG CÙNG prisma.$transaction với actor hệ thống (không giả mạo user, không chứa secret)
          await tx.auditLog.create({
            data: {
              userId: null,
              userEmail: `system:webhook:${gateway.name.toLowerCase()}`,
              action: 'WEBHOOK_PAYMENT_SUCCESS',
              entity: 'Payment',
              entityId: savedPaymentId,
              newValues: {
                actorType: 'SYSTEM_WEBHOOK',
                gateway: gateway.name,
                transactionCode: txnCode,
                invoiceNumber: lockedInv.invoiceNumber,
                branchId: lockedSession?.branchId || null,
                amount: receivedVND,
                loyaltyAwarded: loyaltyResult?.pointsDelta || 0,
                status: 'SUCCESS',
                pendingKitchenItemCount,
                timestamp: new Date().toISOString(),
              },
            },
          });

          return {
            notify: true as const,
            invoice: updatedInvoice,
            branchId: lockedSession?.branchId || null,
            tableId: lockedSession?.tableId || '',
            tableCode: lockedTable?.code || 'B01',
            openedById: lockedSession?.openedById || null,
            response: {
              success: true,
              code: '00',
              message: 'Xác nhận thanh toán từ Webhook thành công',
              invoiceId: lockedInv.id,
              invoiceNumber: lockedInv.invoiceNumber,
            },
          };
        } else {
          if (matchingPayment && matchingPayment.status === 'PENDING') {
            const modeMeta = this.getGatewayModeMetadata(gateway.name);
            await tx.payment.update({
              where: { id: matchingPayment.id },
              data: {
                status: 'FAILED',
                ...(unboundVNPayPending ? { transactionCode: txnCode } : {}),
                gatewayResponse: this.mergeGatewayResponse(
                  matchingPayment.gatewayResponse,
                  verification.rawResponse,
                  modeMeta
                ),
              },
            });
          }

          return {
            notify: false as const,
            response: {
              success: false,
              code: '01',
              message: 'Giao dịch tại cổng thanh toán thất bại',
              invoiceId: lockedInv.id,
            },
          };
        }
      });

      // D-3: Chỉ phát realtime event SAU khi transaction commit thành công (branch-scoped)
      if (outcome.notify && outcome.tableId) {
        realtimeEvents.notifyPaymentCompleted({
          invoice: outcome.invoice,
          branchId: outcome.branchId,
          tableId: outcome.tableId,
          tableCode: outcome.tableCode,
          userId: outcome.openedById,
        });
        void notificationService.dispatch({
          branchId: outcome.branchId,
          roles: ['CASHIER', 'WAITER', 'MANAGER'],
          recipientUserIds: outcome.openedById ? [outcome.openedById] : [],
          type: 'PAYMENT',
          title: `VNPay thanh toán thành công: ${outcome.invoice?.invoiceNumber}`,
          message: `Giao dịch VNPay bàn ${outcome.tableCode} (${Number(outcome.invoice?.finalAmount || 0).toLocaleString('vi-VN')} đ) đã được xác nhận.`,
          link: `/cashier?tab=transactions`,
          dedupKey: `vnpay-ok:${outcome.invoice?.id}`,
        });
      } else if (!outcome.notify && outcome.response?.invoiceId) {
        void notificationService.dispatch({
          branchId: null,
          roles: ['CASHIER', 'MANAGER'],
          type: 'PAYMENT',
          title: `Giao dịch VNPay thất bại`,
          message: `Hóa đơn ${outcome.response.invoiceId} thanh toán VNPay thất bại hoặc cần đối soát lại.`,
          link: `/cashier?tab=transactions`,
          dedupKey: `vnpay-fail:${outcome.response.invoiceId}`,
        });
      }

      return outcome.response;
    } catch (err: any) {
      if (
        err instanceof NotFoundError ||
        err instanceof BadRequestError ||
        err instanceof ConflictError
      ) {
        throw err;
      }
      logger.error('Lỗi xử lý webhook thanh toán: ' + err.message);
      // C-1: Map chính xác lỗi Prisma P2002 do xung đột unique transactionCode sang 409 Conflict
      if (this.isTransactionCodeUniqueViolation(err)) {
        throw new ConflictError(
          'Mã giao dịch đã được sử dụng bởi một hóa đơn khác (Duplicate transactionCode conflict)'
        );
      }
      throw err;
    }
  }

  /**
   * Đối chiếu tên cổng tin cậy (từ gateway provider) với Invoice.paymentMethod (C-3 — Fail-Closed).
   */
  private isGatewayMatchingPaymentMethod(
    gatewayName: string,
    invoicePaymentMethod: string | null | undefined
  ): boolean {
    const normalizedMethod = (invoicePaymentMethod || '').trim().toUpperCase();
    if (!normalizedMethod) return false;
    if (gatewayName === 'VNPAY') {
      return normalizedMethod === 'VNPAY';
    }
    if (gatewayName === 'MOCK_SANDBOX') {
      return normalizedMethod === 'BANK_TRANSFER';
    }
    return false;
  }

  /**
   * Kiểm tra lỗi Prisma P2002 cụ thể trên ràng buộc duy nhất Payment.transactionCode (C-1).
   * Không map nhầm lỗi unique constraint khác hoặc lỗi DB không liên quan.
   */
  private isTransactionCodeUniqueViolation(err: any): boolean {
    if (!err || err.code !== 'P2002') return false;
    const target = err.meta?.target;
    if (Array.isArray(target)) {
      return target.includes('transactionCode');
    }
    if (typeof target === 'string') {
      return target === 'Payment_transactionCode_key' || target.includes('transactionCode');
    }
    return false;
  }

  /**
   * Kiểm tra phân quyền chi nhánh theo nguyên tắc Fail-Closed (E-2):
   * - Chỉ SUPER_ADMIN được phép truy cập xuyên chi nhánh.
   * - Mọi vai trò khác bắt buộc phải có callerBranchId và targetBranchId khớp chính xác.
   */
  private assertReconcileBranchAccess(
    targetBranchId: string | null | undefined,
    callerBranchId?: string | null,
    callerRole?: string | null
  ) {
    if (!callerRole) {
      throw new ForbiddenError('Thiếu thông tin vai trò xác thực để truy cập giao dịch thanh toán');
    }
    if (callerRole === 'SUPER_ADMIN') {
      return;
    }
    if (!callerBranchId || !targetBranchId || targetBranchId !== callerBranchId) {
      throw new ForbiddenError('Bạn không có quyền truy cập thông tin giao dịch của chi nhánh khác');
    }
  }

  /**
   * Tra cứu trạng thái giao dịch thanh toán (READ-ONLY — dùng cho GET /reconcile/:transactionCode)
   * Tuyệt đối không gọi cổng thanh toán, không cập nhật Payment/Invoice/ServiceSession/RestaurantTable.
   */
  async getPaymentStatus(
    transactionCode: string,
    callerBranchId?: string | null,
    callerRole?: string | null
  ) {
    const normalizedCode = (transactionCode || '').trim();
    if (!normalizedCode) {
      throw new BadRequestError('Mã giao dịch (transactionCode) không hợp lệ hoặc bị thiếu');
    }

    const payment = await prisma.payment.findUnique({
      where: { transactionCode: normalizedCode },
      include: { invoice: { include: { session: true } } },
    });

    if (!payment) {
      throw new NotFoundError('Không tìm thấy giao dịch thanh toán');
    }

    this.assertReconcileBranchAccess(payment.invoice?.session?.branchId, callerBranchId, callerRole);

    const isPaid = payment.status === 'SUCCESS' && payment.invoice.status === 'PAID';
    return {
      reconciled: isPaid,
      readOnly: true,
      status: payment.status,
      invoiceStatus: payment.invoice.status,
      message: isPaid
        ? 'Giao dịch đã được xác nhận thanh toán trước đó (Read-Only)'
        : `Trạng thái giao dịch hiện tại: ${payment.status} (Read-Only — dùng POST để đối soát)`,
      payment,
    };
  }

  async reconcilePayment(
    transactionCode: string,
    callerBranchId?: string | null,
    callerRole?: string | null,
    callerUserId?: string | null,
    callerEmail?: string | null,
    ipAddress?: string
  ) {
    const normalizedCode = (transactionCode || '').trim();
    if (!normalizedCode) {
      throw new BadRequestError('Mã giao dịch (transactionCode) không hợp lệ hoặc bị thiếu');
    }

    const payment = await prisma.payment.findUnique({
      where: { transactionCode: normalizedCode },
      include: { invoice: { include: { session: true } } },
    });

    if (!payment) {
      throw new NotFoundError('Không tìm thấy giao dịch thanh toán để đối soát');
    }

    // Kiểm tra phạm vi chi nhánh Fail-Closed (Chặn cross-branch và chặn thiếu callerBranchId)
    this.assertReconcileBranchAccess(payment.invoice?.session?.branchId, callerBranchId, callerRole);

    // 1. Giao dịch đã hoàn tất (Idempotent) — NGOẠI TRỪ trường hợp đang chờ xác minh hoàn tiền (AUD-2C-01: refundPending === true)
    const existingGw =
      payment.gatewayResponse && typeof payment.gatewayResponse === 'object'
        ? (payment.gatewayResponse as Record<string, any>)
        : {};
    const isRefundPendingVerification =
      payment.paymentMethod === 'VNPAY' &&
      payment.status === 'SUCCESS' &&
      payment.invoice.status === 'PAID' &&
      existingGw.refundPending === true;

    if (payment.status === 'SUCCESS' && payment.invoice.status === 'PAID' && !isRefundPendingVerification) {
      return {
        reconciled: true,
        status: payment.status,
        invoiceStatus: payment.invoice.status,
        message: 'Giao dịch đã được xác nhận thanh toán trước đó (Idempotent)',
        payment,
      };
    }

    // 1b. AUD-2C-01: Phục hồi giao dịch PENDING_VERIFICATION sau timeout hoàn tiền bằng VNPay QueryDR
    if (isRefundPendingVerification) {
      const gateway = getPaymentGateway('VNPAY');
      if (!gateway.queryTransaction) {
        return {
          reconciled: false,
          status: 'UNSUPPORTED',
          paymentStatus: payment.status,
          invoiceStatus: payment.invoice.status,
          message: 'Cổng thanh toán VNPay không hỗ trợ đối soát xác minh hoàn tiền',
          payment,
        };
      }
      const originalCreateDate =
        typeof existingGw.vnp_PayDate === 'string' && /^\d{14}$/.test(existingGw.vnp_PayDate)
          ? existingGw.vnp_PayDate
          : typeof existingGw.vnp_CreateDate === 'string' && /^\d{14}$/.test(existingGw.vnp_CreateDate)
          ? existingGw.vnp_CreateDate
          : formatVNPayDateGMT7(payment.createdAt);

      const qRes = await gateway.queryTransaction(normalizedCode, {
        invoiceNumber: payment.invoice.invoiceNumber,
        transactionDate: originalCreateDate,
        orderInfo: `Doi soat xac minh hoan tien ${payment.invoice.invoiceNumber}`,
        ipAddress: ipAddress || '127.0.0.1',
      });

      if (!qRes || !qRes.verified || (qRes.status !== 'REFUNDED' && qRes.status !== 'SUCCESS')) {
        return {
          reconciled: false,
          status: qRes?.status || 'CONNECTION_ERROR',
          paymentStatus: payment.status,
          invoiceStatus: payment.invoice.status,
          message: qRes?.reason || 'Chưa thể xác minh trạng thái hoàn tiền từ VNPay; giữ nguyên trạng thái chờ xác minh',
          payment,
        };
      }

      if (qRes.invoiceNumber && qRes.invoiceNumber !== payment.invoice.invoiceNumber) {
        throw new BadRequestError('Mã hóa đơn đối soát hoàn tiền từ VNPay không khớp');
      }
      const parsedAmt = parseStrictExactVndAmount(qRes.amount);
      const expectedAmtStr = normalizeExactDecimalString(payment.invoice.finalAmount);
      if (!parsedAmt.valid || !expectedAmtStr || String(parsedAmt.amountVND) !== expectedAmtStr) {
        throw new BadRequestError('Số tiền đối soát hoàn tiền từ VNPay không khớp với hóa đơn gốc');
      }

      const resolved = await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM "Invoice" WHERE id = ${payment.invoiceId} FOR UPDATE`;
        await tx.$queryRaw`SELECT id FROM "Payment" WHERE id = ${payment.id} FOR UPDATE`;

        let validUserId: string | null = null;
        if (callerUserId) {
          const u = await tx.user.findUnique({ where: { id: callerUserId }, select: { id: true } });
          if (u) validUserId = u.id;
        }

        if (qRes.status === 'REFUNDED') {
          await tx.payment.update({
            where: { id: payment.id },
            data: {
              status: 'REFUNDED',
              gatewayResponse: {
                ...existingGw,
                refundPending: false,
                refundedAt: new Date().toISOString(),
                reconcileRefundResponse: qRes.rawResponse || null,
              },
            },
          });
          await tx.invoice.update({
            where: { id: payment.invoiceId },
            data: { status: 'REFUNDED' },
          });
          const loyaltyClawback = await clawbackLoyaltyPointsOnRefundInTx(tx, {
            invoiceId: payment.invoiceId,
            invoiceNumber: payment.invoice.invoiceNumber,
            refundedAmountVnd: parsedAmt.amountVND,
            originalFinalAmountVnd: Number(payment.invoice.finalAmount),
            reason: 'Đối soát xác nhận hoàn tiền VNPay',
            refundReference: `RECON-RFD-${payment.transactionCode}`,
          });
          await tx.auditLog.create({
            data: {
              userId: validUserId,
              userEmail: callerEmail || null,
              action: 'RECONCILE_REFUND_CONFIRMED',
              entity: 'Payment',
              entityId: payment.id,
              newValues: {
                actorType: 'USER_RECONCILE',
                gateway: 'VNPAY',
                transactionCode: payment.transactionCode,
                invoiceNumber: payment.invoice.invoiceNumber,
                amount: parsedAmt.amountVND,
                loyaltyPointsAdjusted: loyaltyClawback?.pointsDelta || 0,
                status: 'REFUNDED',
                timestamp: new Date().toISOString(),
              },
            },
          });
          return { status: 'REFUNDED' as const, invoiceStatus: 'REFUNDED' as const };
        } else {
          // VNPay xác nhận giao dịch vẫn ở trạng thái thanh toán thành công (00) -> yêu cầu hoàn tiền trước đó chưa áp dụng tại VNPay -> mở khóa refundPending
          await tx.payment.update({
            where: { id: payment.id },
            data: {
              gatewayResponse: {
                ...existingGw,
                refundPending: false,
                refundVerificationRequired: false,
                refundVerifiedNotAppliedAt: new Date().toISOString(),
                reconcileCheckResponse: qRes.rawResponse || null,
              },
            },
          });
          await tx.auditLog.create({
            data: {
              userId: validUserId,
              userEmail: callerEmail || null,
              action: 'RECONCILE_REFUND_NOT_APPLIED',
              entity: 'Payment',
              entityId: payment.id,
              newValues: {
                actorType: 'USER_RECONCILE',
                gateway: 'VNPAY',
                transactionCode: payment.transactionCode,
                invoiceNumber: payment.invoice.invoiceNumber,
                amount: parsedAmt.amountVND,
                status: 'SUCCESS',
                timestamp: new Date().toISOString(),
              },
            },
          });
          return { status: 'SUCCESS' as const, invoiceStatus: 'PAID' as const };
        }
      });

      payment.status = resolved.status as any;
      payment.invoice.status = resolved.invoiceStatus as any;
      return {
        reconciled: true,
        status: resolved.status,
        invoiceStatus: resolved.invoiceStatus,
        message:
          resolved.status === 'REFUNDED'
            ? 'VNPay xác nhận giao dịch đã được hoàn tiền thành công'
            : 'VNPay xác nhận giao dịch vẫn đang ở trạng thái đã thanh toán (chưa hoàn tiền); đã mở khóa để thao tác lại nếu cần',
        payment,
      };
    }

    // 2. Chặn tuyệt đối chuyển CANCELLED / REFUNDED sang PAID
    if (
      payment.invoice.status === 'CANCELLED' ||
      payment.invoice.status === 'REFUNDED' ||
      payment.status === 'REFUNDED'
    ) {
      return {
        reconciled: false,
        blocked: true,
        status: payment.status,
        invoiceStatus: payment.invoice.status,
        message: `Không thể đối soát chuyển PAID cho hóa đơn ở trạng thái ${payment.invoice.status}`,
        payment,
      };
    }

    // 3. Giao dịch đã FAILED là trạng thái kết thúc — không tự động chuyển thành PAID
    if (payment.status === 'FAILED') {
      return {
        reconciled: false,
        blocked: true,
        status: 'FAILED',
        invoiceStatus: payment.invoice.status,
        message: 'Giao dịch đã thất bại (FAILED), không thể tự động chuyển sang PAID',
        payment,
      };
    }

    // 4. Phương thức thủ công (CASH / BANK_TRANSFER) không hỗ trợ truy vấn tự động từ cổng
    if (payment.paymentMethod === 'CASH' || payment.paymentMethod === 'BANK_TRANSFER') {
      return {
        reconciled: false,
        status: 'UNSUPPORTED',
        paymentStatus: payment.status,
        invoiceStatus: payment.invoice.status,
        message: `Phương thức thanh toán ${payment.paymentMethod} không hỗ trợ đối soát tự động từ cổng`,
        payment,
      };
    }

    // 5. Truy vấn xác thực từ cổng thanh toán thực tế (KHÔNG bao giờ chấp nhận stub SUCCESS)
    const gateway = getPaymentGateway(payment.paymentMethod);
    if (!gateway.queryTransaction) {
      return {
        reconciled: false,
        status: 'UNSUPPORTED',
        paymentStatus: payment.status,
        invoiceStatus: payment.invoice.status,
        message: `Cổng thanh toán ${gateway.name} không hỗ trợ truy vấn đối soát giao dịch`,
        payment,
      };
    }

    const rawGw = (payment.gatewayResponse && typeof payment.gatewayResponse === 'object'
      ? (payment.gatewayResponse as Record<string, any>)
      : {}) as Record<string, any>;
    const originalCreateDate =
      typeof rawGw.vnp_CreateDate === 'string' && /^\d{14}$/.test(rawGw.vnp_CreateDate)
        ? rawGw.vnp_CreateDate
        : formatVNPayDateGMT7(payment.createdAt);

    const queryResult = await gateway.queryTransaction(normalizedCode, {
      invoiceNumber: payment.invoice.invoiceNumber,
      transactionDate: originalCreateDate,
      orderInfo: `Truy van giao dich ${payment.invoice.invoiceNumber}`,
      ipAddress: ipAddress || '127.0.0.1',
    });

    if (
      !queryResult ||
      !queryResult.verified ||
      queryResult.status === 'UNSUPPORTED' ||
      queryResult.status === 'BLOCKED' ||
      queryResult.status === 'PENDING' ||
      queryResult.status === 'NOT_FOUND' ||
      queryResult.status === 'CONNECTION_ERROR' ||
      queryResult.status === 'INVALID_RESPONSE' ||
      queryResult.status === 'REFUNDED'
    ) {
      return {
        reconciled: false,
        status: queryResult?.status || 'UNSUPPORTED',
        paymentStatus: payment.status,
        invoiceStatus: payment.invoice.status,
        message: queryResult?.reason || 'Cổng thanh toán chưa xác nhận giao dịch',
        payment,
      };
    }

    const isUnboundVNPayInit =
      payment.paymentMethod === 'VNPAY' &&
      typeof payment.idempotencyKey === 'string' &&
      payment.idempotencyKey.startsWith('VNPAY-INIT-');

    // 6. Nếu cổng xác nhận có bằng chứng giao dịch FAILED (E-3: bắt buộc xác minh transactionCode & invoiceNumber)
    if (queryResult.status === 'FAILED') {
      if (
        !isUnboundVNPayInit &&
        (!queryResult.transactionCode || queryResult.transactionCode !== payment.transactionCode)
      ) {
        throw new BadRequestError(
          'Mã giao dịch đối soát thất bại từ cổng không khớp (Transaction reference mismatch)'
        );
      }
      if (!queryResult.invoiceNumber || queryResult.invoiceNumber !== payment.invoice.invoiceNumber) {
        throw new BadRequestError(
          'Mã hóa đơn đối soát thất bại từ cổng không khớp (Invoice reference mismatch)'
        );
      }

      const updated = await prisma.$transaction(async (tx) => {
        const lockedInvoices: any[] = await tx.$queryRaw`
          SELECT id, status, "sessionId" FROM "Invoice" WHERE id = ${payment.invoiceId} FOR UPDATE
        `;
        const lockedPayments: any[] = await tx.$queryRaw`
          SELECT id, status FROM "Payment" WHERE id = ${payment.id} FOR UPDATE
        `;
        if (
          !lockedInvoices.length ||
          !lockedPayments.length ||
          lockedInvoices[0].status !== 'PENDING' ||
          lockedPayments[0].status !== 'PENDING'
        ) {
          return lockedPayments[0]?.status || payment.status;
        }
        const modeMeta = this.getGatewayModeMetadata(gateway.name);
        await tx.payment.update({
          where: { id: payment.id },
          data: {
            status: 'FAILED',
            ...(isUnboundVNPayInit && queryResult.transactionCode
              ? { transactionCode: queryResult.transactionCode }
              : {}),
            gatewayResponse: this.mergeGatewayResponse(
              payment.gatewayResponse,
              queryResult.rawResponse,
              modeMeta
            ),
          },
        });

        let validUserId: string | null = null;
        if (callerUserId) {
          const u = await tx.user.findUnique({ where: { id: callerUserId }, select: { id: true } });
          if (u) validUserId = u.id;
        }
        await tx.auditLog.create({
          data: {
            userId: validUserId,
            userEmail: callerEmail || null,
            action: 'RECONCILE_PAYMENT_FAILED',
            entity: 'Payment',
            entityId: payment.id,
            newValues: {
              actorType: 'USER_RECONCILE',
              gateway: gateway.name,
              transactionCode: payment.transactionCode,
              invoiceNumber: payment.invoice.invoiceNumber,
              branchId: payment.invoice?.session?.branchId || null,
              status: 'FAILED',
              timestamp: new Date().toISOString(),
            },
          },
        });
        return 'FAILED';
      });

      payment.status = updated;
      return {
        reconciled: true,
        status: payment.status,
        invoiceStatus: payment.invoice.status,
        message: 'Cổng thanh toán xác nhận giao dịch thất bại (FAILED)',
        payment,
      };
    }

    // 7. Nếu cổng xác nhận có bằng chứng giao dịch SUCCESS (verified === true)
    // Đối chiếu chặt chẽ transactionCode, invoiceNumber và kiểm tra tính nguyên vẹn số tiền (E-4: không dùng Math.round)
    if (
      !isUnboundVNPayInit &&
      (!queryResult.transactionCode || queryResult.transactionCode !== payment.transactionCode)
    ) {
      throw new BadRequestError('Mã giao dịch đối soát từ cổng không khớp (Transaction reference mismatch)');
    }
    if (!queryResult.invoiceNumber || queryResult.invoiceNumber !== payment.invoice.invoiceNumber) {
      throw new BadRequestError('Mã hóa đơn đối soát từ cổng không khớp (Invoice reference mismatch)');
    }

    const parsedGatewayAmount = parseStrictExactVndAmount(queryResult.amount);
    if (!parsedGatewayAmount.valid) {
      throw new BadRequestError(
        parsedGatewayAmount.reason || 'Số tiền đối soát từ cổng không hợp lệ'
      );
    }
    const verifiedExactStr = String(parsedGatewayAmount.amountVND);

    // 8. Cập nhật nguyên tử với thứ tự khóa nhất quán (Invoice -> Payment -> ServiceSession)
    // D-2: Ghi AuditLog TRONG CÙNG prisma.$transaction (nếu AuditLog lỗi -> rollback toàn bộ)
    // D-3: Đọc tableId/branchId/openedById từ ServiceSession ĐÃ KHÓA, phát realtime SAU commit
    const txResult = await prisma.$transaction(async (tx) => {
      const lockedInvoices: any[] = await tx.$queryRaw`
        SELECT id, status, "sessionId", "finalAmount", "invoiceNumber", "paymentMethod"
        FROM "Invoice" WHERE id = ${payment.invoiceId} FOR UPDATE
      `;
      const lockedPayments: any[] = await tx.$queryRaw`
        SELECT id, status FROM "Payment" WHERE id = ${payment.id} FOR UPDATE
      `;

      if (!lockedInvoices.length || !lockedPayments.length) {
        throw new NotFoundError('Không tìm thấy dữ liệu hóa đơn/giao dịch khi đối soát');
      }

      const lockedInv = lockedInvoices[0];
      const lockedPay = lockedPayments[0];

      if (lockedInv.status === 'PAID' && lockedPay.status === 'SUCCESS') {
        return { kind: 'IDEMPOTENT' as const, payStatus: 'SUCCESS', invStatus: 'PAID' };
      }

      if (
        lockedInv.status === 'CANCELLED' ||
        lockedInv.status === 'REFUNDED' ||
        lockedPay.status === 'REFUNDED' ||
        lockedPay.status === 'FAILED'
      ) {
        return { kind: 'BLOCKED' as const, payStatus: lockedPay.status, invStatus: lockedInv.status };
      }

      if (lockedInv.status === 'PAID') {
        return { kind: 'ALREADY_PAID_BY_OTHER' as const, payStatus: lockedPay.status, invStatus: 'PAID' };
      }

      // E-4: Xác minh chính xác số tiền dựa trên lockedInv.finalAmount SAU khi giữ khóa FOR UPDATE (giữ nguyên độ chính xác Decimal)
      const lockedExpectedExactStr = normalizeExactDecimalString(lockedInv.finalAmount);
      if (!lockedExpectedExactStr || verifiedExactStr !== lockedExpectedExactStr) {
        throw new BadRequestError(
          `Số tiền đối soát từ cổng không khớp với hóa đơn (Nhận ${verifiedExactStr} VND, yêu cầu ${lockedExpectedExactStr} VND)`
        );
      }

      // D-3: Khóa và đọc ServiceSession + tableId mới nhất bên trong transaction
      const lockedSessions: Array<{
        id: string;
        branchId: string;
        tableId: string;
        openedById: string;
        reservationId: string | null;
        status: string;
      }> = await tx.$queryRaw`
        SELECT id, "branchId", "tableId", "openedById", "reservationId", status
        FROM "ServiceSession"
        WHERE id = ${lockedInv.sessionId}
        FOR UPDATE
      `;
      if (!lockedSessions.length) {
        throw new NotFoundError('Không tìm thấy phiên phục vụ liên quan khi đối soát');
      }
      const lockedSession = lockedSessions[0];
      const lockedTable = await tx.restaurantTable.findUnique({
        where: { id: lockedSession.tableId },
        select: { id: true, code: true },
      });

      // D-1: Payment và KDS độc lập — KHÔNG tự động đổi trạng thái Order/OrderItem; chỉ đếm món còn mở để ghi audit
      const pendingKitchenItemCount = await tx.orderItem.count({
        where: {
          order: { sessionId: lockedSession.id },
          status: { in: ['PENDING', 'COOKING', 'READY'] },
        },
      });

      const modeMeta = this.getGatewayModeMetadata(gateway.name);
      await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: 'SUCCESS',
          ...(isUnboundVNPayInit && queryResult.transactionCode
            ? { transactionCode: queryResult.transactionCode }
            : {}),
          gatewayResponse: this.mergeGatewayResponse(
            payment.gatewayResponse,
            queryResult.rawResponse,
            modeMeta
          ),
        },
      });
      const updatedInvoice = await tx.invoice.update({
        where: { id: payment.invoiceId },
        data: { status: 'PAID', paidAt: new Date() },
      });
      await tx.serviceSession.update({
        where: { id: lockedSession.id },
        data: { status: 'CLOSED', closedAt: new Date() },
      });
      await tx.restaurantTable.update({
        where: { id: lockedSession.tableId },
        data: { status: 'CLEANING' },
      });

      if (lockedSession.reservationId) {
        await tx.reservation.updateMany({
          where: { id: lockedSession.reservationId, status: 'CHECKED_IN' },
          data: { status: 'COMPLETED' },
        });
      }

      let validUserId: string | null = null;
      if (callerUserId) {
        const u = await tx.user.findUnique({ where: { id: callerUserId }, select: { id: true } });
        if (u) validUserId = u.id;
      }

      // Wave 5: Cộng điểm thành viên khi QueryDR chốt hóa đơn PAID
      const loyaltyResult = await awardLoyaltyPointsInTx(tx, {
        invoiceId: payment.invoiceId,
        invoiceNumber: lockedInv.invoiceNumber,
        sessionId: lockedSession.id,
        eligibleAmountVnd: parsedGatewayAmount.amountVND,
      });

      // D-2: Ghi AuditLog nguyên tử TRONG CÙNG transaction (lỗi AuditLog -> rollback toàn bộ tài chính)
      await tx.auditLog.create({
        data: {
          userId: validUserId,
          userEmail: callerEmail || null,
          action: 'RECONCILE_PAYMENT_SUCCESS',
          entity: 'Payment',
          entityId: payment.id,
          newValues: {
            actorType: 'USER_RECONCILE',
            gateway: gateway.name,
            transactionCode: payment.transactionCode,
            invoiceNumber: lockedInv.invoiceNumber,
            branchId: lockedSession.branchId,
            amount: parsedGatewayAmount.amountVND,
            loyaltyAwarded: loyaltyResult?.pointsDelta || 0,
            status: 'SUCCESS',
            pendingKitchenItemCount,
            timestamp: new Date().toISOString(),
          },
        },
      });

      return {
        kind: 'RECONCILED' as const,
        payStatus: 'SUCCESS',
        invStatus: 'PAID',
        reconciledAmount: parsedGatewayAmount.amountVND,
        invoice: updatedInvoice,
        branchId: lockedSession.branchId,
        tableId: lockedSession.tableId,
        tableCode: lockedTable?.code || 'B01',
        openedById: lockedSession.openedById,
      };
    });

    payment.status = txResult.payStatus as any;
    payment.invoice.status = txResult.invStatus as any;

    if (txResult.kind === 'BLOCKED') {
      return {
        reconciled: false,
        blocked: true,
        status: payment.status,
        invoiceStatus: payment.invoice.status,
        message: `Không thể chuyển PAID vì trạng thái hóa đơn là ${payment.invoice.status}`,
        payment,
      };
    }

    if (txResult.kind === 'ALREADY_PAID_BY_OTHER') {
      return {
        reconciled: false,
        blocked: true,
        status: payment.status,
        invoiceStatus: 'PAID',
        message: 'Hóa đơn đã được thanh toán bằng giao dịch khác',
        payment,
      };
    }

    if (txResult.kind === 'IDEMPOTENT') {
      return {
        reconciled: true,
        idempotent: true,
        status: 'SUCCESS',
        invoiceStatus: 'PAID',
        message: 'Giao dịch đã được đối soát thành công trước đó (Idempotent)',
        payment,
      };
    }

    // D-3: Chỉ phát realtime event SAU khi transaction commit thành công (không phát khi rollback/idempotent/blocked)
    realtimeEvents.notifyPaymentCompleted({
      invoice: txResult.invoice,
      branchId: txResult.branchId,
      tableId: txResult.tableId,
      tableCode: txResult.tableCode,
      userId: txResult.openedById,
    });

    return {
      reconciled: true,
      status: 'SUCCESS',
      invoiceStatus: 'PAID',
      message: 'Đối soát và xác nhận thanh toán thành công từ cổng thanh toán',
      payment,
    };
  }

  /**
   * MCH-01: Khởi tạo URL thanh toán VNPay 2.1.0 an toàn.
   * - Số tiền lấy hoàn toàn từ Invoice trong PostgreSQL (không tin tưởng Frontend).
   * - Kiểm tra quyền chi nhánh, trạng thái Invoice & Payment đang chờ dưới khóa FOR UPDATE.
   * - Tuyệt đối KHÔNG chuyển Invoice sang PAID khi mới tạo URL.
   */
  async createVNPayPayment(
    input: {
      invoiceId?: string;
      invoiceNumber?: string;
      sessionId?: string;
      voucherCode?: string;
      bankCode?: string;
      ipAddress?: string;
    },
    user?: { userId: string; role: string; branchId?: string | null; email?: string }
  ) {
    if (!user) {
      throw new UnauthorizedError('Vui lòng đăng nhập để khởi tạo thanh toán VNPay');
    }

    let invoiceId = typeof input.invoiceId === 'string' ? input.invoiceId.trim() : '';
    const invoiceNumber = typeof input.invoiceNumber === 'string' ? input.invoiceNumber.trim() : '';
    const sessionId = typeof input.sessionId === 'string' ? input.sessionId.trim() : '';
    if (!invoiceId && !invoiceNumber && !sessionId) {
      throw new BadRequestError(
        'Vui lòng cung cấp invoiceId, invoiceNumber hoặc sessionId để tạo thanh toán VNPay'
      );
    }

    const gateway = getPaymentGateway('VNPAY') as any;

    return prisma.$transaction(async (tx) => {
      // Nếu khởi tạo từ sessionId (tại màn hình POS thu ngân) và chưa có Invoice -> tạo Invoice PENDING theo dữ liệu DB
      if (!invoiceId && !invoiceNumber && sessionId) {
        const lockedSessions: any[] = await tx.$queryRaw`
          SELECT id, "branchId", "tableId", "reservationId", "openedById", status
          FROM "ServiceSession"
          WHERE id = ${sessionId}
          FOR UPDATE
        `;
        if (!lockedSessions || lockedSessions.length === 0) {
          throw new NotFoundError('Không tìm thấy phiên phục vụ để tạo thanh toán VNPay');
        }
        const lockedSession = lockedSessions[0];
        assertStaffBranchAccess(
          user,
          lockedSession.branchId,
          'Bạn không có quyền khởi tạo thanh toán VNPay cho chi nhánh khác'
        );

        const existingInv = await tx.invoice.findUnique({ where: { sessionId } });
        if (existingInv) {
          invoiceId = existingInv.id;
        } else {
          const [resRow, sessionOrders] = await Promise.all([
            lockedSession.reservationId
              ? tx.reservation.findUnique({
                  where: { id: lockedSession.reservationId },
                  select: { depositPaid: true, depositAmount: true },
                })
              : Promise.resolve(null),
            tx.order.findMany({
              where: { sessionId },
              include: { orderItems: true },
            }),
          ]);

          const pendingItems = sessionOrders.flatMap((o) =>
            o.orderItems.filter((it) => it.status === 'PENDING')
          );
          if (pendingItems.length > 0) {
            throw new BadRequestError(
              `Phiên phục vụ vẫn còn ${pendingItems.length} món đang chờ chế biến. Vui lòng xác nhận hoặc hủy trước khi thanh toán.`
            );
          }

          let subtotal = 0;
          let activeItemCount = 0;
          for (const ord of sessionOrders) {
            for (const itm of ord.orderItems) {
              if (itm.status !== 'CANCELLED') {
                activeItemCount += itm.quantity;
                subtotal += Number(itm.itemPrice) * itm.quantity;
              }
            }
          }
          if (sessionOrders.length === 0 || activeItemCount === 0) {
            throw new BadRequestError(
              'Không thể khởi tạo thanh toán VNPay cho đơn hàng trống chưa có món hợp lệ'
            );
          }

          const rates = await this.getBranchRates(tx as any, lockedSession.branchId);
          const subtotalDec = new Prisma.Decimal(subtotal);
          const depositDeducted = resRow && resRow.depositPaid ? Number(resRow.depositAmount) : 0;
          const taxAmount = Math.round(Number(subtotalDec.mul(rates.taxRate).toString()));
          const serviceFeeAmount = Math.round(Number(subtotalDec.mul(rates.serviceFeeRate).toString()));

          let discountAmount = 0;
          let claimedVoucherId: string | null = null;
          if (input.voucherCode && input.voucherCode.trim()) {
            const codeUpper = input.voucherCode.trim().toUpperCase();
            const now = new Date();
            const dbVoucher = await tx.voucher.findFirst({
              where: {
                code: codeUpper,
                isActive: true,
                startDate: { lte: now },
                endDate: { gte: now },
              },
            });
            if (!dbVoucher) {
              throw new BadRequestError(`Mã giảm giá "${codeUpper}" không tồn tại hoặc đã hết hạn`);
            }
            if (subtotal < Number(dbVoucher.minOrderValue)) {
              throw new BadRequestError(
                `Giá trị đơn hàng chưa đạt mức tối thiểu (${Number(dbVoucher.minOrderValue).toLocaleString('vi-VN')}đ) để áp dụng mã "${codeUpper}"`
              );
            }
            const claimedCount = await tx.$executeRaw`
              UPDATE "Voucher"
              SET "usedCount" = "usedCount" + 1
              WHERE id = ${dbVoucher.id}
                AND "isActive" = true
                AND "usedCount" < "maxUsage"
            `;
            if (Number(claimedCount) === 0) {
              throw new BadRequestError(`Mã giảm giá "${codeUpper}" đã hết lượt sử dụng`);
            }
            claimedVoucherId = dbVoucher.id;
            if (dbVoucher.discountPercent) {
              discountAmount = Math.min(
                Math.round((subtotal * dbVoucher.discountPercent) / 100),
                dbVoucher.maxDiscount ? Number(dbVoucher.maxDiscount) : Infinity
              );
            } else if (dbVoucher.discountAmount) {
              discountAmount = Number(dbVoucher.discountAmount);
            }
          }

          const finalAmount = Math.max(
            0,
            subtotal + taxAmount + serviceFeeAmount - discountAmount - depositDeducted
          );

          let validCashierId: string | null = null;
          if (user.userId) {
            const u = await tx.user.findUnique({ where: { id: user.userId }, select: { id: true } });
            if (u) validCashierId = u.id;
          }

          const newInvNumber = `INV-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Date.now().toString().slice(-4)}`;
          const createdInv = await tx.invoice.create({
            data: {
              sessionId,
              invoiceNumber: newInvNumber,
              subtotal,
              taxAmount,
              serviceFeeAmount,
              discountAmount,
              depositDeducted,
              finalAmount,
              status: 'PENDING',
              cashierId: validCashierId,
              paymentMethod: 'VNPAY',
            },
          });
          if (claimedVoucherId) {
            await tx.voucherUsage.create({
              data: {
                voucherId: claimedVoucherId,
                invoiceId: createdInv.id,
                userId: validCashierId || lockedSession.openedById || null,
              },
            });
          }
          invoiceId = createdInv.id;
        }
      }
      // 1. Khóa bi quan dòng Invoice để chống khởi tạo đồng thời 2 giao dịch PENDING
      const lockedRows: any[] = invoiceId
        ? await tx.$queryRaw`
            SELECT id, "invoiceNumber", "sessionId", "finalAmount", status, "paymentMethod"
            FROM "Invoice"
            WHERE id = ${invoiceId}
            FOR UPDATE
          `
        : await tx.$queryRaw`
            SELECT id, "invoiceNumber", "sessionId", "finalAmount", status, "paymentMethod"
            FROM "Invoice"
            WHERE "invoiceNumber" = ${invoiceNumber}
            FOR UPDATE
          `;

      if (!lockedRows || lockedRows.length === 0) {
        throw new NotFoundError('Không tìm thấy hóa đơn để khởi tạo thanh toán VNPay');
      }

      const lockedInv = lockedRows[0];

      // 2. Xác minh phạm vi chi nhánh (Fail-Closed)
      const session = await tx.serviceSession.findUnique({
        where: { id: lockedInv.sessionId },
        select: { id: true, branchId: true },
      });
      if (!session) {
        throw new NotFoundError('Không tìm thấy phiên phục vụ gắn với hóa đơn');
      }
      assertStaffBranchAccess(
        user,
        session.branchId,
        'Bạn không có quyền khởi tạo thanh toán VNPay cho hóa đơn của chi nhánh khác'
      );

      // 3. Kiểm tra trạng thái Invoice đủ điều kiện thanh toán
      if (lockedInv.status === 'PAID') {
        throw new BadRequestError('Hóa đơn đã được thanh toán, không thể tạo giao dịch VNPay mới');
      }
      if (lockedInv.status !== 'PENDING') {
        throw new BadRequestError(
          `Hóa đơn đang ở trạng thái ${lockedInv.status}, không đủ điều kiện thanh toán VNPay`
        );
      }

      // 4. Khóa và kiểm tra các Payment hiện có của Invoice
      const existingPayments: Array<{ id: string; transactionCode: string; status: string }> =
        await tx.$queryRaw`
          SELECT id, "transactionCode", status
          FROM "Payment"
          WHERE "invoiceId" = ${lockedInv.id}
          FOR UPDATE
        `;

      if (existingPayments.some((p) => p.status === 'SUCCESS')) {
        throw new BadRequestError('Hóa đơn đã có giao dịch thanh toán thành công');
      }
      const activePending = existingPayments.find((p) => p.status === 'PENDING');
      if (activePending) {
        throw new ConflictError(
          `Hóa đơn đang có giao dịch VNPay chờ xử lý (${activePending.transactionCode}), không tạo giao dịch trùng lặp`
        );
      }

      // Cho phép chuyển hóa đơn PENDING chưa thanh toán (VD: đang để CASH/CREDIT_CARD) sang VNPAY
      if (lockedInv.paymentMethod !== 'VNPAY') {
        await tx.invoice.update({
          where: { id: lockedInv.id },
          data: { paymentMethod: 'VNPAY' },
        });
      }

      // 5. Đọc số tiền gốc từ DB (tuyệt đối không tin Frontend)
      const amountNormalized = normalizeExactDecimalString(lockedInv.finalAmount);
      const parsedAmount = parseStrictExactVndAmount(amountNormalized);
      if (!parsedAmount.valid) {
        throw new BadRequestError(
          parsedAmount.reason || 'Số tiền hóa đơn không hợp lệ để khởi tạo thanh toán VNPay'
        );
      }

      // 6. Gọi VNPayGatewayProvider.createPayment() — fail-closed nếu thiếu env hoặc provider lỗi
      const modeMeta = this.getGatewayModeMetadata('VNPAY');
      const created = await gateway.createPayment({
        invoiceNumber: lockedInv.invoiceNumber,
        amount: parsedAmount.amountVND,
        orderInfo: `Thanh toan hoa don ${lockedInv.invoiceNumber}`,
        ipAddress: input.ipAddress || '127.0.0.1',
        bankCode: input.bankCode,
      });

      // 7. Lưu Payment PENDING (KHÔNG đổi Invoice sang PAID!)
      const payment = await tx.payment.create({
        data: {
          invoiceId: lockedInv.id,
          transactionCode: created.transactionCode,
          amount: lockedInv.finalAmount,
          paymentMethod: 'VNPAY',
          status: 'PENDING',
          idempotencyKey: `VNPAY-INIT-${lockedInv.id}-${created.transactionCode}`,
          gatewayResponse: {
            vnp_TxnRef: lockedInv.invoiceNumber,
            vnp_CreateDate: created.createDate,
            vnp_ExpireDate: created.expireDate,
            initiatedBy: user.userId,
            gatewayMode: modeMeta.gatewayMode,
            isSandbox: modeMeta.isSandbox,
          },
        },
      });

      return {
        invoiceId: lockedInv.id,
        invoiceNumber: lockedInv.invoiceNumber,
        paymentId: payment.id,
        transactionCode: payment.transactionCode,
        amount: parsedAmount.amountVND,
        status: 'PENDING',
        paymentUrl: created.paymentUrl,
        createDate: created.createDate,
        expireDate: created.expireDate,
        gatewayMode: modeMeta.gatewayMode,
        isSandbox: modeMeta.isSandbox,
        gatewayNotice: modeMeta.isSandbox ? VNPAY_SANDBOX_NOTICE : null,
      };
    });
  }

  /**
   * MCH-02: Xử lý VNPay IPN chuẩn 2.1.0 (GET query params -> HTTP 200 JSON { RspCode, Message }).
   * Tái sử dụng 100% lớp xác minh chữ ký, khóa FOR UPDATE, idempotency và AuditLog của Wave 1.
   */
  async handleVNPayIPN(queryParams: Record<string, any>): Promise<{ RspCode: string; Message: string }> {
    try {
      const result: any = await this.processGatewayWebhook('VNPAY', queryParams);
      if (result?.code === '00' && result?.success) {
        return { RspCode: '00', Message: 'Confirm Success' };
      }
      if (result?.code === '04') {
        return { RspCode: '04', Message: 'Invalid Amount' };
      }
      if (result?.code === '02') {
        return { RspCode: '02', Message: 'Order already confirmed' };
      }
      // Khi giao dịch VNPay hợp lệ chữ ký + đúng hóa đơn + đúng số tiền nhưng khách hủy/thất bại tại cổng (code === '01' từ processGatewayWebhook):
      // Đã ghi nhận Payment = FAILED và giữ Invoice = PENDING -> trả RspCode '00' để VNPay xác nhận đã tiếp nhận IPN.
      if (result?.code === '01' && result?.invoiceId) {
        return { RspCode: '00', Message: 'Confirm Success' };
      }
      return { RspCode: '99', Message: 'Unknown error' };
    } catch (err: any) {
      const msg = String(err?.message || '');
      if (err instanceof NotFoundError || msg.includes('Không tìm thấy hóa đơn')) {
        return { RspCode: '01', Message: 'Order not found' };
      }
      if (
        msg.includes('Chữ ký') ||
        msg.includes('vnp_SecureHash') ||
        msg.includes('vnp_TmnCode') ||
        msg.includes('credentials') ||
        msg.includes('HTTP Parameter Pollution') ||
        msg.includes('Payload webhook không hợp lệ')
      ) {
        return { RspCode: '97', Message: 'Invalid Signature' };
      }
      if (msg.includes('Số tiền') || msg.includes('vnp_Amount')) {
        return { RspCode: '04', Message: 'Invalid Amount' };
      }
      if (
        msg.includes('trạng thái kết thúc') ||
        msg.includes('đã được thanh toán') ||
        msg.includes('đã thanh toán') ||
        msg.includes('không đồng bộ') ||
        msg.includes('không khớp với giao dịch') ||
        msg.includes('không khớp với hóa đơn')
      ) {
        return { RspCode: '02', Message: 'Order already confirmed' };
      }
      logger.error('❌ [VNPAY IPN] Unexpected error: ' + msg);
      return { RspCode: '99', Message: 'Unknown error' };
    }
  }

  /**
   * MCH-03: Xác minh VNPay Return URL (CHỈ ĐỌC — tuyệt đối không cập nhật Payment/Invoice/AuditLog).
   * Trạng thái hiển thị luôn đọc từ PostgreSQL, không tin tưởng vnp_ResponseCode trên URL để kết luận PAID.
   */
  async verifyVNPayReturn(
    queryParams: Record<string, any>,
    user?: { userId: string; role: string; branchId?: string | null }
  ) {
    if (!user) {
      throw new UnauthorizedError('Vui lòng đăng nhập để xem kết quả giao dịch');
    }

    const gateway = getPaymentGateway('VNPAY');
    const verification = gateway.verifyWebhook(queryParams);

    if (!verification.isValid) {
      return {
        valid: false,
        status: 'INVALID' as const,
        message: 'Giao dịch không hợp lệ',
        invoiceNumber: null,
        transactionCode: null,
        amount: null,
      };
    }

    const invNumber = (verification.invoiceNumber || queryParams?.vnp_TxnRef || '').trim();
    if (!invNumber) {
      return {
        valid: false,
        status: 'INVALID' as const,
        message: 'Giao dịch không hợp lệ',
        invoiceNumber: null,
        transactionCode: null,
        amount: null,
      };
    }

    // Read-only DB lookup
    const invoice = await prisma.invoice.findUnique({
      where: { invoiceNumber: invNumber },
      include: {
        session: {
          include: {
            reservation: { select: { userId: true } },
          },
        },
        payments: {
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!invoice) {
      return {
        valid: false,
        status: 'INVALID' as const,
        message: 'Giao dịch không hợp lệ',
        invoiceNumber: null,
        transactionCode: null,
        amount: null,
      };
    }

    // Kiểm soát quyền xem giao dịch (không lộ giao dịch của người/chi nhánh khác)
    if (user.role === 'CUSTOMER') {
      const isOwner =
        invoice.session?.openedById === user.userId ||
        invoice.session?.reservation?.userId === user.userId;
      if (!isOwner) {
        throw new ForbiddenError('Bạn không có quyền xem kết quả giao dịch này');
      }
    } else if (user.role !== 'SUPER_ADMIN') {
      assertStaffBranchAccess(
        user,
        invoice.session?.branchId,
        'Bạn không có quyền xem kết quả giao dịch của chi nhánh khác'
      );
    }

    // Đối chiếu chính xác số tiền từ Return URL với số tiền hóa đơn trong DB
    const expectedDec = normalizeExactDecimalString(invoice.finalAmount);
    const providedDec = normalizeExactDecimalString(verification.amount);
    if (!expectedDec || !providedDec || expectedDec !== providedDec) {
      return {
        valid: false,
        status: 'INVALID' as const,
        message: 'Giao dịch không hợp lệ',
        invoiceNumber: invoice.invoiceNumber,
        transactionCode: verification.transactionCode || null,
        amount: Number(invoice.finalAmount),
      };
    }

    const txnCode =
      verification.transactionCode || invoice.payments[0]?.transactionCode || null;
    const latestPayment =
      invoice.payments.find((p) => p.transactionCode === txnCode) || invoice.payments[0];
    const modeMeta = this.getGatewayModeMetadata('VNPAY');
    const isTxSandbox =
      modeMeta.isSandbox ||
      Boolean(latestPayment?.gatewayResponse && (latestPayment.gatewayResponse as any)?.isSandbox === true);

    // Trạng thái CHỈ đọc từ DB (nếu IPN chưa về thì hiển thị PENDING — Đang chờ xác nhận)
    if (invoice.status === 'PAID') {
      return {
        valid: true,
        status: 'PAID' as const,
        message: 'Thanh toán thành công',
        invoiceNumber: invoice.invoiceNumber,
        transactionCode: txnCode,
        amount: Number(invoice.finalAmount),
        gatewayMode: modeMeta.gatewayMode,
        isSandbox: isTxSandbox,
        gatewayNotice: isTxSandbox ? VNPAY_SANDBOX_NOTICE : null,
      };
    }

    if (
      invoice.status === 'REFUNDED' ||
      invoice.status === 'CANCELLED' ||
      latestPayment?.status === 'FAILED' ||
      latestPayment?.status === 'REFUNDED'
    ) {
      return {
        valid: true,
        status: 'FAILED' as const,
        message: 'Thanh toán thất bại',
        invoiceNumber: invoice.invoiceNumber,
        transactionCode: txnCode,
        amount: Number(invoice.finalAmount),
        gatewayMode: modeMeta.gatewayMode,
        isSandbox: isTxSandbox,
        gatewayNotice: isTxSandbox ? VNPAY_SANDBOX_NOTICE : null,
      };
    }

    return {
      valid: true,
      status: 'PENDING' as const,
      message: 'Đang chờ xác nhận',
      invoiceNumber: invoice.invoiceNumber,
      transactionCode: txnCode,
      amount: Number(invoice.finalAmount),
      gatewayMode: modeMeta.gatewayMode,
      isSandbox: isTxSandbox,
      gatewayNotice: isTxSandbox ? VNPAY_SANDBOX_NOTICE : null,
    };
  }
  /**
   * MCH-04: Đối soát giao dịch VNPay qua QueryDR API 2.1.0.
   * Tái sử dụng trực tiếp reconcilePayment() (Single Source of Truth), bổ sung tìm theo invoiceId, rate-limit và AuditLog.
   */
  async reconcileVNPayPayment(
    input: { transactionCode?: string; invoiceId?: string; ipAddress?: string },
    user?: { userId: string; email?: string; role: string; branchId?: string | null }
  ) {
    if (!user) {
      throw new UnauthorizedError('Vui lòng đăng nhập để đối soát giao dịch VNPay');
    }

    let txnCode = typeof input.transactionCode === 'string' ? input.transactionCode.trim() : '';
    const invoiceId = typeof input.invoiceId === 'string' ? input.invoiceId.trim() : '';

    if (!txnCode && !invoiceId) {
      throw new BadRequestError('Vui lòng cung cấp transactionCode hoặc invoiceId để đối soát giao dịch VNPay');
    }

    if (!txnCode && invoiceId) {
      const latestPayment = await prisma.payment.findFirst({
        where: { invoiceId, paymentMethod: 'VNPAY' },
        orderBy: { createdAt: 'desc' },
      });
      if (!latestPayment) {
        throw new NotFoundError('Không tìm thấy giao dịch VNPay thuộc hóa đơn này để đối soát');
      }
      txnCode = latestPayment.transactionCode;
    }

    // Giới hạn tần suất đối soát hợp lý cho cùng 1 giao dịch
    const defaultCooldown = process.env.NODE_ENV === 'test' ? 0 : 3000;
    const cooldownMs =
      process.env.VNPAY_RECONCILE_COOLDOWN_MS !== undefined
        ? Number(process.env.VNPAY_RECONCILE_COOLDOWN_MS)
        : defaultCooldown;
    if (cooldownMs > 0) {
      const now = Date.now();
      const lastCall = reconcileLastCallByTxn.get(txnCode) || 0;
      if (now - lastCall < cooldownMs) {
        throw new BadRequestError(
          'Giao dịch vừa được đối soát. Vui lòng đợi vài giây trước khi truy vấn lại.'
        );
      }
      reconcileLastCallByTxn.set(txnCode, now);
    }

    const result = await this.reconcilePayment(
      txnCode,
      user.branchId ?? null,
      user.role ?? null,
      user.userId ?? null,
      user.email ?? null,
      input.ipAddress
    );

    // Ghi nhận AuditLog cho các lần đối soát chỉ đọc / chưa chốt (SUCCESS và FAILED đã ghi nguyên tử trong transaction)
    if (!result.reconciled && result.payment?.id) {
      await recordAuditLog({
        userId: user.userId,
        userEmail: user.email,
        action: 'RECONCILE_PAYMENT_CHECKED',
        entity: 'Payment',
        entityId: result.payment.id,
        newValues: {
          actorType: 'USER_RECONCILE',
          gateway: 'VNPAY',
          transactionCode: txnCode,
          status: result.status,
          message: result.message,
          timestamp: new Date().toISOString(),
        },
      });
    }

    return result;
  }

  /**
   * MCH-05: Hoàn tiền toàn phần qua VNPay 2.1.0 (vnp_Command = 'refund', vnp_TransactionType = '02').
   * - Không tin tưởng amount từ Frontend — lấy hoàn toàn từ Payment/Invoice trong DB.
   * - Khóa bi quan FOR UPDATE & đánh dấu refundPending trước khi gọi VNPay để chống double refund đồng thời.
   * - Timeout / lỗi mạng -> giữ trạng thái PENDING_VERIFICATION (chờ đối soát, không tự đánh dấu FAILED hay REFUNDED).
   * - Ghi AuditLog nguyên tử cho mọi kết quả.
   */
  async refundVNPayPayment(
    input: {
      paymentId?: string;
      transactionCode?: string;
      invoiceId?: string;
      reason?: string;
      ipAddress?: string;
    },
    user?: { userId: string; email?: string; role: string; branchId?: string | null }
  ) {
    if (!user) {
      throw new UnauthorizedError('Vui lòng đăng nhập để thực hiện hoàn tiền VNPay');
    }

    const paymentId = typeof input.paymentId === 'string' ? input.paymentId.trim() : '';
    const transactionCode = typeof input.transactionCode === 'string' ? input.transactionCode.trim() : '';
    const invoiceId = typeof input.invoiceId === 'string' ? input.invoiceId.trim() : '';
    const reason = (typeof input.reason === 'string' ? input.reason.trim() : '') || 'Hoàn tiền toàn phần qua VNPay';

    if (!paymentId && !transactionCode && !invoiceId) {
      throw new BadRequestError(
        'Vui lòng cung cấp paymentId, transactionCode hoặc invoiceId để hoàn tiền VNPay'
      );
    }

    const gateway = getPaymentGateway('VNPAY');
    if (!gateway.refundTransaction) {
      throw new BadRequestError('Cổng thanh toán VNPay chưa hỗ trợ hoàn tiền');
    }

    // Giai đoạn 1: Khóa bi quan Payment & Invoice, kiểm tra điều kiện và đánh dấu refundPending chống double refund
    const reserved = await prisma.$transaction(async (tx) => {
      let targetPaymentId = paymentId;
      if (!targetPaymentId && transactionCode) {
        const found = await tx.payment.findUnique({
          where: { transactionCode },
          select: { id: true },
        });
        if (!found) {
          throw new NotFoundError('Không tìm thấy giao dịch VNPay theo mã giao dịch đã cung cấp');
        }
        targetPaymentId = found.id;
      } else if (!targetPaymentId && invoiceId) {
        const found = await tx.payment.findFirst({
          where: { invoiceId, paymentMethod: 'VNPAY' },
          orderBy: { createdAt: 'desc' },
          select: { id: true },
        });
        if (!found) {
          throw new NotFoundError('Không tìm thấy giao dịch VNPay thuộc hóa đơn này để hoàn tiền');
        }
        targetPaymentId = found.id;
      }

      const lockedPayments: Array<{
        id: string;
        invoiceId: string;
        transactionCode: string;
        amount: any;
        paymentMethod: string;
        status: string;
        gatewayResponse: any;
        createdAt: Date;
      }> = await tx.$queryRaw`
        SELECT id, "invoiceId", "transactionCode", amount, "paymentMethod", status, "gatewayResponse", "createdAt"
        FROM "Payment"
        WHERE id = ${targetPaymentId}
        FOR UPDATE
      `;
      if (!lockedPayments || lockedPayments.length === 0) {
        throw new NotFoundError('Không tìm thấy giao dịch thanh toán để hoàn tiền');
      }
      const lockedPay = lockedPayments[0];

      const lockedInvoices: Array<{
        id: string;
        invoiceNumber: string;
        sessionId: string;
        finalAmount: any;
        status: string;
        branchId: string;
      }> = await tx.$queryRaw`
        SELECT i.id, i."invoiceNumber", i."sessionId", i."finalAmount", i.status, s."branchId"
        FROM "Invoice" i
        JOIN "ServiceSession" s ON s.id = i."sessionId"
        WHERE i.id = ${lockedPay.invoiceId}
        FOR UPDATE OF i
      `;
      if (!lockedInvoices || lockedInvoices.length === 0) {
        throw new NotFoundError('Không tìm thấy hóa đơn gắn với giao dịch thanh toán');
      }
      const lockedInv = lockedInvoices[0];

      // Kiểm tra phạm vi chi nhánh (Fail-Closed)
      assertStaffBranchAccess(
        user,
        lockedInv.branchId,
        'Bạn không có quyền hoàn tiền giao dịch của chi nhánh khác'
      );

      if (lockedPay.paymentMethod !== 'VNPAY') {
        throw new BadRequestError('Chỉ hỗ trợ hoàn tiền qua cổng VNPay cho giao dịch phương thức VNPAY');
      }

      if (lockedPay.status === 'REFUNDED' || lockedInv.status === 'REFUNDED') {
        throw new BadRequestError('Giao dịch đã được hoàn tiền trước đó, không thể hoàn tiền lặp');
      }

      if (lockedPay.status === 'PENDING') {
        throw new BadRequestError('Không thể hoàn tiền giao dịch đang ở trạng thái chờ thanh toán (PENDING)');
      }

      if (lockedPay.status === 'FAILED') {
        throw new BadRequestError('Không thể hoàn tiền giao dịch đã thất bại (FAILED)');
      }

      if (lockedPay.status !== 'SUCCESS' || lockedInv.status !== 'PAID') {
        throw new BadRequestError(
          `Chỉ cho phép hoàn tiền giao dịch đã xác nhận thành công (Payment=${lockedPay.status}, Invoice=${lockedInv.status})`
        );
      }

      const rawGw =
        lockedPay.gatewayResponse && typeof lockedPay.gatewayResponse === 'object'
          ? (lockedPay.gatewayResponse as Record<string, any>)
          : {};

      if (rawGw.refundPending === true) {
        throw new ConflictError(
          `Giao dịch đang có yêu cầu hoàn tiền chờ xử lý (${rawGw.refundRequestId || 'PENDING'}), không gửi trùng lặp`
        );
      }

      // Đọc số tiền gốc tuyệt đối từ DB và kiểm tra khớp giữa Payment và Invoice
      const payAmtStr = normalizeExactDecimalString(lockedPay.amount);
      const invAmtStr = normalizeExactDecimalString(lockedInv.finalAmount);
      const parsedPayAmt = parseStrictExactVndAmount(payAmtStr);
      if (!parsedPayAmt.valid || !invAmtStr || payAmtStr !== invAmtStr) {
        throw new BadRequestError(
          'Số tiền giao dịch không khớp với hóa đơn gốc, từ chối thực hiện hoàn tiền'
        );
      }

      const nowDate = new Date();
      const refundRequestId = `RFD${formatVNPayDateGMT7(nowDate)}${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      const originalTxDate =
        typeof rawGw.vnp_PayDate === 'string' && /^\d{14}$/.test(rawGw.vnp_PayDate)
          ? rawGw.vnp_PayDate
          : typeof rawGw.vnp_CreateDate === 'string' && /^\d{14}$/.test(rawGw.vnp_CreateDate)
          ? rawGw.vnp_CreateDate
          : formatVNPayDateGMT7(lockedPay.createdAt);

      const updatedGw = {
        ...rawGw,
        refundPending: true,
        refundRequestId,
        refundInitiatedAt: nowDate.toISOString(),
        refundInitiatedBy: user.email || user.userId,
        refundReason: reason,
      };

      await tx.payment.update({
        where: { id: lockedPay.id },
        data: { gatewayResponse: updatedGw },
      });

      return {
        paymentId: lockedPay.id,
        invoiceId: lockedInv.id,
        invoiceNumber: lockedInv.invoiceNumber,
        branchId: lockedInv.branchId,
        transactionCode: lockedPay.transactionCode,
        amountVND: parsedPayAmt.amountVND,
        originalTxDate,
        refundRequestId,
      };
    });

    // Giai đoạn 2: Gọi VNPay 2.1.0 Refund API bên ngoài khóa DB
    const refundResult = await gateway.refundTransaction({
      invoiceNumber: reserved.invoiceNumber,
      transactionCode: reserved.transactionCode,
      amountVND: reserved.amountVND,
      transactionDate: reserved.originalTxDate,
      createdBy: user.email || user.userId,
      reason,
      requestId: reserved.refundRequestId,
      ipAddress: input.ipAddress || '127.0.0.1',
    });

    // Giai đoạn 3: Cập nhật trạng thái cuối cùng & ghi AuditLog nguyên tử
    const outcome = await prisma.$transaction(async (tx) => {
      const lockedPayments: Array<{ id: string; status: string; gatewayResponse: any }> =
        await tx.$queryRaw`
          SELECT id, status, "gatewayResponse" FROM "Payment" WHERE id = ${reserved.paymentId} FOR UPDATE
        `;
      const currentGw =
        lockedPayments[0]?.gatewayResponse && typeof lockedPayments[0].gatewayResponse === 'object'
          ? (lockedPayments[0].gatewayResponse as Record<string, any>)
          : {};

      let validUserId: string | null = null;
      if (user.userId) {
        const u = await tx.user.findUnique({ where: { id: user.userId }, select: { id: true } });
        if (u) validUserId = u.id;
      }

      if (refundResult.status === 'REFUNDED' && refundResult.verified) {
        await tx.payment.update({
          where: { id: reserved.paymentId },
          data: {
            status: 'REFUNDED',
            gatewayResponse: {
              ...currentGw,
              refundPending: false,
              refundedAt: new Date().toISOString(),
              refundResponse: refundResult.rawResponse || null,
            },
          },
        });
        await tx.invoice.update({
          where: { id: reserved.invoiceId },
          data: { status: 'REFUNDED' },
        });
        const loyaltyClawback = await clawbackLoyaltyPointsOnRefundInTx(tx, {
          invoiceId: reserved.invoiceId,
          invoiceNumber: reserved.invoiceNumber,
          refundedAmountVnd: reserved.amountVND,
          originalFinalAmountVnd: reserved.amountVND,
          reason,
          refundReference: reserved.refundRequestId,
        });
        await tx.auditLog.create({
          data: {
            userId: validUserId,
            userEmail: user.email || null,
            action: 'VNPAY_REFUND_SUCCESS',
            entity: 'Payment',
            entityId: reserved.paymentId,
            newValues: {
              actorType: 'USER_REFUND',
              gateway: 'VNPAY',
              requestId: reserved.refundRequestId,
              invoiceNumber: reserved.invoiceNumber,
              transactionCode: reserved.transactionCode,
              branchId: reserved.branchId,
              amount: reserved.amountVND,
              loyaltyPointsAdjusted: loyaltyClawback?.pointsDelta || 0,
              reason,
              status: 'REFUNDED',
              timestamp: new Date().toISOString(),
            },
          },
        });

        return {
          ok: true as const,
          payload: {
            refunded: true,
            status: 'REFUNDED' as const,
            pendingVerification: false,
            requestId: reserved.refundRequestId,
            invoiceId: reserved.invoiceId,
            invoiceNumber: reserved.invoiceNumber,
            transactionCode: reserved.transactionCode,
            amount: reserved.amountVND,
            message: 'Hoàn tiền toàn phần qua VNPay thành công',
          },
        };
      }

      if (refundResult.status === 'PENDING_VERIFICATION') {
        // Timeout / mất kết nối -> GIỮ refundPending = true để chặn gửi lặp mù quáng và cho phép đối soát lại
        await tx.payment.update({
          where: { id: reserved.paymentId },
          data: {
            gatewayResponse: {
              ...currentGw,
              refundPending: true,
              refundVerificationRequired: true,
              refundLastNote: refundResult.reason,
              refundLastCheckedAt: new Date().toISOString(),
            },
          },
        });
        await tx.auditLog.create({
          data: {
            userId: validUserId,
            userEmail: user.email || null,
            action: 'VNPAY_REFUND_PENDING_VERIFICATION',
            entity: 'Payment',
            entityId: reserved.paymentId,
            newValues: {
              actorType: 'USER_REFUND',
              gateway: 'VNPAY',
              requestId: reserved.refundRequestId,
              invoiceNumber: reserved.invoiceNumber,
              transactionCode: reserved.transactionCode,
              branchId: reserved.branchId,
              amount: reserved.amountVND,
              reason,
              status: 'PENDING_VERIFICATION',
              note: refundResult.reason,
              timestamp: new Date().toISOString(),
            },
          },
        });

        return {
          ok: true as const,
          payload: {
            refunded: false,
            status: 'PENDING_VERIFICATION' as const,
            pendingVerification: true,
            requestId: reserved.refundRequestId,
            invoiceId: reserved.invoiceId,
            invoiceNumber: reserved.invoiceNumber,
            transactionCode: reserved.transactionCode,
            amount: reserved.amountVND,
            message: refundResult.reason,
          },
        };
      }

      // VNPay từ chối rõ ràng hoặc chữ ký phản hồi không hợp lệ -> mở khóa refundPending, giữ nguyên Payment = SUCCESS
      await tx.payment.update({
        where: { id: reserved.paymentId },
        data: {
          gatewayResponse: {
            ...currentGw,
            refundPending: false,
            refundLastError: refundResult.reason,
            refundFailedAt: new Date().toISOString(),
          },
        },
      });
      await tx.auditLog.create({
        data: {
          userId: validUserId,
          userEmail: user.email || null,
          action: 'VNPAY_REFUND_FAILED',
          entity: 'Payment',
          entityId: reserved.paymentId,
          newValues: {
            actorType: 'USER_REFUND',
            gateway: 'VNPAY',
            requestId: reserved.refundRequestId,
            invoiceNumber: reserved.invoiceNumber,
            transactionCode: reserved.transactionCode,
            branchId: reserved.branchId,
            amount: reserved.amountVND,
            reason,
            status: refundResult.status,
            error: refundResult.reason,
            timestamp: new Date().toISOString(),
          },
        },
      });

      return { ok: false as const, errorMessage: refundResult.reason };
    });

    if (!outcome.ok) {
      throw new BadRequestError(outcome.errorMessage);
    }

    return outcome.payload;
  }
}

export const invoiceService = new InvoiceService();
