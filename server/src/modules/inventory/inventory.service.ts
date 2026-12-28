import { prisma, isPersistentDatabaseRequired } from '../../lib/prisma.js';
import { inMemoryDB } from '../../lib/mockData.js';
import { NotFoundError, BadRequestError } from '../../lib/errors.js';
import { logger } from '../../lib/logger.js';
import { Prisma } from '@prisma/client';
import {
  acquireBranchAdvisoryLock,
  lockBranchInventoryRows,
  assertBranchNotFrozen,
} from './inventory-lock.helper.js';
import { realtimeEvents } from '../../realtime/socket.js';
import { recordAuditLog } from '../../lib/audit.js';
import { notificationService } from '../notifications/notification.service.js';

function computeExpiryStatus(expiryDate?: Date | string | null): 'OK' | 'NEAR_EXPIRY' | 'EXPIRED' {
  if (!expiryDate) return 'OK';
  const expMs = new Date(expiryDate).getTime();
  if (Number.isNaN(expMs)) return 'OK';
  const now = Date.now();
  if (expMs < now) return 'EXPIRED';
  if (expMs <= now + 7 * 24 * 60 * 60 * 1000) return 'NEAR_EXPIRY';
  return 'OK';
}

export class InventoryService {
  async getIngredients(branchId?: string) {
    try {
      const list = await prisma.ingredient.findMany({
        include: {
          supplier: true,
          ...(branchId && {
            branchInventories: {
              where: { branchId },
            },
          }),
        },
        orderBy: { code: 'asc' },
      });

      if (isPersistentDatabaseRequired() || list.length > 0) {
        if (branchId) {
          return list.map((ing: any) => {
            const bi = ing.branchInventories?.[0];
            const stock = bi ? bi.currentStock : new Prisma.Decimal(0);
            const alert = bi ? bi.minStockAlert : ing.minStockAlert;
            const avgCost = bi && Number(bi.averageCost) > 0 ? bi.averageCost : ing.costPrice;
            const effectiveExpiry = bi?.expiryDate || ing.expiryDate || null;
            return {
              ...ing,
              currentStock: stock,
              minStockAlert: alert,
              costPrice: avgCost,
              expiryDate: effectiveExpiry,
              isLowStock: Number(stock) <= Number(alert),
              expiryStatus: computeExpiryStatus(effectiveExpiry),
            };
          });
        }

        return list.map((ing) => ({
          ...ing,
          expiryDate: ing.expiryDate || null,
          isLowStock: Number(ing.currentStock) <= Number(ing.minStockAlert),
          expiryStatus: computeExpiryStatus(ing.expiryDate),
        }));
      }
    } catch (err: any) {
      if (isPersistentDatabaseRequired()) {
        logger.error('Prisma getIngredients failed in persistent DB mode: ' + err.message);
        throw err;
      }
      logger.warn('Prisma get ingredients fallback: ' + err.message);
    }

    return inMemoryDB.ingredients.map((ing) => ({
      ...ing,
      expiryDate: (ing as any).expiryDate || null,
      isLowStock: Number(ing.currentStock) <= Number(ing.minStockAlert),
      expiryStatus: computeExpiryStatus((ing as any).expiryDate),
    }));
  }

  async getMovements(ingredientId?: string, branchId?: string) {
    try {
      const where: Prisma.InventoryMovementWhereInput = {};
      if (ingredientId) where.ingredientId = ingredientId;
      if (branchId) where.branchId = branchId;

      const list = await prisma.inventoryMovement.findMany({
        where,
        include: { ingredient: true, branch: true },
        orderBy: { createdAt: 'desc' },
      });
      if (isPersistentDatabaseRequired() || list.length > 0) return list;
    } catch (err: any) {
      if (isPersistentDatabaseRequired()) {
        logger.error('Prisma getMovements failed in persistent DB mode: ' + err.message);
        throw err;
      }
      logger.warn('Prisma get movements fallback: ' + err.message);
    }

    return inMemoryDB.inventoryMovements.map((m) => ({
      ...m,
      ingredient: inMemoryDB.ingredients.find((i) => i.id === m.ingredientId),
    }));
  }

