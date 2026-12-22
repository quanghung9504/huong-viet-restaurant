import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  TrendingUp,
  DollarSign,
  ShoppingBag,
  Users,
  CalendarCheck,
  FileSpreadsheet,
  Building2,
  Home,
  ChevronRight,
  ShieldCheck,
  Sparkles,
  UtensilsCrossed,
  ArrowRight,
} from 'lucide-react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';

export const AdminDashboardPage: React.FC = () => {
  const { user } = useAuth();
  const [data, setData] = useState<any | null>(null);
  const [branches, setBranches] = useState<any[]>([]);
  const [selectedBranchId, setSelectedBranchId] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  useEffect(() => {
    if (user?.role === 'SUPER_ADMIN') {
      api.getBranches().then((b) => setBranches(b || [])).catch(() => {});
    }
  }, [user?.role]);

  const loadSummary = () => {
    if (startDate && endDate && startDate > endDate) {
      setError('Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.');
      return;
    }
    setLoading(true);
    setError(null);
    api
      .getDashboardSummary({
        branchId: user?.role === 'SUPER_ADMIN' && selectedBranchId ? selectedBranchId : undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
      })
      .then((res) => setData(res))
      .catch((err: any) => {
        console.error(err);
        setError(err?.message || 'Không thể tải dữ liệu báo cáo quản trị.');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadSummary();
  }, [selectedBranchId, startDate, endDate]);

  const handleExportCSV = async () => {
    try {
      setExportError(null);
      const blob = await api.exportReportCsv({
        branchId: user?.role === 'SUPER_ADMIN' && selectedBranchId ? selectedBranchId : undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `huongviet-report-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      setExportError(err?.message || 'Không thể xuất tệp CSV. Vui lòng thử lại.');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F7F7F7] flex items-center justify-center p-6 text-xs text-[#777777]">
        Đang tải dữ liệu báo cáo quản trị...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-[#F7F7F7] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-[#FFFFFF] border border-[#E5E5E5] rounded p-6 text-center space-y-3">
          <div className="text-sm font-semibold text-[#C73535]">Không thể tải dữ liệu báo cáo</div>
          <p className="text-xs text-[#777777]">{error || 'Máy chủ không phản hồi dữ liệu thống kê.'}</p>
          <button
            type="button"
            onClick={loadSummary}
            className="px-4 py-1.5 bg-[#8F2635] hover:bg-[#781f2c] text-[#FFFFFF] rounded text-xs font-semibold cursor-pointer"
          >
            Thử tải lại
          </button>
        </div>
      </div>
    );
  }

  const { summary, revenueHistory, topItems } = data;

  return (
    <div className="min-h-screen bg-[#F7F7F7] p-4 sm:p-6 space-y-4 font-sans text-[#292929]">
      {exportError && (
        <div className="p-3 bg-[#C73535]/10 border border-[#C73535]/30 rounded text-xs text-[#C73535] flex items-center justify-between">
          <span>{exportError}</span>
          <button type="button" onClick={() => setExportError(null)} className="underline ml-2">
            Đóng
          </button>
        </div>
      )}
      {/* 1. Breadcrumbs */}
      <div className="flex items-center gap-1.5 text-xs text-[#777777]">
        <Home className="w-3.5 h-3.5 text-[#777777]" />
        <span>Hệ thống quản lý</span>
        <ChevronRight className="w-3 h-3 text-[#E5E5E5]" />
        <span className="font-semibold text-[#292929]">Quản lý vận hành & Doanh thu</span>
      </div>

      {/* 2. Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#FFFFFF] p-5 rounded border border-[#E5E5E5] shadow-xs">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <TrendingUp className="w-6 h-6 text-[#8F2635]" />
            <h1 className="text-2xl sm:text-[26px] font-bold text-[#292929] tracking-tight">
              Báo Cáo Hoạt Động & Doanh Thu
            </h1>
            <span className="text-xs px-2.5 py-1 rounded bg-[#F7F7F7] text-[#777777] border border-[#E5E5E5] font-mono">
              {user?.branch?.name || (user?.branchId ? `Chi nhánh: ${user.branchId}` : 'Toàn hệ thống')}
            </span>
          </div>
        </div>

        {/* Action Controls & Filters */}
        <div className="flex flex-wrap items-center gap-2.5">
          {user?.role === 'SUPER_ADMIN' && (
            <select
              value={selectedBranchId}
              onChange={(e) => setSelectedBranchId(e.target.value)}
              className="h-10 px-3 bg-[#FFFFFF] border border-[#E5E5E5] text-[#292929] rounded text-xs font-medium focus:outline-none focus:border-[#8F2635]"
            >
              <option value="">Toàn chuỗi chi nhánh</option>
              {branches.map((b: any) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
          )}
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            title="Từ ngày"
            className="h-10 px-2.5 bg-[#FFFFFF] border border-[#E5E5E5] text-[#292929] rounded text-xs focus:outline-none focus:border-[#8F2635]"
          />
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            title="Đến ngày"
            className="h-10 px-2.5 bg-[#FFFFFF] border border-[#E5E5E5] text-[#292929] rounded text-xs focus:outline-none focus:border-[#8F2635]"
          />
          {user?.role === 'SUPER_ADMIN' && (
            <Link
              to="/super-admin"
              className="h-10 px-4 bg-[#FFFFFF] hover:bg-[#F7F7F7] border border-[#E5E5E5] text-[#292929] rounded text-sm font-semibold shadow-2xs transition-colors flex items-center gap-2"
            >
              <ShieldCheck className="w-4 h-4 text-[#8F2635]" />
              <span>Quản trị hệ thống</span>
            </Link>
          )}

          <Link
            to="/admin/forecast"
            className="h-10 px-4 bg-[#FFFFFF] hover:bg-[#F7F7F7] border border-[#E5E5E5] text-[#8F2635] rounded text-sm font-semibold shadow-2xs transition-colors flex items-center gap-2"
          >
            <Sparkles className="w-4 h-4" />
            <span>AI Dự Báo</span>
          </Link>

          <button
            onClick={handleExportCSV}
            className="h-10 px-4 bg-[#8F2635] hover:bg-[#78202C] text-[#FFFFFF] rounded text-sm font-semibold shadow-xs transition-colors flex items-center gap-2 cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Xuất CSV</span>
          </button>
        </div>
      </div>

      {/* 3. Primary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#FFFFFF] p-5 rounded border border-[#E5E5E5] border-l-4 border-l-[#8F2635] shadow-2xs">
          <div className="flex items-center justify-between text-[#777777] mb-1.5">
            <span className="text-xs font-semibold uppercase tracking-wider">Tổng Doanh Thu</span>
            <DollarSign className="w-4 h-4 text-[#8F2635]" />
          </div>
          <div className="text-2xl font-bold font-mono text-[#8F2635]">
            {Number(summary.totalRevenue).toLocaleString('vi-VN')} đ
          </div>
          <div className="text-xs text-[#777777] font-medium mt-1.5 flex items-center gap-1">
            <span>Doanh thu thuần hóa đơn PAID</span>
            {(summary.refundedCount || 0) > 0 && (
              <span className="text-[#C73535]">• Hoàn tiền: {summary.refundedCount} đơn</span>
            )}
          </div>
        </div>

        <div className="bg-[#FFFFFF] p-5 rounded border border-[#E5E5E5] shadow-2xs">
          <div className="flex items-center justify-between text-[#777777] mb-1.5">
            <span className="text-xs font-semibold uppercase tracking-wider">Tổng Đơn Phục Vụ</span>
            <ShoppingBag className="w-4 h-4 text-[#D69A24]" />
          </div>
          <div className="text-2xl font-bold font-mono text-[#292929]">
            {summary.orderCount} đơn
          </div>
          <div className="text-xs text-[#777777] mt-1.5">
            Giá trị TB: <strong>{Number(summary.avgOrderValue).toLocaleString('vi-VN')} đ</strong>/đơn
          </div>
        </div>

        <div className="bg-[#FFFFFF] p-5 rounded border border-[#E5E5E5] shadow-2xs">
          <div className="flex items-center justify-between text-[#777777] mb-1.5">
            <span className="text-xs font-semibold uppercase tracking-wider">Lượt Đặt Bàn</span>
            <CalendarCheck className="w-4 h-4 text-[#2563eb]" />
          </div>
          <div className="text-2xl font-bold font-mono text-[#292929]">
            {summary.reservationCount} lượt
          </div>
          <div className="text-xs text-[#777777] mt-1.5">
            Tỷ lệ hủy / không đến: <strong>{summary.cancellationRate}%</strong>
          </div>
        </div>

        <div className="bg-[#FFFFFF] p-5 rounded border border-[#E5E5E5] shadow-2xs">
          <div className="flex items-center justify-between text-[#777777] mb-1.5">
            <span className="text-xs font-semibold uppercase tracking-wider">Công Suất Bàn</span>
            <Users className="w-4 h-4 text-[#777777]" />
          </div>
          <div className="text-2xl font-bold font-mono text-[#292929]">
            {summary.tableOccupancyRate}%
          </div>
          <div className="text-xs text-[#777777] mt-1.5">
            Chiếm dụng giờ cao điểm
          </div>
        </div>
      </div>

      {/* 4. Charts & Top Items */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Revenue Chart */}
        <div className="lg:col-span-2 bg-[#FFFFFF] p-5 rounded border border-[#E5E5E5] shadow-2xs space-y-4">
          <div className="flex items-center justify-between pb-2.5 border-b border-[#E5E5E5]">
            <h2 className="text-base font-bold text-[#292929]">
              Biểu Đồ Doanh Thu 7 Ngày Vừa Qua
            </h2>
            <span className="text-xs text-[#777777]">Đơn vị: VNĐ</span>
          </div>

          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={revenueHistory} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorRev" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#8F2635" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="#8F2635" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E5E5" />
                <XAxis dataKey="date" stroke="#777777" fontSize={12} tickLine={false} />
                <YAxis
                  stroke="#777777"
                  fontSize={12}
                  tickLine={false}
                  tickFormatter={(val) => `${val / 1000000}M`}
                />
                <Tooltip
                  formatter={(value: any) => [
                    `${Number(value).toLocaleString('vi-VN')} đ`,
                    'Doanh thu',
                  ]}
                />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  stroke="#8F2635"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#colorRev)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Top Selling Dishes */}
        <div className="bg-[#FFFFFF] p-5 rounded border border-[#E5E5E5] shadow-2xs space-y-3">
          <div className="flex items-center justify-between pb-2.5 border-b border-[#E5E5E5]">
            <h2 className="text-base font-bold text-[#292929]">
              Top Món Ăn Bán Chạy Nhất
            </h2>
            <span className="text-xs text-[#777777]">Doanh số</span>
          </div>

          <div className="divide-y divide-[#E5E5E5]">
            {topItems.map((item: any, idx: number) => (
              <div key={idx} className="py-3 flex items-center justify-between text-sm">
                <div className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded bg-[#F7F7F7] border border-[#E5E5E5] text-[#777777] font-bold font-mono flex items-center justify-center text-xs flex-shrink-0">
                    {idx + 1}
                  </span>
                  <div>
                    <span className="font-semibold text-[#292929] block leading-tight">
                      {item.name}
                    </span>
                    <span className="text-xs text-[#777777]">
                      Đã bán: <strong>{item.sold}</strong> suất
                    </span>
                  </div>
                </div>
                <span className="font-mono font-bold text-[#8F2635] flex-shrink-0">
                  {Number(item.revenue).toLocaleString('vi-VN')} đ
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default AdminDashboardPage;
