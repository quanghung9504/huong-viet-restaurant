import { Request, Response, NextFunction } from 'express';
import { forecastService } from './forecast.service.js';

export class ForecastController {
  async getRevenueForecast(_req: Request, res: Response, next: NextFunction) {
    try {
      const data = await forecastService.getRevenueForecast();
      res.json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  async getIngredientForecast(_req: Request, res: Response, next: NextFunction) {
    try {
      const data = await forecastService.getIngredientDemandForecast();
      res.json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }
}

export const forecastController = new ForecastController();
