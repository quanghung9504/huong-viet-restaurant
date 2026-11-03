import { prisma, isPersistentDatabaseRequired } from '../../lib/prisma.js';
import { inMemoryDB } from '../../lib/mockData.js';
import { BadRequestError, NotFoundError, ForbiddenError } from '../../lib/errors.js';
import { realtimeEvents } from '../../realtime/socket.js';
import { recordAuditLog } from '../../lib/audit.js';
import { logger } from '../../lib/logger.js';
import { getPaymentGateway } from './paymentGateway.js';

export class InvoiceService {
  async calculateBill(sessionId: string, voucherCode?: string, user?: any) {
    let subtotal = 0;
    let depositDeducted = 0;
    let tableCode = 'B01';
    let branchId = 'branch-001';
    let sessionFound = false;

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
        if (user?.role === 'CUSTOMER') {
          const isOwner =
            session.openedById === user.userId ||
            (session.reservation && session.reservation.userId === user.userId);
          if (!isOwner) {
            throw new ForbiddenError(
              'Bạn không có quyền tính toán hoặc xem hóa đơn của bàn/phiên phục vụ khác'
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
      }
    } catch (err: any) {
      if (err instanceof ForbiddenError) throw err;
      logger.warn('Prisma calculate bill fallback: ' + err);
    }

    // In-memory fallback if not found in Prisma
    if (!sessionFound || subtotal === 0) {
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

    if (!sessionFound && subtotal === 0) {
      subtotal = 565000; // Sample fallback amount if empty demo session
    }

    // Taxes & Fees: VAT 8%, Service Fee 5%
    const taxAmount = Math.round(subtotal * 0.08);
    const serviceFeeAmount = Math.round(subtotal * 0.05);

    // Voucher discount
    let discountAmount = 0;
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
        if (dbVoucher && subtotal >= Number(dbVoucher.minOrderValue)) {
          if (dbVoucher.discountPercent) {
            discountAmount = Math.min(
              Math.round((subtotal * dbVoucher.discountPercent) / 100),
              dbVoucher.maxDiscount ? Number(dbVoucher.maxDiscount) : Infinity
            );
          } else if (dbVoucher.discountAmount) {
            discountAmount = Number(dbVoucher.discountAmount);
          }
        }
      } catch {
        // Fallback to in-memory vouchers
        const voucher = inMemoryDB.vouchers.find((v) => v.code === codeUpper && v.isActive);
        if (voucher && subtotal >= voucher.minOrderValue) {
          if (voucher.discountPercent) {
            discountAmount = Math.min(
              Math.round((subtotal * voucher.discountPercent) / 100),
              voucher.maxDiscount || Infinity
            );
          } else if (voucher.discountAmount) {
            discountAmount = voucher.discountAmount;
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
      taxAmount,
      serviceFeeAmount,
      discountAmount,
      depositDeducted,
      finalAmount,
    };
  }

  async processPayment(data: {
    sessionId: string;
    paymentMethod: 'CASH' | 'BANK_TRANSFER' | 'VNPAY' | 'MOMO' | 'CREDIT_CARD';
    cashierId?: string;
    voucherCode?: string;
    idempotencyKey?: string;
  }) {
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

    // 2. Session Integrity: Prevent double billing on already CLOSED sessions
    try {
      const dbSession = await prisma.serviceSession.findUnique({
        where: { id: data.sessionId },
      });
      if (dbSession && dbSession.status === 'CLOSED') {
        throw new BadRequestError('Phiên phục vụ tại bàn này đã được thanh toán và đóng');
      }
    } catch (err: any) {
      if (err instanceof BadRequestError) throw err;
    }

    const memSessionCheck = inMemoryDB.sessions.find((s) => s.id === data.sessionId);
    if (memSessionCheck && memSessionCheck.status === 'CLOSED') {
      throw new BadRequestError('Phiên phục vụ tại bàn này đã được thanh toán và đóng');
    }

    const bill = await this.calculateBill(data.sessionId, data.voucherCode);
    const invoiceNumber = `INV-${Date.now().toString().slice(-6)}`;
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

      // Execute invoice creation, payment recording, session close, and table reset atomically
      const { invoice, session } = await prisma.$transaction(async (tx) => {
        // Khóa độc quyền bản ghi ServiceSession (FOR UPDATE) để ngăn chặn 2 request thanh toán chạy đồng thời
        let lockedSession: any = null;
        try {
          const rows: any[] = await tx.$queryRaw`
            SELECT id, status, "tableId"
            FROM "ServiceSession"
            WHERE id = ${data.sessionId}
            FOR UPDATE
          `;
          if (rows && rows.length > 0) {
            lockedSession = rows[0];
          }
        } catch {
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
          // Nếu phiên đã đóng và đã có invoice, kiểm tra nếu có idempotency key thì tái trả về
          const existingInv = await tx.invoice.findUnique({
            where: { sessionId: data.sessionId },
          });
          if (existingInv) {
            return { invoice: existingInv, session: lockedSession };
          }
          throw new BadRequestError('Phiên phục vụ tại bàn này đã được thanh toán và đóng');
        }

        const inv = await tx.invoice.create({
          data: {
            sessionId: data.sessionId,
            invoiceNumber,
            subtotal: bill.subtotal,
            taxAmount: bill.taxAmount,
            serviceFeeAmount: bill.serviceFeeAmount,
            discountAmount: bill.discountAmount,
            depositDeducted: bill.depositDeducted,
            finalAmount: bill.finalAmount,
            status: 'PAID',
            cashierId: validCashierId,
            paymentMethod: data.paymentMethod,
            paidAt: new Date(),
            payments: {
              create: {
                transactionCode,
                amount: bill.finalAmount,
                paymentMethod: data.paymentMethod,
                status: 'SUCCESS',
                idempotencyKey: data.idempotencyKey || null,
              },
            },
          },
        });

        // 1. Cập nhật tất cả đơn hàng và món ăn thuộc phiên: Hủy món PENDING chưa làm, hoàn tất món đang làm
        const sessionOrders = await tx.order.findMany({
          where: { sessionId: data.sessionId },
          include: { orderItems: true },
        });

        for (const ord of sessionOrders) {
          // Các món PENDING chưa chế biến: Tự động hủy để giải phóng KDS
          await tx.orderItem.updateMany({
            where: {
              orderId: ord.id,
              status: 'PENDING',
            },
            data: {
              status: 'CANCELLED',
              cancelReason: 'Tự động hủy khi khách thanh toán và đóng phiên',
            },
          });

          // Các món COOKING hoặc READY: Chuyển sang SERVED vì đã tính tiền cho khách
          await tx.orderItem.updateMany({
            where: {
              orderId: ord.id,
              status: { in: ['COOKING', 'READY'] },
            },
            data: {
              status: 'SERVED',
              servedAt: new Date(),
            },
          });

          // Cập nhật trạng thái Order cha
          await tx.order.update({
            where: { id: ord.id },
            data: { status: 'SERVED' },
          });
        }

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

        return { invoice: inv, session: ses };
      });

      realtimeEvents.notifyPaymentCompleted({
        invoice,
        tableId: session.tableId,
        tableCode: bill.tableCode,
        userId: session.openedById,
      });

      return invoice;
    } catch (err: any) {
      if (err instanceof BadRequestError || err instanceof NotFoundError) throw err;
      if (isPersistentDatabaseRequired()) {
        logger.error('Lỗi thanh toán trên cơ sở dữ liệu bền vững: ' + err.message);
        throw new Error(
          'Chế độ bảo đảm dữ liệu bền vững (Production): Giao dịch thanh toán bị từ chối do cơ sở dữ liệu không khả dụng.'
        );
      }
      logger.warn('Prisma process payment fallback: ' + err.message);
    }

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
      if (list.length > 0) return list;
    } catch (err: any) {
      logger.warn('Prisma get invoices fallback: ' + err.message);
    }

    return inMemoryDB.invoices;
  }

  async refundInvoice(id: string, reason: string, callerUserId?: string, callerEmail?: string) {
    try {
      const { updated, existingStatus, existingAmount } = await prisma.$transaction(async (tx) => {
        // 1. Khóa bi quan bản ghi Invoice để chống hoàn tiền đồng thời (Pessimistic Lock FOR UPDATE)
        const lockedInvoices: any[] = await tx.$queryRaw`
          SELECT id, status, "finalAmount", "sessionId" FROM "Invoice" WHERE id = ${id} FOR UPDATE
        `;

        if (!lockedInvoices || lockedInvoices.length === 0) {
          throw new NotFoundError('Không tìm thấy hóa đơn');
        }

        const existing = lockedInvoices[0];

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
          where: { invoiceId: id },
          data: { status: 'REFUNDED' },
        });

        return {
          updated: inv,
          existingStatus: existing.status,
          existingAmount: Number(existing.finalAmount),
        };
      });

      await recordAuditLog({
        userId: callerUserId,
        userEmail: callerEmail,
        action: 'REFUND_INVOICE',
        entity: 'Invoice',
        entityId: id,
        oldValues: { status: existingStatus, finalAmount: existingAmount },
        newValues: { status: 'REFUNDED', reason },
      });

      return updated;
    } catch (err: any) {
      if (err instanceof NotFoundError || err instanceof BadRequestError) throw err;
      if (isPersistentDatabaseRequired()) {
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
    const gateway = getPaymentGateway(gatewayName);
    const verification = gateway.verifyWebhook(payload, signature);

    if (!verification.isValid) {
      logger.warn(`⚠️ Webhook chữ ký không hợp lệ từ cổng [${gatewayName}]`);
      throw new BadRequestError('Chữ ký webhook không hợp lệ (Signature mismatch)');
    }

    const txnCode = verification.transactionCode;
    const invNumber = payload.vnp_TxnRef || payload.invoiceNumber;

    if (!invNumber && !txnCode) {
      throw new BadRequestError('Thiếu thông tin nhận diện hóa đơn hoặc mã giao dịch trong webhook');
    }

    try {
      const invoice = await prisma.invoice.findFirst({
        where: invNumber ? { invoiceNumber: invNumber } : { payments: { some: { transactionCode: txnCode } } },
        include: { session: { include: { table: true } }, payments: true },
      });

      if (!invoice) {
        throw new NotFoundError('Không tìm thấy hóa đơn tương ứng với webhook thanh toán');
      }

      // Xử lý gửi lặp Webhook (Idempotent Webhook Guard)
      if (invoice.status === 'PAID') {
        logger.info(`Webhook re-hit: Hóa đơn ${invoice.invoiceNumber} đã được thanh toán trước đó.`);
        return {
          success: true,
          code: '00',
          message: 'Hóa đơn đã được xác nhận thanh toán trước đó (Idempotent confirmed)',
          invoiceId: invoice.id,
          invoiceNumber: invoice.invoiceNumber,
        };
      }

      // Xử lý lệch thứ tự (Out-of-order Guard)
      if (invoice.status === 'REFUNDED' || invoice.status === 'CANCELLED') {
        logger.warn(`Webhook out-of-order: Hóa đơn ${invoice.invoiceNumber} đang ở trạng thái ${invoice.status}`);
        return {
          success: false,
          code: '02',
          message: `Hóa đơn đã ở trạng thái ${invoice.status}, từ chối cập nhật trạng thái từ webhook`,
          invoiceId: invoice.id,
        };
      }

      // Xác minh số tiền thanh toán khớp với hóa đơn (Amount Mismatch Guard - Zero Tolerance)
      const receivedAmount = Number(verification.amount);
      const expectedAmount = Number(invoice.finalAmount);

      // 1. Số tiền phải là số dương hợp lệ (> 0)
      if (isNaN(receivedAmount) || receivedAmount <= 0) {
        logger.error(`Webhook số tiền không hợp lệ: [${verification.amount}]`);
        return {
          success: false,
          code: '04',
          message: 'Số tiền thanh toán không hợp lệ hoặc nhỏ hơn/bằng 0 (Invalid Amount)',
          invoiceId: invoice.id,
        };
      }

      // 2. Chuẩn hóa và so sánh chính xác theo đơn vị VND nguyên (Zero tolerance exact integer match)
      const receivedVND = Math.round(receivedAmount);
      const expectedVND = Math.round(expectedAmount);

      if (receivedVND !== expectedVND) {
        logger.error(`Webhook sai lệch số tiền: Cổng gửi ${receivedVND} VND, Hóa đơn yêu cầu ${expectedVND} VND`);
        return {
          success: false,
          code: '04',
          message: `Số tiền thanh toán không khớp với hóa đơn (Nhận ${receivedVND} VND, yêu cầu ${expectedVND} VND)`,
          invoiceId: invoice.id,
        };
      }

      if (verification.status === 'SUCCESS') {
        await prisma.$transaction(async (tx) => {
          await tx.invoice.update({
            where: { id: invoice.id },
            data: { status: 'PAID', paidAt: new Date() },
          });

          const existingPayment = invoice.payments.find((p) => p.transactionCode === txnCode);
          if (existingPayment) {
            await tx.payment.update({
              where: { id: existingPayment.id },
              data: { status: 'SUCCESS', gatewayResponse: verification.rawResponse || null },
            });
          } else {
            await tx.payment.create({
              data: {
                invoiceId: invoice.id,
                transactionCode: txnCode,
                amount: verification.amount || invoice.finalAmount,
                paymentMethod: gatewayName === 'VNPAY' ? 'VNPAY' : 'BANK_TRANSFER',
                status: 'SUCCESS',
                gatewayResponse: verification.rawResponse || null,
              },
            });
          }

          await tx.serviceSession.update({
            where: { id: invoice.sessionId },
            data: { status: 'CLOSED', closedAt: new Date() },
          });

          await tx.restaurantTable.update({
            where: { id: invoice.session.tableId },
            data: { status: 'CLEANING' },
          });
        });

        realtimeEvents.notifyPaymentCompleted({
          invoice,
          tableId: invoice.session.tableId,
          tableCode: invoice.session.table?.code || 'B01',
          userId: invoice.session.openedById,
        });

        return {
          success: true,
          code: '00',
          message: 'Xác nhận thanh toán từ Webhook thành công',
          invoiceId: invoice.id,
          invoiceNumber: invoice.invoiceNumber,
        };
      } else {
        await prisma.payment.updateMany({
          where: { invoiceId: invoice.id, transactionCode: txnCode },
          data: { status: 'FAILED', gatewayResponse: verification.rawResponse || null },
        });

        return {
          success: false,
          code: '01',
          message: 'Giao dịch tại cổng thanh toán thất bại',
          invoiceId: invoice.id,
        };
      }
    } catch (err: any) {
      if (err instanceof NotFoundError || err instanceof BadRequestError) throw err;
      logger.error('Lỗi xử lý webhook thanh toán: ' + err.message);
      throw err;
    }
  }

  async reconcilePayment(transactionCode: string, callerBranchId?: string | null, callerRole?: string | null) {
    const payment = await prisma.payment.findUnique({
      where: { transactionCode },
      include: { invoice: { include: { session: true } } },
    });

    if (!payment) {
      throw new NotFoundError('Không tìm thấy giao dịch thanh toán để đối soát');
    }

    // Kiểm tra phạm vi chi nhánh (Branch Scoping) - Chống dò quét thanh toán chéo chi nhánh
    if (
      callerRole &&
      callerRole !== 'SUPER_ADMIN' &&
      callerRole !== 'ADMIN' &&
      callerBranchId &&
      payment.invoice?.session?.branchId &&
      payment.invoice.session.branchId !== callerBranchId
    ) {
      throw new ForbiddenError('Bạn không có quyền truy cập thông tin giao dịch của chi nhánh khác');
    }

    // Nếu giao dịch chưa SUCCESS, chủ động truy vấn đối soát từ Gateway Provider
    if (payment.status !== 'SUCCESS') {
      const gateway = getPaymentGateway(payment.paymentMethod);
      if (gateway.queryTransaction) {
        const queryResult = await gateway.queryTransaction(transactionCode);
        if (queryResult.status === 'SUCCESS') {
          await prisma.$transaction(async (tx) => {
            await tx.payment.update({
              where: { id: payment.id },
              data: { status: 'SUCCESS', gatewayResponse: queryResult.rawResponse || null },
            });
            await tx.invoice.update({
              where: { id: payment.invoiceId },
              data: { status: 'PAID', paidAt: new Date() },
            });
            await tx.serviceSession.update({
              where: { id: payment.invoice.sessionId },
              data: { status: 'CLOSED', closedAt: new Date() },
            });
            await tx.restaurantTable.update({
              where: { id: payment.invoice.session.tableId },
              data: { status: 'CLEANING' },
            });
          });
          payment.status = 'SUCCESS';
          payment.invoice.status = 'PAID';
        }
      }
    }

    return {
      reconciled: true,
      status: payment.status,
      message: 'Kết quả đối soát trạng thái giao dịch từ Gateway',
      payment,
    };
  }
}

export const invoiceService = new InvoiceService();
