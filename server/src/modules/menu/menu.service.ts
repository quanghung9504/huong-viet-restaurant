import { prisma, isPersistentDatabaseRequired } from '../../lib/prisma.js';
import { inMemoryDB } from '../../lib/mockData.js';
import { NotFoundError, BadRequestError } from '../../lib/errors.js';
import { recordAuditLog } from '../../lib/audit.js';
import { logger } from '../../lib/logger.js';

export class MenuService {
  async getCategories() {
    try {
      const categories = await prisma.menuCategory.findMany({
        where: { isActive: true },
        include: {
          menuItems: {
            where: {
              status: { not: 'DISCONTINUED' },
              NOT: { code: { startsWith: 'ITEM-' } },
            },
            include: { variants: true },
          },
        },
        orderBy: { displayOrder: 'asc' },
      });
      if (isPersistentDatabaseRequired() || categories.length > 0) return categories;
    } catch (err: any) {
      if (isPersistentDatabaseRequired()) {
        logger.error('Prisma getCategories failed in persistent DB mode: ' + err.message);
        throw err;
      }
      logger.warn('Prisma get menu fallback: ' + err.message);
    }

    return inMemoryDB.categories.map((c) => ({
      ...c,
      menuItems: inMemoryDB.menuItems.filter((i) => i.categoryId === c.id),
    }));
  }

  async getAllItems(search?: string, categoryId?: string) {
    try {
      const items = await prisma.menuItem.findMany({
        where: {
          NOT: { code: { startsWith: 'ITEM-' } },
          ...(categoryId && { categoryId }),
          ...(search && {
            OR: [
              { name: { contains: search, mode: 'insensitive' } },
              { code: { contains: search, mode: 'insensitive' } },
            ],
          }),
        },
        include: { category: true, variants: true },
        orderBy: { code: 'asc' },
      });
      if (isPersistentDatabaseRequired() || items.length > 0) return items;
    } catch (err: any) {
      if (isPersistentDatabaseRequired()) {
        logger.error('Prisma getAllItems failed in persistent DB mode: ' + err.message);
        throw err;
      }
      logger.warn('Prisma getAllItems fallback: ' + err.message);
    }

    let items = inMemoryDB.menuItems;
    if (categoryId) {
      items = items.filter((i) => i.categoryId === categoryId);
    }
    if (search) {
      const q = search.toLowerCase();
      items = items.filter((i) => i.name.toLowerCase().includes(q) || i.code.toLowerCase().includes(q));
    }
    return items.map((i) => ({
      ...i,
      category: inMemoryDB.categories.find((c) => c.id === i.categoryId),
    }));
  }

  async updateItemStatus(id: string, status: string) {
    const ALLOWED_STATUSES = ['AVAILABLE', 'OUT_OF_STOCK', 'DISCONTINUED'];
    if (!ALLOWED_STATUSES.includes(status)) {
      throw new BadRequestError(`Trạng thái món ăn không hợp lệ: ${status}`);
    }
    try {
      const updated = await prisma.menuItem.update({
        where: { id },
        data: { status },
      });
      return updated;
    } catch (err: any) {
      if (err instanceof BadRequestError) throw err;
      if (isPersistentDatabaseRequired()) {
        if (err?.code === 'P2025') throw new NotFoundError('Không tìm thấy món ăn');
        logger.error('Prisma updateItemStatus failed in persistent DB mode: ' + err.message);
        throw err;
      }
      logger.warn('Prisma update item status fallback: ' + err.message);
    }

    const item = inMemoryDB.menuItems.find((i) => i.id === id);
    if (!item) throw new NotFoundError('Không tìm thấy món ăn');
    item.status = status;
    return item;
  }

  async createItem(
    data: {
      categoryId: string;
      code: string;
      name: string;
      description?: string;
      imageUrl?: string;
      basePrice: number;
      preparationMinutes?: number;
      spiceLevel?: number;
      isVegetarian?: boolean;
      allergens?: string;
      isFeatured?: boolean;
    },
    callerUserId?: string,
    callerEmail?: string
  ) {
    if (!data.name || !data.name.trim()) {
      throw new BadRequestError('Tên món ăn không được để trống');
    }
    if (!data.categoryId) {
      throw new BadRequestError('Vui lòng chọn danh mục món ăn');
    }
    if (
      typeof data.basePrice !== 'number' ||
      !Number.isFinite(data.basePrice) ||
      data.basePrice <= 0 ||
      data.basePrice > 100_000_000
    ) {
      throw new BadRequestError('Giá món ăn phải là số dương lớn hơn 0 (tối đa 100.000.000đ)');
    }

    try {
      const item = await prisma.menuItem.create({
        data: {
          ...data,
          status: 'AVAILABLE',
        },
      });

      await recordAuditLog({
        userId: callerUserId,
        userEmail: callerEmail,
        action: 'CREATE_MENU_ITEM',
        entity: 'MenuItem',
        entityId: item.id,
        newValues: data,
      });

      return item;
    } catch (err: any) {
      if (err instanceof BadRequestError) throw err;
      if (isPersistentDatabaseRequired()) {
        logger.error('Lỗi tạo món ăn trên cơ sở dữ liệu bền vững: ' + err.message);
        throw new Error(
          'Chế độ bảo đảm dữ liệu bền vững (Production): Giao dịch tạo món bị từ chối do cơ sở dữ liệu không khả dụng.'
        );
      }
      logger.warn('Prisma create item fallback: ' + err.message);
    }

    const newItem = {
      id: `item-${Date.now()}`,
      ...data,
      status: 'AVAILABLE',
    };
    inMemoryDB.menuItems.push(newItem as any);
    return newItem;
  }

