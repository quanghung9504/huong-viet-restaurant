import { Request, Response, NextFunction } from 'express';
import { inventoryService } from './inventory.service.js';

export class InventoryController {
  async getIngredients(_req: Request, res: Response, next: NextFunction) {
    try {
      const data = await inventoryService.getIngredients();
      res.json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  async getMovements(req: Request, res: Response, next: NextFunction) {
    try {
      const ingredientId = req.query.ingredientId as string;
      const data = await inventoryService.getMovements(ingredientId);
      res.json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  async addMovement(req: Request, res: Response, next: NextFunction) {
    try {
      const movement = await inventoryService.addStockMovement(req.body);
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
