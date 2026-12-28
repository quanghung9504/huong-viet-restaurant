import React, { useState, useEffect } from 'react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import {
  ShieldCheck,
  Users,
  Building2,
  FileText,
  Activity,
  UserPlus,
  RefreshCw,
  Search,
  CheckCircle,
  XCircle,
  AlertTriangle,
  Lock,
  Home,
  ChevronRight,
  X,
} from 'lucide-react';
import { setPageMeta, SYSTEM_SHORT_NAME } from '../utils/pageTitle';

export const SuperAdminDashboardPage: React.FC = () => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<'users' | 'branches' | 'audit' | 'security'>('users');
  const [users, setUsers] = useState<any[]>([]);
  const [branches, setBranches] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Filter & Search
  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'LOCKED'>('ALL');
  const [selectedUserDetail, setSelectedUserDetail] = useState<any | null>(null);

  // Create User Modal State
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [formData, setFormData] = useState({
    email: '',
    fullName: '',
    phone: '',
    password: '',
    role: 'MANAGER',
    branchId: '',
  });

  const loadAllData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [usersData, branchesData, auditData] = await Promise.all([
        api.getUsers(),
        api.getBranches(),
        api.getAuditLogs(50),
      ]);
      setUsers(usersData || []);
      setBranches(branchesData || []);
      setAuditLogs(auditData || []);
    } catch (err: any) {
      setError(err.message || 'Không thể nạp dữ liệu quản trị hệ thống');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAllData();
  }, []);

  useEffect(() => {
    if (activeTab === 'users') {
      setPageMeta(`Quản lý nhân viên | ${SYSTEM_SHORT_NAME}`, 'Quản lý danh sách nhân viên và tài khoản hệ thống.');
    } else if (activeTab === 'branches') {
      setPageMeta(`Quản lý nhà hàng | ${SYSTEM_SHORT_NAME}`, 'Quản lý thông tin chi nhánh và hạ tầng nhà hàng.');
    } else if (activeTab === 'audit') {
      setPageMeta(`Nhật ký hoạt động | ${SYSTEM_SHORT_NAME}`, 'Theo dõi lịch sử thao tác hệ thống.');
    } else if (activeTab === 'security') {
      setPageMeta(`Phân quyền hệ thống | ${SYSTEM_SHORT_NAME}`, 'Kiểm tra chính sách phân quyền theo chi nhánh.');
    }
  }, [activeTab]);

  const handleToggleStatus = async (user: any) => {
    const nextStatus = !user.isActive;
    const confirmText = nextStatus
      ? `Bạn có chắc muốn kích hoạt lại tài khoản ${user.email}?`
      : `Bạn có chắc chắn muốn VÔ HIỆU HÓA tài khoản ${user.email}? Người dùng này sẽ lập tức mất quyền truy cập.`;

    if (!window.confirm(confirmText)) return;

    try {
      await api.updateUserStatus(user.id, nextStatus);
      setSuccessMsg(`Đã cập nhật trạng thái tài khoản ${user.email}`);
      setTimeout(() => setSuccessMsg(null), 3000);
      loadAllData();
    } catch (err: any) {
      setError(err.message || 'Lỗi khi cập nhật trạng thái');
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload: any = {
        email: formData.email,
        fullName: formData.fullName,
        phone: formData.phone,
        password: formData.password,
        role: formData.role,
      };
      if (formData.branchId && formData.branchId.trim() !== '') {
        payload.branchId = formData.branchId;
      }
      await api.createUser(payload);
      setSuccessMsg(`Đã tạo thành công tài khoản ${formData.email} với vai trò ${formData.role}`);
      setShowCreateModal(false);
      setFormData({
        email: '',
        fullName: '',
        phone: '',
        password: '',
        role: 'MANAGER',
        branchId: '',
      });
      setTimeout(() => setSuccessMsg(null), 3000);
      loadAllData();
    } catch (err: any) {
      setError(err.message || 'Lỗi khi tạo tài khoản');
    }
  };

  const filteredUsers = users.filter((u) => {
    const matchSearch =
      u.fullName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      u.email?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      u.phone?.includes(searchTerm);
    const matchRole = roleFilter ? u.role === roleFilter : true;
    return matchSearch && matchRole;
  });

  const visibleUsers = users.filter((u) => {
    const matchRole = !roleFilter || u.role === roleFilter;
    const isActiveUser = u.isActive !== false;
    const matchStatus =
      statusFilter === 'ALL' ||
      (statusFilter === 'ACTIVE' && isActiveUser) ||
      (statusFilter === 'LOCKED' && !isActiveUser);
    const q = searchTerm.trim().toLowerCase();
    const matchSearch =
      !q ||
      (u.fullName || '').toLowerCase().includes(q) ||
      (u.email || '').toLowerCase().includes(q) ||
      (u.phone || '').toLowerCase().includes(q);
    return matchRole && matchStatus && matchSearch;
  });

  const getRoleBadge = (role: string) => {
    return (
      <span className="px-2 py-0.5 rounded text-[11px] font-semibold font-mono bg-[#F7F7F7] text-[#292929] border border-[#E5E5E5]">
        {role}
      </span>
    );
  };

  return (
    <div className="min-h-screen bg-[#F7F7F7] text-[#292929] space-y-4">
      {/* Header */}
      <div className="bg-[#FFFFFF] border border-[#E5E5E5] rounded-lg p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-[#263B35]/10 flex items-center justify-center text-[#263B35] shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-[22px] sm:text-2xl font-semibold text-[#292929]">
              Quản trị hệ thống & Nhân sự
            </h1>
            <p className="text-xs text-[#777777] mt-0.5">
              Quản lý tài khoản định danh, phân quyền 8 vai trò, danh sách chi nhánh và nhật ký hệ thống.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={loadAllData}
            disabled={loading}
            className="btn-rms-secondary h-10 px-4 rounded-md text-sm font-medium flex items-center gap-2"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Làm mới
          </button>
          <button
            onClick={() => setShowCreateModal(true)}
            className="btn-rms-primary h-10 px-4 rounded-md text-sm font-medium flex items-center gap-2"
          >
            <UserPlus className="w-4 h-4" />
            Tạo tài khoản mới
          </button>
        </div>
      </div>

      {/* Notifications */}
      {successMsg && (
        <div className="p-3 bg-[#1E6F43]/10 border border-[#1E6F43]/30 rounded text-[#1E6F43] text-xs flex items-center gap-2">
          <CheckCircle className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}
      {error && (
        <div className="p-3 bg-[#B91C1C]/10 border border-[#B91C1C]/30 rounded text-[#B91C1C] text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* System Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-[#263B35]/20 border-t-2 border-t-[#263B35] bg-[#263B35]/[0.04] p-5 shadow-sm flex items-center justify-between gap-3">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wide text-[#6B7280] block">Tổng Chi Nhánh</span>
            <div className="text-[28px] font-bold font-mono text-[#263B35] mt-1 leading-tight">{branches.length}</div>
            <div className="text-xs text-emerald-700 font-medium mt-1">Hoạt động bình thường</div>
          </div>
          <div className="w-12 h-12 rounded-xl bg-[#263B35]/10 text-[#263B35] border border-[#263B35]/20 flex items-center justify-center shrink-0">
            <Building2 className="w-6 h-6" />
          </div>
        </div>

        <div className="rounded-xl border border-blue-200 border-t-2 border-t-blue-600 bg-blue-50/55 p-5 shadow-sm flex items-center justify-between gap-3">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wide text-[#6B7280] block">Tài Khoản Định Danh</span>
            <div className="text-[28px] font-bold font-mono text-blue-900 mt-1 leading-tight">{users.length}</div>
            <div className="text-xs text-[#6B7280] mt-1">
              {users.filter((u) => u.isActive !== false).length} Hoạt động • {users.filter((u) => u.isActive === false).length} Bị khóa
            </div>
          </div>
          <div className="w-12 h-12 rounded-xl bg-blue-100 text-blue-700 border border-blue-200 flex items-center justify-center shrink-0">
            <Users className="w-6 h-6" />
          </div>
        </div>

        <div className="rounded-xl border border-purple-200 border-t-2 border-t-purple-600 bg-purple-50/55 p-5 shadow-sm flex items-center justify-between gap-3">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wide text-[#6B7280] block">Nhật Ký Hoạt Động</span>
            <div className="text-[28px] font-bold font-mono text-purple-900 mt-1 leading-tight">{auditLogs.length}</div>
            <div className="text-xs text-[#6B7280] mt-1">Thao tác đã ghi nhận</div>
          </div>
          <div className="w-12 h-12 rounded-xl bg-purple-100 text-purple-700 border border-purple-200 flex items-center justify-center shrink-0">
            <Activity className="w-6 h-6" />
          </div>
        </div>

        <div className="rounded-xl border border-emerald-200 border-t-2 border-t-emerald-600 bg-emerald-50/55 p-5 shadow-sm flex items-center justify-between gap-3">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wide text-[#6B7280] block">Chính Sách Bảo Mật</span>
            <div className="text-base font-bold text-emerald-800 mt-1.5">Phân quyền chi nhánh</div>
            <div className="text-xs text-[#6B7280] mt-1">Cô lập dữ liệu từng cơ sở</div>
          </div>
          <div className="w-12 h-12 rounded-xl bg-emerald-100 text-emerald-700 border border-emerald-200 flex items-center justify-center shrink-0">
            <Lock className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="hv-tab-bar w-full sm:w-auto">
        <button
          onClick={() => setActiveTab('users')}
          className={`hv-tab-btn ${activeTab === 'users' ? 'hv-tab-active-brand' : ''}`}
        >
          <Users className="w-4 h-4" />
          Tài Khoản & Phân Quyền ({users.length})
        </button>
        <button
          onClick={() => setActiveTab('branches')}
          className={`hv-tab-btn ${activeTab === 'branches' ? 'hv-tab-active-brand' : ''}`}
        >
          <Building2 className="w-4 h-4" />
          Chi Nhánh Hệ Thống ({branches.length})
        </button>
        <button
          onClick={() => setActiveTab('audit')}
          className={`hv-tab-btn ${activeTab === 'audit' ? 'hv-tab-active-brand' : ''}`}
        >
          <Activity className="w-4 h-4" />
          Nhật Ký Giám Sát
        </button>
        <button
          onClick={() => setActiveTab('security')}
          className={`hv-tab-btn ${activeTab === 'security' ? 'hv-tab-active-brand' : ''}`}
        >
          <Lock className="w-4 h-4" />
          Phân Quyền Hệ Thống
        </button>
      </div>

      {/* Tab 1: Users Table */}
      {activeTab === 'users' && (
        <div className="bg-[#FFFFFF] border border-[#E5E5E5] rounded overflow-hidden shadow-none">
          {/* Controls */}
          <div className="p-4 border-b border-[#E5E5E5] flex flex-col sm:flex-row gap-3 justify-between items-center">
            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 text-[#777777] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Tìm theo họ tên, email, SĐT..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full h-10 bg-[#F7F7F7] border border-[#E5E5E5] rounded pl-9 pr-3 text-sm text-[#292929] focus:outline-none focus:border-[#8F2635]"
              />
            </div>
            <div className="flex items-center gap-2 w-full sm:w-auto flex-wrap">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}
                className="h-10 px-3 bg-[#F7F7F7] border border-[#E5E5E5] rounded-md text-sm text-[#292929] focus:outline-none focus:border-[#8F2635]"
              >
                <option value="ALL">Tất cả trạng thái</option>
                <option value="ACTIVE">Đang hoạt động</option>
                <option value="LOCKED">Bị khóa</option>
              </select>
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                className="h-10 px-3 bg-[#F7F7F7] border border-[#E5E5E5] rounded-md text-sm text-[#292929] focus:outline-none focus:border-[#8F2635]"
              >
                <option value="">Tất cả vai trò</option>
                <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                <option value="MANAGER">MANAGER</option>
                <option value="RECEPTIONIST">RECEPTIONIST</option>
                <option value="WAITER">WAITER</option>
                <option value="CHEF">CHEF</option>
                <option value="CASHIER">CASHIER</option>
                <option value="INVENTORY_MANAGER">INVENTORY_MANAGER</option>
                <option value="CUSTOMER">CUSTOMER</option>
              </select>
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm border-collapse hv-table">
              <thead className="hv-table-head">
                <tr>
                  <th className="px-4 py-3">Họ và Tên / Email</th>
                  <th className="px-4 py-3">Vai trò</th>
                  <th className="px-4 py-3">Chi nhánh</th>
                  <th className="px-4 py-3">Số điện thoại</th>
                  <th className="px-4 py-3">Trạng thái</th>
                  <th className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E5E5]">
                {visibleUsers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="text-center py-8 text-[#777777]">
                      Không tìm thấy tài khoản nào phù hợp
                    </td>
                  </tr>
                ) : (
                  visibleUsers.map((u) => {
                    const branchName =
                      branches.find((b) => b.id === u.branchId)?.name ||
                      (u.branchId ? u.branchId : 'Toàn hệ thống');
                    return (
                      <tr key={u.id} className="hover:bg-[#F7F7F7] transition-colors">
                        <td className="px-4 py-3">
                          <div className="font-semibold text-[#292929] text-sm">{u.fullName || 'Chưa cập nhật'}</div>
                          <div className="text-xs text-[#777777] font-mono">{u.email}</div>
                        </td>
                        <td className="px-4 py-3">{getRoleBadge(u.role)}</td>
                        <td className="px-4 py-3 text-xs text-[#292929]">
                          {u.role === 'SUPER_ADMIN' ? (
                            <span className="text-[#8F2635] font-medium">Toàn hệ thống (Global)</span>
                          ) : (
                            <span>{branchName}</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs text-[#777777] font-mono">{u.phone || '—'}</td>
                        <td className="px-4 py-3">
                          {u.isActive !== false ? (
                            <span className="inline-flex items-center gap-1 text-xs text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 font-medium">
                              <CheckCircle className="w-3 h-3" /> Hoạt động
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs text-red-700 bg-red-50 px-2 py-0.5 rounded border border-red-200 font-medium">
                              <XCircle className="w-3 h-3" /> Bị khóa
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setSelectedUserDetail(u)}
                              className="btn-rms-secondary text-xs font-medium px-2.5 py-1 rounded cursor-pointer"
                            >
                              Chi tiết
                            </button>
                            {u.role === 'SUPER_ADMIN' ? (
                              <span className="text-xs text-[#777777] italic px-1">Bảo vệ</span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleToggleStatus(u)}
                                className={`text-xs font-medium px-2.5 py-1 rounded border transition-colors cursor-pointer ${
                                  u.isActive !== false
                                    ? 'border-red-200 text-red-700 hover:bg-red-50'
                                    : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                                }`}
                              >
                                {u.isActive !== false ? 'Khóa TK' : 'Mở khóa'}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 2: Branches Management */}
      {activeTab === 'branches' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {branches.map((b) => (
            <div key={b.id} className="bg-[#FFFFFF] border border-[#E5E5E5] rounded p-4 space-y-3 shadow-none">
              <div className="flex items-start justify-between">
                <div>
                  <span className="px-1.5 py-0.5 bg-[#F7F7F7] border border-[#E5E5E5] text-[10px] font-mono font-medium rounded text-[#777777]">
                    Mã: {b.code}
                  </span>
                  <h3 className="text-base font-semibold text-[#292929] mt-1">{b.name}</h3>
                </div>
                <span className="px-2 py-0.5 bg-[#1E6F43]/10 text-[#1E6F43] border border-[#1E6F43]/30 text-[10px] font-medium rounded flex items-center gap-1">
                  <CheckCircle className="w-3 h-3" /> Đang vận hành
                </span>
              </div>

              <div className="text-xs text-[#777777] space-y-1 border-t border-[#E5E5E5] pt-2.5">
                <div><span className="text-[#292929] font-medium">Địa chỉ:</span> {b.address}</div>
                <div><span className="text-[#292929] font-medium">Hotline:</span> {b.phone}</div>
                <div><span className="text-[#292929] font-medium">Giờ phục vụ:</span> {b.openTime} - {b.closeTime}</div>
                <div>
                  <span className="text-[#292929] font-medium">Nhân sự trực thuộc:</span>{' '}
                  <span className="text-[#8F2635] font-semibold">
                    {users.filter((u) => u.branchId === b.id).length} nhân viên
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Tab 3: Audit Logs */}
      {activeTab === 'audit' && (
        <div className="bg-[#FFFFFF] border border-[#E5E5E5] rounded overflow-hidden shadow-none">
          <div className="p-3 border-b border-[#E5E5E5] flex items-center justify-between">
            <div>
              <h3 className="font-semibold text-[#292929] text-xs">Nhật Ký Thao Tác Hệ Thống (Audit Trail)</h3>
              <p className="text-[11px] text-[#777777]">Theo dõi các thao tác nhạy cảm: cập nhật giá, hoàn tiền, đổi trạng thái tài khoản</p>
            </div>
            <button
              onClick={loadAllData}
              className="text-xs text-[#8F2635] hover:underline flex items-center gap-1 px-2.5 py-1 bg-[#F7F7F7] border border-[#E5E5E5] rounded"
            >
              <RefreshCw className="w-3 h-3" /> Làm mới
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse hv-table">
              <thead className="hv-table-head">
                <tr>
                  <th className="px-3 py-2.5">Thời gian</th>
                  <th className="px-3 py-2.5">Người thực hiện</th>
                  <th className="px-3 py-2.5">Hành động</th>
                  <th className="px-3 py-2.5">Đối tượng</th>
                  <th className="px-3 py-2.5">Chi tiết thay đổi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E5E5]">
                {auditLogs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="text-center py-8 text-[#777777]">
                      Chưa có nhật ký audit nào được ghi nhận
                    </td>
                  </tr>
                ) : (
                  auditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-[#F7F7F7]/60">
                      <td className="px-3 py-2.5 text-[11px] text-[#777777] font-mono">
                        {new Date(log.createdAt).toLocaleString('vi-VN')}
                      </td>
                      <td className="px-3 py-2.5 font-medium text-[#292929] text-xs">
                        {log.userEmail || 'Hệ thống'}
                      </td>
                      <td className="px-3 py-2.5">
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-medium bg-[#D97706]/10 text-[#D97706] border border-[#D97706]/30">
                          {log.action}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-xs text-[#292929]">
                        {log.entity} {log.entityId ? `(#${log.entityId})` : ''}
                      </td>
                      <td
                        className="px-3 py-2.5 text-xs text-[#777777] max-w-xs truncate font-mono text-[11px]"
                        title={
                          log.newValues || log.oldValues || log.details
                            ? JSON.stringify({
                                ...(log.oldValues ? { before: log.oldValues } : {}),
                                ...(log.newValues ? { after: log.newValues } : {}),
                                ...(log.details ? { details: log.details } : {}),
                              })
                            : ''
                        }
                      >
                        {log.newValues || log.oldValues || log.details
                          ? JSON.stringify({
                              ...(log.oldValues ? { before: log.oldValues } : {}),
                              ...(log.newValues ? { after: log.newValues } : {}),
                              ...(log.details ? { details: log.details } : {}),
                            })
                          : '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 4: Security Matrix */}
      {activeTab === 'security' && (
        <div className="bg-[#FFFFFF] border border-[#E5E5E5] rounded p-4 space-y-4 shadow-none">
          <div className="flex items-center gap-2.5 pb-3 border-b border-[#E5E5E5]">
            <div className="p-2 bg-[#8F2635]/10 text-[#8F2635] rounded">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-[#292929]">Chính Sách Phân Quyền Theo Vai Trò</h3>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="p-3 bg-[#F7F7F7] rounded border border-[#E5E5E5] space-y-1">
              <div className="text-[#8F2635] font-semibold text-xs">1. Quản trị hệ thống (Toàn quyền)</div>
              <p className="text-xs text-[#777777]">Quản trị toàn hệ thống, tạo tài khoản, xem nhật ký giám sát và dữ liệu toàn chi nhánh.</p>
            </div>
            <div className="p-3 bg-[#F7F7F7] rounded border border-[#E5E5E5] space-y-1">
              <div className="text-[#292929] font-semibold text-xs">2. Quản lý chi nhánh</div>
              <p className="text-xs text-[#777777]">Quản trị vận hành, nhân viên, bàn, món ăn và doanh thu trong phạm vi chi nhánh được phân công.</p>
            </div>
            <div className="p-3 bg-[#F7F7F7] rounded border border-[#E5E5E5] space-y-1">
              <div className="text-[#292929] font-semibold text-xs">3. Lễ tân</div>
              <p className="text-xs text-[#777777]">Xem sơ đồ bàn, tiếp nhận đặt bàn và nhận bàn cho khách. Không xem báo cáo doanh thu hay sửa giá.</p>
            </div>
            <div className="p-3 bg-[#F7F7F7] rounded border border-[#E5E5E5] space-y-1">
              <div className="text-[#292929] font-semibold text-xs">4. Nhân viên phục vụ</div>
              <p className="text-xs text-[#777777]">Gọi món cho bàn, gửi bếp và xác nhận phục vụ món. Không được sửa giá bán món ăn.</p>
            </div>
            <div className="p-3 bg-[#F7F7F7] rounded border border-[#E5E5E5] space-y-1">
              <div className="text-[#292929] font-semibold text-xs">5. Bếp trưởng</div>
              <p className="text-xs text-[#777777]">Nhận món theo thời gian thực và chuyển trạng thái chế biến: Chờ nấu → Đang nấu → Nấu xong.</p>
            </div>
            <div className="p-3 bg-[#F7F7F7] rounded border border-[#E5E5E5] space-y-1">
              <div className="text-[#292929] font-semibold text-xs">6. Thu ngân</div>
              <p className="text-xs text-[#777777]">Tính hóa đơn, áp mã giảm giá, thu tiền, in hóa đơn và đối soát thanh toán.</p>
            </div>
            <div className="p-3 bg-[#F7F7F7] rounded border border-[#E5E5E5] space-y-1">
              <div className="text-[#292929] font-semibold text-xs">7. Quản lý kho</div>
              <p className="text-xs text-[#777777]">Quản lý định lượng, phiếu nhập xuất kho, kiểm kê và cảnh báo nguyên liệu thiếu hụt.</p>
            </div>
            <div className="p-3 bg-[#F7F7F7] rounded border border-[#E5E5E5] space-y-1">
              <div className="text-[#292929] font-semibold text-xs">8. Khách hàng</div>
              <p className="text-xs text-[#777777]">Đặt bàn, xem thực đơn và theo dõi các đơn đặt của chính mình.</p>
            </div>
          </div>
        </div>
      )}

      {/* Create User Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#292929]/50">
          <div className="bg-[#FFFFFF] border border-[#E5E5E5] rounded p-5 max-w-md w-full shadow-lg relative space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-[#E5E5E5]">
              <h3 className="text-sm font-semibold text-[#292929] flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-[#8F2635]" />
                Thêm Tài Khoản Nhân Sự / Quản Trị
              </h3>
              <button
                onClick={() => setShowCreateModal(false)}
                className="p-1 text-[#777777] hover:text-[#292929]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateUser} className="space-y-3 text-xs">
              <div>
                <label className="block text-[11px] font-medium text-[#777777] uppercase mb-1">Họ và tên *</label>
                <input
                  type="text"
                  required
                  value={formData.fullName}
                  onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                  placeholder="Ví dụ: Nguyễn Văn A"
                  className="w-full h-8 px-2.5 bg-[#F7F7F7] border border-[#E5E5E5] rounded text-xs focus:outline-none focus:border-[#8F2635]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#777777] uppercase mb-1">Email đăng nhập *</label>
                <input
                  type="email"
                  required
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  placeholder="email@huongviet.com"
                  className="w-full h-8 px-2.5 bg-[#F7F7F7] border border-[#E5E5E5] rounded text-xs focus:outline-none focus:border-[#8F2635]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#777777] uppercase mb-1">Mật khẩu *</label>
                <input
                  type="password"
                  required
                  value={formData.password}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                  placeholder="Tối thiểu 6 ký tự"
                  className="w-full h-8 px-2.5 bg-[#F7F7F7] border border-[#E5E5E5] rounded text-xs focus:outline-none focus:border-[#8F2635]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#777777] uppercase mb-1">Số điện thoại</label>
                <input
                  type="text"
                  value={formData.phone}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  placeholder="0901234567"
                  className="w-full h-8 px-2.5 bg-[#F7F7F7] border border-[#E5E5E5] rounded text-xs focus:outline-none focus:border-[#8F2635]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#777777] uppercase mb-1">Vai trò hệ thống *</label>
                <select
                  value={formData.role}
                  onChange={(e) => setFormData({ ...formData, role: e.target.value })}
                  className="w-full h-8 px-2 bg-[#F7F7F7] border border-[#E5E5E5] rounded text-xs focus:outline-none focus:border-[#8F2635]"
                >
                  <option value="SUPER_ADMIN">SUPER_ADMIN (Toàn quyền hệ thống)</option>
                  <option value="MANAGER">MANAGER (Quản lý chi nhánh)</option>
                  <option value="RECEPTIONIST">RECEPTIONIST (Lễ tân)</option>
                  <option value="WAITER">WAITER (Phục vụ)</option>
                  <option value="CHEF">CHEF (Bếp trưởng)</option>
                  <option value="CASHIER">CASHIER (Thu ngân)</option>
                  <option value="INVENTORY_MANAGER">INVENTORY_MANAGER (Quản lý kho)</option>
                </select>
              </div>

              {formData.role !== 'SUPER_ADMIN' && (
                <div>
                  <label className="block text-[11px] font-medium text-[#777777] uppercase mb-1">Chi nhánh phân công *</label>
                  <select
                    required
                    value={formData.branchId}
                    onChange={(e) => setFormData({ ...formData, branchId: e.target.value })}
                    className="w-full h-8 px-2 bg-[#F7F7F7] border border-[#E5E5E5] rounded text-xs focus:outline-none focus:border-[#8F2635]"
                  >
                    <option value="">Chọn chi nhánh</option>
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.code})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E5E5E5]">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="btn-rms-secondary h-9 px-3.5 rounded-md text-xs font-medium"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  className="btn-rms-primary h-9 px-4 rounded-md text-xs font-medium"
                >
                  Tạo Tài Khoản
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* User Detail Modal */}
      {selectedUserDetail && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#292929]/50"
          onClick={() => setSelectedUserDetail(null)}
        >
          <div
            className="animate-modal-pop bg-[#FFFFFF] border border-[#E5E5E5] rounded-lg p-5 max-w-md w-full shadow-lg space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#E5E5E5]">
              <h3 className="text-base font-semibold text-[#292929] flex items-center gap-2">
                <Users className="w-4 h-4 text-[#8F2635]" />
                Thông tin chi tiết nhân sự
              </h3>
              <button
                type="button"
                onClick={() => setSelectedUserDetail(null)}
                className="p-1 text-[#777777] hover:text-[#292929] rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5 text-sm">
              <div className="flex justify-between py-1.5 border-b border-[#E5E5E5]">
                <span className="text-[#777777]">Họ và tên</span>
                <span className="font-semibold text-[#292929]">
                  {selectedUserDetail.fullName || 'Chưa cập nhật'}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-[#E5E5E5]">
                <span className="text-[#777777]">Email</span>
                <span className="font-mono text-xs text-[#292929]">{selectedUserDetail.email}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-[#E5E5E5]">
                <span className="text-[#777777]">Số điện thoại</span>
                <span className="font-mono text-[#292929]">{selectedUserDetail.phone || '—'}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-[#E5E5E5] items-center">
                <span className="text-[#777777]">Vai trò</span>
                <span>{getRoleBadge(selectedUserDetail.role)}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-[#E5E5E5]">
                <span className="text-[#777777]">Chi nhánh</span>
                <span className="font-medium text-[#292929]">
                  {branches.find((b) => b.id === selectedUserDetail.branchId)?.name ||
                    (selectedUserDetail.role === 'SUPER_ADMIN' ? 'Toàn hệ thống' : 'Chi nhánh chính')}
                </span>
              </div>
              <div className="flex justify-between py-1.5">
                <span className="text-[#777777]">Trạng thái tài khoản</span>
                <span
                  className={`font-semibold ${
                    selectedUserDetail.isActive !== false ? 'text-emerald-700' : 'text-red-700'
                  }`}
                >
                  {selectedUserDetail.isActive !== false ? 'Đang hoạt động' : 'Đang bị khóa'}
                </span>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-[#E5E5E5]">
              <button
                type="button"
                onClick={() => setSelectedUserDetail(null)}
                className="btn-rms-secondary h-9 px-4 rounded-md text-xs font-medium"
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
