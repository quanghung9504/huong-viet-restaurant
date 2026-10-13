import { Router } from 'express';
import { reservationController } from './reservation.controller.js';
import { validateBody } from '../../middleware/validate.js';
import {
  createReservationSchema,
  updateReservationStatusSchema,
} from './reservation.validator.js';
import { authenticate, requireRoles } from '../../middleware/authMiddleware.js';

const router = Router();

// Public: Customer creates reservation & looks up reservation by code
router.post('/', validateBody(createReservationSchema), reservationController.createReservation);
router.get('/lookup/:code', reservationController.getByCode);

// Staff/Admin endpoints
router.get(
  '/',
  authenticate,
  requireRoles('MANAGER', 'RECEPTIONIST', 'WAITER'),
  reservationController.getReservations
);

router.post(
  '/:id/check-in',
  authenticate,
  requireRoles('MANAGER', 'RECEPTIONIST'),
  reservationController.checkIn
);

router.patch(
  '/:id/status',
  authenticate,
  requireRoles('MANAGER', 'RECEPTIONIST'),
  validateBody(updateReservationStatusSchema),
  reservationController.updateStatus
);

export const reservationRoutes = router;
