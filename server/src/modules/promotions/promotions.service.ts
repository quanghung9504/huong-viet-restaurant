import { prisma } from '../../lib/prisma.js';
import { inMemoryDB } from '../../lib/mockData.js';
import { NotFoundError, BadRequestError } from '../../lib/errors.js';
import { logger } from '../../lib/logger.js';

export class PromotionsService {
  async getActiveVouchers() {
    try {
      const list = await prisma.voucher.findMany({
        where: { isActive: true },
      });
      if (list.length > 0) return list;
    } catch (err: any) {
      logger.warn('Prisma get vouchers fallback: ' + err.message);
    }

    return inMemoryDB.vouchers.filter((v) => v.isActive);
  }

  async validateVoucher(code: string, orderValue: number) {
    const list = await this.getActiveVouchers();
    const v = list.find((item: any) => item.code.toUpperCase() === code.trim().toUpperCase());
    if (!v) throw new NotFoundError('Mã ưu đãi không tồn tại hoặc đã hết hạn');

    if (orderValue < Number(v.minOrderValue)) {
      throw new BadRequestError(
        `Đơn hàng cần tối thiểu ${Number(v.minOrderValue).toLocaleString('vi-VN')}đ để áp dụng mã này`
      );
    }

    let discount = 0;
    if (v.discountPercent) {
      discount = Math.min(
        Math.round((orderValue * v.discountPercent) / 100),
        Number(v.maxDiscount) || Infinity
      );
    } else if (v.discountAmount) {
      discount = Number(v.discountAmount);
    }

    return {
      voucher: v,
      discountAmount: discount,
      message: `Áp dụng thành công mã ${v.code}!`,
    };
  }
}

export const promotionsService = new PromotionsService();
