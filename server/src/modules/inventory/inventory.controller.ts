import { Request, Response, NextFunction } from 'express';
import { inventoryService } from './inventory.service.js';
import { AuthenticatedRequest } from '../../middleware/authMiddleware.js';
import { BadRequestError } from '../../lib/errors.js';
import { assertStaffBranchAccess, resolveScopedBranchId } from '../../lib/branchScope.js';

export class InventoryController {
  async getIngredients(req: Request, res: Response, next: NextFunction) {
    try {
      const authUser = (req as AuthenticatedRequest).user;
      const queryBranchId = req.query.branchId as string | undefined;
      const targetBranchId = resolveScopedBranchId(authUser, queryBranchId);

      const data = await inventoryService.getIngredients(targetBranchId);
      res.json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  async getMovements(req: Request, res: Response, next: NextFunction) {
    try {
      const authUser = (req as AuthenticatedRequest).user;
      const queryBranchId = req.query.branchId as string | undefined;
      const targetBranchId = resolveScopedBranchId(authUser, queryBranchId);
      const ingredientId = req.query.ingredientId as string | undefined;

      const data = await inventoryService.getMovements(ingredientId, targetBranchId);
      res.json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  async addMovement(req: Request, res: Response, next: NextFunction) {
    try {
      const authUser = (req as AuthenticatedRequest).user;
      const branchId = req.body.branchId || authUser?.branchId;

      if (!branchId) {
        throw new BadRequestError('Vui lòng chỉ định branchId cho biến động kho');
      }

      if (authUser) {
        assertStaffBranchAccess(
          authUser,
          branchId,
          'Bạn không có quyền tạo biến động kho cho chi nhánh khác'
        );
      }

      const movement = await inventoryService.addStockMovement({
        ...req.body,
        branchId,
        createdById: authUser?.userId,
      });

      res.status(201).json({
        success: true,
        message: 'Ghi nhận biến động kho thành công',
        data: movement,
      });
    } catch (error) {
      next(error);
    }
  }
}

export const inventoryController = new InventoryController();
