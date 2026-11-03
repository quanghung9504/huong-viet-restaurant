import React, { useState, useEffect } from 'react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { SYSTEM_SHORT_NAME } from '../utils/pageTitle';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Plus,
  Clock,
  User,
  Users,
  CheckCircle2,
  AlertCircle,
  X,
  Trash2,
  RefreshCw,
  Sun,
  Moon,
  Filter,
} from 'lucide-react';

export const ShiftSchedulerPage: React.FC = () => {
  useDocumentTitle(
    `Phân ca nhân viên | ${SYSTEM_SHORT_NAME}`,
    'Hệ thống quản lý và phân ca làm việc tuần cho nhân viên nhà hàng.'
  );

  const { user } = useAuth();
  const [currentWeekStart, setCurrentWeekStart] = useState<Date>(() => {
    const now = new Date();
    const day = now.getDay();
    const diff = now.getDate() - day + (day === 0 ? -6 : 1); // Monday as start of week
    const monday = new Date(now.setDate(diff));
    monday.setHours(0, 0, 0, 0);
    return monday;
  });

  const [shifts, setShifts] = useState<any[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Filter
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>('all');
  const [selectedShiftType, setSelectedShiftType] = useState<string>('all');

  // Modal State
  const [showModal, setShowModal] = useState(false);
  const [formData, setFormData] = useState({
    employeeProfileId: '',
    shiftName: 'Ca Sáng',
    date: new Date().toISOString().split('T')[0],
    startTime: '08:00',
    endTime: '16:00',
    notes: '',
  });

  // Calculate Week Days (Monday to Sunday)
  const weekDays = Array.from({ length: 7 }).map((_, i) => {
    const d = new Date(currentWeekStart);
    d.setDate(currentWeekStart.getDate() + i);
    return d;
  });

  const startDateStr = weekDays[0].toISOString().split('T')[0];
  const endDateStr = weekDays[6].toISOString().split('T')[0];

  const loadShiftsAndEmployees = async () => {
    setLoading(true);
    setError(null);
    try {
      const [shiftsData, usersData] = await Promise.all([
        api.getShifts({ startDate: startDateStr, endDate: endDateStr }),
        api.getUsers(),
      ]);
      setShifts(shiftsData || []);
      // Lọc nhân viên nội bộ (loại bỏ CUSTOMER)
      const internalStaff = (usersData || []).filter(
        (u: any) => u.role !== 'CUSTOMER' && u.isActive !== false
      );
      setEmployees(internalStaff);
      if (internalStaff.length > 0 && !formData.employeeProfileId) {
        setFormData((prev) => ({
          ...prev,
          employeeProfileId: internalStaff[0].employeeProfile?.id || internalStaff[0].id,
        }));
      }
    } catch (err: any) {
      setError(err.message || 'Không thể tải lịch ca làm việc');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadShiftsAndEmployees();
  }, [startDateStr, endDateStr]);

  const showNotification = (msg: string) => {
    setSuccessMsg(msg);
    setTimeout(() => setSuccessMsg(null), 3500);
  };

  // Navigate Week
  const handlePrevWeek = () => {
    const prev = new Date(currentWeekStart);
    prev.setDate(currentWeekStart.getDate() - 7);
    setCurrentWeekStart(prev);
  };

  const handleNextWeek = () => {
    const next = new Date(currentWeekStart);
    next.setDate(currentWeekStart.getDate() + 7);
    setCurrentWeekStart(next);
  };

  const handleCurrentWeek = () => {
    const now = new Date();
    const day = now.getDay();
    const diff = now.getDate() - day + (day === 0 ? -6 : 1);
    const monday = new Date(now.setDate(diff));
    monday.setHours(0, 0, 0, 0);
    setCurrentWeekStart(monday);
  };

  // Open Create Modal for specific date
  const handleOpenCreateModal = (targetDate?: string) => {
    const chosenDate = targetDate || new Date().toISOString().split('T')[0];
    setFormData({
      employeeProfileId: employees[0]?.employeeProfile?.id || employees[0]?.id || '',
      shiftName: 'Ca Sáng',
      date: chosenDate,
      startTime: '08:00',
      endTime: '16:00',
      notes: '',
    });
    setShowModal(true);
  };

  // Handle Preset Shift Times
  const handleShiftPresetChange = (preset: string) => {
    if (preset === 'Ca Sáng') {
      setFormData((prev) => ({ ...prev, shiftName: preset, startTime: '08:00', endTime: '16:00' }));
    } else if (preset === 'Ca Tối') {
      setFormData((prev) => ({ ...prev, shiftName: preset, startTime: '16:00', endTime: '23:00' }));
    } else if (preset === 'Ca Gãy') {
      setFormData((prev) => ({ ...prev, shiftName: preset, startTime: '10:00', endTime: '14:00' }));
    } else {
      setFormData((prev) => ({ ...prev, shiftName: preset }));
    }
  };

  // Submit Shift
  const handleSubmitShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.employeeProfileId || !formData.date) {
      alert('Vui lòng chọn nhân viên và ngày làm việc');
      return;
    }

    try {
      await api.createShift(formData);
      showNotification('Đã phân ca làm việc thành công!');
      setShowModal(false);
      loadShiftsAndEmployees();
    } catch (err: any) {
      alert(err.message || 'Lỗi khi phân ca làm việc');
    }
  };

  // Update Status
  const handleUpdateStatus = async (shiftId: string, status: string) => {
    try {
      await api.updateShiftStatus(shiftId, status);
      showNotification(`Đã cập nhật trạng thái ca: ${status}`);
      loadShiftsAndEmployees();
    } catch (err: any) {
      alert(err.message || 'Lỗi khi cập nhật trạng thái');
    }
  };

  // Delete Shift
  const handleDeleteShift = async (shiftId: string) => {
    if (!window.confirm('Bạn có chắc chắn muốn HỦY ca làm việc này?')) return;
    try {
      await api.deleteShift(shiftId);
      showNotification('Đã hủy ca làm việc thành công');
      loadShiftsAndEmployees();
    } catch (err: any) {
      alert(err.message || 'Lỗi khi xóa ca làm việc');
    }
  };

  // Filter Shifts
  const filteredShifts = shifts.filter((s) => {
    if (selectedEmployeeId !== 'all') {
      if (s.employeeProfileId !== selectedEmployeeId && s.employeeCode !== selectedEmployeeId) {
        return false;
      }
    }
    if (selectedShiftType !== 'all' && s.shiftName !== selectedShiftType) {
      return false;
    }
    return true;
  });

  const getDayName = (dayIndex: number) => {
    const names = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ Nhật'];
    return names[dayIndex];
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'SCHEDULED':
        return <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">Đã Xếp Lịch</span>;
      case 'ACTIVE':
        return <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200 animate-pulse">Đang Làm</span>;
      case 'COMPLETED':
        return <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">Hoàn Tất</span>;
      case 'ABSENT':
        return <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">Vắng Mặt</span>;
      default:
        return <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-stone-100 text-stone-600">{status}</span>;
    }
  };

  return (
    <div className="min-h-screen bg-stone-100 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="bg-white p-6 rounded-3xl border border-stone-200 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-xs font-bold text-indigo-600 uppercase tracking-widest block">
                Quản Lý Nhân Sự & Vận Hành
              </span>
              <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-stone-100 text-stone-700 border border-stone-200">
                Lịch Phân Ca Làm Việc
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold font-display text-stone-900 flex items-center gap-2.5">
              <Calendar className="w-7 h-7 text-indigo-600" />
              Lịch Phân Ca Nhân Viên Theo Tuần
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={loadShiftsAndEmployees}
              disabled={loading}
              className="p-2.5 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl text-xs font-bold transition-all"
              title="Làm mới"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={() => handleOpenCreateModal()}
              className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-md shadow-indigo-500/20 transition-all flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              Phân Ca Mới
            </button>
          </div>
        </div>

        {/* Success Alert */}
        {successMsg && (
          <div className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-2xl flex items-center gap-2 text-sm font-semibold shadow-sm animate-fade-in">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Week Navigator & Quick Filters */}
        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-stone-200 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* Week Selector */}
          <div className="flex items-center gap-2">
            <button
              onClick={handlePrevWeek}
              className="p-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 transition-colors"
              title="Tuần trước"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>

            <button
              onClick={handleCurrentWeek}
              className="px-3 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-xs font-bold text-stone-800"
            >
              Tuần Này
            </button>

            <button
              onClick={handleNextWeek}
              className="p-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 transition-colors"
              title="Tuần sau"
            >
              <ChevronRight className="w-5 h-5" />
            </button>

            <div className="ml-2 font-extrabold text-stone-900 text-sm sm:text-base">
              {weekDays[0].toLocaleDateString('vi-VN')} – {weekDays[6].toLocaleDateString('vi-VN')}
            </div>
          </div>

          {/* Quick Filters */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5 text-xs text-stone-500">
              <Filter className="w-4 h-4 text-stone-400" />
              <span>Lọc:</span>
            </div>

            <select
              value={selectedEmployeeId}
              onChange={(e) => setSelectedEmployeeId(e.target.value)}
              className="px-3 py-1.5 rounded-xl bg-stone-50 border border-stone-200 text-xs font-semibold text-stone-700 focus:ring-2 focus:ring-indigo-500"
            >
              <option value="all">Tất Cả Nhân Viên ({employees.length})</option>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.employeeProfile?.id || emp.id}>
                  {emp.fullName} ({emp.role})
                </option>
              ))}
            </select>

            <select
              value={selectedShiftType}
              onChange={(e) => setSelectedShiftType(e.target.value)}
              className="px-3 py-1.5 rounded-xl bg-stone-50 border border-stone-200 text-xs font-semibold text-stone-700 focus:ring-2 focus:ring-indigo-500"
            >
              <option value="all">Tất Cả Ca Làm</option>
              <option value="Ca Sáng">Ca Sáng (08:00 - 16:00)</option>
              <option value="Ca Tối">Ca Tối (16:00 - 23:00)</option>
              <option value="Ca Gãy">Ca Gãy</option>
            </select>
          </div>
        </div>

        {/* 7-Day Grid Calendar */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-7 gap-3.5">
          {weekDays.map((dayDate, dayIdx) => {
            const dateStr = dayDate.toISOString().split('T')[0];
            const isToday = new Date().toISOString().split('T')[0] === dateStr;
            const dayShifts = filteredShifts.filter((s) => s.date === dateStr);

            return (
              <div
                key={dateStr}
                className={`bg-white rounded-2xl border transition-all flex flex-col min-h-[380px] shadow-sm ${
                  isToday
                    ? 'border-indigo-400 ring-2 ring-indigo-500/20'
                    : 'border-stone-200 hover:border-stone-300'
                }`}
              >
                {/* Column Header */}
                <div
                  className={`p-3 rounded-t-2xl border-b text-center ${
                    isToday ? 'bg-indigo-50/80 border-indigo-100' : 'bg-stone-50/70 border-stone-100'
                  }`}
                >
                  <div
                    className={`text-xs font-bold uppercase tracking-wider ${
                      isToday ? 'text-indigo-700' : 'text-stone-600'
                    }`}
                  >
                    {getDayName(dayIdx)}
                  </div>
                  <div
                    className={`text-lg font-black font-display ${
                      isToday ? 'text-indigo-900' : 'text-stone-900'
                    }`}
                  >
                    {dayDate.getDate()}/{dayDate.getMonth() + 1}
                  </div>
                  {isToday && (
                    <span className="inline-block mt-0.5 px-2 py-0.2 rounded-full text-[9px] font-extrabold uppercase bg-indigo-600 text-white">
                      Hôm Nay
                    </span>
                  )}
                </div>

                {/* Shifts List for this day */}
                <div className="p-2.5 flex-1 space-y-2 overflow-y-auto max-h-[460px]">
                  {dayShifts.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center p-4 text-center">
                      <span className="text-[11px] text-stone-400 font-medium">Chưa xếp ca</span>
                      <button
                        onClick={() => handleOpenCreateModal(dateStr)}
                        className="mt-2 text-[11px] font-bold text-indigo-600 hover:text-indigo-800 flex items-center gap-0.5"
                      >
                        <Plus className="w-3 h-3" /> Thêm ca
                      </button>
                    </div>
                  ) : (
                    dayShifts.map((shift) => (
                      <div
                        key={shift.id}
                        className="bg-stone-50 hover:bg-stone-100/90 border border-stone-200/90 rounded-xl p-2.5 text-xs space-y-1.5 transition-all relative group"
                      >
                        {/* Top: Employee & Shift Name */}
                        <div className="flex items-start justify-between gap-1">
                          <div>
                            <div className="font-bold text-stone-900 flex items-center gap-1">
                              <User className="w-3 h-3 text-stone-400 shrink-0" />
                              <span className="truncate max-w-[110px]" title={shift.employeeName}>
                                {shift.employeeName}
                              </span>
                            </div>
                            <div className="text-[10px] text-stone-500 font-medium">
                              {shift.position || 'Nhân viên'}
                            </div>
                          </div>

                          <button
                            onClick={() => handleDeleteShift(shift.id)}
                            className="opacity-0 group-hover:opacity-100 p-1 text-stone-400 hover:text-rose-600 rounded transition-opacity"
                            title="Hủy ca"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {/* Shift Info */}
                        <div className="flex items-center gap-1 text-[11px] font-semibold text-stone-700">
                          {shift.shiftName.includes('Tối') ? (
                            <Moon className="w-3 h-3 text-indigo-600" />
                          ) : (
                            <Sun className="w-3 h-3 text-amber-500" />
                          )}
                          <span>{shift.shiftName}</span>
                          <span className="font-mono text-stone-500 text-[10px]">
                            ({shift.startTime}-{shift.endTime})
                          </span>
                        </div>

                        {/* Status & Quick Change */}
                        <div className="flex items-center justify-between pt-1 border-t border-stone-200/60">
                          {getStatusBadge(shift.status)}

                          <select
                            value={shift.status}
                            onChange={(e) => handleUpdateStatus(shift.id, e.target.value)}
                            className="text-[10px] bg-white border border-stone-200 rounded px-1 py-0.5 font-medium text-stone-600"
                            title="Đổi trạng thái ca"
                          >
                            <option value="SCHEDULED">Xếp lịch</option>
                            <option value="ACTIVE">Đang làm</option>
                            <option value="COMPLETED">Hoàn tất</option>
                            <option value="ABSENT">Vắng</option>
                          </select>
                        </div>

                        {shift.notes && (
                          <div className="text-[10px] text-stone-500 italic bg-white/70 px-1.5 py-0.5 rounded border border-stone-100">
                            {shift.notes}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>

                {/* Quick Add footer button */}
                {dayShifts.length > 0 && (
                  <div className="p-2 border-t border-stone-100 bg-stone-50/50 rounded-b-2xl text-center">
                    <button
                      onClick={() => handleOpenCreateModal(dateStr)}
                      className="text-[11px] font-bold text-indigo-600 hover:text-indigo-800 flex items-center justify-center gap-1 w-full py-1 rounded hover:bg-white"
                    >
                      <Plus className="w-3 h-3" /> Thêm ca
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* MODAL: Phân Ca Mới */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-stone-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full shadow-2xl border border-stone-200 p-6 sm:p-8 animate-scale-in">
            <div className="flex items-center justify-between pb-4 mb-4 border-b border-stone-100">
              <h2 className="text-xl font-bold font-display text-stone-900 flex items-center gap-2">
                <Calendar className="w-5 h-5 text-indigo-600" />
                Phân Ca Làm Việc Mới
              </h2>
              <button
                onClick={() => setShowModal(false)}
                className="p-2 text-stone-400 hover:text-stone-700 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitShift} className="space-y-4 text-xs sm:text-sm">
              <div>
                <label className="block text-xs font-bold text-stone-700 uppercase mb-1">
                  Chọn Nhân Viên *
                </label>
                <select
                  required
                  value={formData.employeeProfileId}
                  onChange={(e) => setFormData({ ...formData, employeeProfileId: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-stone-200 font-semibold focus:ring-2 focus:ring-indigo-500"
                >
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.employeeProfile?.id || emp.id}>
                      {emp.fullName} - {emp.employeeProfile?.position || emp.role}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 uppercase mb-1">
                  Ngày Làm Việc *
                </label>
                <input
                  type="date"
                  required
                  value={formData.date}
                  onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-stone-200 font-bold focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 uppercase mb-1">
                  Mẫu Ca Làm Việc
                </label>
                <div className="grid grid-cols-3 gap-2 mb-2">
                  {['Ca Sáng', 'Ca Tối', 'Ca Gãy'].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => handleShiftPresetChange(preset)}
                      className={`py-1.5 px-2 rounded-xl text-xs font-bold border transition-all ${
                        formData.shiftName === preset
                          ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                          : 'bg-stone-50 border-stone-200 text-stone-700 hover:bg-stone-100'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-stone-700 uppercase mb-1">
                    Bắt Đầu *
                  </label>
                  <input
                    type="time"
                    required
                    value={formData.startTime}
                    onChange={(e) => setFormData({ ...formData, startTime: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-stone-200 font-mono font-bold focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-stone-700 uppercase mb-1">
                    Kết Thúc *
                  </label>
                  <input
                    type="time"
                    required
                    value={formData.endTime}
                    onChange={(e) => setFormData({ ...formData, endTime: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-stone-200 font-mono font-bold focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 uppercase mb-1">
                  Ghi Chú Phân Công
                </label>
                <textarea
                  rows={2}
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  placeholder="VD: Phụ trách sảnh sân vườn, tiếp khách VIP..."
                  className="w-full px-3 py-2 rounded-xl border border-stone-200 focus:ring-2 focus:ring-indigo-500 text-xs"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-stone-100">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2.5 rounded-xl border border-stone-200 font-bold text-stone-600 hover:bg-stone-50"
                >
                  Hủy Bỏ
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold shadow-md shadow-indigo-500/20"
                >
                  Xác Nhận Phân Ca
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