  async checkAndNotifyLowOrExpiringStock(branchId: string, ingredientId: string) {
    try {
      const bi = await prisma.branchInventory.findUnique({
        where: { branchId_ingredientId: { branchId, ingredientId } },
        include: { ingredient: true },
      });
      if (!bi || !bi.ingredient) return;

      const stock = Number(bi.currentStock);
      const minThreshold = Number(bi.minStockAlert || bi.ingredient.minStockAlert);
      const expiryStatus = computeExpiryStatus(bi.expiryDate || bi.ingredient.expiryDate);

      if (stock <= 0) {
        await notificationService.dispatch({
          branchId,
          roles: ['INVENTORY_MANAGER', 'MANAGER', 'SUPER_ADMIN'],
          type: 'INVENTORY',
          title: `Hết nguyên liệu: ${bi.ingredient.name}`,
          message: `Nguyên liệu ${bi.ingredient.name} tại chi nhánh đã hết hàng (0 ${bi.ingredient.unit}). Vui lòng tạo phiếu nhập kho gấp.`,
          link: `/inventory?tab=alerts`,
          dedupKey: `inv-oos:${branchId}:${ingredientId}`,
        });
      } else if (stock <= minThreshold) {
        await notificationService.dispatch({
          branchId,
          roles: ['INVENTORY_MANAGER', 'MANAGER', 'SUPER_ADMIN'],
          type: 'INVENTORY',
          title: `Nguyên liệu sắp hết: ${bi.ingredient.name}`,
          message: `${bi.ingredient.name} chỉ còn ${stock} ${bi.ingredient.unit} (ngưỡng tối thiểu ${minThreshold} ${bi.ingredient.unit}).`,
          link: `/inventory?tab=alerts`,
          dedupKey: `inv-low:${branchId}:${ingredientId}`,
        });
      }

      if (expiryStatus === 'EXPIRED' || expiryStatus === 'NEAR_EXPIRY') {
        await notificationService.dispatch({
          branchId,
          roles: ['INVENTORY_MANAGER', 'MANAGER'],
          type: 'INVENTORY',
          title:
            expiryStatus === 'EXPIRED'
              ? `Nguyên liệu đã hết hạn: ${bi.ingredient.name}`
              : `Nguyên liệu sắp hết hạn: ${bi.ingredient.name}`,
          message:
            expiryStatus === 'EXPIRED'
              ? `${bi.ingredient.name} đã quá hạn sử dụng, cần xuất hủy ngay.`
              : `${bi.ingredient.name} sắp hết hạn trong vòng 7 ngày tới, cần ưu tiên kiểm tra.`,
          link: `/inventory?tab=alerts`,
          dedupKey: `inv-exp:${branchId}:${ingredientId}:${expiryStatus}`,
        });
      }
    } catch {
      // Non-blocking alert helper
    }
  }

