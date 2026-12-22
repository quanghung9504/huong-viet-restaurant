import { prisma, isPersistentDatabaseRequired } from '../../lib/prisma.js';
import { inMemoryDB } from '../../lib/mockData.js';
import { NotFoundError, BadRequestError } from '../../lib/errors.js';
import { logger } from '../../lib/logger.js';
import { recordAuditLog } from '../../lib/audit.js';
import { TokenPayload } from '../../lib/jwt.js';

export class PromotionsService {
  async getActiveVouchers(includeInactive = false) {
    try {
      const list = await prisma.voucher.findMany({
        where: includeInactive ? undefined : { isActive: true },
        orderBy: { createdAt: 'desc' },
      });
      if (isPersistentDatabaseRequired() || list.length > 0) return list;
    } catch (err: any) {
      if (isPersistentDatabaseRequired()) {
        logger.error('Prisma getActiveVouchers failed in persistent DB mode: ' + err.message);
        throw err;
      }
      logger.warn('Prisma get vouchers fallback: ' + err.message);
    }

    return includeInactive ? inMemoryDB.vouchers : inMemoryDB.vouchers.filter((v) => v.isActive);
  }

  async createVoucher(
    input: {
      code?: string;
      description?: string;
      discountPercent?: number | null;
      discountAmount?: number | null;
      maxDiscount?: number | null;
      minOrderValue?: number;
      maxUsage?: number;
      startDate?: string;
      endDate?: string;
      isActive?: boolean;
    },
    actor?: TokenPayload
  ) {
    const code = String(input.code || '').trim().toUpperCase();
    const description = String(input.description || '').trim();
    if (!code) throw new BadRequestError('Vui lòng nhập mã voucher');
    if (!/^[A-Z0-9_-]{3,32}$/.test(code)) {
      throw new BadRequestError('Mã voucher chỉ gồm chữ hoa, số, gạch ngang/dưới (3–32 ký tự)');
    }
    if (!description) throw new BadRequestError('Vui lòng nhập mô tả chương trình');

    const discountPercent =
      input.discountPercent !== undefined && input.discountPercent !== null && String(input.discountPercent) !== ''
        ? Number(input.discountPercent)
        : null;
    const discountAmount =
      input.discountAmount !== undefined && input.discountAmount !== null && String(input.discountAmount) !== ''
        ? Number(input.discountAmount)
        : null;

    if (discountPercent === null && discountAmount === null) {
      throw new BadRequestError('Vui lòng nhập phần trăm giảm giá hoặc số tiền giảm');
    }
    if (discountPercent !== null && (Number.isNaN(discountPercent) || discountPercent < 1 || discountPercent > 100)) {
      throw new BadRequestError('Phần trăm giảm giá phải từ 1% đến 100%');
    }
    if (discountAmount !== null && (Number.isNaN(discountAmount) || discountAmount <= 0)) {
      throw new BadRequestError('Số tiền giảm phải lớn hơn 0');
    }

    const maxDiscount =
      input.maxDiscount !== undefined && input.maxDiscount !== null && String(input.maxDiscount) !== ''
        ? Number(input.maxDiscount)
        : null;
    const minOrderValue = Math.max(0, Number(input.minOrderValue || 0));
    const maxUsage = Math.max(1, Number(input.maxUsage || 100));

    const startDate = input.startDate ? new Date(input.startDate) : new Date();
    const endDate = input.endDate
      ? new Date(input.endDate)
      : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
      throw new BadRequestError('Ngày áp dụng không hợp lệ');
    }
    if (endDate < startDate) {
      throw new BadRequestError('Ngày kết thúc phải sau hoặc bằng ngày bắt đầu');
    }

    const existing = await prisma.voucher.findUnique({ where: { code } });
    if (existing) {
      throw new BadRequestError(`Mã voucher "${code}" đã tồn tại`);
    }

    const created = await prisma.voucher.create({
      data: {
        code,
        description,
        discountPercent: discountPercent !== null ? Math.round(discountPercent) : null,
        discountAmount: discountPercent === null ? discountAmount : null,
        maxDiscount: discountPercent !== null && maxDiscount && maxDiscount > 0 ? maxDiscount : null,
        minOrderValue,
        maxUsage: Math.round(maxUsage),
        startDate,
        endDate,
        isActive: input.isActive !== undefined ? Boolean(input.isActive) : true,
      },
    });

