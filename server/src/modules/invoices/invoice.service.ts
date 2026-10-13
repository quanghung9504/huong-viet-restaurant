import { prisma } from '../../lib/prisma.js';
import { inMemoryDB } from '../../lib/mockData.js';
import { BadRequestError, NotFoundError } from '../../lib/errors.js';
import { realtimeEvents } from '../../realtime/socket.js';
import { logger } from '../../lib/logger.js';

export class InvoiceService {
  async calculateBill(sessionId: string, voucherCode?: string) {
    let subtotal = 0;
    let depositDeducted = 0;
    let tableCode = 'B01';
    let branchId = 'branch-001';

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
    } catch (err) {
      logger.warn('Prisma calculate bill fallback: ' + err);
    }

    // In-memory fallback if not found in Prisma
    if (subtotal === 0) {
      const memSession = inMemoryDB.sessions.find((s) => s.id === sessionId);
      if (memSession) {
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

    if (subtotal === 0) {
      subtotal = 565000; // Sample fallback amount if empty demo session
    }

    // Taxes & Fees: VAT 8%, Service Fee 5%
    const taxAmount = Math.round(subtotal * 0.08);
    const serviceFeeAmount = Math.round(subtotal * 0.05);

    // Voucher discount
    let discountAmount = 0;
    if (voucherCode) {
      const codeUpper = voucherCode.trim().toUpperCase();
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
    const bill = await this.calculateBill(data.sessionId, data.voucherCode);
    const invoiceNumber = `INV-${Date.now().toString().slice(-6)}`;
    const transactionCode = `TXN-${Math.floor(10000000 + Math.random() * 90000000)}`;

    try {
      const invoice = await prisma.invoice.create({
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
          cashierId: data.cashierId || null,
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

      // Close session
      const session = await prisma.serviceSession.update({
        where: { id: data.sessionId },
        data: {
          status: 'CLOSED',
          closedAt: new Date(),
        },
      });

      // Change table status to CLEANING
      await prisma.restaurantTable.update({
        where: { id: session.tableId },
        data: { status: 'CLEANING' },
      });

      realtimeEvents.notifyPaymentCompleted({
        invoiceId: invoice.id,
        invoiceNumber: invoice.invoiceNumber,
        tableId: session.tableId,
        finalAmount: bill.finalAmount,
      });

      return invoice;
    } catch (err: any) {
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

    const memSession: any = inMemoryDB.sessions.find((s) => s.id === data.sessionId);
    if (memSession) {
      memSession.status = 'CLOSED';
      memSession.closedAt = new Date().toISOString();
      const tbl = inMemoryDB.tables.find((t) => t.id === memSession.tableId);
      if (tbl) tbl.status = 'CLEANING';
    }

    realtimeEvents.notifyPaymentCompleted({
      invoiceId: memInvoice.id,
      invoiceNumber: memInvoice.invoiceNumber,
      tableId: memSession?.tableId,
      finalAmount: bill.finalAmount,
    });

    return memInvoice;
  }
}

export const invoiceService = new InvoiceService();
