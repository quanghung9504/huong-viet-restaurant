import { Router } from 'express';
import { inventoryController } from './inventory.controller.js';
import { purchaseOrderController } from './purchase-order.controller.js';
import { branchInventoryController } from './branch-inventory.controller.js';
import { stocktakeController } from './stocktake.controller.js';
import {
  authenticate,
  requirePermissions,
  requireAnyPermission,
} from '../../middleware/authMiddleware.js';

const router = Router();

// Chef, Manager, Inventory Staff can see ingredients and stock levels
router.get(
  '/ingredients',
  authenticate,
  requirePermissions('inventory.read'),
  inventoryController.getIngredients
);

// Stock movements & Ledger (Inventory Staff & Manager)
router.get(
  '/movements',
  authenticate,
  requirePermissions('inventory.read'),
  inventoryController.getMovements
);

router.post(
  '/movements',
  authenticate,
  requireAnyPermission('inventory.receive', 'inventory.issue', 'inventory.adjust'),
  inventoryController.addMovement
);

// ----------------------------------------------------
// PHÂN HỆ QUẢN LÝ TỒN KHO CHI NHÁNH (BRANCH INVENTORY)
// ----------------------------------------------------

// Lấy danh sách tồn kho theo chi nhánh (Bảo đảm Branch Scope)
router.get(
  '/branches/:branchId/stock',
  authenticate,
  requirePermissions('inventory.read'),
  branchInventoryController.getBranchInventory
);

// Lấy chi tiết tồn kho 1 nguyên liệu tại chi nhánh
router.get(
  '/branches/:branchId/stock/:ingredientId',
  authenticate,
  requirePermissions('inventory.read'),
  branchInventoryController.getBranchIngredientStock
);

// ----------------------------------------------------
// PHÂN HỆ KIỂM KÊ KHO CHI NHÁNH (STOCKTAKE SESSIONS)
// ----------------------------------------------------

// Lấy danh sách các phiên kiểm kê
router.get(
  '/stocktakes',
  authenticate,
  requirePermissions('inventory.read'),
  stocktakeController.getSessions
);

// Lấy chi tiết 1 phiên kiểm kê
router.get(
  '/stocktakes/:id',
  authenticate,
  requirePermissions('inventory.read'),
  stocktakeController.getSessionById
);

// Khởi tạo phiên kiểm kê mới (DRAFT)
router.post(
  '/stocktakes',
  authenticate,
  requirePermissions('inventory.adjust'),
  stocktakeController.createSession
);

// Cập nhật số liệu kiểm đếm thực tế (COUNTING)
router.put(
  '/stocktakes/:id/items',
  authenticate,
  requirePermissions('inventory.adjust'),
  stocktakeController.updateItems
);

// Chuyển trạng thái phiên kiểm kê (SUBMIT, APPROVE, REJECT, POST, CANCEL)
router.patch(
  '/stocktakes/:id/status',
  authenticate,
  requirePermissions('inventory.adjust'),
  stocktakeController.updateStatus
);

// ----------------------------------------------------
// PHÂN HỆ QUẢN LÝ PHIẾU MUA HÀNG (PURCHASE ORDERS)
// ----------------------------------------------------

// Lấy danh sách phiếu mua hàng (Lọc theo chi nhánh, trạng thái)
router.get(
  '/purchase-orders',
  authenticate,
  requirePermissions('inventory.read'),
  purchaseOrderController.getPurchaseOrders
);

// Lấy chi tiết một phiếu mua hàng kèm các mặt hàng & lịch sử nhận
router.get(
  '/purchase-orders/:id',
  authenticate,
  requirePermissions('inventory.read'),
  purchaseOrderController.getPurchaseOrderById
);

// Lập phiếu mua hàng mới (DRAFT hoặc SUBMITTED)
router.post(
  '/purchase-orders',
  authenticate,
  requirePermissions('inventory.receive'),
  purchaseOrderController.createPurchaseOrder
);

// Cập nhật trạng thái phiếu mua hàng (SUBMIT, APPROVE, CANCEL)
router.patch(
  '/purchase-orders/:id/status',
  authenticate,
  requireAnyPermission('inventory.receive', 'inventory.adjust'),
  purchaseOrderController.updateStatus
);

// Lấy lịch sử các đợt nhận hàng (Receipts) của phiếu mua hàng
router.get(
  '/purchase-orders/:id/receipts',
  authenticate,
  requirePermissions('inventory.read'),
  purchaseOrderController.getReceipts
);

// Tiếp nhận hàng hóa theo phiếu mua hàng (Atomic Receiving)
router.post(
  '/purchase-orders/:id/receive',
  authenticate,
  requirePermissions('inventory.receive'),
  purchaseOrderController.receiveItems
);

export const inventoryRoutes = router;