  async updateItem(
    id: string,
    data: Partial<{
      name: string;
      description: string;
      imageUrl: string;
      basePrice: number;
      preparationMinutes: number;
      spiceLevel: number;
      isVegetarian: boolean;
      allergens: string;
      isFeatured: boolean;
      status: string;
    }>,
    callerUserId?: string,
    callerEmail?: string
  ) {
    if (
      data.basePrice !== undefined &&
      (typeof data.basePrice !== 'number' ||
        !Number.isFinite(data.basePrice) ||
        data.basePrice <= 0 ||
        data.basePrice > 100_000_000)
    ) {
      throw new BadRequestError('Giá món ăn cập nhật phải là số dương lớn hơn 0 (tối đa 100.000.000đ)');
    }
    if (data.status !== undefined && !['AVAILABLE', 'OUT_OF_STOCK', 'DISCONTINUED'].includes(data.status)) {
      throw new BadRequestError(`Trạng thái món ăn không hợp lệ: ${data.status}`);
    }

    try {
      const existing = await prisma.menuItem.findUnique({ where: { id } });
      if (!existing) throw new NotFoundError('Không tìm thấy món ăn');

      const updated = await prisma.menuItem.update({
        where: { id },
        data,
      });

      // If price was modified, record special audit log
      if (data.basePrice !== undefined && Number(data.basePrice) !== Number(existing.basePrice)) {
        await recordAuditLog({
          userId: callerUserId,
          userEmail: callerEmail,
          action: 'UPDATE_MENU_PRICE',
          entity: 'MenuItem',
          entityId: id,
          oldValues: { basePrice: Number(existing.basePrice) },
          newValues: { basePrice: Number(data.basePrice) },
        });
      }

      return updated;
    } catch (err: any) {
      if (err instanceof NotFoundError || err instanceof BadRequestError) throw err;
      if (isPersistentDatabaseRequired()) {
        logger.error('Lỗi cập nhật món ăn trên cơ sở dữ liệu bền vững: ' + err.message);
        throw new Error(
          'Chế độ bảo đảm dữ liệu bền vững (Production): Giao dịch cập nhật món bị từ chối do cơ sở dữ liệu không khả dụng.'
        );
      }
      logger.warn('Prisma update item fallback: ' + err.message);
    }

    const item = inMemoryDB.menuItems.find((i) => i.id === id);
    if (!item) throw new NotFoundError('Không tìm thấy món ăn');
    Object.assign(item, data);
    return item;
  }

  async deleteItem(id: string, callerUserId?: string, callerEmail?: string) {
    try {
      const updated = await prisma.menuItem.update({
        where: { id },
        data: { status: 'DISCONTINUED' },
      });

      await recordAuditLog({
        userId: callerUserId,
        userEmail: callerEmail,
        action: 'DISCONTINUE_MENU_ITEM',
        entity: 'MenuItem',
        entityId: id,
      });

      return updated;
    } catch (err: any) {
      if (isPersistentDatabaseRequired()) {
        if (err?.code === 'P2025') throw new NotFoundError('Không tìm thấy món ăn');
        logger.error('Prisma deleteItem failed in persistent DB mode: ' + err.message);
        throw err;
      }
      logger.warn('Prisma delete item fallback: ' + err.message);
    }

    const item = inMemoryDB.menuItems.find((i) => i.id === id);
    if (!item) throw new NotFoundError('Không tìm thấy món ăn');
    item.status = 'DISCONTINUED';
    return item;
  }

  async getRecipeItems(menuItemId: string) {
    try {
      const recipes = await prisma.recipeItem.findMany({
        where: { menuItemId },
        include: { ingredient: true },
      });
      if (isPersistentDatabaseRequired() || recipes.length > 0) {
        return recipes.map((r) => ({
          id: r.id,
          menuItemId: r.menuItemId,
          ingredientId: r.ingredientId,
          ingredientCode: r.ingredient.code,
          ingredientName: r.ingredient.name,
          unit: r.ingredient.unit,
          quantityNeeded: Number(r.quantityNeeded),
        }));
      }
    } catch (err: any) {
      if (isPersistentDatabaseRequired()) {
        logger.error('Prisma getRecipeItems failed in persistent DB mode: ' + err.message);
        throw err;
      }
      logger.warn('Prisma getRecipeItems fallback: ' + err.message);
    }

    const memRecipes = ((inMemoryDB as any).recipeItems || []).filter((r: any) => r.menuItemId === menuItemId);
    return memRecipes.map((r: any) => {
      const ing = inMemoryDB.ingredients.find((i) => i.id === r.ingredientId);
      return {
        id: r.id,
        menuItemId: r.menuItemId,
        ingredientId: r.ingredientId,
        ingredientCode: ing?.code || 'ING-XXX',
        ingredientName: ing?.name || 'Nguyên liệu',
        unit: ing?.unit || 'kg',
        quantityNeeded: Number(r.quantityNeeded),
      };
    });
  }

