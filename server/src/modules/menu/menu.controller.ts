import { Request, Response, NextFunction } from 'express';
import { menuService } from './menu.service.js';
import { AuthenticatedRequest } from '../../middleware/authMiddleware.js';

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

  async createItem(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const item = await menuService.createItem(
        req.body,
        req.user?.userId,
        req.user?.email
      );
      res.status(201).json({
        success: true,
        message: 'Thêm món mới thành công',
        data: item,
      });
    } catch (error) {
      next(error);
    }
  }

  async updateItem(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const item = await menuService.updateItem(
        id,
        req.body,
        req.user?.userId,
        req.user?.email
      );
      res.json({
        success: true,
        message: 'Cập nhật món thành công',
        data: item,
      });
    } catch (error) {
      next(error);
    }
  }

  async deleteItem(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const item = await menuService.deleteItem(
        id,
        req.user?.userId,
        req.user?.email
      );
      res.json({
        success: true,
        message: 'Đã ngừng kinh doanh món',
        data: item,
      });
    } catch (error) {
      next(error);
    }
  }

  async getRecipeItems(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const data = await menuService.getRecipeItems(id);
      res.json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  async saveRecipeItem(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const { ingredientId, quantityNeeded } = req.body;
      const data = await menuService.saveRecipeItem(
        id,
        ingredientId,
        Number(quantityNeeded),
        req.user?.userId,
        req.user?.email
      );
      res.json({
        success: true,
        message: 'Lưu công thức định lượng thành công',
        data,
      });
    } catch (error) {
      next(error);
    }
  }

  async removeRecipeItem(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { id, ingredientId } = req.params;
      await menuService.removeRecipeItem(
        id,
        ingredientId,
        req.user?.userId,
        req.user?.email
      );
      res.json({
        success: true,
        message: 'Đã xóa nguyên liệu khỏi công thức',
      });
    } catch (error) {
      next(error);
    }
  }
}

export const menuController = new MenuController();
