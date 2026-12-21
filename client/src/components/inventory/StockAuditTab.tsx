import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  ClipboardCheck,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  ShieldCheck,
  AlertCircle,
  Plus,
  Play,
  Send,
  XCircle,
  Lock,
  RefreshCw,
  Save,
} from 'lucide-react';
import { Ingredient } from '../../types';
import { api } from '../../services/api';

interface StockAuditTabProps {
  ingredients: Ingredient[];
  onExecuteAdjustment: (data: {
    ingredientId: string;
    type: 'ADJUSTMENT';
    quantity: number;
    reason: string;
  }) => Promise<void>;
  onRefreshInventory?: () => Promise<void> | void;
  loading: boolean;
  branchId?: string;
  branchName?: string;
  userRole?: string;
  currentUserId?: string;
  canAdjust?: boolean;
  realtimeTick?: number;
}

export const StockAuditTab: React.FC<StockAuditTabProps> = ({
  ingredients,
  onExecuteAdjustment,
  onRefreshInventory,
  loading,
  branchId,
  branchName = '',
  userRole,
  currentUserId,
  canAdjust = true,
  realtimeTick = 0,
}) => {
  const [mode, setMode] = useState<'sessions' | 'single'>('sessions');

  // === Stocktake Sessions state (DEF-FE-03) ===
  const [sessions, setSessions] = useState<any[]>([]);
  const [selectedSession, setSelectedSession] = useState<any | null>(null);
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [sessionSuccess, setSessionSuccess] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  const [newNotes, setNewNotes] = useState('Kiểm kê kho định kỳ');
  const [rejectReason, setRejectReason] = useState('');
  const [showRejectBox, setShowRejectBox] = useState(false);
  const [countInputs, setCountInputs] = useState<Record<string, string>>({});

  // === Single adjustment state (legacy compatibility) ===
  const [selectedIngId, setSelectedIngId] = useState<string>(ingredients[0]?.id || '');
  const [actualCount, setActualCount] = useState<number>(0);
  const [reason, setReason] = useState<string>('Kiểm kê định kỳ cuối tháng');
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const canApproveOrPost = userRole === 'MANAGER' || userRole === 'SUPER_ADMIN';

  const loadSessions = useCallback(async () => {
    if (!branchId) return;
    try {
      setLoadingSessions(true);
      setSessionError(null);
      const res = await api.getStocktakeSessions({ branchId, limit: 20 });
      const list = Array.isArray(res) ? res : res?.sessions || [];
      setSessions(list);
    } catch (err: any) {
      setSessionError(err?.message || 'Không thể tải danh sách phiên kiểm kê.');
    } finally {
      setLoadingSessions(false);
    }
  }, [branchId]);

  useEffect(() => {
    loadSessions();
    setSelectedSession(null);
  }, [loadSessions]);

  useEffect(() => {
    if (realtimeTick > 0) {
      loadSessions();
    }
  }, [realtimeTick, loadSessions]);

  const openSessionDetail = async (id: string) => {
    try {
      setWorking(true);
      setSessionError(null);
      setSessionSuccess(null);
      setShowRejectBox(false);
      const detail = await api.getStocktakeSessionById(id);
      setSelectedSession(detail);
      const map: Record<string, string> = {};
      (detail?.items || []).forEach((it: any) => {
        map[it.ingredientId] = String(it.actualQty ?? 0);
      });
      setCountInputs(map);
    } catch (err: any) {
      setSessionError(err?.message || 'Không thể tải chi tiết phiên kiểm kê.');
    } finally {
      setWorking(false);
    }
  };

  const handleCreateSession = async () => {
    if (!branchId || working) return;
    try {
      setWorking(true);
      setSessionError(null);
      setSessionSuccess(null);
      const created = await api.createStocktakeSession({
        branchId,
        notes: newNotes.trim() || 'Kiểm kê kho định kỳ',
        createIdempotencyKey: `ui-stk-${branchId}-${Date.now()}`,
      });
      setSessionSuccess(`Đã khởi tạo phiên kiểm kê ${created.sessionNumber} (DRAFT).`);
      await loadSessions();
      await openSessionDetail(created.id);
    } catch (err: any) {
      setSessionError(err?.message || 'Không thể tạo phiên kiểm kê mới.');
    } finally {
      setWorking(false);
    }
  };

  const handleFillSnapshotCounts = () => {
    if (!selectedSession || working) return;
    const map: Record<string, string> = {};
    (selectedSession.items || []).forEach((it: any) => {
      map[it.ingredientId] = String(Number(it.systemQtySnapshot ?? 0));
    });
    setCountInputs(map);
    setSessionSuccess('Đã điền nhanh số đếm bằng tồn hệ thống. Hãy sửa các mặt hàng bị lệch (nếu có) rồi bấm Lưu số đếm.');
  };

  const handleSaveCounts = async () => {
    if (!selectedSession || working) return;
    try {
      setWorking(true);
      setSessionError(null);
      setSessionSuccess(null);
      const itemsPayload = (selectedSession.items || []).map((it: any) => ({
        ingredientId: it.ingredientId,
        actualQty: Number(countInputs[it.ingredientId] ?? it.actualQty ?? 0),
        notes: it.notes || undefined,
      }));
      const updated = await api.updateStocktakeItems(selectedSession.id, itemsPayload);
      setSelectedSession(updated);
      setSessionSuccess(`Đã lưu số đếm thực tế cho phiên ${updated.sessionNumber}.`);
      await loadSessions();
    } catch (err: any) {
      setSessionError(err?.message || 'Lỗi khi lưu số đếm thực tế.');
    } finally {
      setWorking(false);
    }
  };

  const handleStatusAction = async (
    action: 'START_COUNTING' | 'SUBMIT' | 'APPROVE' | 'REJECT' | 'REOPEN' | 'POST' | 'CANCEL'
  ) => {
    if (!selectedSession || working) return;
    if (action === 'REJECT' && !rejectReason.trim()) {
      setSessionError('Vui lòng nhập lý do từ chối phiên kiểm kê.');
      return;
    }
    try {
      setWorking(true);
      setSessionError(null);
      setSessionSuccess(null);
      const payload: any = {};
      if (action === 'REJECT') payload.rejectionReason = rejectReason.trim();
      if (action === 'POST') payload.idempotencyKey = `ui-post-${selectedSession.id}-${Date.now()}`;
      const updated = await api.updateStocktakeStatus(selectedSession.id, action, payload);
      setSelectedSession(updated);
      setShowRejectBox(false);
      setRejectReason('');
      const map: Record<string, string> = {};
      (updated?.items || []).forEach((it: any) => {
        map[it.ingredientId] = String(it.actualQty ?? 0);
      });
      setCountInputs(map);
      setSessionSuccess(`Đã thực hiện thao tác ${action} thành công (Trạng thái: ${updated.status}).`);
      await loadSessions();
      if (action === 'POST' && onRefreshInventory) {
        await onRefreshInventory();
      }
    } catch (err: any) {
      setSessionError(err?.message || `Thao tác ${action} thất bại.`);
    } finally {
      setWorking(false);
    }
  };

  const getStatusBadge = (status: string) => {
    const styles: Record<string, string> = {
      DRAFT: 'bg-[#777777]/10 text-[#777777] border-[#777777]/30',
      COUNTING: 'bg-[#D69A24]/10 text-[#D69A24] border-[#D69A24]/30',
      SUBMITTED: 'bg-[#2563eb]/10 text-[#2563eb] border-[#2563eb]/30',
      APPROVED: 'bg-[#8F2635]/10 text-[#8F2635] border-[#8F2635]/30',
      POSTED: 'bg-[#27834A]/10 text-[#27834A] border-[#27834A]/30',
      FINALIZED: 'bg-[#27834A]/10 text-[#27834A] border-[#27834A]/30',
      REJECTED: 'bg-[#C73535]/10 text-[#C73535] border-[#C73535]/30',
      CANCELLED: 'bg-[#777777]/10 text-[#777777] border-[#777777]/30',
    };
    return (
      <span className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold border ${styles[status] || styles.DRAFT}`}>
        {status}
      </span>
    );
  };

  // Single-item legacy adjustment helpers
  const selectedIng = useMemo(
    () => ingredients.find((i) => i.id === selectedIngId) || ingredients[0],
    [ingredients, selectedIngId]
  );

  useEffect(() => {
    if (selectedIng) {
      setActualCount(Number(selectedIng.currentStock));
      setFormError(null);
      setFormSuccess(null);
    }
  }, [selectedIngId, selectedIng?.id]);

  const currentStock = selectedIng ? Number(selectedIng.currentStock) : 0;
  const difference = Number((actualCount - currentStock).toFixed(4));

  const handleAuditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedIng) return;
    if (!canAdjust) {
      setFormError('Tài khoản của bạn không có quyền cân chỉnh tồn kho.');
      return;
    }
    if (difference === 0) {
      setFormError('Số lượng kiểm đếm thực tế khớp với tồn hệ thống. Không phát sinh chênh lệch.');
      return;
    }
    if (!reason.trim()) {
      setFormError('Vui lòng ghi rõ lý do chênh lệch để lưu vết kiểm toán.');
      return;
    }
    try {
      setIsSubmitting(true);
      setFormError(null);
      setFormSuccess(null);
      await onExecuteAdjustment({
        ingredientId: selectedIng.id,
        type: 'ADJUSTMENT',
        quantity: difference,
        reason: `[Biên bản kiểm kê] ${reason.trim()} (Tồn cũ: ${currentStock}, Thực tế: ${actualCount}) [${branchName}]`,
      });
      setFormSuccess(`Đã cân chỉnh thành công "${selectedIng.name}". Tồn kho mới: ${actualCount} ${selectedIng.unit}.`);
    } catch (err: any) {
      setFormError(err.message || 'Lỗi khi ghi nhận cân chỉnh kiểm kê');
    } finally {
      setIsSubmitting(false);
    }
  };

  const isFourEyesL1Blocked =
    Boolean(selectedSession && currentUserId) &&
    (selectedSession.createdById === currentUserId || selectedSession.submittedById === currentUserId);
  const isFourEyesL2Blocked =
    Boolean(selectedSession && currentUserId) && selectedSession.approvedById === currentUserId;

  return (
    <div className="space-y-4">
      {/* 1. Header & Mode Switcher */}
      <div className="bg-[#FFFFFF] p-4 rounded border border-[#E5E5E5] shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <ClipboardCheck className="w-5 h-5 text-[#8F2635]" />
          <div>
            <h3 className="text-sm font-bold text-[#292929]">Kiểm kê kho chi nhánh</h3>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMode('sessions')}
            className={`px-3 py-1.5 rounded text-xs font-semibold border cursor-pointer ${
              mode === 'sessions'
                ? 'bg-[#8F2635] text-[#FFFFFF] border-[#8F2635]'
                : 'bg-[#FFFFFF] text-[#292929] border-[#E5E5E5] hover:bg-[#F7F7F7]'
            }`}
          >
            Phiên kiểm kê ({sessions.length})
          </button>
          <button
            type="button"
            onClick={() => setMode('single')}
            className={`px-3 py-1.5 rounded text-xs font-semibold border cursor-pointer ${
              mode === 'single'
                ? 'bg-[#8F2635] text-[#FFFFFF] border-[#8F2635]'
                : 'bg-[#FFFFFF] text-[#292929] border-[#E5E5E5] hover:bg-[#F7F7F7]'
            }`}
          >
            Điều chỉnh lẻ
          </button>
        </div>
      </div>

      {/* === MODE 1: STOCKTAKE SESSIONS WORKFLOW === */}
      {mode === 'sessions' && (
        <div className="space-y-4">
          {sessionError && (
            <div className="p-3 bg-[#C73535]/10 border border-[#C73535]/30 text-[#C73535] rounded text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{sessionError}</span>
            </div>
          )}
          {sessionSuccess && (
            <div className="p-3 bg-[#27834A]/10 border border-[#27834A]/30 text-[#27834A] rounded text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{sessionSuccess}</span>
            </div>
          )}

          {/* Create new stocktake bar */}
          <div className="bg-[#FFFFFF] p-4 rounded border border-[#E5E5E5] flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <input
              type="text"
              value={newNotes}
              onChange={(e) => setNewNotes(e.target.value)}
              placeholder="Ghi chú phiên kiểm kê (VD: Kiểm kê cuối ngày)..."
              className="flex-1 h-8 px-3 bg-[#F7F7F7] border border-[#E5E5E5] rounded text-xs text-[#292929] focus:bg-[#FFFFFF] focus:outline-none focus:border-[#8F2635]"
            />
            <button
              type="button"
              disabled={working || !branchId}
              onClick={handleCreateSession}
              className="h-8 px-3.5 bg-[#8F2635] hover:bg-[#781f2c] text-[#FFFFFF] rounded text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tạo phiên kiểm kê mới</span>
            </button>
            <button
              type="button"
              disabled={loadingSessions}
              onClick={loadSessions}
              className="h-8 px-3 bg-[#FFFFFF] border border-[#E5E5E5] hover:bg-[#F7F7F7] text-[#292929] rounded text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingSessions ? 'animate-spin' : ''}`} />
              <span>Làm mới</span>
            </button>
          </div>

          {/* Sessions Table */}
          <div className="bg-[#FFFFFF] rounded border border-[#E5E5E5] overflow-hidden">
            <div className="px-4 py-2.5 bg-[#F7F7F7] border-b border-[#E5E5E5] text-xs font-semibold text-[#777777]">
              DANH SÁCH PHIÊN KIỂM KÊ — {branchName}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-[#F7F7F7] text-[#777777] border-b border-[#E5E5E5]">
                  <tr>
                    <th className="py-2 px-3">Mã phiên</th>
                    <th className="py-2 px-3">Trạng thái</th>
                    <th className="py-2 px-3">Người tạo</th>
                    <th className="py-2 px-3 text-right">Số NL</th>
                    <th className="py-2 px-3 text-right">Tổng chênh lệch giá trị</th>
                    <th className="py-2 px-3">Thời gian</th>
                    <th className="py-2 px-3 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E5E5]">
                  {sessions.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-[#777777]">
                        Chưa có phiên kiểm kê nào cho chi nhánh này.
                      </td>
                    </tr>
                  ) : (
                    sessions.map((s) => (
                      <tr
                        key={s.id}
                        className={`hover:bg-[#F7F7F7] ${selectedSession?.id === s.id ? 'bg-[#8F2635]/5' : ''}`}
                      >
                        <td className="py-2.5 px-3 font-mono font-bold text-[#292929]">{s.sessionNumber}</td>
                        <td className="py-2.5 px-3">{getStatusBadge(s.status)}</td>
                        <td className="py-2.5 px-3">{s.createdBy?.fullName || '—'}</td>
                        <td className="py-2.5 px-3 text-right font-mono">{s.totalItems ?? s._count?.items ?? 0}</td>
                        <td className="py-2.5 px-3 text-right font-mono font-semibold text-[#8F2635]">
                          {Number(s.totalVarianceAmount || 0).toLocaleString('vi-VN')} đ
                        </td>
                        <td className="py-2.5 px-3 text-[#777777]">
                          {new Date(s.createdAt).toLocaleString('vi-VN')}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <button
                            type="button"
                            onClick={() => openSessionDetail(s.id)}
                            className="px-2.5 py-1 bg-[#FFFFFF] border border-[#E5E5E5] hover:border-[#8F2635] hover:text-[#8F2635] rounded text-xs font-semibold cursor-pointer"
                          >
                            Mở phiên
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Active Selected Session Workspace */}
          {selectedSession && (
            <div className="bg-[#FFFFFF] rounded border border-[#E5E5E5] p-4 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#E5E5E5]">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-sm text-[#292929]">
                      {selectedSession.sessionNumber}
                    </span>
                    {getStatusBadge(selectedSession.status)}
                    {['COUNTING', 'SUBMITTED', 'APPROVED'].includes(selectedSession.status) && (
                      <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded bg-[#D69A24]/10 text-[#D69A24] border border-[#D69A24]/30 font-semibold">
                        <Lock className="w-3 h-3" />
                        Đang tạm khóa kho kiểm kê
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#777777] mt-1">
                    Người tạo: <strong>{selectedSession.createdBy?.fullName || '—'}</strong>
                    {selectedSession.approvedBy?.fullName && (
                      <> • Người duyệt: <strong>{selectedSession.approvedBy.fullName}</strong></>
                    )}
                    {selectedSession.postedBy?.fullName && (
                      <> • Người ghi sổ: <strong>{selectedSession.postedBy.fullName}</strong></>
                    )}
                  </p>
                </div>

                {/* Action buttons strictly matching Stocktake State Machine & Four-Eyes */}
                <div className="flex flex-wrap items-center gap-2">
                  {selectedSession.status === 'DRAFT' && (
                    <button
                      type="button"
                      disabled={working}
                      onClick={() => handleStatusAction('START_COUNTING')}
                      className="px-3 py-1.5 bg-[#D69A24] hover:bg-[#b8831b] text-[#FFFFFF] rounded text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Bắt đầu kiểm đếm</span>
                    </button>
                  )}

                  {(selectedSession.status === 'DRAFT' || selectedSession.status === 'COUNTING') && (
                    <>
                      <button
                        type="button"
                        disabled={working}
                        onClick={handleFillSnapshotCounts}
                        className="px-3 py-1.5 bg-[#F7F7F7] border border-[#E5E5E5] hover:bg-[#E5E5E5]/70 text-[#292929] rounded text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        title="Điền toàn bộ cột kiểm đếm bằng số Tồn snapshot để chỉ sửa các dòng có chênh lệch"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#27834A]" />
                        <span>Điền khớp tồn</span>
                      </button>
                      <button
                        type="button"
                        disabled={working}
                        onClick={handleSaveCounts}
                        className="px-3 py-1.5 bg-[#FFFFFF] border border-[#E5E5E5] hover:bg-[#F7F7F7] text-[#292929] rounded text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>Lưu số đếm</span>
                      </button>
                      <button
                        type="button"
                        disabled={working}
                        onClick={() => handleStatusAction('SUBMIT')}
                        className="px-3 py-1.5 bg-[#2563eb] hover:bg-[#1d4ed8] text-[#FFFFFF] rounded text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Nộp duyệt</span>
                      </button>
                    </>
                  )}

                  {selectedSession.status === 'SUBMITTED' && canApproveOrPost && (
                    <>
                      <button
                        type="button"
                        disabled={working || isFourEyesL1Blocked}
                        title={
                          isFourEyesL1Blocked
                            ? 'Kiểm soát 4 mắt (Level 1): Người tạo/nộp không được tự phê duyệt'
                            : 'Phê duyệt phiên kiểm kê'
                        }
                        onClick={() => handleStatusAction('APPROVE')}
                        className="px-3 py-1.5 bg-[#27834A] hover:bg-[#206c3d] text-[#FFFFFF] rounded text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>Phê duyệt</span>
                      </button>
                      <button
                        type="button"
                        disabled={working}
                        onClick={() => setShowRejectBox((v) => !v)}
                        className="px-3 py-1.5 bg-[#C73535]/10 hover:bg-[#C73535] text-[#C73535] hover:text-[#FFFFFF] border border-[#C73535]/30 rounded text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Từ chối</span>
                      </button>
                    </>
                  )}

                  {selectedSession.status === 'REJECTED' && (
                    <button
                      type="button"
                      disabled={working}
                      onClick={() => handleStatusAction('REOPEN')}
                      className="px-3 py-1.5 bg-[#D69A24] hover:bg-[#b8831b] text-[#FFFFFF] rounded text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Mở lại kiểm đếm</span>
                    </button>
                  )}

                  {selectedSession.status === 'APPROVED' && canApproveOrPost && (
                    <button
                      type="button"
                      disabled={working || isFourEyesL2Blocked}
                      title={
                        isFourEyesL2Blocked
                          ? 'Kiểm soát 4 mắt (Level 2): Người đã phê duyệt không được tự ghi sổ POST'
                          : 'Ghi sổ điều chỉnh vào BranchInventory'
                      }
                      onClick={() => handleStatusAction('POST')}
                      className="px-3 py-1.5 bg-[#8F2635] hover:bg-[#781f2c] text-[#FFFFFF] rounded text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Ghi sổ vào kho</span>
                    </button>
                  )}

                  {['DRAFT', 'COUNTING', 'SUBMITTED', 'REJECTED'].includes(selectedSession.status) && (
                    <button
                      type="button"
                      disabled={working}
                      onClick={() => handleStatusAction('CANCEL')}
                      className="px-2.5 py-1.5 text-xs font-semibold text-[#C73535] hover:underline cursor-pointer"
                    >
                      Hủy phiên
                    </button>
                  )}
                </div>
              </div>

              {showRejectBox && (
                <div className="p-3 bg-[#F7F7F7] border border-[#E5E5E5] rounded flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
                  <input
                    type="text"
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    placeholder="Nhập lý do từ chối phiên kiểm kê..."
                    className="flex-1 h-8 px-3 bg-[#FFFFFF] border border-[#E5E5E5] rounded text-xs"
                  />
                  <button
                    type="button"
                    disabled={working || !rejectReason.trim()}
                    onClick={() => handleStatusAction('REJECT')}
                    className="h-8 px-3 bg-[#C73535] text-[#FFFFFF] rounded text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    Xác nhận từ chối
                  </button>
                </div>
              )}

              {/* Items table */}
              <div className="overflow-x-auto border border-[#E5E5E5] rounded">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-[#F7F7F7] text-[#777777] border-b border-[#E5E5E5]">
                    <tr>
                      <th className="py-2 px-3">Mã NL</th>
                      <th className="py-2 px-3">Nguyên liệu</th>
                      <th className="py-2 px-3 text-right">Tồn hệ thống</th>
                      <th className="py-2 px-3 text-right">Kiểm đếm thực tế</th>
                      <th className="py-2 px-3 text-right">Chênh lệch</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E5E5]">
                    {(selectedSession.items || []).map((it: any) => {
                      const canEdit = selectedSession.status === 'DRAFT' || selectedSession.status === 'COUNTING';
                      const sysQty = Number(it.systemQtySnapshot || 0);
                      const actVal = Number(countInputs[it.ingredientId] ?? it.actualQty ?? 0);
                      const diff = Number((actVal - sysQty).toFixed(4));
                      return (
                        <tr key={it.id} className="hover:bg-[#F7F7F7]">
                          <td className="py-2 px-3 font-mono">{it.ingredient?.code || '—'}</td>
                          <td className="py-2 px-3 font-medium text-[#292929]">
                            {it.ingredient?.name || it.ingredientId} ({it.unit})
                          </td>
                          <td className="py-2 px-3 text-right font-mono">{sysQty}</td>
                          <td className="py-2 px-3 text-right">
                            {canEdit ? (
                              <input
                                type="number"
                                min="0"
                                step="any"
                                value={countInputs[it.ingredientId] ?? String(it.actualQty ?? 0)}
                                onChange={(e) =>
                                  setCountInputs((prev) => ({ ...prev, [it.ingredientId]: e.target.value }))
                                }
                                className="w-24 h-7 px-2 text-right font-mono bg-[#FFFFFF] border border-[#E5E5E5] rounded focus:outline-none focus:border-[#8F2635]"
                              />
                            ) : (
                              <span className="font-mono font-bold">{actVal}</span>
                            )}
                          </td>
                          <td
                            className={`py-2 px-3 text-right font-mono font-bold ${
                              diff > 0 ? 'text-[#27834A]' : diff < 0 ? 'text-[#C73535]' : 'text-[#777777]'
                            }`}
                          >
                            {diff > 0 ? `+${diff}` : diff} {it.unit}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* === MODE 2: SINGLE-ITEM ADJUSTMENT (COMPATIBILITY) === */}
      {mode === 'single' && (
        <div className="bg-[#FFFFFF] p-4 rounded border border-[#E5E5E5] space-y-4">
          {formError && (
            <div className="p-3 bg-[#C73535]/10 border border-[#C73535]/30 text-[#C73535] rounded text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}
          {formSuccess && (
            <div className="p-3 bg-[#27834A]/10 border border-[#27834A]/30 text-[#27834A] rounded text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{formSuccess}</span>
            </div>
          )}

          <form onSubmit={handleAuditSubmit} className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end text-xs">
            <div>
              <label className="block text-[#777777] font-semibold mb-1">Nguyên liệu</label>
              <select
                value={selectedIng?.id || ''}
                onChange={(e) => setSelectedIngId(e.target.value)}
                className="w-full h-8 px-2 bg-[#F7F7F7] border border-[#E5E5E5] rounded"
              >
                {ingredients.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.code} - {i.name} (Tồn: {Number(i.currentStock)} {i.unit})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[#777777] font-semibold mb-1">
                Thực tế ({selectedIng?.unit || ''})
              </label>
              <input
                type="number"
                min="0"
                step="any"
                value={actualCount}
                onChange={(e) => setActualCount(Number(e.target.value))}
                className="w-full h-8 px-2 font-mono bg-[#FFFFFF] border border-[#E5E5E5] rounded"
              />
            </div>
            <div>
              <label className="block text-[#777777] font-semibold mb-1">Lý do điều chỉnh</label>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full h-8 px-2 bg-[#FFFFFF] border border-[#E5E5E5] rounded"
              />
            </div>
            <button
              type="submit"
              disabled={isSubmitting || loading || !canAdjust}
              className="h-8 px-4 bg-[#8F2635] hover:bg-[#781f2c] text-[#FFFFFF] rounded font-semibold cursor-pointer disabled:opacity-50"
            >
              {isSubmitting ? 'Đang lưu...' : `Ghi cân chỉnh (${difference >= 0 ? `+${difference}` : difference})`}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
