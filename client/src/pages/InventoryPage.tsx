import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Boxes,
  ClipboardList,
  Truck,
  ArrowUpRight,
  ClipboardCheck,
  UtensilsCrossed,
  History,
  AlertTriangle,
  RefreshCw,
  Plus,
  Home,
  ChevronRight,
  ShieldAlert,
  Building2,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { api } from '../services/api';
import { getSocket } from '../services/socket';
import { Ingredient, InventoryMovement } from '../types';
import { useAuth } from '../context/AuthContext';
import { InventoryOverviewTab } from '../components/inventory/InventoryOverviewTab';
import { IngredientListTab } from '../components/inventory/IngredientListTab';
import { IngredientDetailModal } from '../components/inventory/IngredientDetailModal';
import { PurchaseOrdersTab } from '../components/inventory/PurchaseOrdersTab';
import { CreatePurchaseOrderModal, PurchaseOrderRecord } from '../components/inventory/CreatePurchaseOrderModal';
import { StockExportTab } from '../components/inventory/StockExportTab';
import { StockAuditTab } from '../components/inventory/StockAuditTab';
import { RecipeBOMTab } from '../components/inventory/RecipeBOMTab';
import { InventoryMovementsTab } from '../components/inventory/InventoryMovementsTab';
import { StockAlertsTab } from '../components/inventory/StockAlertsTab';

