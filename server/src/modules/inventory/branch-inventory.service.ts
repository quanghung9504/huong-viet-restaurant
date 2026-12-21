import { prisma } from '../../lib/prisma.js';
import { NotFoundError, ForbiddenError } from '../../lib/errors.js';
import { TokenPayload } from '../../lib/jwt.js';

export class BranchInventoryService {
  /**
   * Lấy danh sách tồn kho của một chi nhánh kèm thông tin nguyên liệu
   * Tuân thủ Branch Scope Isolation: Nhân viên chỉ được xem chi nhánh của mình (trừ SUPER_ADMIN)
   */
  async getBranchInventory(branchId: string, user: TokenPayload) {
    if (user.role !== 'SUPER_ADMIN' && user.branchId !== branchId) {
      throw new ForbiddenError('Bạn không có quyền truy cập dữ liệu tồn kho của chi nhánh khác');
    }

    const branch = await prisma.branch.findUnique({
      where: { id: branchId },
    });

    if (!branch) {
      throw new NotFoundError('Không tìm thấy chi nhánh yêu cầu');
    }

    const branchInventories = await prisma.branchInventory.findMany({
      where: { branchId },
      include: {
        ingredient: {
          select: {
            id: true,
            code: true,
            name: true,
            unit: true,
            minStockAlert: true,
            costPrice: true,
            currentStock: true,
          },
        },
      },
      orderBy: {
        ingredient: {
          name: 'asc',
        },
      },
    });

    return {
      branch: {
        id: branch.id,
        name: branch.name,
        code: branch.code,
      },
      items: branchInventories,
    };
  }

  /**
   * Lấy chi tiết tồn kho của 1 nguyên liệu tại 1 chi nhánh
   */
  async getBranchIngredientStock(branchId: string, ingredientId: string, user: TokenPayload) {
    if (user.role !== 'SUPER_ADMIN' && user.branchId !== branchId) {
      throw new ForbiddenError('Bạn không có quyền truy cập dữ liệu tồn kho của chi nhánh khác');
    }

    const stock = await prisma.branchInventory.findUnique({
      where: {
        branchId_ingredientId: {
          branchId,
          ingredientId,
        },
      },
      include: {
        ingredient: true,
      },
    });

    if (!stock) {
      throw new NotFoundError('Nguyên liệu này chưa có bản ghi tồn kho tại chi nhánh chỉ định');
    }

    return stock;
  }
}

export const branchInventoryService = new BranchInventoryService();
