import { Response, NextFunction } from 'express';
import { AuthenticatedRequest } from '../../middleware/authMiddleware.js';
import { branchInventoryService } from './branch-inventory.service.js';

export class BranchInventoryController {
  async getBranchInventory(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { branchId } = req.params;
      const result = await branchInventoryService.getBranchInventory(branchId, req.user!);
      res.json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  async getBranchIngredientStock(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { branchId, ingredientId } = req.params;
      const result = await branchInventoryService.getBranchIngredientStock(branchId, ingredientId, req.user!);
      res.json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }
}

export const branchInventoryController = new BranchInventoryController();