    await recordAuditLog({
      userId: actor?.userId,
      userEmail: actor?.email,
      action: 'CREATE_VOUCHER',
      entity: 'Voucher',
      entityId: created.id,
      newValues: { code: created.code, discountPercent: created.discountPercent, discountAmount: created.discountAmount },
    });

    return created;
  }

  async updateVoucher(
    id: string,
    input: {
      description?: string;
      discountPercent?: number | null;
      discountAmount?: number | null;
      maxDiscount?: number | null;
      minOrderValue?: number;
      maxUsage?: number;
      startDate?: string;
      endDate?: string;
      isActive?: boolean;
    },
    actor?: TokenPayload
  ) {
    const existing = await prisma.voucher.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError('Không tìm thấy voucher');

    const data: any = {};
    if (input.description !== undefined) {
      const desc = String(input.description).trim();
      if (!desc) throw new BadRequestError('Mô tả không được để trống');
      data.description = desc;
    }
    if (input.isActive !== undefined) data.isActive = Boolean(input.isActive);
    if (input.minOrderValue !== undefined) data.minOrderValue = Math.max(0, Number(input.minOrderValue));
    if (input.maxUsage !== undefined) data.maxUsage = Math.max(1, Math.round(Number(input.maxUsage)));
    if (input.startDate !== undefined) data.startDate = new Date(input.startDate);
    if (input.endDate !== undefined) data.endDate = new Date(input.endDate);

    if (input.discountPercent !== undefined) {
      if (input.discountPercent !== null && String(input.discountPercent) !== '') {
        const pct = Number(input.discountPercent);
        if (Number.isNaN(pct) || pct < 1 || pct > 100) {
          throw new BadRequestError('Phần trăm giảm giá phải từ 1% đến 100%');
        }
        data.discountPercent = Math.round(pct);
        data.discountAmount = null;
      } else {
        data.discountPercent = null;
      }
    }
    if (input.discountAmount !== undefined && data.discountPercent === undefined) {
      if (input.discountAmount !== null && String(input.discountAmount) !== '') {
        const amt = Number(input.discountAmount);
        if (Number.isNaN(amt) || amt <= 0) {
          throw new BadRequestError('Số tiền giảm phải lớn hơn 0');
        }
        data.discountAmount = amt;
        data.discountPercent = null;
      }
    }
    if (input.maxDiscount !== undefined) {
      data.maxDiscount =
        input.maxDiscount !== null && String(input.maxDiscount) !== '' && Number(input.maxDiscount) > 0
          ? Number(input.maxDiscount)
          : null;
    }

    const updated = await prisma.voucher.update({ where: { id }, data });
    await recordAuditLog({
      userId: actor?.userId,
      userEmail: actor?.email,
      action: 'UPDATE_VOUCHER',
      entity: 'Voucher',
      entityId: id,
      oldValues: { isActive: existing.isActive, maxUsage: existing.maxUsage },
      newValues: data,
    });
    return updated;
  }

  async validateVoucher(code: string, orderValue: number) {
    if (!code || typeof code !== 'string' || !code.trim()) {
      throw new BadRequestError('Vui lòng nhập mã ưu đãi');
    }
    const list = await this.getActiveVouchers();
    const v: any = list.find((item: any) => item.code.toUpperCase() === code.trim().toUpperCase());
    if (!v) throw new NotFoundError('Mã ưu đãi không tồn tại hoặc đã hết hạn');

    const now = new Date();
    if (v.startDate && new Date(v.startDate) > now) {
      throw new BadRequestError('Mã ưu đãi chưa đến thời gian áp dụng');
    }
    if (v.endDate && new Date(v.endDate) < now) {
      throw new BadRequestError('Mã ưu đãi đã hết hạn sử dụng');
    }
    if (typeof v.usedCount === 'number' && typeof v.maxUsage === 'number' && v.usedCount >= v.maxUsage) {
      throw new BadRequestError('Mã ưu đãi đã hết lượt sử dụng');
    }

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
