import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  TrendingUp,
  DollarSign,
  ShoppingBag,
  Users,
  CalendarCheck,
  FileSpreadsheet,
  Sparkles,
  ArrowUpRight,
  Flame,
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
import { ShieldCheck } from 'lucide-react';

export const AdminDashboardPage: React.FC = () => {
  const { user } = useAuth();
  const [data, setData] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.getDashboardSummary()
      .then((res) => setData(res))
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  }, []);

  const handleExportCSV = () => {
    window.open('/api/v1/reports/export-csv', '_blank');
  };

  if (loading || !data) {
    return (
      <div className="min-h-screen bg-stone-100 flex items-center justify-center">
        <div className="text-stone-500 text-sm font-semibold animate-pulse">
          Đang tải dữ liệu báo cáo quản trị...
        </div>
      </div>
    );
  }

  const { summary, revenueHistory, topItems } = data;

  return (
    <div className="min-h-screen bg-stone-100 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto space-y-8">
        {/* Header */}
        <div className="bg-white p-6 rounded-3xl border border-stone-200 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-xs font-bold text-brand-600 uppercase tracking-widest block">
                {user?.role === 'SUPER_ADMIN' ? 'Tổng Quan Toàn Hệ Thống' : 'Quản Lý Vận Hành Chi Nhánh'}
              </span>
              <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-stone-100 text-stone-700 border border-stone-200">
                {user?.branch?.name || (user?.branchId ? `Chi nhánh: ${user.branchId}` : 'Toàn hệ thống')}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold font-display text-stone-900">
              Báo Cáo Hoạt Động & Doanh Thu
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {user?.role === 'SUPER_ADMIN' && (
              <Link
                to="/super-admin"
                className="px-4 py-2.5 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold shadow-md transition-all flex items-center gap-1.5"
              >
                <ShieldCheck className="w-4 h-4 text-white" />
                Super Admin Center
              </Link>
            )}
            <Link
              to="/admin/forecast"
              className="px-4 py-2.5 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white rounded-xl text-xs font-bold shadow-md transition-all flex items-center gap-1.5"
            >
              <Sparkles className="w-4 h-4 text-white" />
              Mở Module AI Dự Báo
            </Link>
            <button
              onClick={handleExportCSV}
              className="px-4 py-2.5 bg-stone-900 hover:bg-stone-800 text-white rounded-xl text-xs font-bold shadow-sm transition-all flex items-center gap-1.5"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
              Xuất Báo Cáo CSV
            </button>
          </div>
        </div>

        {/* 4 Primary KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          <div className="bg-white p-6 rounded-3xl border border-stone-200 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-bold text-stone-500 uppercase tracking-wider">
                Tổng Doanh Thu
              </span>
              <div className="w-10 h-10 rounded-2xl bg-brand-50 text-brand-600 flex items-center justify-center">
                <DollarSign className="w-5 h-5" />
              </div>
            </div>
            <div className="text-2xl font-black font-mono text-stone-900 mb-1">
              {Number(summary.totalRevenue).toLocaleString('vi-VN')}đ
            </div>
            <div className="flex items-center gap-1 text-xs text-emerald-600 font-semibold">
              <TrendingUp className="w-3.5 h-3.5" /> +14.2% so với tuần trước
            </div>
          </div>

          <div className="bg-white p-6 rounded-3xl border border-stone-200 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-bold text-stone-500 uppercase tracking-wider">
                Tổng Đơn Phục Vụ
              </span>
              <div className="w-10 h-10 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center">
                <ShoppingBag className="w-5 h-5" />
              </div>
            </div>
            <div className="text-2xl font-black font-mono text-stone-900 mb-1">
              {summary.orderCount} đơn
            </div>
            <div className="text-xs text-stone-500">
              Giá trị TB: <strong>{Number(summary.avgOrderValue).toLocaleString('vi-VN')}đ</strong>/đơn
            </div>
          </div>

          <div className="bg-white p-6 rounded-3xl border border-stone-200 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-bold text-stone-500 uppercase tracking-wider">
                Lượt Đặt Bàn
              </span>
              <div className="w-10 h-10 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center">
                <CalendarCheck className="w-5 h-5" />
              </div>
            </div>
            <div className="text-2xl font-black font-mono text-stone-900 mb-1">
              {summary.reservationCount} lượt
            </div>
            <div className="text-xs text-stone-500">
              Tỷ lệ hủy/no-show: <strong>{summary.cancellationRate}%</strong> (rất thấp)
            </div>
          </div>

          <div className="bg-white p-6 rounded-3xl border border-stone-200 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-bold text-stone-500 uppercase tracking-wider">
                Công Suất Bàn
              </span>
              <div className="w-10 h-10 rounded-2xl bg-purple-50 text-purple-600 flex items-center justify-center">
                <Users className="w-5 h-5" />
              </div>
            </div>
            <div className="text-2xl font-black font-mono text-stone-900 mb-1">
              {summary.tableOccupancyRate}%
            </div>
            <div className="text-xs text-stone-500">
              Tỷ lệ chiếm dụng giờ cao điểm
            </div>
          </div>
        </div>

        {/* Charts & Top Items */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Revenue Chart */}
          <div className="lg:col-span-2 bg-white p-6 sm:p-8 rounded-3xl border border-stone-200 shadow-sm">
            <h2 className="text-base font-bold text-stone-900 mb-6 flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-brand-600" />
              Biểu Đồ Doanh Thu 7 Ngày Vừa Qua
            </h2>

            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={revenueHistory} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="colorRev" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#ea580c" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="#ea580c" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e5e5" />
                  <XAxis dataKey="date" stroke="#888888" fontSize={11} tickLine={false} />
                  <YAxis
                    stroke="#888888"
                    fontSize={11}
                    tickLine={false}
                    tickFormatter={(val) => `${val / 1000000}M`}
                  />
                  <Tooltip
                    formatter={(value: any) => [
                      `${Number(value).toLocaleString('vi-VN')} VND`,
                      'Doanh thu',
                    ]}
                  />
                  <Area
                    type="monotone"
                    dataKey="revenue"
                    stroke="#ea580c"
                    strokeWidth={3}
                    fillOpacity={1}
                    fill="url(#colorRev)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Top Selling Dishes */}
          <div className="bg-white p-6 rounded-3xl border border-stone-200 shadow-sm">
            <h2 className="text-base font-bold text-stone-900 mb-4 flex items-center gap-2">
              <Flame className="w-5 h-5 text-brand-600" />
              Top Món Ăn Bán Chạy Nhất
            </h2>

            <div className="space-y-3.5">
              {topItems.map((item: any, idx: number) => (
                <div
                  key={idx}
                  className="p-3 rounded-2xl bg-stone-50 border border-stone-200/80 flex items-center justify-between text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="w-6 h-6 rounded-lg bg-stone-200 text-stone-700 font-black font-mono flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <div>
                      <strong className="block text-stone-900 leading-tight">
                        {item.name}
                      </strong>
                      <span className="text-[11px] text-stone-500">
                        Đã bán: <strong>{item.sold}</strong> suất
                      </span>
                    </div>
                  </div>
                  <span className="font-bold font-mono text-brand-600 shrink-0">
                    {Number(item.revenue).toLocaleString('vi-VN')}đ
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
