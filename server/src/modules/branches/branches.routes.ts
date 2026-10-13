import { Router } from 'express';
import { branchesController } from './branches.controller.js';

const router = Router();

router.get('/', branchesController.getBranches);
router.get('/info', branchesController.getRestaurantInfo);

export const branchRoutes = router;