export const InventoryPage: React.FC = () => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<string>('overview');

  // Main data states
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [movements, setMovements] = useState<InventoryMovement[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Selected ingredient for detail modal
  const [selectedIngredient, setSelectedIngredient] = useState<Ingredient | null>(null);

  // Realtime trigger counter synced to child tabs (e.g. StockAuditTab)
  const [realtimeTick, setRealtimeTick] = useState<number>(0);

  // Purchase order creation modal
  const [createPOModalOpen, setCreatePOModalOpen] = useState<boolean>(false);

  // Purchase orders state loaded from API (with fallback)
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrderRecord[]>([]);
  const [stocktakeCount, setStocktakeCount] = useState<number>(0);

  const showToast = (type: 'success' | 'error', text: string) => {
    setToastMsg({ type, text });
    setTimeout(() => setToastMsg(null), 4000);
  };

  // Branch state (DEF-FE-11: hỗ trợ SUPER_ADMIN chọn chi nhánh, không hardcode 'branch-001')
  const [branches, setBranches] = useState<Array<{ id: string; code: string; name: string }>>([]);
  const [selectedBranchId, setSelectedBranchId] = useState<string>(user?.branchId || '');

  useEffect(() => {
    if (user?.branchId) {
      setSelectedBranchId(user.branchId);
    }
    api.getBranches()
      .then((list: any[]) => {
        if (Array.isArray(list) && list.length > 0) {
          setBranches(list);
          if (!user?.branchId) {
            setSelectedBranchId((prev) => prev || list[0].id);
          }
        }
      })
      .catch(() => {});
  }, [user?.branchId]);

  const branchId = user?.role === 'SUPER_ADMIN' ? selectedBranchId : user?.branchId || selectedBranchId;
  const activeBranchObj = branches.find((b) => b.id === branchId);
  const branchName =
    activeBranchObj?.name ||
    user?.branch?.name ||
    (branchId ? `Chi nhánh (${branchId})` : 'Đang tải chi nhánh...');

  // Check RBAC permission for inventory
  const hasInventoryPermission = useMemo(() => {
    if (!user) return false;
    const allowedRoles = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'RESTAURANT_MANAGER', 'INVENTORY_MANAGER'];
    return allowedRoles.includes(user.role);
  }, [user]);

  // Load ingredients, movements & purchase orders from database with branch scope
  const loadData = useCallback(async (silent = false) => {
    if (!branchId) return;
    try {
      if (!silent) setLoading(true);
      setErrorMsg(null);
      const [ings, movs, posRes, stkRes] = await Promise.all([
        api.getIngredients(branchId),
        api.getMovements(undefined, branchId),
        api.getPurchaseOrders({ branchId }).catch((err) => {
          console.warn('Không thể nạp phiếu mua hàng từ API:', err);
          return null;
        }),
        api.getStocktakeSessions({ branchId, limit: 100 }).catch(() => null),
      ]);
      setIngredients(ings || []);
      setMovements(movs || []);
      const stkList = Array.isArray(stkRes) ? stkRes : stkRes?.sessions || [];
      setStocktakeCount(stkList.length);

      if (posRes) {
        const rawList = Array.isArray(posRes) ? posRes : posRes.purchaseOrders || [];
        const mappedOrders: PurchaseOrderRecord[] = rawList.map((po: any) => ({
          id: po.id,
          code: po.poNumber || po.id,
          supplierName: po.supplierName || po.supplier?.name || 'Nhà cung cấp',
          branchName: po.branch?.name || branchName,
          branchId: po.branchId || branchId,
          createdAt: po.createdAt,
          expectedDate: po.expectedDeliveryDate || po.createdAt,
          createdByName: po.createdBy?.fullName || 'Người tạo',
          items: (po.items || []).map((it: any) => ({
            id: it.id,
            ingredientId: it.ingredientId,
            code: it.ingredient?.code || '',
            name: it.ingredient?.name || '',
            unit: it.unit || it.ingredient?.unit || '',
            expectedQty: Number(it.expectedQuantity || it.expectedQty || 0),
            receivedQty: Number(it.receivedQuantity || it.receivedQty || 0),
            unitPrice: Number(it.unitPrice || 0),
          })),
          totalItems: po.items?.length || 0,
          totalAmount: Number(po.totalEstimatedAmount || po.totalAmount || 0),
          notes: po.notes || '',
          // DEF-FE-13: Giữ nguyên trạng thái PARTIALLY_RECEIVED để tiếp nhận tiếp đợt hàng sau
          status: po.status as PurchaseOrderRecord['status'],
          isInventoryUpdated: po.status === 'COMPLETED',
        }));
        setPurchaseOrders(mappedOrders);
      }
    } catch (err: any) {
      console.error('Lỗi nạp dữ liệu kho:', err);
      setErrorMsg(err.message || 'Không thể tải dữ liệu kho từ máy chủ.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [branchId, branchName]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Realtime Socket.IO subscription for Inventory (PO, Xuất/Nhập kho, Kiểm kê, Bếp trừ BOM)
  useEffect(() => {
    if (!hasInventoryPermission || (!branchId && user?.role !== 'SUPER_ADMIN')) return;

    const socket = getSocket();
    const joinedRoom = branchId ? `room_inventory_${branchId}` : 'room_inventory';
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;

    const joinInventoryRoom = () => {
      socket.emit('join:room', joinedRoom);
    };

    if (socket.connected) {
      joinInventoryRoom();
    }
    socket.on('connect', joinInventoryRoom);

    const handleInventoryUpdated = (payload: any) => {
      if (payload?.branchId && branchId && payload.branchId !== branchId) {
        return;
      }
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        loadData(true);
        setRealtimeTick((t) => t + 1);
      }, 150);
    };

    socket.on('inventory:updated', handleInventoryUpdated);

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      socket.off('connect', joinInventoryRoom);
      socket.off('inventory:updated', handleInventoryUpdated);
      socket.emit('leave:room', joinedRoom);
    };
  }, [hasInventoryPermission, branchId, user?.role, loadData]);

  // Handle PO creation via Backend API
  const handleCreateOrder = async (newOrder: PurchaseOrderRecord) => {
    try {
      await api.createPurchaseOrder({
        branchId,
        supplierName: newOrder.supplierName,
        expectedDate: newOrder.expectedDate,
        notes: newOrder.notes,
        status: newOrder.status === 'DRAFT' ? 'DRAFT' : 'SUBMITTED',
        items: newOrder.items.map((it) => ({
          ingredientId: it.ingredientId,
          expectedQty: it.expectedQty,
          unitPrice: it.unitPrice,
          unit: it.unit,
        })),
      });
      showToast('success', `Đã lập phiếu mua hàng ${newOrder.code} trên hệ thống thành công.`);
      await loadData();
    } catch (err: any) {
      console.error('Lỗi tạo phiếu mua hàng API:', err);
      showToast('error', err.message || 'Không thể tạo phiếu mua hàng');
    }
  };

  // Handle PO status update & receiving via Backend API
  const handleUpdateOrderStatus = async (
    orderId: string,
    newStatus: PurchaseOrderRecord['status'],
    receivedItems?: Array<{ ingredientId: string; receivedQty: number; unitPrice: number }>
  ) => {
    const order = purchaseOrders.find((o) => o.id === orderId);
    if (!order) return;

    try {
      if (newStatus === 'RECEIVED' || newStatus === 'COMPLETED') {
        const poDetails = await api.getPurchaseOrderById(orderId).catch(() => null);
        if (poDetails && poDetails.items && poDetails.items.length > 0) {
          const itemsToReceive = (receivedItems || order.items.map((i) => ({
            ingredientId: i.ingredientId,
            receivedQty: i.expectedQty,
            unitPrice: i.unitPrice,
          }))).map((item) => {
            const matchedItem = poDetails.items.find((pi: any) => pi.ingredientId === item.ingredientId);
            return {
              purchaseOrderItemId: matchedItem ? matchedItem.id : item.ingredientId,
              receivedQty: item.receivedQty,
              actualUnitPrice: item.unitPrice,
            };
          });

          await api.receivePurchaseOrder(orderId, {
            deliveryNoteNumber: `REC-${Date.now().toString().slice(-6)}`,
            items: itemsToReceive,
            notes: `Nhận hàng cho phiếu ${order.code}`,
          });
        } else {
          // Direct stock movement fallback if PO was created outside database
          const itemsToReceive = receivedItems || order.items.map((i) => ({
            ingredientId: i.ingredientId,
            receivedQty: i.expectedQty,
            unitPrice: i.unitPrice,
          }));

          for (const item of itemsToReceive) {
            if (item.receivedQty > 0) {
              await api.addStockMovement({
                ingredientId: item.ingredientId,
                type: 'IMPORT',
                quantity: item.receivedQty,
                unitPrice: item.unitPrice,
                branchId,
                reason: `Nhập kho theo phiếu ${order.code} [NCC: ${order.supplierName}] [${branchName}]`,
              });
            }
          }
        }

        showToast('success', `Đã xác nhận nhận hàng và ghi tăng tồn kho cho phiếu ${order.code}.`);
        await loadData();
        return;
      }

      if (newStatus === 'APPROVED') {
        await api.updatePurchaseOrderStatus(orderId, 'APPROVE');
        showToast('success', `Đã phê duyệt phiếu ${order.code}.`);
        await loadData();
        return;
      }

      if (newStatus === 'SUBMITTED') {
        await api.updatePurchaseOrderStatus(orderId, 'SUBMIT');
        showToast('success', `Đã nộp phiếu ${order.code} chờ duyệt.`);
        await loadData();
        return;
      }

      if (newStatus === 'CANCELLED') {
        await api.updatePurchaseOrderStatus(orderId, 'CANCEL', 'Người dùng hủy phiếu');
        showToast('success', `Đã hủy phiếu ${order.code}.`);
        await loadData();
        return;
      }
    } catch (err: any) {
      console.error('Lỗi cập nhật trạng thái phiếu API:', err);
      showToast('error', err.message || 'Lỗi khi cập nhật trạng thái phiếu mua hàng');
    }
  };

  // Handle manual stock export (spoilage / other)
  const handleExecuteExport = async (data: {
    ingredientId: string;
    type: 'EXPORT_RECIPE' | 'EXPORT_SPOILAGE' | 'ADJUSTMENT';
    quantity: number;
    reason: string;
  }) => {
    await api.addStockMovement({ ...data, branchId });
    showToast('success', 'Đã ghi nhận phiếu xuất kho thành công.');
    loadData();
  };

  // Handle stock audit adjustment
  const handleExecuteAdjustment = async (data: {
    ingredientId: string;
    type: 'ADJUSTMENT';
    quantity: number;
    reason: string;
  }) => {
    await api.addStockMovement({ ...data, branchId });
    showToast('success', 'Đã cập nhật cân chỉnh số dư kho theo biên bản kiểm kê.');
    loadData();
  };

  // Tab definitions
  const exportCount = movements.filter(
    (m) => m.type === 'EXPORT_RECIPE' || m.type === 'EXPORT_SPOILAGE'
  ).length;

  const tabs = [
    { key: 'overview', label: 'Tổng quan', icon: Boxes },
    { key: 'ingredients', label: 'Nguyên liệu', icon: ClipboardList, badge: ingredients.length },
    { key: 'orders', label: 'Phiếu nhập', icon: Truck, badge: purchaseOrders.length },
    { key: 'export', label: 'Phiếu xuất', icon: ArrowUpRight, badge: exportCount },
    { key: 'audit', label: 'Kiểm kê', icon: ClipboardCheck, badge: stocktakeCount },
    { key: 'bom', label: 'Định lượng', icon: UtensilsCrossed },
    { key: 'movements', label: 'Thẻ kho', icon: History, badge: movements.length },
    {
      key: 'alerts',
      label: 'Cảnh báo',
      icon: AlertTriangle,
      badge: ingredients.filter((i) => Number(i.currentStock) <= Number(i.minStockAlert)).length,
      badgeColor: 'text-[#B91C1C] bg-[#B91C1C]/10',
    },
  ];

  const currentTabLabel = tabs.find((t) => t.key === activeTab)?.label || 'Tổng quan kho';

  // Permission denied state
  if (!hasInventoryPermission) {
    return (
      <div className="min-h-[500px] flex items-center justify-center p-6 bg-[#F7F7F7]">
        <div className="bg-[#FFFFFF] p-8 rounded border border-[#E5E5E5] max-w-md w-full text-center space-y-3 shadow-xs">
          <ShieldAlert className="w-10 h-10 text-[#B91C1C] mx-auto" />
          <h2 className="text-base font-bold text-[#292929]">Quyền truy cập bị từ chối</h2>
          <p className="text-xs text-[#777777] leading-relaxed">
            Tài khoản hiện tại ({user?.fullName || 'Người dùng'} - vai trò: <strong>{user?.role}</strong>) không được cấp quyền quản lý phân hệ kho và nguyên liệu (`inventory.read`).
          </p>
          <div className="pt-2">
            <span className="text-[11px] text-[#777777] block">
              Vui lòng liên hệ Quản lý Nhà hàng hoặc Quản trị viên để được cấp quyền.
            </span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-12 select-none">
      {/* Toast Notification */}
      {toastMsg && (
        <div
          className={`fixed top-18 right-6 z-50 text-xs font-semibold px-4 py-2.5 rounded shadow-md border animate-in fade-in slide-in-from-top-2 flex items-center gap-2 ${
            toastMsg.type === 'success'
              ? 'bg-[#FFFFFF] text-[#1E6F43] border-[#1E6F43]/30'
              : 'bg-[#FFFFFF] text-[#B91C1C] border-[#B91C1C]/30'
          }`}
        >
          {toastMsg.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
          <span>{toastMsg.text}</span>
        </div>
      )}

      {/* 1. Breadcrumbs */}
      <nav className="flex items-center gap-1.5 text-xs text-[#777777]">
        <span className="flex items-center gap-1 text-[#777777]">
          <Home className="w-3.5 h-3.5" />
          <span>Hệ thống</span>
        </span>
        <ChevronRight className="w-3 h-3 text-[#777777]" />
        <span className="text-[#777777]">Quản lý kho & nguyên liệu</span>
        <ChevronRight className="w-3 h-3 text-[#777777]" />
        <span className="font-semibold text-[#292929]">{currentTabLabel}</span>
      </nav>

      {/* 2. Top Header Bar */}
      <div className="bg-[#FFFFFF] p-5 rounded-lg border border-[#E5E5E5] shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-[#263B35]/10 text-[#263B35] flex items-center justify-center shrink-0">
            <Boxes className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-[22px] sm:text-2xl font-semibold text-[#292929] tracking-tight">
              Quản lý kho và nguyên liệu
            </h1>
            <p className="text-xs text-[#777777] mt-0.5">
              Giám sát tồn kho an toàn, cảnh báo sắp hết/hết hàng, phiếu nhập xuất, kiểm kê và thẻ kho.
            </p>
          </div>
        </div>

        {/* Global Toolbar Buttons */}
        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="h-10 px-3.5 bg-[#FFFFFF] border border-[#E5E5E5] rounded text-sm text-[#777777] flex items-center gap-2">
            <Building2 className="w-4 h-4 text-[#777777]" />
            {user?.role === 'SUPER_ADMIN' && branches.length > 0 ? (
              <select
                value={selectedBranchId}
                onChange={(e) => setSelectedBranchId(e.target.value)}
                className="font-medium text-[#292929] bg-transparent focus:outline-none cursor-pointer"
                aria-label="Chọn chi nhánh kho"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            ) : (
              <span className="font-medium text-[#292929]">{branchName}</span>
            )}
          </div>

          <button
            onClick={() => setCreatePOModalOpen(true)}
            className="btn-rms-primary h-10 px-4 rounded-md text-sm font-semibold flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Tạo phiếu nhập</span>
          </button>

          <button
            onClick={() => loadData(false)}
            className="btn-rms-secondary h-10 w-10 flex items-center justify-center rounded-md cursor-pointer"
            title="Đồng bộ dữ liệu cơ sở dữ liệu"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Error state alert if API fails */}
      {errorMsg && (
        <div className="p-3 bg-[#B91C1C]/10 border border-[#B91C1C]/30 text-[#B91C1C] rounded text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 flex-shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button
            onClick={() => loadData(false)}
            className="text-xs font-semibold underline hover:text-[#292929] cursor-pointer"
          >
            Thử lại
          </button>
        </div>
      )}

      {/* 3. Sub-Navigation Tabs */}
      <div className="hv-tab-bar w-full">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.key;

          return (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`hv-tab-btn whitespace-nowrap cursor-pointer shrink-0 ${
                isActive ? 'hv-tab-active' : ''
              }`}
            >
              <Icon className={`w-4 h-4 ${isActive ? 'text-white' : 'text-[#6B7280]'}`} />
              <span>{tab.label}</span>
              {typeof tab.badge === 'number' && (
                <span
                  className={`text-xs px-2 py-0.5 rounded-full font-mono font-bold ${
                    isActive
                      ? 'bg-white/20 text-white'
                      : tab.badgeColor || 'bg-white text-[#263238] border border-[#E5E7EB]'
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* 4. Active Tab Content Workspace */}
      <div className="pt-1">
        {activeTab === 'overview' && (
          <InventoryOverviewTab
            ingredients={ingredients}
            movements={movements}
            purchaseOrders={purchaseOrders}
            loading={loading}
            onNavigateTab={(tabKey) => setActiveTab(tabKey)}
            onSelectIngredient={(ing) => setSelectedIngredient(ing)}
            branchName={branchName}
          />
        )}

        {activeTab === 'ingredients' && (
          <IngredientListTab
            ingredients={ingredients}
            loading={loading}
            onSelectIngredient={(ing) => setSelectedIngredient(ing)}
            branchName={branchName}
            canManage={user?.role === 'SUPER_ADMIN' || user?.role === 'INVENTORY_MANAGER' || user?.role === 'MANAGER'}
          />
        )}

        {activeTab === 'orders' && (
          <PurchaseOrdersTab
            orders={purchaseOrders}
            onOpenCreateModal={() => setCreatePOModalOpen(true)}
            onUpdateOrderStatus={handleUpdateOrderStatus}
            loading={loading}
            branchName={branchName}
            canApprove={user?.role === 'SUPER_ADMIN' || user?.role === 'MANAGER'}
            currentUserId={user?.id}
          />
        )}

        {activeTab === 'export' && (
          <StockExportTab
            ingredients={ingredients}
            movements={movements}
            onExecuteExport={handleExecuteExport}
            loading={loading}
            branchName={branchName}
          />
        )}

        {activeTab === 'audit' && (
          <StockAuditTab
            ingredients={ingredients}
            onExecuteAdjustment={handleExecuteAdjustment}
            onRefreshInventory={loadData}
            loading={loading}
            branchId={branchId}
            branchName={branchName}
            userRole={user?.role}
            currentUserId={user?.id}
            canAdjust={user?.role === 'SUPER_ADMIN' || user?.role === 'MANAGER' || user?.role === 'INVENTORY_MANAGER'}
            realtimeTick={realtimeTick}
          />
        )}

        {activeTab === 'bom' && (
          <RecipeBOMTab
            ingredients={ingredients}
            loading={loading}
            branchName={branchName}
          />
        )}

        {activeTab === 'movements' && (
          <InventoryMovementsTab
            movements={movements}
            ingredients={ingredients}
            loading={loading}
            branchName={branchName}
            onRefresh={loadData}
          />
        )}

        {activeTab === 'alerts' && (
          <StockAlertsTab
            ingredients={ingredients}
            loading={loading}
            onSelectIngredient={(ing) => setSelectedIngredient(ing)}
            onOpenImportModal={() => {
              // DEF-FE-15: Không mở chồng 2 modal cùng lúc
              setSelectedIngredient(null);
              setCreatePOModalOpen(true);
            }}
            branchName={branchName}
          />
        )}
      </div>

      {/* 5. Modals */}
      {selectedIngredient && (
        <IngredientDetailModal
          ingredient={selectedIngredient}
          onClose={() => setSelectedIngredient(null)}
          onOpenImportModal={(ing) => {
            setSelectedIngredient(null);
            setCreatePOModalOpen(true);
          }}
          onOpenExportModal={(ing) => {
            setSelectedIngredient(null);
            setActiveTab('export');
          }}
          branchName={branchName}
        />
      )}

      {createPOModalOpen && (
        <CreatePurchaseOrderModal
          ingredients={ingredients}
          onClose={() => setCreatePOModalOpen(false)}
          onSubmitOrder={handleCreateOrder}
          currentUserName={user?.fullName || 'Đặng Tuấn Anh (Thủ Kho)'}
          branchName={branchName}
          branchId={branchId}
        />
      )}
    </div>
  );
};

export default InventoryPage;