  async addStockMovement(data: {
    ingredientId: string;
    branchId?: string;
    type: 'IMPORT' | 'EXPORT_RECIPE' | 'EXPORT_SPOILAGE' | 'ADJUSTMENT' | 'OPENING_BALANCE';
    quantity: number | string | Prisma.Decimal;
    unitPrice?: number | string | Prisma.Decimal;
    reason?: string;
    createdById?: string;
    expiryDate?: string | Date;
  }) {
    // DEF-INV-02: Tính toán bằng Prisma.Decimal thuần túy, chặn NaN/0/âm kho cho mọi loại biến động (kể cả ADJUSTMENT)
    let inputDec: Prisma.Decimal;
    try {
      inputDec = new Prisma.Decimal(data.quantity.toString());
    } catch {
      throw new BadRequestError('Số lượng biến động kho không hợp lệ');
    }
    if (!inputDec.isFinite() || inputDec.isZero()) {
      throw new BadRequestError('Số lượng biến động kho phải khác 0');
    }
    if (data.type !== 'ADJUSTMENT' && inputDec.isNegative()) {
      throw new BadRequestError('Số lượng nhập/xuất kho phải lớn hơn 0');
    }

    const rawQtyDec = inputDec.abs();
    const deltaDec =
      data.type === 'IMPORT' || data.type === 'OPENING_BALANCE'
        ? rawQtyDec
        : data.type === 'ADJUSTMENT'
        ? inputDec
        : rawQtyDec.neg();
    const delta = Number(deltaDec.toString());

    const targetBranchId = data.branchId;

    try {
      const movement = await prisma.$transaction(
        async (tx) => {
          if (targetBranchId) {
            // 1. Thu giữ Advisory Lock chi nhánh chuẩn hóa
            await acquireBranchAdvisoryLock(tx, targetBranchId);

            // 2. Kiểm tra Operational Freeze bên trong giao dịch
            await assertBranchNotFrozen(tx, targetBranchId);

            // 3. Khóa hàng tồn kho BranchInventory theo thứ tự ASC
            await lockBranchInventoryRows(tx, targetBranchId, [data.ingredientId]);
          }

          const freshIng = await tx.ingredient.findUnique({ where: { id: data.ingredientId } });
          if (!freshIng) throw new NotFoundError('Không tìm thấy nguyên liệu trong kho');

          const parsedExpiry = data.expiryDate ? new Date(data.expiryDate) : undefined;
          if (parsedExpiry && Number.isNaN(parsedExpiry.getTime())) {
            throw new BadRequestError('Hạn sử dụng nguyên liệu không hợp lệ');
          }

          if (targetBranchId) {
            const existingBI = await tx.branchInventory.findUnique({
              where: {
                branchId_ingredientId: {
                  branchId: targetBranchId,
                  ingredientId: data.ingredientId,
                },
              },
            });

            const effectiveExpiry = existingBI?.expiryDate || freshIng.expiryDate;
            if (
              data.type === 'EXPORT_RECIPE' &&
              effectiveExpiry &&
              new Date(effectiveExpiry).getTime() < Date.now()
            ) {
              throw new BadRequestError(
                `Nguyên liệu "${freshIng.name}" đã hết hạn sử dụng, chỉ được xuất hủy (EXPORT_SPOILAGE), không thể xuất chế biến`
              );
            }

            const balanceBefore = existingBI
              ? new Prisma.Decimal(existingBI.currentStock.toString())
              : new Prisma.Decimal(0);
            const newBalance = balanceBefore.plus(deltaDec);

            // DEF-INV-02: Chặn tồn kho âm cho MỌI loại biến động (EXPORT_RECIPE, EXPORT_SPOILAGE, ADJUSTMENT)
            if (newBalance.isNegative()) {
              throw new BadRequestError(
                `Số lượng ${data.type} (${deltaDec.toString()} ${freshIng.unit}) vượt quá số lượng tồn hiện có, sẽ làm tồn kho chi nhánh bị âm (Tồn hiện tại: ${balanceBefore.toString()} ${freshIng.unit})`
              );
            }

            const unitCost =
              existingBI && new Prisma.Decimal(existingBI.averageCost.toString()).gt(0)
                ? existingBI.averageCost
                : freshIng.costPrice;

            await tx.branchInventory.upsert({
              where: {
                branchId_ingredientId: {
                  branchId: targetBranchId,
                  ingredientId: data.ingredientId,
                },
              },
              update: {
                currentStock: newBalance,
                ...(parsedExpiry !== undefined && { expiryDate: parsedExpiry }),
              },
              create: {
                branchId: targetBranchId,
                ingredientId: data.ingredientId,
                currentStock: newBalance,
                averageCost: unitCost,
                ...(parsedExpiry !== undefined && { expiryDate: parsedExpiry }),
              },
            });

            return await tx.inventoryMovement.create({
              data: {
                ingredientId: data.ingredientId,
                branchId: targetBranchId,
                type: data.type as any,
                quantity: deltaDec,
                balanceBefore,
                balanceAfter: newBalance,
                unitPrice:
                  data.unitPrice !== undefined
                    ? new Prisma.Decimal(data.unitPrice.toString())
                    : freshIng.costPrice,
                unitCost,
                reason: data.reason || null,
                createdById: data.createdById || null,
              },
            });
          }

          // Fallback legacy nếu không có branchId
          if (
            data.type === 'EXPORT_RECIPE' &&
            freshIng.expiryDate &&
            new Date(freshIng.expiryDate).getTime() < Date.now()
          ) {
            throw new BadRequestError(
              `Nguyên liệu "${freshIng.name}" đã hết hạn sử dụng, chỉ được xuất hủy (EXPORT_SPOILAGE), không thể xuất chế biến`
            );
          }

          const legacyBefore = new Prisma.Decimal(freshIng.currentStock.toString());
          const newBalance = legacyBefore.plus(deltaDec);
          if (newBalance.isNegative()) {
            throw new BadRequestError(
              `Số lượng ${data.type} (${deltaDec.toString()} ${freshIng.unit}) vượt quá số lượng tồn hiện có, sẽ làm tồn kho bị âm (Tồn hiện tại: ${legacyBefore.toString()} ${freshIng.unit})`
            );
          }

          await tx.ingredient.update({
            where: { id: data.ingredientId },
            data: {
              currentStock: newBalance,
              ...(parsedExpiry !== undefined && { expiryDate: parsedExpiry }),
            },
          });

          return await tx.inventoryMovement.create({
            data: {
              ingredientId: data.ingredientId,
              type: data.type as any,
              quantity: deltaDec,
              balanceBefore: legacyBefore,
              balanceAfter: newBalance,
              unitPrice:
                data.unitPrice !== undefined
                  ? new Prisma.Decimal(data.unitPrice.toString())
                  : freshIng.costPrice,
              reason: data.reason || null,
            },
          });
        },
        {
          isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
          timeout: 30000,
        }
      );

      if (targetBranchId) {
        try {
          realtimeEvents.notifyInventoryUpdated(targetBranchId, {
            eventType: data.type,
            ingredientId: data.ingredientId,
            movementId: movement.id,
            branchId: targetBranchId,
          });
        } catch {
          // Non-blocking realtime notification
        }
      }

      await recordAuditLog({
        userId: data.createdById,
        action: `INVENTORY_${data.type}`,
        entity: 'InventoryMovement',
        entityId: movement.id,
        newValues: {
          branchId: targetBranchId || null,
          ingredientId: data.ingredientId,
          type: data.type,
          quantity: deltaDec.toString(),
          balanceAfter: movement.balanceAfter?.toString(),
        },
      });

      if (targetBranchId) {
        void this.checkAndNotifyLowOrExpiringStock(targetBranchId, data.ingredientId);
      }

      return movement;
    } catch (err: any) {
      if (err instanceof NotFoundError || err instanceof BadRequestError) throw err;
      if (isPersistentDatabaseRequired()) {
        logger.error('Lỗi biến động kho trên cơ sở dữ liệu bền vững: ' + err.message);
        throw new Error(
          'Chế độ bảo đảm dữ liệu bền vững (Production): Giao dịch kho bị từ chối do cơ sở dữ liệu không khả dụng.'
        );
      }
      logger.warn('Prisma add stock movement fallback: ' + err.message);
    }

    // In-memory fallback
    const ing = inMemoryDB.ingredients.find((i) => i.id === data.ingredientId);
    if (!ing) throw new NotFoundError('Không tìm thấy nguyên liệu trong kho');

    const newBalance = Number(ing.currentStock) + delta;
    if (newBalance < 0 && (data.type === 'EXPORT_RECIPE' || data.type === 'EXPORT_SPOILAGE')) {
      throw new BadRequestError(
        `Số lượng xuất kho (${Math.abs(Number(data.quantity))}) vượt quá số lượng tồn hiện có trong kho (${ing.currentStock} ${ing.unit})`
      );
    }

    ing.currentStock = newBalance;
    const mov = {
      id: `mov-${Date.now()}`,
      ingredientId: data.ingredientId,
      branchId: targetBranchId || 'branch-001',
      type: data.type,
      quantity: delta,
      balanceAfter: newBalance,
      unitPrice: data.unitPrice || ing.costPrice,
      reason: data.reason || 'Cập nhật kho',
      createdAt: new Date().toISOString(),
    };
    inMemoryDB.inventoryMovements.unshift(mov as any);
    return mov;
  }
}

export const inventoryService = new InventoryService();
