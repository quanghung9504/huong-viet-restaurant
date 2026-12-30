import { Router } from 'express';
import { reservationController } from './reservation.controller.js';
import { validateBody } from '../../middleware/validate.js';
import {
  createReservationSchema,
  updateReservationStatusSchema,
  confirmReservationDepositSchema,
} from './reservation.validator.js';
import {
  authenticate,
  optionalAuthenticate,
  requirePermissions,
  requireRoles,
} from '../../middleware/authMiddleware.js';
import {
  publicBookingRateLimiter,
  lookupReservationRateLimiter,
} from '../../middleware/securityMiddleware.js';

const router = Router();

// Public / Customer Booking & Lookup
router.get('/capacity-check', reservationController.checkCapacity);
router.post(
  '/',
  optionalAuthenticate,
  validateBody(createReservationSchema),
  reservationController.createReservation
);
router.get(
  '/lookup/:code',
  lookupReservationRateLimiter,
  optionalAuthenticate,
  reservationController.getByCode
);
router.post(
  '/lookup/:code/cancel',
  lookupReservationRateLimiter,
  optionalAuthenticate,
  reservationController.cancelByLookupCode
);

// Customer Personal Reservations & Self-Cancellation (Anti-IDOR)
router.get(
  '/my',
  authenticate,
  requirePermissions('reservations.read_own'),
  reservationController.getMyReservations
);
router.patch(
  '/:id/cancel',
  authenticate,
  requirePermissions('reservations.cancel_own'),
  reservationController.cancelMyReservation
);

// Staff Operations (Receptionist, Manager)
router.get(
  '/',
  authenticate,
  requirePermissions('reservations.read'),
  reservationController.getReservations
);

router.post(
  '/:id/check-in',
  authenticate,
  requirePermissions('reservations.check_in'),
  reservationController.checkIn
);

router.patch(
  '/:id/status',
  authenticate,
  requirePermissions('reservations.update'),
  validateBody(updateReservationStatusSchema),
  reservationController.updateStatus
);

router.post(
  '/:id/confirm-deposit',
  authenticate,
  requireRoles('SUPER_ADMIN', 'MANAGER', 'RECEPTIONIST', 'CASHIER'),
  validateBody(confirmReservationDepositSchema),
  reservationController.confirmDeposit
);

export const reservationRoutes = router;
