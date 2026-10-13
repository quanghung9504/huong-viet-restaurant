import { prisma } from '../../lib/prisma.js';
import { inMemoryDB } from '../../lib/mockData.js';
import { NotFoundError } from '../../lib/errors.js';
import { logger } from '../../lib/logger.js';

export class MenuService {
  async getCategories() {
    try {
      const categories = await prisma.menuCategory.findMany({
        where: { isActive: true },
        include: {
          menuItems: {
            where: { status: { not: 'DISCONTINUED' } },
            include: { variants: true },
          },
        },
        orderBy: { displayOrder: 'asc' },
      });
      if (categories.length > 0) return categories;
    } catch (err: any) {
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
      if (items.length > 0) return items;
    } catch (err: any) {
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
    try {
      const updated = await prisma.menuItem.update({
        where: { id },
        data: { status },
      });
      return updated;
    } catch (err: any) {
      logger.warn('Prisma update item status fallback: ' + err.message);
    }

    const item = inMemoryDB.menuItems.find((i) => i.id === id);
    if (!item) throw new NotFoundError('Không tìm thấy món ăn');
    item.status = status;
    return item;
  }
}

export const menuService = new MenuService();
