import { describe, it, expect } from 'vitest';
import { invoiceService } from '../src/modules/invoices/invoice.service.js';

describe('Billing & POS Calculation (Nghiệp vụ Tính tiền & Hóa đơn)', () => {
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
});
