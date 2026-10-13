import { Router } from 'express';
import { promotionsController } from './promotions.controller.js';

const router = Router();

router.get('/', promotionsController.getActiveVouchers);
router.post('/validate', promotionsController.validateVoucher);

export const promotionRoutes = router;
