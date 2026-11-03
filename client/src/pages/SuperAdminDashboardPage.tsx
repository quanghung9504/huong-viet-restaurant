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
      setPageMeta(`Nhật ký kiểm toán | ${SYSTEM_SHORT_NAME}`, 'Theo dõi nhật ký kiểm toán hệ thống.');
    } else if (activeTab === 'security') {
      setPageMeta(`Cấu hình bảo mật | ${SYSTEM_SHORT_NAME}`, 'Kiểm tra chính sách bảo mật RBAC và Anti-IDOR.');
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
      alert(err.message || 'Lỗi khi cập nhật trạng thái');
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
      alert(err.message || 'Lỗi khi tạo tài khoản');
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

  const getRoleBadge = (role: string) => {
    const styles: Record<string, string> = {
      SUPER_ADMIN: 'bg-purple-500/20 text-purple-400 border-purple-500/30',
      MANAGER: 'bg-blue-500/20 text-blue-400 border-blue-500/30',
      RECEPTIONIST: 'bg-pink-500/20 text-pink-400 border-pink-500/30',
      WAITER: 'bg-amber-500/20 text-amber-400 border-amber-500/30',
      CHEF: 'bg-red-500/20 text-red-400 border-red-500/30',
      CASHIER: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30',
      INVENTORY_MANAGER: 'bg-cyan-500/20 text-cyan-400 border-cyan-500/30',
      CUSTOMER: 'bg-slate-700 text-slate-300 border-slate-600',
    };
    return (
      <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${styles[role] || 'bg-slate-800 text-slate-400'}`}>
        {role}
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-900/90 border border-purple-500/30 p-6 rounded-2xl shadow-xl backdrop-blur-xl">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-purple-600 to-indigo-600 flex items-center justify-center text-white shadow-lg shadow-purple-500/25">
            <ShieldCheck className="w-8 h-8" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-black text-white">Super Admin Command Center</h1>
              <span className="px-2.5 py-0.5 bg-purple-500/20 text-purple-300 border border-purple-500/40 text-xs font-bold rounded-md">
                ROOT PRIVILEGES
              </span>
            </div>
            <p className="text-slate-400 text-sm mt-0.5">
              Quản trị toàn bộ chi nhánh, tài khoản định danh, phân quyền RBAC và giám sát kiểm toán hệ thống
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={loadAllData}
            disabled={loading}
            className="flex items-center gap-2 px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-sm font-medium transition-colors border border-slate-700"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Làm mới
          </button>
          <button
            onClick={() => setShowCreateModal(true)}
            className="flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white rounded-xl text-sm font-semibold transition-all shadow-lg shadow-purple-600/30"
          >
            <UserPlus className="w-4 h-4" />
            Thêm Tài Khoản Mới
          </button>
        </div>
      </div>

      {/* Notifications */}
      {successMsg && (
        <div className="p-4 bg-emerald-500/20 border border-emerald-500/40 rounded-xl text-emerald-300 text-sm flex items-center gap-3">
          <CheckCircle className="w-5 h-5 flex-shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}
      {error && (
        <div className="p-4 bg-red-500/20 border border-red-500/40 rounded-xl text-red-300 text-sm flex items-center gap-3">
          <AlertTriangle className="w-5 h-5 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* System Quick Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 backdrop-blur">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs uppercase tracking-wider font-semibold">Tổng Chi Nhánh</span>
            <Building2 className="w-5 h-5 text-indigo-400" />
          </div>
          <div className="text-3xl font-black text-white">{branches.length}</div>
          <div className="text-xs text-emerald-400 mt-1">100% Hoạt động bình thường</div>
        </div>

        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 backdrop-blur">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs uppercase tracking-wider font-semibold">Tài Khoản Định Danh</span>
            <Users className="w-5 h-5 text-purple-400" />
          </div>
          <div className="text-3xl font-black text-white">{users.length}</div>
          <div className="text-xs text-slate-400 mt-1">
            {users.filter((u) => u.isActive !== false).length} Hoạt động | {users.filter((u) => u.isActive === false).length} Khóa
          </div>
        </div>

        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 backdrop-blur">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs uppercase tracking-wider font-semibold">Audit Events Đã Ghi</span>
            <Activity className="w-5 h-5 text-amber-400" />
          </div>
          <div className="text-3xl font-black text-white">{auditLogs.length}</div>
          <div className="text-xs text-amber-400 mt-1">Ghi nhận thao tác nhạy cảm</div>
        </div>

        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 backdrop-blur">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs uppercase tracking-wider font-semibold">Chính Sách Bảo Mật</span>
            <Lock className="w-5 h-5 text-emerald-400" />
          </div>
          <div className="text-xl font-bold text-emerald-400">RBAC & IDOR Active</div>
          <div className="text-xs text-slate-400 mt-1">Scope theo chi nhánh bắt buộc</div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
        <button
          onClick={() => setActiveTab('users')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-colors ${
            activeTab === 'users'
              ? 'bg-purple-600/20 text-purple-300 border border-purple-500/40'
              : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
          }`}
        >
          <Users className="w-4 h-4" />
          Tài Khoản & Phân Quyền ({users.length})
        </button>
        <button
          onClick={() => setActiveTab('branches')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-colors ${
            activeTab === 'branches'
              ? 'bg-purple-600/20 text-purple-300 border border-purple-500/40'
              : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
          }`}
        >
          <Building2 className="w-4 h-4" />
          Chi Nhánh Hệ Thống ({branches.length})
        </button>
        <button
          onClick={() => setActiveTab('audit')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-colors ${
            activeTab === 'audit'
              ? 'bg-purple-600/20 text-purple-300 border border-purple-500/40'
              : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
          }`}
        >
          <Activity className="w-4 h-4" />
          Nhật Ký Giám Sát (Audit Log)
        </button>
        <button
          onClick={() => setActiveTab('security')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-colors ${
            activeTab === 'security'
              ? 'bg-purple-600/20 text-purple-300 border border-purple-500/40'
              : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
          }`}
        >
          <Lock className="w-4 h-4" />
          Ma Trận RBAC Toàn Cục
        </button>
      </div>

      {/* Tab 1: Users Table */}
      {activeTab === 'users' && (
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl overflow-hidden backdrop-blur">
          {/* Controls */}
          <div className="p-4 border-b border-slate-800 flex flex-col sm:flex-row gap-3 justify-between items-center">
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
              <input
                type="text"
                placeholder="Tìm họ tên, email, sđt..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full bg-slate-800/80 border border-slate-700 rounded-xl pl-9 pr-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-purple-500"
              />
            </div>
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                className="bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-purple-500"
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
            <table className="w-full text-left text-sm text-slate-300">
              <thead className="bg-slate-950/60 text-xs uppercase tracking-wider text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="px-5 py-3.5">Họ và Tên / Email</th>
                  <th className="px-4 py-3.5">Vai trò</th>
                  <th className="px-4 py-3.5">Chi nhánh</th>
                  <th className="px-4 py-3.5">Số điện thoại</th>
                  <th className="px-4 py-3.5">Trạng thái</th>
                  <th className="px-5 py-3.5 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {filteredUsers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="text-center py-8 text-slate-500">
                      Không tìm thấy tài khoản nào phù hợp
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map((u) => {
                    const branchName =
                      branches.find((b) => b.id === u.branchId)?.name ||
                      (u.branchId ? u.branchId : 'Toàn hệ thống');
                    return (
                      <tr key={u.id} className="hover:bg-slate-800/40 transition-colors">
                        <td className="px-5 py-3.5">
                          <div className="font-semibold text-white">{u.fullName || 'Chưa cập nhật'}</div>
                          <div className="text-xs text-slate-400">{u.email}</div>
                        </td>
                        <td className="px-4 py-3.5">{getRoleBadge(u.role)}</td>
                        <td className="px-4 py-3.5 text-xs text-slate-300">
                          {u.role === 'SUPER_ADMIN' ? (
                            <span className="text-purple-400 font-medium">Toàn hệ thống (Global)</span>
                          ) : (
                            <span className="text-indigo-300">{branchName}</span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-xs text-slate-400">{u.phone || '—'}</td>
                        <td className="px-4 py-3.5">
                          {u.isActive !== false ? (
                            <span className="inline-flex items-center gap-1.5 text-xs text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-md border border-emerald-500/30">
                              <CheckCircle className="w-3.5 h-3.5" /> Hoạt động
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 text-xs text-red-400 bg-red-500/10 px-2 py-0.5 rounded-md border border-red-500/30">
                              <XCircle className="w-3.5 h-3.5" /> Bị vô hiệu hóa
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          {u.role === 'SUPER_ADMIN' ? (
                            <span className="text-xs text-slate-500 italic">Bảo vệ vĩnh viễn</span>
                          ) : (
                            <button
                              onClick={() => handleToggleStatus(u)}
                              className={`text-xs font-semibold px-3 py-1.5 rounded-lg border transition-all ${
                                u.isActive !== false
                                  ? 'border-red-500/40 text-red-400 hover:bg-red-500/20'
                                  : 'border-emerald-500/40 text-emerald-400 hover:bg-emerald-500/20'
                              }`}
                            >
                              {u.isActive !== false ? 'Vô hiệu hóa' : 'Kích hoạt lại'}
                            </button>
                          )}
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
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {branches.map((b) => (
            <div key={b.id} className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 backdrop-blur space-y-4">
              <div className="flex items-start justify-between">
                <div>
                  <span className="px-2 py-0.5 bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 text-xs font-bold rounded">
                    Mã: {b.code}
                  </span>
                  <h3 className="text-xl font-bold text-white mt-1">{b.name}</h3>
                </div>
                <span className="px-2.5 py-1 bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-xs font-semibold rounded-full flex items-center gap-1">
                  <CheckCircle className="w-3.5 h-3.5" /> Đang vận hành
                </span>
              </div>

              <div className="text-sm text-slate-400 space-y-1.5 border-t border-slate-800 pt-3">
                <div><strong className="text-slate-300">Địa chỉ:</strong> {b.address}</div>
                <div><strong className="text-slate-300">Hotline:</strong> {b.phone}</div>
                <div><strong className="text-slate-300">Giờ phục vụ:</strong> {b.openTime} - {b.closeTime}</div>
                <div>
                  <strong className="text-slate-300">Nhân sự trực thuộc:</strong>{' '}
                  <span className="text-purple-400 font-semibold">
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
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl overflow-hidden backdrop-blur">
          <div className="p-4 border-b border-slate-800 flex items-center justify-between">
            <div>
              <h3 className="font-bold text-white text-base">Nhật Ký Thao Tác Hệ Thống (Audit Trail)</h3>
              <p className="text-xs text-slate-400">Theo dõi toàn bộ thao tác nhạy cảm: cập nhật giá, hoàn tiền, đổi trạng thái tài khoản</p>
            </div>
            <button
              onClick={loadAllData}
              className="text-xs text-purple-400 hover:text-purple-300 flex items-center gap-1.5 px-3 py-1.5 bg-purple-500/10 border border-purple-500/30 rounded-lg"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Làm mới log
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-300">
              <thead className="bg-slate-950/60 text-xs uppercase tracking-wider text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="px-5 py-3">Thời gian</th>
                  <th className="px-4 py-3">Người thực hiện</th>
                  <th className="px-4 py-3">Hành động</th>
                  <th className="px-4 py-3">Đối tượng</th>
                  <th className="px-4 py-3">Chi tiết thay đổi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {auditLogs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="text-center py-8 text-slate-500">
                      Chưa có nhật ký audit nào được ghi nhận
                    </td>
                  </tr>
                ) : (
                  auditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-800/30">
                      <td className="px-5 py-3 text-xs text-slate-400">
                        {new Date(log.createdAt).toLocaleString('vi-VN')}
                      </td>
                      <td className="px-4 py-3 font-medium text-white text-xs">
                        {log.userEmail || 'Hệ thống'}
                      </td>
                      <td className="px-4 py-3">
                        <span className="px-2 py-0.5 rounded text-xs font-semibold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                          {log.action}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-300">
                        {log.entity} {log.entityId ? `(#${log.entityId})` : ''}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-400 max-w-xs truncate">
                        {log.details ? (typeof log.details === 'object' ? JSON.stringify(log.details) : log.details) : '—'}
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
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 backdrop-blur space-y-6">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-purple-500/20 text-purple-400 rounded-xl border border-purple-500/30">
              <Lock className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-white">Chính Sách Kiểm Soát Truy Cập RBAC (Role-Based Access Control)</h3>
              <p className="text-xs text-slate-400">Thiết lập theo tiêu chuẩn phân quyền tối thiểu (Principle of Least Privilege)</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 bg-slate-800/50 rounded-xl border border-slate-700/60 space-y-2">
              <div className="text-purple-400 font-bold text-sm">1. SUPER_ADMIN (Toàn quyền)</div>
              <p className="text-xs text-slate-300">Quản trị toàn hệ thống, tạo tài khoản quản trị, xem nhật ký audit, không bị giới hạn phạm vi chi nhánh.</p>
            </div>
            <div className="p-4 bg-slate-800/50 rounded-xl border border-slate-700/60 space-y-2">
              <div className="text-blue-400 font-bold text-sm">2. MANAGER (Quản lý chi nhánh)</div>
              <p className="text-xs text-slate-300">Quản trị vận hành, nhân viên, bàn, món ăn, xem doanh thu trong phạm vi chi nhánh được phân công. Bị chặn truy cập chi nhánh khác.</p>
            </div>
            <div className="p-4 bg-slate-800/50 rounded-xl border border-slate-700/60 space-y-2">
              <div className="text-pink-400 font-bold text-sm">3. RECEPTIONIST (Lễ tân)</div>
              <p className="text-xs text-slate-300">Xem sơ đồ bàn, tạo & check-in đặt bàn, tiếp đón khách. Không xem báo cáo doanh thu, không sửa giá.</p>
            </div>
            <div className="p-4 bg-slate-800/50 rounded-xl border border-slate-700/60 space-y-2">
              <div className="text-amber-400 font-bold text-sm">4. WAITER (Phục vụ)</div>
              <p className="text-xs text-slate-300">Gọi món cho bàn, gửi yêu cầu bếp, theo dõi món ra. Tuyệt đối không được sửa giá bán món ăn.</p>
            </div>
            <div className="p-4 bg-slate-800/50 rounded-xl border border-slate-700/60 space-y-2">
              <div className="text-red-400 font-bold text-sm">5. CHEF (Bếp trưởng)</div>
              <p className="text-xs text-slate-300">Màn hình KDS realtime nhận món, chuyển trạng thái: Chờ chế biến → Đang chế biến → Hoàn thành. Không thể thanh toán.</p>
            </div>
            <div className="p-4 bg-slate-800/50 rounded-xl border border-slate-700/60 space-y-2">
              <div className="text-emerald-400 font-bold text-sm">6. CASHIER (Thu ngân)</div>
              <p className="text-xs text-slate-300">Tính hóa đơn, áp mã giảm giá, thu tiền, in bill. Thao tác hoàn tiền (refund) được ghi nhận audit log.</p>
            </div>
            <div className="p-4 bg-slate-800/50 rounded-xl border border-slate-700/60 space-y-2">
              <div className="text-cyan-400 font-bold text-sm">7. INVENTORY_MANAGER (Kho)</div>
              <p className="text-xs text-slate-300">Quản lý định lượng, phiếu nhập xuất kho, cảnh báo nguyên liệu thiếu hụt. Không can thiệp thu ngân.</p>
            </div>
            <div className="p-4 bg-slate-800/50 rounded-xl border border-slate-700/60 space-y-2">
              <div className="text-slate-300 font-bold text-sm">8. CUSTOMER (Khách hàng)</div>
              <p className="text-xs text-slate-300">Đặt bàn, xem thực đơn, xem đơn của chính mình. Chống IDOR: Không thể xem hay can thiệp đơn của khách khác.</p>
            </div>
          </div>
        </div>
      )}

      {/* Create User Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl p-6 max-w-md w-full shadow-2xl relative">
            <h3 className="text-xl font-bold text-white mb-4 flex items-center gap-2">
              <UserPlus className="w-5 h-5 text-purple-400" />
              Thêm Tài Khoản Nhân Sự / Quản Trị
            </h3>

            <form onSubmit={handleCreateUser} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">Họ và tên *</label>
                <input
                  type="text"
                  required
                  value={formData.fullName}
                  onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                  placeholder="Ví dụ: Nguyễn Văn A"
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-purple-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">Email đăng nhập *</label>
                <input
                  type="email"
                  required
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  placeholder="email@huongviet.com"
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-purple-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">Mật khẩu *</label>
                <input
                  type="password"
                  required
                  value={formData.password}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                  placeholder="Tối thiểu 6 ký tự"
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-purple-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">Số điện thoại</label>
                <input
                  type="text"
                  value={formData.phone}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  placeholder="0901234567"
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-purple-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">Vai trò hệ thống *</label>
                <select
                  value={formData.role}
                  onChange={(e) => setFormData({ ...formData, role: e.target.value })}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-purple-500"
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
                  <label className="block text-xs font-semibold text-slate-400 mb-1">Chi nhánh phân công *</label>
                  <select
                    value={formData.branchId}
                    onChange={(e) => setFormData({ ...formData, branchId: e.target.value })}
                    className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-purple-500"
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

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-sm font-medium transition-colors"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white rounded-xl text-sm font-semibold transition-all shadow-lg shadow-purple-600/30"
                >
                  Tạo Tài Khoản
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