  async saveRecipeItem(
    menuItemId: string,
    ingredientId: string,
    quantityNeeded: number,
    callerUserId?: string,
    callerEmail?: string
  ) {
    if (typeof quantityNeeded !== 'number' || !Number.isFinite(quantityNeeded) || quantityNeeded <= 0 || quantityNeeded > 10000) {
      throw new BadRequestError('Định lượng nguyên liệu phải là số dương lớn hơn 0');
    }

    try {
      const [menuExists, ingExists] = await Promise.all([
        prisma.menuItem.findUnique({ where: { id: menuItemId }, select: { id: true } }),
        prisma.ingredient.findUnique({ where: { id: ingredientId }, select: { id: true } }),
      ]);
      if (!menuExists || !ingExists) {
        if (
          !isPersistentDatabaseRequired() &&
          inMemoryDB.menuItems.some((m) => m.id === menuItemId) &&
          inMemoryDB.ingredients.some((i) => i.id === ingredientId)
        ) {
          throw new Error('FALLBACK_TO_INMEMORY_RECIPE');
        }
        if (!menuExists) throw new NotFoundError('Không tìm thấy món ăn để gắn định lượng');
        throw new NotFoundError('Không tìm thấy nguyên liệu để gắn định lượng');
      }

      const saved = await prisma.recipeItem.upsert({
        where: {
          menuItemId_ingredientId: { menuItemId, ingredientId },
        },
        create: {
          menuItemId,
          ingredientId,
          quantityNeeded,
        },
        update: {
          quantityNeeded,
        },
        include: { ingredient: true },
      });

      await recordAuditLog({
        userId: callerUserId,
        userEmail: callerEmail,
        action: 'UPDATE_MENU_RECIPE',
        entity: 'RecipeItem',
        entityId: saved.id,
        newValues: { menuItemId, ingredientId, quantityNeeded },
      });

      return {
        id: saved.id,
        menuItemId: saved.menuItemId,
        ingredientId: saved.ingredientId,
        ingredientCode: saved.ingredient.code,
        ingredientName: saved.ingredient.name,
        unit: saved.ingredient.unit,
        quantityNeeded: Number(saved.quantityNeeded),
      };
    } catch (err: any) {
      if (err instanceof NotFoundError || err instanceof BadRequestError) throw err;
      if (isPersistentDatabaseRequired()) {
        logger.error('Lỗi lưu định lượng BOM trên cơ sở dữ liệu bền vững: ' + err.message);
        throw new Error(
          'Chế độ bảo đảm dữ liệu bền vững (Production): Giao dịch định lượng BOM bị từ chối do cơ sở dữ liệu không khả dụng.'
        );
      }
      logger.warn('Prisma saveRecipeItem fallback: ' + err.message);
    }

    // In-memory fallback
    const memList: any[] = (inMemoryDB as any).recipeItems || [];
    let existing = memList.find((r) => r.menuItemId === menuItemId && r.ingredientId === ingredientId);
    if (existing) {
      existing.quantityNeeded = quantityNeeded;
    } else {
      existing = {
        id: `rcp-${Date.now()}`,
        menuItemId,
        ingredientId,
        quantityNeeded,
      };
      memList.push(existing);
    }

    const ing = inMemoryDB.ingredients.find((i) => i.id === ingredientId);
    return {
      id: existing.id,
      menuItemId: existing.menuItemId,
      ingredientId: existing.ingredientId,
      ingredientCode: ing?.code || 'ING-XXX',
      ingredientName: ing?.name || 'Nguyên liệu',
      unit: ing?.unit || 'kg',
      quantityNeeded: Number(existing.quantityNeeded),
    };
  }

  async removeRecipeItem(
    menuItemId: string,
    ingredientId: string,
    callerUserId?: string,
    callerEmail?: string
  ) {
    try {
      await prisma.recipeItem.deleteMany({
        where: { menuItemId, ingredientId },
      });

      await recordAuditLog({
        userId: callerUserId,
        userEmail: callerEmail,
        action: 'DELETE_MENU_RECIPE',
        entity: 'RecipeItem',
        entityId: `${menuItemId}:${ingredientId}`,
      });

      return { success: true };
    } catch (err: any) {
      if (isPersistentDatabaseRequired()) {
        logger.error('Prisma removeRecipeItem failed in persistent DB mode: ' + err.message);
        throw err;
      }
      logger.warn('Prisma removeRecipeItem fallback: ' + err.message);
    }

    const memList: any[] = (inMemoryDB as any).recipeItems || [];
    const index = memList.findIndex((r) => r.menuItemId === menuItemId && r.ingredientId === ingredientId);
    if (index !== -1) {
      memList.splice(index, 1);
    }
    return { success: true };
  }
}

export const menuService = new MenuService();
