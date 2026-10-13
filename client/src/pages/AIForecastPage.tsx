import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  TrendingUp,
  Boxes,
  ShieldCheck,
  AlertTriangle,
  Lightbulb,
  CheckCircle2,
  RefreshCw,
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

export const AIForecastPage: React.FC = () => {
  const [forecastData, setForecastData] = useState<any | null>(null);
  const [ingredientsForecast, setIngredientsForecast] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const loadForecast = async () => {
    try {
      setLoading(true);
      const [revData, ingData] = await Promise.all([
        api.getRevenueForecast(),
        api.getIngredientForecast(),
      ]);
      setForecastData(revData);
      setIngredientsForecast(ingData);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadForecast();
  }, []);

  if (loading || !forecastData) {
    return (
      <div className="min-h-screen bg-stone-100 flex items-center justify-center">
        <div className="text-stone-500 text-sm font-semibold animate-pulse flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-amber-500 animate-spin" />
          Hệ thống AI đang tính toán chuỗi thời gian Holt-Winters...
        </div>
      </div>
    );
  }

  const { model, forecastPoints, totalPredictedRevenue, insight } = forecastData;

  return (
    <div className="min-h-screen bg-stone-100 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto space-y-8">
        {/* Header */}
        <div className="bg-white p-6 sm:p-8 rounded-3xl border border-stone-200 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold uppercase tracking-wider mb-2">
              <Sparkles className="w-3.5 h-3.5 text-amber-600" />
              Module AI & Thống Kê Chuỗi Thời Gian (Time-Series)
            </div>
            <h1 className="text-2xl sm:text-4xl font-bold font-display text-stone-900">
              Dự Báo Doanh Thu & Nhu Cầu Nguyên Liệu 7 Ngày Tới
            </h1>
          </div>

          <button
            onClick={loadForecast}
            className="px-4 py-2.5 bg-stone-900 hover:bg-stone-800 text-white rounded-xl text-xs font-bold shadow-sm transition-all flex items-center gap-1.5 self-start sm:self-center"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Tính Toán Lại Mô Hình
          </button>
        </div>

        {/* Model Accuracy & Metrics Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white p-5 rounded-2xl border border-stone-200 shadow-sm">
            <span className="text-[11px] font-bold text-stone-400 uppercase tracking-wider block mb-1">
              Thuật Toán Dự Báo
            </span>
            <div className="text-sm font-bold text-stone-900 leading-tight">
              {model.name}
            </div>
            <span className="text-[11px] text-stone-500 block mt-1">
              Baseline: {model.baseline}
            </span>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-stone-200 shadow-sm">
            <span className="text-[11px] font-bold text-stone-400 uppercase tracking-wider block mb-1">
              Độ Chính Xác Ước Tính
            </span>
            <div className="text-2xl font-black font-mono text-emerald-600">
              {model.accuracyScore}
            </div>
            <span className="text-[11px] text-stone-500 block mt-0.5">
              Sai số MAPE: <strong>{model.mapePercentage}%</strong>
            </span>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-stone-200 shadow-sm">
            <span className="text-[11px] font-bold text-stone-400 uppercase tracking-wider block mb-1">
              Chỉ Số MAE & RMSE
            </span>
            <div className="text-base font-bold font-mono text-stone-900">
              MAE: {Number(model.mae).toLocaleString('vi-VN')}đ
            </div>
            <span className="text-[11px] text-stone-500 block mt-0.5 font-mono">
              RMSE: {Number(model.rmse).toLocaleString('vi-VN')}đ
            </span>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-stone-200 shadow-sm">
            <span className="text-[11px] font-bold text-stone-400 uppercase tracking-wider block mb-1">
              Doanh Thu 7 Ngày Dự Kiến
            </span>
            <div className="text-2xl font-black font-mono text-brand-600">
              {Number(totalPredictedRevenue).toLocaleString('vi-VN')}đ
            </div>
            <span className="text-[11px] text-emerald-600 font-semibold block mt-0.5">
              Xu hướng tăng trưởng tích cực
            </span>
          </div>
        </div>

        {/* AI Insight Box */}
        <div className="bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-200/80 p-5 rounded-3xl flex items-start gap-3.5 text-xs text-amber-950">
          <Lightbulb className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="leading-relaxed">
            <strong className="block text-sm font-bold text-amber-900 mb-0.5">
              Khuyến Nghị Vận Hành Từ Mô Hình AI:
            </strong>
            {insight}
          </div>
        </div>

        {/* Forecast Chart */}
        <div className="bg-white p-6 sm:p-8 rounded-3xl border border-stone-200 shadow-sm">
          <h2 className="text-base font-bold text-stone-900 mb-6 flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-brand-600" />
            Đồ Thị Doanh Thu Dự Báo & Dải Tin Cậy (Confidence Interval)
          </h2>

          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={forecastPoints} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorPred" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f97316" stopOpacity={0.5} />
                    <stop offset="95%" stopColor="#f97316" stopOpacity={0.0} />
                  </linearGradient>
                  <linearGradient id="colorUpper" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#cbd5e1" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#cbd5e1" stopOpacity={0.0} />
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
                  formatter={(value: any, name: string) => [
                    `${Number(value).toLocaleString('vi-VN')} VND`,
                    name === 'predictedRevenue'
                      ? 'Dự báo điểm'
                      : name === 'upperBound'
                      ? 'Dải trên (90%)'
                      : 'Dải dưới (90%)',
                  ]}
                />
                <Area
                  type="monotone"
                  dataKey="upperBound"
                  stroke="#94a3b8"
                  strokeDasharray="4 4"
                  fill="url(#colorUpper)"
                />
                <Area
                  type="monotone"
                  dataKey="predictedRevenue"
                  stroke="#ea580c"
                  strokeWidth={3}
                  fill="url(#colorPred)"
                />
                <Area
                  type="monotone"
                  dataKey="lowerBound"
                  stroke="#94a3b8"
                  strokeDasharray="4 4"
                  fill="none"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Forecasted Ingredient Demand Table */}
        <div className="bg-white p-6 sm:p-8 rounded-3xl border border-stone-200 shadow-sm">
          <h2 className="text-base font-bold text-stone-900 mb-6 flex items-center justify-between">
            <span className="flex items-center gap-2">
              <Boxes className="w-5 h-5 text-brand-600" />
              Dự Báo Nhu Cầu Nguyên Liệu & Gợi Ý Nhập Hàng Tự Động
            </span>
            <span className="text-xs text-stone-500 font-normal">
              Tính toán theo định lượng (BOM) và lượng khách dự báo
            </span>
          </h2>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-stone-50 text-stone-500 uppercase font-semibold border-b border-stone-200">
                <tr>
                  <th className="py-3 px-4">Mã Nguyên Liệu</th>
                  <th className="py-3 px-4">Tên Nguyên Liệu</th>
                  <th className="py-3 px-4">Tồn Kho Hiện Tại</th>
                  <th className="py-3 px-4">Dự Báo Cần (7 Ngày)</th>
                  <th className="py-3 px-4">Gợi Ý Nhập Thêm</th>
                  <th className="py-3 px-4 text-right">Mức Độ Khẩn</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {ingredientsForecast.map((item) => (
                  <tr key={item.ingredientCode} className="hover:bg-stone-50">
                    <td className="py-3.5 px-4 font-mono font-bold text-stone-600">
                      {item.ingredientCode}
                    </td>
                    <td className="py-3.5 px-4 font-bold text-stone-900">{item.name}</td>
                    <td className="py-3.5 px-4 font-mono text-stone-700">
                      {item.currentStock} {item.unit}
                    </td>
                    <td className="py-3.5 px-4 font-mono font-bold text-brand-600">
                      {item.predictedNeed7Days} {item.unit}
                    </td>
                    <td className="py-3.5 px-4 font-mono font-black text-stone-900">
                      {item.suggestedPurchase > 0 ? (
                        <span className="text-amber-700 bg-amber-50 px-2 py-0.5 rounded-lg">
                          +{item.suggestedPurchase} {item.unit}
                        </span>
                      ) : (
                        <span className="text-emerald-700 font-normal">Đã đủ tồn kho</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      {item.urgency === 'HIGH' ? (
                        <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800">
                          Khẩn cấp (Cần nhập ngay)
                        </span>
                      ) : item.urgency === 'MEDIUM' ? (
                        <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                          Trung bình (Đầu tuần)
                        </span>
                      ) : (
                        <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                          An toàn
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
