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
  Home,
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
      showNotification('Vui lòng chọn nhân viên và ngày làm việc');
      return;
    }

    try {
      await api.createShift(formData);
      showNotification('Đã phân ca làm việc thành công!');
      setShowModal(false);
      loadShiftsAndEmployees();
    } catch (err: any) {
      showNotification(err.message || 'Lỗi khi phân ca làm việc');
    }
  };

  // Update Status
  const handleUpdateStatus = async (shiftId: string, status: string) => {
    try {
      await api.updateShiftStatus(shiftId, status);
      showNotification(`Đã cập nhật trạng thái ca: ${status}`);
      loadShiftsAndEmployees();
    } catch (err: any) {
      showNotification(err.message || 'Lỗi khi cập nhật trạng thái');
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
      showNotification(err.message || 'Lỗi khi xóa ca làm việc');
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
        return (
          <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-[#777777]/10 text-[#777777] border border-[#E5E5E5]">
            Đã xếp
          </span>
        );
      case 'ACTIVE':
        return (
          <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-[#D69A24]/10 text-[#D69A24] border border-[#D69A24]/30">
            Đang làm
          </span>
        );
      case 'COMPLETED':
        return (
          <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-[#27834A]/10 text-[#27834A] border border-[#27834A]/30">
            Hoàn tất
          </span>
        );
      case 'ABSENT':
        return (
          <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-[#C73535]/10 text-[#C73535] border border-[#C73535]/30">
            Vắng
          </span>
        );
      default:
        return (
          <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-[#F7F7F7] text-[#777777]">
            {status}
          </span>
        );
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F7F7] text-[#292929] p-4 sm:p-6 space-y-4">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-xs text-[#777777]">
        <Home className="w-3.5 h-3.5" />
        <ChevronRight className="w-3 h-3 text-[#CCCCCC]" />
        <span>Hệ thống quản lý</span>
        <ChevronRight className="w-3 h-3 text-[#CCCCCC]" />
        <span className="text-[#292929] font-medium">Lịch phân ca nhân viên</span>
      </div>

      {/* Header */}
      <div className="bg-[#FFFFFF] border border-[#E5E5E5] rounded p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-none">
        <div>
          <h1 className="text-2xl sm:text-[26px] font-bold text-[#292929] flex items-center gap-2.5">
            <Calendar className="w-6 h-6 text-[#8F2635]" />
            Lịch phân ca tuần
          </h1>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={loadShiftsAndEmployees}
            disabled={loading}
            className="h-10 px-4 bg-[#FFFFFF] border border-[#E5E5E5] rounded text-sm font-medium text-[#292929] hover:bg-[#F7F7F7] flex items-center gap-2 transition-colors"
            title="Làm mới"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Làm mới
          </button>
          <button
            onClick={() => handleOpenCreateModal()}
            className="h-10 px-4 bg-[#8F2635] text-white rounded text-sm font-medium hover:bg-[#781f2c] flex items-center gap-2 transition-colors"
          >
            <Plus className="w-4 h-4" />
            Phân ca mới
          </button>
        </div>
      </div>

      {/* Success Alert */}
      {successMsg && (
        <div className="p-3.5 bg-[#27834A]/10 border border-[#27834A]/30 text-[#27834A] rounded flex items-center gap-2 text-sm">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Week Navigator & Filters */}
      <div className="bg-[#FFFFFF] border border-[#E5E5E5] rounded p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-none">
        <div className="flex items-center gap-2">
          <button
            onClick={handlePrevWeek}
            className="h-10 w-10 flex items-center justify-center bg-[#F7F7F7] border border-[#E5E5E5] rounded text-[#292929] hover:bg-[#E5E5E5]/50 transition-colors"
            title="Tuần trước"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            onClick={handleCurrentWeek}
            className="h-10 px-4 bg-[#F7F7F7] border border-[#E5E5E5] rounded text-sm font-medium text-[#292929] hover:bg-[#E5E5E5]/50 transition-colors"
          >
            Tuần này
          </button>
          <button
            onClick={handleNextWeek}
            className="h-10 w-10 flex items-center justify-center bg-[#F7F7F7] border border-[#E5E5E5] rounded text-[#292929] hover:bg-[#E5E5E5]/50 transition-colors"
            title="Tuần sau"
          >
            <ChevronRight className="w-4 h-4" />
          </button>

          <span className="font-semibold text-sm text-[#292929] ml-2">
            {weekDays[0].toLocaleDateString('vi-VN')} – {weekDays[6].toLocaleDateString('vi-VN')}
          </span>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="flex items-center gap-1.5 text-sm text-[#777777]">
            <Filter className="w-4 h-4" />
            <span>Lọc:</span>
          </div>

          <select
            value={selectedEmployeeId}
            onChange={(e) => setSelectedEmployeeId(e.target.value)}
            className="h-10 px-3 bg-[#F7F7F7] border border-[#E5E5E5] rounded text-sm text-[#292929] focus:outline-none focus:border-[#8F2635]"
          >
            <option value="all">Tất cả nhân viên ({employees.length})</option>
            {employees.map((emp) => (
              <option key={emp.id} value={emp.employeeProfile?.id || emp.id}>
                {emp.fullName} ({emp.role})
              </option>
            ))}
          </select>

          <select
            value={selectedShiftType}
            onChange={(e) => setSelectedShiftType(e.target.value)}
            className="h-8 px-2 bg-[#F7F7F7] border border-[#E5E5E5] rounded text-xs text-[#292929] focus:outline-none focus:border-[#8F2635]"
          >
            <option value="all">Tất cả ca</option>
            <option value="Ca Sáng">Ca Sáng (08:00 - 16:00)</option>
            <option value="Ca Tối">Ca Tối (16:00 - 23:00)</option>
            <option value="Ca Gãy">Ca Gãy</option>
          </select>
        </div>
      </div>

      {/* 7-Day Grid Calendar */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-7 gap-3">
        {weekDays.map((dayDate, dayIdx) => {
          const dateStr = dayDate.toISOString().split('T')[0];
          const isToday = new Date().toISOString().split('T')[0] === dateStr;
          const dayShifts = filteredShifts.filter((s) => s.date === dateStr);

          return (
            <div
              key={dateStr}
              className={`bg-[#FFFFFF] border rounded flex flex-col min-h-[380px] shadow-none ${
                isToday ? 'border-[#8F2635]' : 'border-[#E5E5E5]'
              }`}
            >
              {/* Day Header */}
              <div
                className={`p-2.5 border-b text-center ${
                  isToday ? 'bg-[#8F2635]/5 border-[#8F2635]/20' : 'bg-[#F7F7F7] border-[#E5E5E5]'
                }`}
              >
                <div
                  className={`text-[11px] font-semibold uppercase ${
                    isToday ? 'text-[#8F2635]' : 'text-[#777777]'
                  }`}
                >
                  {getDayName(dayIdx)}
                </div>
                <div
                  className={`text-base font-semibold ${
                    isToday ? 'text-[#8F2635]' : 'text-[#292929]'
                  }`}
                >
                  {dayDate.getDate()}/{dayDate.getMonth() + 1}
                </div>
                {isToday && (
                  <span className="inline-block mt-0.5 px-1.5 py-0.2 rounded text-[9px] font-medium bg-[#8F2635] text-white">
                    Hôm nay
                  </span>
                )}
              </div>

              {/* Day Shifts List */}
              <div className="p-2 flex-1 space-y-2 overflow-y-auto max-h-[460px]">
                {dayShifts.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center p-3 text-center">
                    <span className="text-[11px] text-[#777777]">Chưa xếp ca</span>
                    <button
                      onClick={() => handleOpenCreateModal(dateStr)}
                      className="mt-1.5 text-[11px] font-medium text-[#8F2635] hover:underline flex items-center gap-0.5"
                    >
                      <Plus className="w-3 h-3" /> Thêm ca
                    </button>
                  </div>
                ) : (
                  dayShifts.map((shift) => (
                    <div
                      key={shift.id}
                      className="bg-[#F7F7F7] border border-[#E5E5E5] rounded p-2 text-xs space-y-1 relative group"
                    >
                      {/* Employee Info */}
                      <div className="flex items-start justify-between gap-1">
                        <div>
                          <div className="font-medium text-[#292929] flex items-center gap-1">
                            <User className="w-3 h-3 text-[#777777] shrink-0" />
                            <span className="truncate max-w-[100px]" title={shift.employeeName}>
                              {shift.employeeName}
                            </span>
                          </div>
                          <div className="text-[10px] text-[#777777]">
                            {shift.position || 'Nhân viên'}
                          </div>
                        </div>

                        <button
                          onClick={() => handleDeleteShift(shift.id)}
                          className="opacity-0 group-hover:opacity-100 p-0.5 text-[#777777] hover:text-[#C73535] rounded transition-opacity"
                          title="Hủy ca"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>

                      {/* Shift Time */}
                      <div className="flex items-center gap-1 text-[11px] text-[#292929]">
                        {shift.shiftName.includes('Tối') ? (
                          <Moon className="w-3 h-3 text-[#8F2635]" />
                        ) : (
                          <Sun className="w-3 h-3 text-[#D69A24]" />
                        )}
                        <span>{shift.shiftName}</span>
                        <span className="font-mono text-[#777777] text-[10px]">
                          ({shift.startTime}-{shift.endTime})
                        </span>
                      </div>

                      {/* Status */}
                      <div className="flex items-center justify-between pt-1 border-t border-[#E5E5E5]">
                        {getStatusBadge(shift.status)}

                        <select
                          value={shift.status}
                          onChange={(e) => handleUpdateStatus(shift.id, e.target.value)}
                          className="text-[10px] bg-[#FFFFFF] border border-[#E5E5E5] rounded px-1 py-0.5 text-[#292929]"
                        >
                          <option value="SCHEDULED">Xếp lịch</option>
                          <option value="ACTIVE">Đang làm</option>
                          <option value="COMPLETED">Hoàn tất</option>
                          <option value="ABSENT">Vắng</option>
                        </select>
                      </div>

                      {shift.notes && (
                        <div className="text-[10px] text-[#777777] italic bg-[#FFFFFF] px-1 py-0.5 rounded border border-[#E5E5E5]">
                          {shift.notes}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>

              {dayShifts.length > 0 && (
                <div className="p-1.5 border-t border-[#E5E5E5] bg-[#F7F7F7] text-center">
                  <button
                    onClick={() => handleOpenCreateModal(dateStr)}
                    className="text-[11px] font-medium text-[#8F2635] hover:underline flex items-center justify-center gap-1 w-full"
                  >
                    <Plus className="w-3 h-3" /> Thêm ca
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* MODAL: Phân Ca Mới */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-[#292929]/50 flex items-center justify-center p-4">
          <div className="bg-[#FFFFFF] rounded border border-[#E5E5E5] max-w-md w-full p-5 space-y-4 shadow-lg">
            <div className="flex items-center justify-between pb-3 border-b border-[#E5E5E5]">
              <h2 className="text-sm font-semibold text-[#292929] flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[#8F2635]" />
                Phân Ca Làm Việc Mới
              </h2>
              <button
                onClick={() => setShowModal(false)}
                className="p-1 text-[#777777] hover:text-[#292929] rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitShift} className="space-y-3 text-xs">
              <div>
                <label className="block text-[11px] font-medium text-[#777777] uppercase mb-1">
                  Chọn nhân viên *
                </label>
                <select
                  required
                  value={formData.employeeProfileId}
                  onChange={(e) => setFormData({ ...formData, employeeProfileId: e.target.value })}
                  className="w-full h-8 px-2.5 bg-[#F7F7F7] border border-[#E5E5E5] rounded text-xs focus:outline-none focus:border-[#8F2635]"
                >
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.employeeProfile?.id || emp.id}>
                      {emp.fullName} — {emp.employeeProfile?.position || emp.role}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#777777] uppercase mb-1">
                  Ngày làm việc *
                </label>
                <input
                  type="date"
                  required
                  value={formData.date}
                  onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                  className="w-full h-8 px-2.5 bg-[#F7F7F7] border border-[#E5E5E5] rounded text-xs font-medium focus:outline-none focus:border-[#8F2635]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#777777] uppercase mb-1">
                  Mẫu ca làm việc
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {['Ca Sáng', 'Ca Tối', 'Ca Gãy'].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => handleShiftPresetChange(preset)}
                      className={`h-7 px-2 rounded text-xs font-medium border transition-colors ${
                        formData.shiftName === preset
                          ? 'bg-[#8F2635] text-white border-[#8F2635]'
                          : 'bg-[#F7F7F7] border-[#E5E5E5] text-[#292929] hover:bg-[#E5E5E5]/50'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-[#777777] uppercase mb-1">
                    Bắt đầu *
                  </label>
                  <input
                    type="time"
                    required
                    value={formData.startTime}
                    onChange={(e) => setFormData({ ...formData, startTime: e.target.value })}
                    className="w-full h-8 px-2.5 bg-[#F7F7F7] border border-[#E5E5E5] rounded font-mono text-xs focus:outline-none focus:border-[#8F2635]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#777777] uppercase mb-1">
                    Kết thúc *
                  </label>
                  <input
                    type="time"
                    required
                    value={formData.endTime}
                    onChange={(e) => setFormData({ ...formData, endTime: e.target.value })}
                    className="w-full h-8 px-2.5 bg-[#F7F7F7] border border-[#E5E5E5] rounded font-mono text-xs focus:outline-none focus:border-[#8F2635]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#777777] uppercase mb-1">
                  Ghi chú phân công
                </label>
                <textarea
                  rows={2}
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  placeholder="VD: Phụ trách sảnh tầng 1, bàn VIP..."
                  className="w-full p-2 bg-[#F7F7F7] border border-[#E5E5E5] rounded text-xs focus:outline-none focus:border-[#8F2635]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E5E5E5]">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="h-8 px-3 bg-[#FFFFFF] border border-[#E5E5E5] rounded text-xs text-[#292929] hover:bg-[#F7F7F7]"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  className="h-8 px-4 bg-[#8F2635] text-white rounded text-xs font-medium hover:bg-[#781f2c]"
                >
                  Xác nhận phân ca
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
