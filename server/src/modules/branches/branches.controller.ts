import { Request, Response, NextFunction } from 'express';
import { branchesService } from './branches.service.js';

export class BranchesController {
  async getBranches(_req: Request, res: Response, next: NextFunction) {
    try {
      const branches = await branchesService.getAllBranches();
      res.json({ success: true, data: branches });
    } catch (error) {
      next(error);
    }
  }

  async getRestaurantInfo(_req: Request, res: Response, next: NextFunction) {
    try {
      const info = await branchesService.getRestaurantInfo();
      res.json({ success: true, data: info });
    } catch (error) {
      next(error);
    }
  }
}

export const branchesController = new BranchesController();
