import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  DollarSign,
  Receipt,
  CreditCard,
  Clock,
  RotateCcw,
  CalendarCheck,
  FileText,
  RefreshCw,
  Plus,
  Building2,
  BellRing,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Home,
  ChevronRight,
  X,
} from 'lucide-react';
import { api } from '../services/api';
import { getSocket } from '../services/socket';
import { useAuth } from '../context/AuthContext';
import { CashierOverviewTab } from '../components/cashier/CashierOverviewTab';
import { InvoicesListTab } from '../components/cashier/InvoicesListTab';
import { InvoiceDetailModal } from '../components/cashier/InvoiceDetailModal';
import { PaymentCheckoutModal } from '../components/cashier/PaymentCheckoutModal';
import { PaymentRequestsTab } from '../components/cashier/PaymentRequestsTab';
import { DepositsTab } from '../components/cashier/DepositsTab';
import { RefundsTab } from '../components/cashier/RefundsTab';
import { TransactionsTab } from '../components/cashier/TransactionsTab';
import { ShiftReportTab } from '../components/cashier/ShiftReportTab';
import { InvoicePrintModal } from '../components/cashier/InvoicePrintModal';

export const CashierPage: React.FC = () => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<string>('overview');

  // Main data states
  const [tables, setTables] = useState<any[]>([]);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [notificationAlert, setNotificationAlert] = useState<string | null>(null);

  // Modal states
  const [checkoutTableCode, setCheckoutTableCode] = useState<string | null>(null);
  const [selectedInvoice, setSelectedInvoice] = useState<any | null>(null);
  const [printInvoice, setPrintInvoice] = useState<any | null>(null);
  const [quickSelectOpen, setQuickSelectOpen] = useState<boolean>(false);
  const [refundTargetInvoice, setRefundTargetInvoice] = useState<any | null>(null);
  const [refundReasonInput, setRefundReasonInput] = useState<string>('');
  const [refundSubmitting, setRefundSubmitting] = useState<boolean>(false);
  const [refundError, setRefundError] = useState<string | null>(null);
  const [reconcileTarget, setReconcileTarget] = useState<{
    invoiceId?: string;
    invoiceNumber: string;
    transactionCode?: string;
    amount?: number;
  } | null>(null);
  const [reconcileSubmitting, setReconcileSubmitting] = useState<boolean>(false);
  const [reconcileError, setReconcileError] = useState<string | null>(null);
  const [busyInvoiceId, setBusyInvoiceId] = useState<string | null>(null);
  const [vnpayGatewayStatus, setVnpayGatewayStatus] = useState<{
    provider: 'VNPAY';
    configured: boolean;
    mode: 'sandbox' | 'production' | 'invalid';
    isSandbox: boolean;
    displayNotice: string | null;
    reason?: string;
  } | null>(null);

  const handleConfirmRefund = async () => {
    if (!refundTargetInvoice || !canRefund || refundSubmitting) return;
    if (!refundReasonInput.trim()) {
      setRefundError('Vui lòng nhập lý do hoàn tiền hợp lệ.');
      return;
    }
    try {
      setRefundSubmitting(true);
      setRefundError(null);
      if (refundTargetInvoice.paymentMethod === 'VNPAY') {
        const res = await api.refundVNPayPayment({
          invoiceId: refundTargetInvoice.id,
          reason: refundReasonInput.trim(),
        });
        if (res?.pendingVerification) {
          showToast('success', res.message || 'Yêu cầu hoàn tiền VNPay đang chờ xác minh đối soát.');
        } else {
          showToast(
            'success',
            res?.message || `Đã hoàn tiền VNPay thành công hóa đơn ${refundTargetInvoice.invoiceNumber}.`
          );
        }
      } else {
        await api.refundInvoice(refundTargetInvoice.id, refundReasonInput.trim());
        showToast('success', `Đã hoàn tiền thành công hóa đơn ${refundTargetInvoice.invoiceNumber}.`);
      }
      setRefundTargetInvoice(null);
      setRefundReasonInput('');
      loadData();
    } catch (err: any) {
      setRefundError(err?.message || 'Lỗi khi thực hiện hoàn tiền hóa đơn.');
    } finally {
      setRefundSubmitting(false);
    }
  };

  const handlePayVNPayInvoice = async (inv: any) => {
    if (!inv || busyInvoiceId) return;
    if (!vnpayGatewayStatus?.configured) {
      showToast(
        'error',
        vnpayGatewayStatus?.reason || 'Cổng thanh toán VNPay chưa sẵn sàng hoặc đang bị khóa cấu hình.'
      );
      return;
    }
    try {
      setBusyInvoiceId(inv.id);
      const res = await api.createVNPayPayment({ invoiceId: inv.id });
      if (!res?.paymentUrl) {
        throw new Error('Không nhận được liên kết thanh toán VNPay.');
      }
      window.location.assign(res.paymentUrl);
    } catch (err: any) {
      showToast('error', err?.message || 'Không thể khởi tạo thanh toán VNPay.');
    } finally {
      setBusyInvoiceId(null);
    }
  };

  const handleConfirmReconcile = async () => {
    if (!reconcileTarget || !canReconcile || reconcileSubmitting) return;
    try {
      setReconcileSubmitting(true);
      setReconcileError(null);
      const res = await api.reconcileVNPayPayment({
        transactionCode: reconcileTarget.transactionCode,
        invoiceId: reconcileTarget.invoiceId,
      });
      showToast(
        res?.reconciled ? 'success' : 'error',
        res?.message || 'Đã hoàn tất đối soát giao dịch VNPay.'
      );
      setReconcileTarget(null);
      loadData();
    } catch (err: any) {
      setReconcileError(err?.message || 'Không thể đối soát giao dịch VNPay.');
    } finally {
      setReconcileSubmitting(false);
    }
  };

  const showToast = (type: 'success' | 'error', text: string) => {
    setToastMsg({ type, text });
    setTimeout(() => setToastMsg(null), 4000);
  };

  // Branch info
  const branchId = user?.branchId || undefined;
  const branchName =
    user?.branch?.name || (branchId === 'branch-002' ? 'Chi nhánh Quận 3' : 'Chi nhánh Quận 1');

  // Quyền hoàn tiền: khớp payments.refund ở Backend (SUPER_ADMIN, MANAGER)
  const canRefund = useMemo(() => {
    if (!user) return false;
    return ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'RESTAURANT_MANAGER'].includes(user.role);
  }, [user]);

  // Quyền đối soát giao dịch: khớp payments.reconcile ở Backend (SUPER_ADMIN, MANAGER, CASHIER)
  const canReconcile = useMemo(() => {
    if (!user) return false;
    return ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'RESTAURANT_MANAGER', 'CASHIER'].includes(user.role);
  }, [user]);

  // Nạp dữ liệu bàn và hóa đơn từ API theo đúng chi nhánh (DEF-FE-01)
  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setErrorMsg(null);
      const [tbls, invs, gwStatus] = await Promise.all([
        api.getTables(branchId),
        api.getInvoices().catch(() => []),
        api.getVNPayGatewayStatus().catch(() => ({
          provider: 'VNPAY' as const,
          configured: false,
          mode: 'invalid' as const,
          isSandbox: false,
          displayNotice: null,
          reason: 'Không thể xác minh trạng thái cổng VNPay từ máy chủ.',
        })),
      ]);
      setTables(tbls || []);
      setInvoices(invs || []);
      setVnpayGatewayStatus(gwStatus);
    } catch (err: any) {
      console.error('Lỗi nạp dữ liệu thu ngân:', err);
      setErrorMsg(err.message || 'Không thể tải dữ liệu thu ngân từ máy chủ.');
    } finally {
      setLoading(false);
    }
  }, [branchId]);

  useEffect(() => {
    setTables([]);
    setInvoices([]);
    loadData();
  }, [loadData]);

  // Realtime Socket listeners cho Thu ngân — chỉ join room theo chi nhánh (DEF-SEC-07)
  useEffect(() => {
    const socket = getSocket();
    const joinedRoom = branchId
      ? `room_cashier_${branchId}`
      : user?.role === 'SUPER_ADMIN'
      ? 'room_cashier'
      : null;
    if (joinedRoom) {
      socket.emit('join:room', joinedRoom);
    }

    const handleBillRequest = (data: any) => {
      setNotificationAlert(`Bàn ${data.tableCode} vừa gửi yêu cầu thanh toán tại quầy.`);
      loadData();
      setTimeout(() => setNotificationAlert(null), 8000);
    };

    const handleTableChange = () => {
      api.getTables(branchId).then((tbls) => setTables(tbls || [])).catch(() => {});
    };

    const handlePaymentCompleted = () => {
      loadData();
    };

    socket.on('notification:request_bill', handleBillRequest);
    socket.on('table:payment_requested', handleBillRequest);
    socket.on('table:status_changed', handleTableChange);
    socket.on('payment:completed', handlePaymentCompleted);

    return () => {
      if (joinedRoom) {
        socket.emit('leave:room', joinedRoom);
      }
      socket.off('notification:request_bill', handleBillRequest);
      socket.off('table:payment_requested', handleBillRequest);
      socket.off('table:status_changed', handleTableChange);
      socket.off('payment:completed', handlePaymentCompleted);
    };
  }, [loadData, branchId, user?.role]);

  // Lọc các bàn có trạng thái PAYMENT_PENDING
  const pendingPaymentTables = useMemo(() => {
    return tables.filter((t) => {
      if (t.serviceSessions && t.serviceSessions.length > 0) {
        return t.serviceSessions.some((s: any) => s.status === 'PAYMENT_PENDING');
      }
      return false;
    });
  }, [tables]);

  // Danh sách các tab nghiệp vụ Thu ngân & Hóa đơn
  const tabs = [
    { key: 'overview', label: 'Tổng quan ca', icon: DollarSign },
    {
      key: 'requests',
      label: 'Yêu cầu thanh toán',
      icon: Clock,
      badge: pendingPaymentTables.length > 0 ? pendingPaymentTables.length : undefined,
      badgeColor: 'bg-[#D97706] text-[#FFFFFF]',
    },
    { key: 'invoices', label: 'Danh sách hóa đơn', icon: Receipt },
    { key: 'deposits', label: 'Tiền đặt cọc', icon: CalendarCheck },
    { key: 'refunds', label: 'Lịch sử hoàn tiền', icon: RotateCcw },
    { key: 'transactions', label: 'Nhật ký giao dịch', icon: CreditCard },
    { key: 'shifts', label: 'Báo cáo ca thu ngân', icon: FileText },
  ];

  // Callback khi thanh toán thành công
  const handlePaymentSuccess = (invoice: any) => {
    setCheckoutTableCode(null);
    showToast('success', `Thanh toán thành công cho hóa đơn ${invoice.invoiceNumber}. Bàn chuyển sang dọn dẹp.`);
    loadData();
    // Mở modal in hóa đơn ngay sau khi thanh toán
    setPrintInvoice(invoice);
  };

  return (
    <div className="min-h-screen bg-[#F7F7F7] p-3 sm:p-5 space-y-4 font-sans text-[#292929]">
      {/* Toast Notification */}
      {toastMsg && (
        <div
          className={`fixed top-4 right-4 z-50 p-3.5 rounded border shadow-md text-xs font-semibold flex items-center gap-2 animate-in fade-in slide-in-from-top-2 ${
            toastMsg.type === 'success'
              ? 'bg-[#1E6F43]/10 border-[#1E6F43]/30 text-[#1E6F43]'
              : 'bg-[#B91C1C]/10 border-[#B91C1C]/30 text-[#B91C1C]'
          }`}
        >
          {toastMsg.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
          ) : (
            <XCircle className="w-4 h-4 flex-shrink-0" />
          )}
          <span>{toastMsg.text}</span>
        </div>
      )}

      {/* Realtime Alert Banner */}
      {notificationAlert && (
        <div className="p-3 bg-[#D97706]/10 border border-[#D97706]/30 rounded text-xs text-[#292929] flex items-center justify-between shadow-2xs">
          <div className="flex items-center gap-2">
            <BellRing className="w-4 h-4 text-[#D97706] flex-shrink-0" />
            <span className="font-semibold">{notificationAlert}</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setActiveTab('requests')}
              className="text-xs font-semibold text-[#8F2635] underline hover:text-[#70202D] cursor-pointer"
            >
              Xem ngay
            </button>
            <button
              onClick={() => setNotificationAlert(null)}
              className="text-xs text-[#777777] hover:text-[#292929] px-2 py-0.5 rounded cursor-pointer"
            >
              Đóng
            </button>
          </div>
        </div>
      )}

      {/* 1. Breadcrumbs */}
      <div className="flex items-center gap-1.5 text-xs text-[#777777]">
        <Home className="w-3.5 h-3.5 text-[#777777]" />
        <span>Hệ thống quản lý</span>
        <ChevronRight className="w-3 h-3 text-[#E5E5E5]" />
        <span className="font-semibold text-[#292929]">Thu ngân & Thanh toán</span>
      </div>

      {/* 2. Page Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#FFFFFF] p-5 rounded-lg border border-[#E5E5E5] shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-[#8F2635]/10 text-[#8F2635] flex items-center justify-center shrink-0">
            <Receipt className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-[22px] sm:text-2xl font-semibold text-[#292929] tracking-tight">
              Thu ngân & Hóa đơn
            </h1>
            <p className="text-xs text-[#777777] mt-0.5">
              Theo dõi doanh thu ca, xử lý yêu cầu tính tiền tại bàn, đối soát giao dịch và hoàn tiền hóa đơn.
            </p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => setQuickSelectOpen(true)}
            className="btn-rms-primary h-10 px-5 rounded-md text-sm font-semibold flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Tính tiền tại bàn</span>
          </button>

          <button
            onClick={loadData}
            disabled={loading}
            className="btn-rms-secondary h-10 w-10 flex items-center justify-center rounded-md cursor-pointer"
            title="Đồng bộ lại dữ liệu"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Banner chế độ cổng thanh toán VNPay do Backend xác định (không tự suy đoán ở Frontend) */}
      {vnpayGatewayStatus?.configured && vnpayGatewayStatus.isSandbox && (
        <div className="bg-amber-50 border border-amber-300 text-amber-900 px-4 py-3 rounded-lg text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-2xs">
          <div className="flex items-center gap-2 font-bold">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
            <span>
              {vnpayGatewayStatus.displayNotice ||
                'CHẾ ĐỘ THANH TOÁN THỬ NGHIỆM – KHÔNG PHẢI GIAO DỊCH TIỀN THẬT'}
            </span>
          </div>
          <span className="text-[11px] text-amber-800">
            Mọi giao dịch VNPay Sandbox được tách riêng khỏi doanh thu thanh toán thật.
          </span>
        </div>
      )}

      {vnpayGatewayStatus && !vnpayGatewayStatus.configured && (
        <div className="bg-[#B91C1C]/10 border border-[#B91C1C]/30 text-[#B91C1C] px-4 py-3 rounded-lg text-xs flex items-center gap-2 shadow-2xs">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>
            <strong>Cổng VNPay đang bị khóa an toàn (Fail-Closed):</strong>{' '}
            {vnpayGatewayStatus.reason || 'Thiếu hoặc xung đột cấu hình thanh toán trên máy chủ.'}
          </span>
        </div>
      )}

      {/* Error state alert if API fails */}
      {errorMsg && (
        <div className="p-3 bg-[#B91C1C]/10 border border-[#B91C1C]/30 text-[#B91C1C] rounded text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 flex-shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button
            onClick={loadData}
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
              className={`hv-tab-btn whitespace-nowrap cursor-pointer ${
                isActive ? 'hv-tab-active-brand' : ''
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
          <CashierOverviewTab
            invoices={invoices}
            tables={tables}
            pendingPaymentTables={pendingPaymentTables}
            loading={loading}
            onNavigateTab={(tabKey) => setActiveTab(tabKey)}
            onOpenCheckout={(code) => setCheckoutTableCode(code)}
            onSelectInvoice={(inv) => setSelectedInvoice(inv)}
            branchName={branchName}
          />
        )}

        {activeTab === 'invoices' && (
          <InvoicesListTab
            invoices={invoices}
            loading={loading}
            onSelectInvoice={(inv) => setSelectedInvoice(inv)}
            onPrintInvoice={(inv) => setPrintInvoice(inv)}
            onOpenRefundModal={
              canRefund
                ? (inv) => {
                    setRefundReasonInput('');
                    setRefundError(null);
                    setRefundTargetInvoice(inv);
                  }
                : undefined
            }
            onOpenReconcileModal={
              canReconcile
                ? (inv) => {
                    const latestPay = (inv.payments || [])[0];
                    setReconcileError(null);
                    setReconcileTarget({
                      invoiceId: inv.id,
                      invoiceNumber: inv.invoiceNumber,
                      transactionCode: latestPay?.transactionCode,
                      amount: Number(inv.finalAmount || 0),
                    });
                  }
                : undefined
            }
            onPayVNPayInvoice={handlePayVNPayInvoice}
            branchName={branchName}
            canRefund={canRefund}
            canReconcile={canReconcile}
            busyInvoiceId={busyInvoiceId}
          />
        )}

        {activeTab === 'requests' && (
          <PaymentRequestsTab
            tables={tables}
            pendingPaymentTables={pendingPaymentTables}
            loading={loading}
            onOpenCheckout={(code) => setCheckoutTableCode(code)}
            onRefresh={loadData}
            branchName={branchName}
          />
        )}

        {activeTab === 'deposits' && (
          <DepositsTab
            invoices={invoices}
            loading={loading}
            onSelectInvoice={(inv) => setSelectedInvoice(inv)}
            branchName={branchName}
            userRole={user?.role}
          />
        )}

        {activeTab === 'refunds' && (
          <RefundsTab
            invoices={invoices}
            loading={loading}
            onRefresh={loadData}
            branchName={branchName}
            canRefund={canRefund}
          />
        )}

        {activeTab === 'transactions' && (
          <TransactionsTab
            invoices={invoices}
            loading={loading}
            branchName={branchName}
            canReconcile={canReconcile}
            canRefund={canRefund}
            onReconcileTransaction={
              canReconcile
                ? (p) => {
                    setReconcileError(null);
                    setReconcileTarget({
                      invoiceId: p.invoiceId,
                      invoiceNumber: p.invoiceNumber,
                      transactionCode: p.transactionCode,
                      amount: Number(p.amount || 0),
                    });
                  }
                : undefined
            }
            onRefundTransaction={
              canRefund
                ? (p) => {
                    if (p.invoiceRef) {
                      setRefundReasonInput('');
                      setRefundError(null);
                      setRefundTargetInvoice(p.invoiceRef);
                    }
                  }
                : undefined
            }
          />
        )}

        {activeTab === 'shifts' && (
          <ShiftReportTab
            invoices={invoices}
            currentUserName={user?.fullName || 'Thu ngân'}
            branchName={branchName}
            onPrintReport={() => window.print()}
          />
        )}
      </div>

      {/* 5. Modals */}
      {/* Modal Tính tiền bàn */}
      {checkoutTableCode && (
        <PaymentCheckoutModal
          tableCode={checkoutTableCode}
          onClose={() => setCheckoutTableCode(null)}
          onPaymentSuccess={handlePaymentSuccess}
          branchName={branchName}
          vnpayGatewayStatus={vnpayGatewayStatus}
        />
      )}

      {/* Modal Xem chi tiết hóa đơn */}
      {selectedInvoice && (
        <InvoiceDetailModal
          invoice={selectedInvoice}
          onClose={() => setSelectedInvoice(null)}
          onPrint={(inv) => {
            setSelectedInvoice(null);
            setPrintInvoice(inv);
          }}
          onOpenRefund={
            canRefund
              ? (inv) => {
                  setSelectedInvoice(null);
                  setRefundReasonInput('');
                  setRefundError(null);
                  setRefundTargetInvoice(inv);
                }
              : undefined
          }
          canRefund={canRefund}
        />
      )}

      {/* Modal Hoàn tiền hóa đơn (DEF-FE-05 — Chỉ MANAGER / SUPER_ADMIN) */}
      {refundTargetInvoice && canRefund && (
        <div className="fixed inset-0 z-50 bg-[#292929]/50 flex items-center justify-center p-4">
          <div className="bg-[#FFFFFF] rounded border border-[#E5E5E5] shadow-lg w-full max-w-lg p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-[#E5E5E5]">
              <span className="font-bold text-base text-[#B91C1C] flex items-center gap-2">
                <RotateCcw className="w-5 h-5" />
                Xác Nhận Hoàn Tiền {refundTargetInvoice.invoiceNumber}
              </span>
              <button
                type="button"
                onClick={() => setRefundTargetInvoice(null)}
                className="p-1 text-[#777777] hover:text-[#292929] cursor-pointer rounded"
                aria-label="Đóng"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3.5 bg-[#F7F7F7] rounded border border-[#E5E5E5] text-sm space-y-1.5">
              <div className="flex justify-between">
                <span className="text-[#777777]">Số tiền hoàn:</span>
                <span className="font-mono font-bold text-[#B91C1C]">
                  {Number(refundTargetInvoice.finalAmount || 0).toLocaleString('vi-VN')} đ
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#777777]">Phương thức gốc:</span>
                <span className="font-semibold text-[#292929]">{refundTargetInvoice.paymentMethod}</span>
              </div>
            </div>
            <div>
              <label className="block text-sm font-semibold text-[#777777] mb-1.5">
                Lý do hoàn tiền (Bắt buộc):
              </label>
              <textarea
                rows={3}
                value={refundReasonInput}
                onChange={(e) => setRefundReasonInput(e.target.value)}
                placeholder="Nhập lý do chi tiết..."
                className="w-full p-3 bg-[#FFFFFF] border border-[#E5E5E5] rounded text-sm focus:outline-none focus:border-[#B91C1C]"
              />
            </div>
            {refundError && (
              <div className="p-3 bg-[#B91C1C]/10 border border-[#B91C1C]/30 text-[#B91C1C] rounded text-sm">
                {refundError}
              </div>
            )}
            <div className="flex justify-end gap-2.5 pt-3 border-t border-[#E5E5E5]">
              <button
                type="button"
                disabled={refundSubmitting}
                onClick={() => setRefundTargetInvoice(null)}
                className="h-10 px-4 border border-[#E5E5E5] bg-[#FFFFFF] hover:bg-[#F7F7F7] rounded text-sm font-semibold cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={refundSubmitting || !refundReasonInput.trim()}
                onClick={handleConfirmRefund}
                className="h-10 px-4 bg-[#B91C1C] hover:bg-[#a82a2a] text-[#FFFFFF] rounded text-sm font-semibold cursor-pointer disabled:opacity-50"
              >
                {refundSubmitting ? 'Đang xử lý...' : 'Xác nhận hoàn tiền'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Xác nhận Đối soát giao dịch VNPay (MCH-04 / MCH-07) */}
      {reconcileTarget && canReconcile && (
        <div className="fixed inset-0 z-50 bg-[#292929]/50 flex items-center justify-center p-4">
          <div className="bg-[#FFFFFF] rounded border border-[#E5E5E5] shadow-lg w-full max-w-lg p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-[#E5E5E5]">
              <span className="font-bold text-base text-[#292929] flex items-center gap-2">
                <RefreshCw className="w-5 h-5 text-[#8F2635]" />
                Đối soát giao dịch
              </span>
              <button
                type="button"
                disabled={reconcileSubmitting}
                onClick={() => setReconcileTarget(null)}
                className="p-1 text-[#777777] hover:text-[#292929] cursor-pointer rounded"
                aria-label="Đóng"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3.5 bg-[#F7F7F7] rounded border border-[#E5E5E5] text-sm space-y-1.5">
              <div className="flex justify-between">
                <span className="text-[#777777]">Mã hóa đơn:</span>
                <span className="font-mono font-semibold text-[#292929]">{reconcileTarget.invoiceNumber}</span>
              </div>
              {reconcileTarget.transactionCode && (
                <div className="flex justify-between">
                  <span className="text-[#777777]">Mã giao dịch:</span>
                  <span className="font-mono font-semibold text-[#8F2635]">{reconcileTarget.transactionCode}</span>
                </div>
              )}
              {reconcileTarget.amount !== undefined && (
                <div className="flex justify-between">
                  <span className="text-[#777777]">Số tiền:</span>
                  <span className="font-mono font-bold text-[#292929]">
                    {Number(reconcileTarget.amount).toLocaleString('vi-VN')} đ
                  </span>
                </div>
              )}
            </div>
            {reconcileError && (
              <div className="p-2 bg-[#B91C1C]/10 border border-[#B91C1C]/30 text-[#B91C1C] rounded text-xs">
                {reconcileError}
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2 border-t border-[#E5E5E5]">
              <button
                type="button"
                disabled={reconcileSubmitting}
                onClick={() => setReconcileTarget(null)}
                className="px-3 py-1.5 border border-[#E5E5E5] bg-[#FFFFFF] hover:bg-[#F7F7F7] rounded text-xs font-semibold cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={reconcileSubmitting}
                onClick={handleConfirmReconcile}
                className="px-3 py-1.5 bg-[#8F2635] hover:bg-[#70202D] text-[#FFFFFF] rounded text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {reconcileSubmitting ? 'Đang đối soát...' : 'Xác nhận đối soát'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal In hóa đơn POS */}
      {printInvoice && (
        <InvoicePrintModal
          invoice={printInvoice}
          onClose={() => setPrintInvoice(null)}
          branchName={branchName}
        />
      )}

      {/* Modal Chọn bàn nhanh để tính tiền */}
      {quickSelectOpen && (
        <div className="fixed inset-0 z-50 bg-[#292929]/50 flex items-center justify-center p-4">
          <div className="bg-[#FFFFFF] rounded border border-[#E5E5E5] shadow-lg w-full max-w-lg p-5 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-[#E5E5E5]">
              <span className="font-bold text-sm text-[#292929]">
                Chọn Bàn Ăn Cần Tính Tiền
              </span>
              <button
                onClick={() => setQuickSelectOpen(false)}
                className="p-1 text-[#777777] hover:text-[#292929] cursor-pointer rounded"
                aria-label="Đóng"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-[#777777]">
              Chọn bàn đang phục vụ hoặc bàn gửi yêu cầu thanh toán để mở phiếu tính tiền:
            </p>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 max-h-60 overflow-y-auto p-1">
              {tables
                .filter((t) => t.status === 'OCCUPIED' || (t.serviceSessions && t.serviceSessions.length > 0))
                .map((tbl) => (
                  <button
                    key={tbl.id}
                    onClick={() => {
                      setQuickSelectOpen(false);
                      setCheckoutTableCode(tbl.code);
                    }}
                    className="p-3 border border-[#E5E5E5] bg-[#FFFFFF] hover:bg-[#8F2635]/5 hover:border-[#8F2635] text-[#292929] rounded text-center transition-colors cursor-pointer"
                  >
                    <div className="font-mono font-bold text-sm text-[#8F2635]">
                      Bàn {tbl.code}
                    </div>
                    <div className="text-[10px] text-[#777777] mt-0.5">
                      {tbl.area?.name || 'Sảnh'}
                    </div>
                  </button>
                ))}
            </div>

            <div className="flex justify-end pt-2 border-t border-[#E5E5E5]">
              <button
                type="button"
                onClick={() => setQuickSelectOpen(false)}
                className="px-3 py-1.5 border border-[#E5E5E5] bg-[#FFFFFF] hover:bg-[#F7F7F7] rounded text-xs font-semibold cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CashierPage;
