import { Router } from 'express';
import { invoiceController } from './invoice.controller.js';
import {
  authenticate,
  optionalAuthenticate,
  requirePermissions,
} from '../../middleware/authMiddleware.js';

const router = Router();

// View invoices list
router.get(
  '/',
  authenticate,
  requirePermissions('invoices.read'),
  invoiceController.getInvoices
);

// Calculate bill for table session (with BOLA protection)
router.get('/calculate/:sessionId', optionalAuthenticate, invoiceController.calculateBill);

// Process payment (CASHIER, MANAGER only - Chef/Waiter/Customer forbidden)
router.post(
  '/pay',
  authenticate,
  requirePermissions('payments.create'),
  invoiceController.processPayment
);

// Payment Gateway Webhook / IPN (Server-to-Server callback with signature verification)
router.post(
  '/webhook/:gateway',
  invoiceController.handleWebhook
);

// Active Reconciliation / Query Order Status
router.get(
  '/reconcile/:transactionCode',
  authenticate,
  requirePermissions('payments.read'),
  invoiceController.reconcilePayment
);

// Refund invoice (MANAGER only - Cashier cannot refund without manager permission)
router.post(
  '/:id/refund',
  authenticate,
  requirePermissions('payments.refund'),
  invoiceController.refundInvoice
);

export const invoiceRoutes = router;
