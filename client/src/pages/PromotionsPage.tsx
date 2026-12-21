import React, { useState, useEffect } from 'react';
import { api } from '../services/api';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { SYSTEM_SHORT_NAME } from '../utils/pageTitle';
import {
  Tag,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Ticket,
  Home,
  ChevronRight,
  Plus,
  X,
  Edit3,
  Power,
} from 'lucide-react';

const formatDateInput = (value?: string | Date) => {
  const d = value ? new Date(value) : new Date();
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
};

export const PromotionsPage: React.FC = () => {
  useDocumentTitle(
    `Quản lý khuyến mãi | ${SYSTEM_SHORT_NAME}`,
    'Quản lý danh sách voucher, chương trình ưu đãi và mã giảm giá toàn hệ thống.'
  );

  const [vouchers, setVouchers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Form Thêm / Sửa Voucher
  const [showModal, setShowModal] = useState(false);
  const [editingVoucher, setEditingVoucher] = useState<any | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [discountType, setDiscountType] = useState<'PERCENT' | 'AMOUNT'>('PERCENT');
  const [formData, setFormData] = useState({
    code: '',
    description: '',
    discountPercent: '10',
    discountAmount: '50000',
    maxDiscount: '100000',
    minOrderValue: '200000',
    maxUsage: '100',
    startDate: formatDateInput(new Date()),
    endDate: formatDateInput(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)),
    isActive: true,
  });

  // Kiểm thử voucher
  const [testCode, setTestCode] = useState('');
  const [testOrderValue, setTestOrderValue] = useState('500000');
  const [testResult, setTestResult] = useState<any | null>(null);
  const [testLoading, setTestLoading] = useState(false);

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 3500);
  };

  const loadVouchers = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getVouchers(true);
      setVouchers(data || []);
    } catch (err: any) {
      setError(err.message || 'Không thể tải danh sách ưu đãi');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadVouchers();
  }, []);

  const openCreateModal = () => {
    setEditingVoucher(null);
    setFormError(null);
    setDiscountType('PERCENT');
    setFormData({
      code: '',
      description: '',
      discountPercent: '10',
      discountAmount: '50000',
      maxDiscount: '100000',
      minOrderValue: '200000',
      maxUsage: '100',
      startDate: formatDateInput(new Date()),
      endDate: formatDateInput(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)),
      isActive: true,
    });
    setShowModal(true);
  };

  const openEditModal = (v: any) => {
    setEditingVoucher(v);
    setFormError(null);
    const isPercent = v.discountPercent !== null && v.discountPercent !== undefined;
    setDiscountType(isPercent ? 'PERCENT' : 'AMOUNT');
    setFormData({
      code: v.code || '',
      description: v.description || '',
      discountPercent: isPercent ? String(v.discountPercent) : '10',
      discountAmount: !isPercent && v.discountAmount ? String(Number(v.discountAmount)) : '50000',
      maxDiscount: v.maxDiscount ? String(Number(v.maxDiscount)) : '',
      minOrderValue: String(Number(v.minOrderValue || 0)),
      maxUsage: String(v.maxUsage || 100),
      startDate: formatDateInput(v.startDate),
      endDate: formatDateInput(v.endDate),
      isActive: Boolean(v.isActive),
    });
    setShowModal(true);
  };

  const handleSaveVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      const payload: any = {
        description: formData.description.trim(),
        discountPercent: discountType === 'PERCENT' ? Number(formData.discountPercent) : null,
        discountAmount: discountType === 'AMOUNT' ? Number(formData.discountAmount) : null,
        maxDiscount:
          discountType === 'PERCENT' && formData.maxDiscount.trim() !== ''
            ? Number(formData.maxDiscount)
            : null,
        minOrderValue: Number(formData.minOrderValue || 0),
        maxUsage: Number(formData.maxUsage || 100),
        startDate: formData.startDate ? new Date(`${formData.startDate}T00:00:00`).toISOString() : undefined,
        endDate: formData.endDate ? new Date(`${formData.endDate}T23:59:59`).toISOString() : undefined,
        isActive: formData.isActive,
      };

      if (editingVoucher) {
        await api.updateVoucher(editingVoucher.id, payload);
        showNotice(`Đã cập nhật voucher ${editingVoucher.code}`);
      } else {
        payload.code = formData.code.trim().toUpperCase();
        await api.createVoucher(payload);
        showNotice(`Đã thêm voucher mới ${payload.code}`);
      }

      setShowModal(false);
      await loadVouchers();
    } catch (err: any) {
      setFormError(err.message || 'Không thể lưu voucher. Vui lòng kiểm tra lại.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (v: any) => {
    try {
      await api.updateVoucher(v.id, { isActive: !v.isActive });
      showNotice(v.isActive ? `Đã tạm dừng voucher ${v.code}` : `Đã kích hoạt voucher ${v.code}`);
      await loadVouchers();
    } catch (err: any) {
      setError(err.message || 'Không thể cập nhật trạng thái voucher');
    }
  };

  const handleTestVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testCode.trim()) return;

    setTestLoading(true);
    setTestResult(null);
    try {
      const res = await api.validateVoucher(testCode.trim(), Number(testOrderValue) || 0);
      setTestResult({ success: true, ...res });
    } catch (err: any) {
      setTestResult({ success: false, message: err.message || 'Mã ưu đãi không hợp lệ' });
    } finally {
      setTestLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F7F7] p-4 sm:p-6 space-y-4 font-sans text-[#292929]">
      {/* 1. Breadcrumbs */}
      <div className="flex items-center gap-1.5 text-xs text-[#777777]">
        <Home className="w-3.5 h-3.5 text-[#777777]" />
        <span>Hệ thống quản lý</span>
        <ChevronRight className="w-3 h-3 text-[#E5E5E5]" />
        <span className="font-semibold text-[#292929]">Chính sách khuyến mãi & Mã giảm giá</span>
      </div>

      {/* 2. Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#FFFFFF] p-5 rounded border border-[#E5E5E5] shadow-xs">
        <div className="flex items-center gap-2.5">
          <Ticket className="w-6 h-6 text-[#8F2635]" />
          <h1 className="text-2xl sm:text-[26px] font-bold text-[#292929] tracking-tight">
            Quản Lý Khuyến Mãi & Mã Giảm Giá
          </h1>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={openCreateModal}
            className="h-10 px-4 bg-[#8F2635] hover:bg-[#78202C] text-[#FFFFFF] rounded text-sm font-semibold shadow-2xs transition-colors flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Thêm Mã Giảm Giá</span>
          </button>
          <button
            type="button"
            onClick={loadVouchers}
            disabled={loading}
            className="h-10 px-4 border border-[#E5E5E5] bg-[#FFFFFF] hover:bg-[#F7F7F7] text-[#292929] rounded text-sm font-semibold shadow-2xs transition-colors flex items-center gap-2 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>Làm mới</span>
          </button>
        </div>
      </div>

      {notice && (
        <div className="p-3 bg-[#27834A]/10 border border-[#27834A]/30 text-[#27834A] rounded flex items-center gap-2 text-xs font-medium">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* 3. Main Content: List & Tester */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Vouchers Table */}
        <div className="lg:col-span-2 bg-[#FFFFFF] rounded border border-[#E5E5E5] shadow-2xs overflow-hidden space-y-0">
          <div className="p-3.5 bg-[#F7F7F7] border-b border-[#E5E5E5] flex items-center justify-between text-xs font-semibold text-[#777777]">
            <span>DANH SÁCH MÃ GIẢM GIÁ TOÀN HỆ THỐNG</span>
            <span className="font-mono text-[#292929]">{vouchers.length} mã</span>
          </div>

          {loading ? (
            <div className="p-12 text-center text-xs text-[#777777]">
              Đang tải danh sách ưu đãi...
            </div>
          ) : error ? (
            <div className="p-4 bg-[#C73535]/10 text-[#C73535] text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm border-collapse">
                <thead className="bg-[#F7F7F7] text-[#777777] text-xs uppercase font-semibold border-b border-[#E5E5E5]">
                  <tr>
                    <th className="py-2.5 px-3">Mã Voucher</th>
                    <th className="py-2.5 px-3">Mô tả chương trình</th>
                    <th className="py-2.5 px-3 text-right">Chiết khấu</th>
                    <th className="py-2.5 px-3 text-right">Đơn tối thiểu</th>
                    <th className="py-2.5 px-3 text-center">Lượt dùng</th>
                    <th className="py-2.5 px-3 text-center">Trạng thái</th>
                    <th className="py-2.5 px-3 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E5E5]">
                  {vouchers.map((v) => {
                    const isExhausted = Number(v.usedCount || 0) >= Number(v.maxUsage || 0);
                    return (
                      <tr key={v.id} className="hover:bg-[#F7F7F7] transition-colors">
                        <td className="py-2.5 px-3 font-mono font-bold text-[#8F2635]">
                          {v.code}
                        </td>
                        <td className="py-2.5 px-3 text-xs text-[#292929]">
                          {v.description}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-[#27834A]">
                          {v.discountPercent
                            ? `${v.discountPercent}%`
                            : `${Number(v.discountAmount).toLocaleString('vi-VN')} đ`}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-xs text-[#777777]">
                          {Number(v.minOrderValue || 0).toLocaleString('vi-VN')} đ
                        </td>
                        <td className="py-2.5 px-3 text-center font-mono text-xs text-[#292929]">
                          {v.usedCount || 0}/{v.maxUsage || 0}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          {!v.isActive ? (
                            <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-[#F7F7F7] text-[#777777] border border-[#E5E5E5]">
                              Tạm dừng
                            </span>
                          ) : isExhausted ? (
                            <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-[#D69A24]/10 text-[#D69A24] border border-[#D69A24]/30">
                              Hết lượt
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-[#27834A]/10 text-[#27834A] border border-[#27834A]/30">
                              Đang hoạt động
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditModal(v)}
                              className="p-1.5 rounded border border-[#E5E5E5] bg-[#FFFFFF] hover:bg-[#F7F7F7] text-[#292929] cursor-pointer"
                              title="Chỉnh sửa"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleActive(v)}
                              className={`p-1.5 rounded border cursor-pointer ${
                                v.isActive
                                  ? 'border-[#C73535]/30 bg-[#C73535]/5 text-[#C73535] hover:bg-[#C73535]/10'
                                  : 'border-[#27834A]/30 bg-[#27834A]/5 text-[#27834A] hover:bg-[#27834A]/10'
                              }`}
                              title={v.isActive ? 'Tạm dừng' : 'Kích hoạt'}
                            >
                              <Power className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Voucher Validator Box */}
        <div className="bg-[#FFFFFF] p-4 rounded border border-[#E5E5E5] shadow-2xs space-y-3">
          <div className="pb-2 border-b border-[#E5E5E5]">
            <h2 className="text-sm font-bold text-[#292929] flex items-center gap-1.5">
              <Tag className="w-4 h-4 text-[#8F2635]" />
              <span>Kiểm Thử Mã Giảm Giá</span>
            </h2>
          </div>

          <form onSubmit={handleTestVoucher} className="space-y-3 text-xs">
            <div>
              <label className="block text-[#777777] font-semibold mb-1">
                Nhập mã ưu đãi:
              </label>
              <input
                type="text"
                placeholder="VD: HUONGVIET20"
                value={testCode}
                onChange={(e) => setTestCode(e.target.value.toUpperCase())}
                className="w-full px-2.5 py-1.5 bg-[#F7F7F7] border border-[#E5E5E5] rounded text-xs font-mono font-bold uppercase text-[#292929] focus:outline-none focus:border-[#8F2635]"
              />
            </div>

            <div>
              <label className="block text-[#777777] font-semibold mb-1">
                Giá trị đơn hàng mô phỏng (VND):
              </label>
              <input
                type="number"
                min="0"
                step="any"
                value={testOrderValue}
                onChange={(e) => setTestOrderValue(e.target.value)}
                className="w-full px-2.5 py-1.5 bg-[#F7F7F7] border border-[#E5E5E5] rounded text-xs font-mono text-[#292929] focus:outline-none focus:border-[#8F2635]"
              />
            </div>

            <button
              type="submit"
              disabled={testLoading || !testCode.trim()}
              className="w-full py-2 bg-[#8F2635] hover:bg-[#78202C] text-[#FFFFFF] rounded text-xs font-semibold shadow-xs transition-colors cursor-pointer disabled:opacity-50"
            >
              {testLoading ? 'Đang kiểm tra...' : 'Kiểm tra mã'}
            </button>
          </form>

          {testResult && (
            <div
              className={`p-3 rounded border text-xs space-y-1 ${
                testResult.success
                  ? 'bg-[#27834A]/10 border-[#27834A]/30 text-[#27834A]'
                  : 'bg-[#C73535]/10 border-[#C73535]/30 text-[#C73535]'
              }`}
            >
              <div className="font-bold">
                {testResult.success ? 'Hợp lệ & Áp dụng thành công!' : 'Không áp dụng được'}
              </div>
              {testResult.discountAmount && (
                <div className="font-mono">
                  Mức giảm: -{Number(testResult.discountAmount).toLocaleString('vi-VN')} đ
                </div>
              )}
              {testResult.message && <div>{testResult.message}</div>}
            </div>
          )}
        </div>
      </div>

      {/* Modal Thêm / Sửa Voucher */}
      {showModal && (
        <div
          className="fixed inset-0 z-50 bg-[#292929]/50 flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setShowModal(false)}
        >
          <div
            className="bg-[#FFFFFF] border border-[#E5E5E5] rounded shadow-lg w-full max-w-lg overflow-hidden my-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-[#E5E5E5] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Ticket className="w-4 h-4 text-[#8F2635]" />
                <h2 className="text-sm font-bold text-[#292929]">
                  {editingVoucher ? `Chỉnh sửa Voucher ${editingVoucher.code}` : 'Thêm Voucher Mới'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1 text-[#777777] hover:text-[#292929] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveVoucher} className="p-5 space-y-3.5 text-xs">
              {formError && (
                <div className="p-2.5 bg-[#C73535]/10 border border-[#C73535]/30 text-[#C73535] rounded">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-[#777777] uppercase mb-1">
                    Mã voucher *
                  </label>
                  <input
                    type="text"
                    required
                    disabled={!!editingVoucher}
                    placeholder="VD: GIAM15"
                    value={formData.code}
                    onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
                    className="w-full h-8 px-2.5 bg-[#F7F7F7] border border-[#E5E5E5] rounded font-mono font-bold uppercase focus:outline-none focus:border-[#8F2635] disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#777777] uppercase mb-1">
                    Loại giảm giá *
                  </label>
                  <select
                    value={discountType}
                    onChange={(e) => setDiscountType(e.target.value as 'PERCENT' | 'AMOUNT')}
                    className="w-full h-8 px-2.5 bg-[#F7F7F7] border border-[#E5E5E5] rounded focus:outline-none focus:border-[#8F2635]"
                  >
                    <option value="PERCENT">Theo phần trăm (%)</option>
                    <option value="AMOUNT">Giảm tiền trực tiếp (VNĐ)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#777777] uppercase mb-1">
                  Mô tả chương trình *
                </label>
                <input
                  type="text"
                  required
                  placeholder="VD: Giảm 15% cho hóa đơn từ 300.000đ"
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  className="w-full h-8 px-2.5 bg-[#F7F7F7] border border-[#E5E5E5] rounded focus:outline-none focus:border-[#8F2635]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                {discountType === 'PERCENT' ? (
                  <>
                    <div>
                      <label className="block text-[11px] font-medium text-[#777777] uppercase mb-1">
                        Phần trăm giảm (%) *
                      </label>
                      <input
                        type="number"
                        required
                        min="1"
                        max="100"
                        step="any"
                        value={formData.discountPercent}
                        onChange={(e) => setFormData({ ...formData, discountPercent: e.target.value })}
                        className="w-full h-8 px-2.5 bg-[#F7F7F7] border border-[#E5E5E5] rounded font-mono focus:outline-none focus:border-[#8F2635]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-[#777777] uppercase mb-1">
                        Giảm tối đa (VNĐ)
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        placeholder="Không giới hạn"
                        value={formData.maxDiscount}
                        onChange={(e) => setFormData({ ...formData, maxDiscount: e.target.value })}
                        className="w-full h-8 px-2.5 bg-[#F7F7F7] border border-[#E5E5E5] rounded font-mono focus:outline-none focus:border-[#8F2635]"
                      />
                    </div>
                  </>
                ) : (
                  <div className="col-span-2">
                    <label className="block text-[11px] font-medium text-[#777777] uppercase mb-1">
                      Số tiền giảm trực tiếp (VNĐ) *
                    </label>
                    <input
                      type="number"
                      required
                      min="1000"
                      step="any"
                      value={formData.discountAmount}
                      onChange={(e) => setFormData({ ...formData, discountAmount: e.target.value })}
                      className="w-full h-8 px-2.5 bg-[#F7F7F7] border border-[#E5E5E5] rounded font-mono focus:outline-none focus:border-[#8F2635]"
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-[#777777] uppercase mb-1">
                    Đơn tối thiểu (VNĐ)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={formData.minOrderValue}
                    onChange={(e) => setFormData({ ...formData, minOrderValue: e.target.value })}
                    className="w-full h-8 px-2.5 bg-[#F7F7F7] border border-[#E5E5E5] rounded font-mono focus:outline-none focus:border-[#8F2635]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#777777] uppercase mb-1">
                    Số lượt tối đa *
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    value={formData.maxUsage}
                    onChange={(e) => setFormData({ ...formData, maxUsage: e.target.value })}
                    className="w-full h-8 px-2.5 bg-[#F7F7F7] border border-[#E5E5E5] rounded font-mono focus:outline-none focus:border-[#8F2635]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-[#777777] uppercase mb-1">
                    Ngày bắt đầu *
                  </label>
                  <input
                    type="date"
                    required
                    value={formData.startDate}
                    onChange={(e) => setFormData({ ...formData, startDate: e.target.value })}
                    className="w-full h-8 px-2.5 bg-[#F7F7F7] border border-[#E5E5E5] rounded focus:outline-none focus:border-[#8F2635]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#777777] uppercase mb-1">
                    Ngày kết thúc *
                  </label>
                  <input
                    type="date"
                    required
                    value={formData.endDate}
                    onChange={(e) => setFormData({ ...formData, endDate: e.target.value })}
                    className="w-full h-8 px-2.5 bg-[#F7F7F7] border border-[#E5E5E5] rounded focus:outline-none focus:border-[#8F2635]"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={formData.isActive}
                  onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
                  className="rounded text-[#8F2635] focus:ring-0"
                />
                <span>Kích hoạt ngay</span>
              </label>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E5E5E5]">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="h-8 px-3 bg-[#FFFFFF] border border-[#E5E5E5] rounded text-xs text-[#292929] hover:bg-[#F7F7F7] cursor-pointer"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-8 px-4 bg-[#8F2635] hover:bg-[#78202C] text-[#FFFFFF] rounded text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {saving ? 'Đang lưu...' : editingVoucher ? 'Lưu thay đổi' : 'Thêm voucher'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default PromotionsPage;
