import { describe, it, expect, beforeEach } from 'vitest';
import { invoiceService } from '../src/modules/invoices/invoice.service.js';
import { inMemoryDB } from '../src/lib/mockData.js';

describe('Billing & POS Calculation (Nghiệp vụ Tính tiền & Hóa đơn)', () => {
  beforeEach(() => {
    const ses = inMemoryDB.sessions.find((s) => s.id === 'ses-001');
    if (ses) {
      ses.status = 'OPEN';
      ses.closedAt = null;
    }
    const closedSes = inMemoryDB.sessions.find((s) => s.id === 'ses-completed-1');
    if (closedSes) {
      closedSes.status = 'CLOSED';
    }
  });
  it('Tính chính xác thuế VAT 8%, phí dịch vụ 5% và trừ voucher hợp lệ', async () => {
    const bill = await invoiceService.calculateBill('ses-001', 'HUONGVIET10');

    expect(bill).toBeDefined();
    expect(bill.subtotal).toBeGreaterThan(0);
    // VAT 8%
    expect(bill.taxAmount).toBe(Math.round(bill.subtotal * 0.08));
    // Service fee 5%
    expect(bill.serviceFeeAmount).toBe(Math.round(bill.subtotal * 0.05));
    // Discount deducted
    expect(bill.discountAmount).toBeGreaterThanOrEqual(0);
    // Final amount formula
    const expectedFinal = Math.max(
      0,
      bill.subtotal + bill.taxAmount + bill.serviceFeeAmount - bill.discountAmount - bill.depositDeducted
    );
    expect(bill.finalAmount).toBe(expectedFinal);
  });

  it('Thanh toán với Idempotency Key không tạo lặp hóa đơn khi gọi lại', async () => {
    const testIdempotencyKey = `idemp-test-${Date.now()}`;

    // Lần 1: Thanh toán thành công, sinh hóa đơn mới
    const invoice1 = await invoiceService.processPayment({
      sessionId: 'ses-001',
      paymentMethod: 'CASH',
      idempotencyKey: testIdempotencyKey,
    });

    expect(invoice1).toBeDefined();
    expect(invoice1.id).toBeDefined();
    expect(invoice1.status).toBe('PAID');

    // Lần 2: Thanh toán lại với cùng idempotencyKey -> Phải trả về chính invoice1, không sinh hóa đơn mới
    const invoice2 = await invoiceService.processPayment({
      sessionId: 'ses-001',
      paymentMethod: 'CASH',
      idempotencyKey: testIdempotencyKey,
    });

    expect(invoice2.id).toBe(invoice1.id);
    expect(invoice2.invoiceNumber).toBe(invoice1.invoiceNumber);
  });

  it('Từ chối khi dùng idempotency key của session này cho session khác', async () => {
    const key = `idemp-mismatch-${Date.now()}`;
    await invoiceService.processPayment({
      sessionId: 'ses-001',
      paymentMethod: 'CASH',
      idempotencyKey: key,
    });

    // Cố ý gửi key này cho session khác
    await expect(
      invoiceService.processPayment({
        sessionId: 'ses-completed-1',
        paymentMethod: 'CASH',
        idempotencyKey: key,
      })
    ).rejects.toThrow('Idempotency key không hợp lệ hoặc đã được sử dụng cho một phiên thanh toán khác');
  });

  it('Từ chối thanh toán một phiên ăn đã đóng (CLOSED) nếu không phải là idempotent retry', async () => {
    await expect(
      invoiceService.processPayment({
        sessionId: 'ses-completed-1', // session đã closed từ trước
        paymentMethod: 'CASH',
      })
    ).rejects.toThrow('Phiên phục vụ tại bàn này đã được thanh toán và đóng');
  });
});

