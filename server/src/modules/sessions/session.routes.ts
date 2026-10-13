import { Router } from 'express';
import { sessionController } from './session.controller.js';

const router = Router();

// QR code table access
router.get('/table/:tableCode', sessionController.getTableSession);
router.post('/table/:tableCode/call-staff', sessionController.callStaff);

export const sessionRoutes = router;
