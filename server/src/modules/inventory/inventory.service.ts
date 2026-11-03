import { prisma, isPersistentDatabaseRequired } from '../../lib/prisma.js';
import { inMemoryDB } from '../../lib/mockData.js';
import { NotFoundError, BadRequestError } from '../../lib/errors.js';
import { logger } from '../../lib/logger.js';

export class InventoryService {
  async getIngredients() {
    try {
      const list = await prisma.ingredient.findMany({
        include: { supplier: true },
        orderBy: { code: 'asc' },
      });
      if (list.length > 0) return list;
    } catch (err: any) {
      logger.warn('Prisma get ingredients fallback: ' + err.message);
    }

    return inMemoryDB.ingredients.map((ing) => ({
      ...ing,
      isLowStock: Number(ing.currentStock) <= Number(ing.minStockAlert),
    }));
  }

  async getMovements(ingredientId?: string) {
    try {
      const list = await prisma.inventoryMovement.findMany({
        where: ingredientId ? { ingredientId } : {},
        include: { ingredient: true },
        orderBy: { createdAt: 'desc' },
      });
      if (list.length > 0) return list;
    } catch (err: any) {
      logger.warn('Prisma get movements fallback: ' + err.message);
    }

    return inMemoryDB.inventoryMovements.map((m) => ({
      ...m,
      ingredient: inMemoryDB.ingredients.find((i) => i.id === m.ingredientId),
    }));
  }

  async addStockMovement(data: {
    ingredientId: string;
    type: 'IMPORT' | 'EXPORT_RECIPE' | 'EXPORT_SPOILAGE' | 'ADJUSTMENT';
    quantity: number;
    unitPrice?: number;
    reason?: string;
  }) {
    // Chuẩn hóa delta: IMPORT là dương (+), EXPORT là âm (-), ADJUSTMENT là giá trị truyền vào
    const delta =
      data.type === 'IMPORT'
        ? Math.abs(data.quantity)
        : data.type === 'ADJUSTMENT'
        ? data.quantity
        : -Math.abs(data.quantity);

    try {
      const movement = await prisma.$transaction(async (tx) => {
        let freshIng: any = null;
        try {
          const rows: any[] = await tx.$queryRaw`
            SELECT id, name, unit, "currentStock", "costPrice"
            FROM "Ingredient"
            WHERE id = ${data.ingredientId}
            FOR UPDATE
          `;
          if (rows && rows.length > 0) {
            freshIng = rows[0];
          }
        } catch {
          freshIng = await tx.ingredient.findUnique({ where: { id: data.ingredientId } });
        }

        if (!freshIng) throw new NotFoundError('Không tìm thấy nguyên liệu trong kho');

        const newBalance = Number(freshIng.currentStock) + delta;
        if (newBalance < 0 && (data.type === 'EXPORT_RECIPE' || data.type === 'EXPORT_SPOILAGE')) {
          throw new BadRequestError(
            `Số lượng xuất kho (${Math.abs(data.quantity)}) vượt quá số lượng tồn hiện có trong kho (${freshIng.currentStock} ${freshIng.unit})`
          );
        }

        await tx.ingredient.update({
          where: { id: data.ingredientId },
          data: { currentStock: newBalance },
        });

        return await tx.inventoryMovement.create({
          data: {
            ingredientId: data.ingredientId,
            type: data.type,
            quantity: delta,
            balanceAfter: newBalance,
            unitPrice: data.unitPrice || freshIng.costPrice,
            reason: data.reason || null,
          },
        });
      });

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
        `Số lượng xuất kho (${Math.abs(data.quantity)}) vượt quá số lượng tồn hiện có trong kho (${ing.currentStock} ${ing.unit})`
      );
    }

    ing.currentStock = newBalance;
    const mov = {
      id: `mov-${Date.now()}`,
      ingredientId: data.ingredientId,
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
