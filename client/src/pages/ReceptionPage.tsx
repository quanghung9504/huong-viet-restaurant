import React, { useState, useEffect } from 'react';
import {
  UserCheck,
  CheckCircle2,
  Clock,
  Users,
  Search,
  Filter,
  RefreshCw,
  Sparkles,
  AlertCircle,
} from 'lucide-react';
import { api } from '../services/api';
import { getSocket } from '../services/socket';
import { Table, Reservation } from '../types';

export const ReceptionPage: React.FC = () => {
  const [tables, setTables] = useState<Table[]>([]);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [selectedArea, setSelectedArea] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3000);
  };

  const loadData = async () => {
    try {
      setLoading(true);
      const [tablesData, resData] = await Promise.all([
        api.getTables(),
        api.getReservations(),
      ]);
      setTables(tablesData);
      setReservations(resData);
    } catch (err: any) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();

    const socket = getSocket();
    socket.emit('join:room', 'room_reception');

    socket.on('reservation:created', (newRes: any) => {
      showToast(`Có lượt đặt bàn mới: ${newRes.guestName} (${newRes.guestCount} khách)`);
      loadData();
    });

    socket.on('table:status_changed', (updatedTable: any) => {
      setTables((prev) =>
        prev.map((t) => (t.id === updatedTable.id ? { ...t, ...updatedTable } : t))
      );
    });

    return () => {
      socket.off('reservation:created');
      socket.off('table:status_changed');
    };
  }, []);

  const handleTableStatus = async (tableId: string, newStatus: string) => {
    try {
      await api.updateTableStatus(tableId, newStatus);
      showToast('Đã cập nhật trạng thái bàn!');
      loadData();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleCheckIn = async (resId: string) => {
    try {
      await api.checkInReservation(resId);
      showToast('Check-in khách vào bàn thành công! Phiên phục vụ đã mở.');
      loadData();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const areas = Array.from(new Set(tables.map((t) => t.area?.name).filter(Boolean)));

  const filteredTables = tables.filter((t) => {
    if (selectedArea !== 'all' && t.area?.name !== selectedArea) return false;
    return true;
  });

  const getTableColor = (status: string) => {
    switch (status) {
      case 'AVAILABLE':
        return 'bg-emerald-50 border-emerald-400 text-emerald-900 hover:bg-emerald-100';
      case 'OCCUPIED':
        return 'bg-amber-50 border-amber-500 text-amber-900 hover:bg-amber-100';
      case 'RESERVED':
        return 'bg-blue-50 border-blue-400 text-blue-900 hover:bg-blue-100';
      case 'CLEANING':
        return 'bg-purple-50 border-purple-400 text-purple-900 hover:bg-purple-100';
      default:
        return 'bg-stone-50 border-stone-300 text-stone-700';
    }
  };

  const getStatusText = (status: string) => {
    switch (status) {
      case 'AVAILABLE': return 'Trống Sẵn Sàng';
      case 'OCCUPIED': return 'Đang Dùng Bữa';
      case 'RESERVED': return 'Đã Đặt Trước';
      case 'CLEANING': return 'Đang Dọn Dẹp';
      default: return status;
    }
  };

  return (
    <div className="min-h-screen bg-stone-100 py-8 px-4 sm:px-6 lg:px-8">
      {toastMsg && (
        <div className="fixed top-24 right-6 z-50 bg-stone-900 text-white text-xs font-bold px-4 py-3 rounded-2xl shadow-xl border border-stone-700 animate-in fade-in">
          {toastMsg}
        </div>
      )}

      <div className="max-w-7xl mx-auto space-y-8">
        {/* Top Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-3xl border border-stone-200 shadow-sm">
          <div>
            <span className="text-xs font-bold text-brand-600 uppercase tracking-widest block mb-1">
              Giao Diện Lễ Tân & Tiếp Đón
            </span>
            <h1 className="text-2xl sm:text-3xl font-bold font-display text-stone-900">
              Sơ Đồ Bàn Trực Quan & Tiếp Nhận Đặt Bàn
            </h1>
          </div>
          <button
            onClick={loadData}
            className="px-4 py-2 bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-bold rounded-xl flex items-center gap-1.5 transition-all self-start sm:self-center"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Làm mới dữ liệu
          </button>
        </div>

        {/* SECTION 1: INTERACTIVE TABLE MAP */}
        <div className="bg-white p-6 sm:p-8 rounded-3xl border border-stone-200 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
            <h2 className="text-lg font-bold text-stone-900 flex items-center gap-2">
              <Users className="w-5 h-5 text-brand-600" />
              Sơ Đồ Bàn Ăn Thời Gian Thực
            </h2>

            {/* Area filter */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              <button
                onClick={() => setSelectedArea('all')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  selectedArea === 'all'
                    ? 'bg-stone-900 text-white'
                    : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                }`}
              >
                Tất cả khu vực
              </button>
              {areas.map((a) => (
                <button
                  key={a}
                  onClick={() => setSelectedArea(a as string)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                    selectedArea === a
                      ? 'bg-brand-600 text-white'
                      : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                  }`}
                >
                  {a}
                </button>
              ))}
            </div>
          </div>

          {/* Table Status Legend */}
          <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-stone-600 mb-6 p-3 bg-stone-50 rounded-2xl border border-stone-200">
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-emerald-500 inline-block" /> Trống Sẵn Sàng ({tables.filter((t) => t.status === 'AVAILABLE').length})
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-amber-500 inline-block" /> Đang Dùng Bữa ({tables.filter((t) => t.status === 'OCCUPIED').length})
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-blue-500 inline-block" /> Đã Đặt Trước ({tables.filter((t) => t.status === 'RESERVED').length})
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-purple-500 inline-block" /> Đang Dọn Dẹp ({tables.filter((t) => t.status === 'CLEANING').length})
            </span>
          </div>

          {/* Grid of Tables */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {filteredTables.map((tbl) => (
              <div
                key={tbl.id}
                className={`p-4 rounded-2xl border-2 transition-all flex flex-col justify-between ${getTableColor(
                  tbl.status
                )}`}
              >
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-extrabold font-mono text-lg">{tbl.code}</span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/80 border border-stone-200">
                      {tbl.capacity} ghế
                    </span>
                  </div>
                  <span className="text-[11px] text-stone-500 block mb-2 font-medium">
                    {tbl.area?.name || 'Sảnh'}
                  </span>
                  <div className="text-xs font-bold mb-3">{getStatusText(tbl.status)}</div>
                </div>

                {/* Quick actions for table status */}
                <div className="pt-2 border-t border-stone-200/60 flex items-center gap-1">
                  {tbl.status === 'CLEANING' && (
                    <button
                      onClick={() => handleTableStatus(tbl.id, 'AVAILABLE')}
                      className="w-full py-1 text-[11px] font-bold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
                    >
                      Xong dọn bàn
                    </button>
                  )}
                  {tbl.status === 'AVAILABLE' && (
                    <button
                      onClick={() => handleTableStatus(tbl.id, 'OCCUPIED')}
                      className="w-full py-1 text-[11px] font-bold rounded-lg bg-amber-600 text-white hover:bg-amber-700"
                    >
                      Mở bàn cho khách
                    </button>
                  )}
                  {tbl.status === 'OCCUPIED' && (
                    <button
                      onClick={() => handleTableStatus(tbl.id, 'CLEANING')}
                      className="w-full py-1 text-[11px] font-bold rounded-lg bg-purple-600 text-white hover:bg-purple-700"
                    >
                      Chuyển dọn bàn
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* SECTION 2: RESERVATIONS LIST & CHECK-IN */}
        <div className="bg-white p-6 sm:p-8 rounded-3xl border border-stone-200 shadow-sm">
          <h2 className="text-lg font-bold text-stone-900 mb-6 flex items-center gap-2">
            <Clock className="w-5 h-5 text-brand-600" />
            Danh Sách Đặt Bàn Cần Tiếp Nhận & Check-in
          </h2>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-stone-50 text-stone-500 uppercase tracking-wider font-semibold border-b border-stone-200">
                <tr>
                  <th className="py-3 px-4">Mã Đặt Bàn</th>
                  <th className="py-3 px-4">Khách Hàng</th>
                  <th className="py-3 px-4">Số ĐT</th>
                  <th className="py-3 px-4">Khách</th>
                  <th className="py-3 px-4">Thời Gian Hẹn</th>
                  <th className="py-3 px-4">Bàn Gán</th>
                  <th className="py-3 px-4">Trạng Thái</th>
                  <th className="py-3 px-4 text-right">Thao Tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {reservations.map((res) => (
                  <tr key={res.id} className="hover:bg-stone-50 transition-colors">
                    <td className="py-3 px-4 font-mono font-bold text-brand-600">
                      {res.reservationCode}
                    </td>
                    <td className="py-3 px-4 font-semibold text-stone-900">
                      {res.guestName}
                      {res.specialRequests && (
                        <span className="block text-[10px] text-stone-400 italic">
                          "{res.specialRequests}"
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono text-stone-600">{res.guestPhone}</td>
                    <td className="py-3 px-4 font-bold text-stone-700">{res.guestCount} người</td>
                    <td className="py-3 px-4 text-stone-700">
                      {new Date(res.reservationTime).toLocaleTimeString('vi-VN', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}{' '}
                      • {new Date(res.reservationTime).toLocaleDateString('vi-VN')}
                    </td>
                    <td className="py-3 px-4 font-mono font-bold text-stone-900">
                      {res.table?.code || 'Chưa gán'}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2.5 py-0.5 rounded-full font-bold text-[10px] ${
                          res.status === 'CONFIRMED'
                            ? 'bg-blue-100 text-blue-800'
                            : res.status === 'CHECKED_IN'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-stone-100 text-stone-700'
                        }`}
                      >
                        {res.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      {res.status === 'CONFIRMED' && (
                        <button
                          onClick={() => handleCheckIn(res.id)}
                          className="px-3 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-bold shadow-sm transition-all"
                        >
                          Check-in Khách
                        </button>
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
