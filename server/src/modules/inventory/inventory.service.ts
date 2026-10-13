import { prisma } from '../../lib/prisma.js';
import { inMemoryDB } from '../../lib/mockData.js';
import { NotFoundError } from '../../lib/errors.js';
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
    try {
      const ing = await prisma.ingredient.findUnique({ where: { id: data.ingredientId } });
      if (!ing) throw new NotFoundError('Không tìm thấy nguyên liệu');

      const newBalance = Number(ing.currentStock) + data.quantity;
      await prisma.ingredient.update({
        where: { id: data.ingredientId },
        data: { currentStock: newBalance },
      });

      const movement = await prisma.inventoryMovement.create({
        data: {
          ingredientId: data.ingredientId,
          type: data.type,
          quantity: data.quantity,
          balanceAfter: newBalance,
          unitPrice: data.unitPrice || ing.costPrice,
          reason: data.reason || null,
        },
      });

      return movement;
    } catch (err: any) {
      logger.warn('Prisma add stock movement fallback: ' + err.message);
    }

    const ing = inMemoryDB.ingredients.find((i) => i.id === data.ingredientId);
    if (!ing) throw new NotFoundError('Không tìm thấy nguyên liệu');

    ing.currentStock = Number(ing.currentStock) + data.quantity;
    const mov = {
      id: `mov-${Date.now()}`,
      ingredientId: data.ingredientId,
      type: data.type,
      quantity: data.quantity,
      balanceAfter: ing.currentStock,
      unitPrice: data.unitPrice || ing.costPrice,
      reason: data.reason || 'Cập nhật kho',
      createdAt: new Date().toISOString(),
    };
    inMemoryDB.inventoryMovements.unshift(mov as any);
    return mov;
  }
}

export const inventoryService = new InventoryService();
