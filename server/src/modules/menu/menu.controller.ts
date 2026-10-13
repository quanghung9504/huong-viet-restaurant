import { Request, Response, NextFunction } from 'express';
import { menuService } from './menu.service.js';

export class MenuController {
  async getCategories(_req: Request, res: Response, next: NextFunction) {
    try {
      const data = await menuService.getCategories();
      res.json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  async getAllItems(req: Request, res: Response, next: NextFunction) {
    try {
      const { search, categoryId } = req.query;
      const data = await menuService.getAllItems(search as string, categoryId as string);
      res.json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  async updateItemStatus(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const { status } = req.body;
      const updated = await menuService.updateItemStatus(id, status);
      res.json({
        success: true,
        message: 'Cập nhật trạng thái món thành công',
        data: updated,
      });
    } catch (error) {
      next(error);
    }
  }
}

export const menuController = new MenuController();
