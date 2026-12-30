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

// VNPay gateway mode status (determined exclusively by Backend ENV, zero secrets exposed)
router.get('/vnpay/status', invoiceController.getVNPayStatus);

// MCH-01: Create VNPay 2.1.0 payment URL (Backend reads amount from Invoice DB, keeps PENDING)
router.post(
  '/vnpay/create',
  authenticate,
  requirePermissions('payments.create'),
  invoiceController.createVNPayPayment
);

// MCH-02: Official VNPay 2.1.0 IPN (GET query params, returns HTTP 200 { RspCode, Message })
router.get(
  '/vnpay/ipn',
  invoiceController.handleVNPayIPN
);

// MCH-03: VNPay Return URL verification (STRICTLY READ-ONLY, authenticated owner/branch scope)
router.get(
  '/vnpay/return',
  authenticate,
  invoiceController.verifyVNPayReturn
);

// MCH-04: VNPay 2.1.0 QueryDR Reconciliation (authenticated, payments.reconcile, branch-scoped)
router.post(
  '/vnpay/reconcile',
  authenticate,
  requirePermissions('payments.reconcile'),
  invoiceController.reconcileVNPayPayment
);

// MCH-05: VNPay 2.1.0 Full Refund (authenticated, payments.refund, branch-scoped)
router.post(
  '/vnpay/refund',
  authenticate,
  requirePermissions('payments.refund'),
  invoiceController.refundVNPayPayment
);

// Payment Gateway Webhook / IPN (Server-to-Server callback with signature verification)
router.post(
  '/webhook/:gateway',
  invoiceController.handleWebhook
);

// Active Reconciliation / Query Order Status (POST — state-mutating financial operation)
router.post(
  '/reconcile/:transactionCode',
  authenticate,
  requirePermissions('payments.reconcile'),
  invoiceController.reconcilePayment
);

// Read-only Payment Status lookup (GET — zero side effects, never calls reconcilePayment or mutates DB)
router.get(
  '/reconcile/:transactionCode',
  authenticate,
  requirePermissions('payments.read'),
  invoiceController.getPaymentStatus
);

// Refund invoice (MANAGER only - Cashier cannot refund without manager permission)
router.post(
  '/:id/refund',
  authenticate,
  requirePermissions('payments.refund'),
  invoiceController.refundInvoice
);

export const invoiceRoutes = router;
