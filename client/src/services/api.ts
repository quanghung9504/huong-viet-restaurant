const RAW_API_ORIGIN = (import.meta.env.VITE_API_URL || '')
  .trim()
  .replace(/\/api\/v1\/?$/, '')
  .replace(/\/+$/, '');
const API_BASE = RAW_API_ORIGIN ? `${RAW_API_ORIGIN}/api/v1` : '/api/v1';

type UnauthorizedCallback = () => void;
const unauthorizedListeners = new Set<UnauthorizedCallback>();

export function onUnauthorized(callback: UnauthorizedCallback) {
  unauthorizedListeners.add(callback);
  return () => {
    unauthorizedListeners.delete(callback);
  };
}

export function isTokenValid(token: string | null): boolean {
  if (!token || typeof token !== 'string') return false;
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return false;
    // Decode base64url payload safely in browser
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split('')
        .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    );
    const parsed = JSON.parse(jsonPayload);
    if (!parsed.exp) return true;
    // Exp is in seconds
    return parsed.exp * 1000 > Date.now();
  } catch {
    return false;
  }
}

export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  const token = sessionStorage.getItem('token');
  if (!token) return null;
  if (!isTokenValid(token)) {
    removeToken();
    return null;
  }
  return token;
}

export function setToken(token: string) {
  if (typeof window === 'undefined') return;
  sessionStorage.setItem('token', token);
  // Clean up legacy shared localStorage so it never contaminates other tabs
  try {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

export function removeToken() {
  if (typeof window === 'undefined') return;
  sessionStorage.removeItem('token');
  sessionStorage.removeItem('user');
  // Clean up legacy shared storage as well
  try {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
  } catch {
    // Ignore storage errors
  }
}

export function getCurrentUser() {
  if (typeof window === 'undefined') return null;
  const token = getToken();
  if (!token) {
    return null;
  }
  const user = sessionStorage.getItem('user');
  try {
    return user ? JSON.parse(user) : null;
  } catch {
    removeToken();
    return null;
  }
}

export function setCurrentUser(user: any) {
  if (typeof window === 'undefined') return;
  if (!user) {
    sessionStorage.removeItem('user');
    try {
      localStorage.removeItem('user');
    } catch {
      // Ignore
    }
    return;
  }
  sessionStorage.setItem('user', JSON.stringify(user));
  // Clean up legacy shared localStorage
  try {
    localStorage.removeItem('user');
  } catch {
    // Ignore
  }
}

async function request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers,
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    if (response.status === 401) {
      removeToken();
      unauthorizedListeners.forEach((cb) => {
        try {
          cb();
        } catch (e) {
          console.error('Error in unauthorized listener:', e);
        }
      });
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('auth:unauthorized'));
      }
    }
    throw new Error(data.message || 'Đã xảy ra lỗi khi giao tiếp với máy chủ');
  }

  return data.data !== undefined ? data.data : data;
}

export const api = {
  // Auth
  login: (data: any) => request<any>('/auth/login', { method: 'POST', body: JSON.stringify(data) }),
  register: (data: any) => request<any>('/auth/register', { method: 'POST', body: JSON.stringify(data) }),
  getMe: () => request<any>('/auth/me'),

  // Restaurant & Branches
  getRestaurantInfo: () => request<any>('/branches/info'),
  getBranches: () => request<any[]>('/branches'),

  // Tables
  getPublicTables: (branchId?: string) =>
    request<any[]>(branchId ? `/tables/public-status?branchId=${branchId}` : '/tables/public-status'),
  getTables: (branchId?: string) => request<any[]>(branchId ? `/tables?branchId=${branchId}` : '/tables'),
  updateTableStatus: (tableId: string, status: string) =>
    request<any>(`/tables/${tableId}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  updateTablePositions: (positions: Array<{ id: string; positionX: number; positionY: number }>) =>
    request<any>('/tables/layout/positions', { method: 'PATCH', body: JSON.stringify({ positions }) }),

  // Reservations
  createReservation: (data: any) => request<any>('/reservations', { method: 'POST', body: JSON.stringify(data) }),
  checkCapacity: (params: {
    branchId: string;
    guestCount: number;
    reservationTime: string;
    areaId?: string;
    durationMinutes?: number;
  }) => {
    const q = new URLSearchParams();
    q.append('branchId', params.branchId);
    q.append('guestCount', params.guestCount.toString());
    q.append('reservationTime', params.reservationTime);
    if (params.areaId) q.append('areaId', params.areaId);
    if (params.durationMinutes) q.append('durationMinutes', params.durationMinutes.toString());
    return request<any>(`/reservations/capacity-check?${q.toString()}`);
  },
  getReservations: (branchId?: string) =>
    request<any[]>(branchId ? `/reservations?branchId=${branchId}` : '/reservations'),
  lookupReservation: (code: string) => request<any>(`/reservations/lookup/${code}`),
  cancelLookupReservation: (code: string, phone?: string, cancellationReason?: string) =>
    request<any>(`/reservations/lookup/${code}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ phone, cancellationReason }),
    }),
  checkInReservation: (id: string) => request<any>(`/reservations/${id}/check-in`, { method: 'POST' }),
  updateReservationStatus: (id: string, data: any) =>
    request<any>(`/reservations/${id}/status`, { method: 'PATCH', body: JSON.stringify(data) }),

  // Menu
  getMenuCategories: () => request<any[]>('/menu/categories'),
  getMenuItems: (search?: string, categoryId?: string) => {
    const params = new URLSearchParams();
    if (search) params.append('search', search);
    if (categoryId) params.append('categoryId', categoryId);
    return request<any[]>(`/menu/items?${params.toString()}`);
  },
  updateItemStatus: (id: string, status: string) =>
    request<any>(`/menu/items/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  createMenuItem: (data: any) => request<any>('/menu/items', { method: 'POST', body: JSON.stringify(data) }),
  updateMenuItem: (id: string, data: any) => request<any>(`/menu/items/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteMenuItem: (id: string) => request<any>(`/menu/items/${id}`, { method: 'DELETE' }),
  getMenuItemRecipes: (id: string) => request<any[]>(`/menu/items/${id}/recipes`),
  saveMenuItemRecipe: (id: string, data: { ingredientId: string; quantityNeeded: number }) =>
    request<any>(`/menu/items/${id}/recipes`, { method: 'POST', body: JSON.stringify(data) }),
  deleteMenuItemRecipe: (id: string, ingredientId: string) =>
    request<any>(`/menu/items/${id}/recipes/${ingredientId}`, { method: 'DELETE' }),

  // Orders
  createOrder: (data: any, sessionToken?: string) =>
    request<any>('/orders', {
      method: 'POST',
      headers: sessionToken ? { 'x-session-token': sessionToken } : undefined,
      body: JSON.stringify(sessionToken ? { ...data, sessionToken } : data),
    }),
  getSessionOrders: (sessionId: string, sessionToken?: string) =>
    request<any[]>(`/orders/session/${sessionId}`, {
      headers: sessionToken ? { 'x-session-token': sessionToken } : undefined,
    }),
  getKitchenActive: (branchId?: string | null) =>
    request<any[]>(branchId ? `/orders/kitchen/active?branchId=${branchId}` : '/orders/kitchen/active'),
  updateOrderItemStatus: (itemId: string, status: string) =>
    request<any>(`/orders/items/${itemId}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),

  // Invoices & Billing
  calculateBill: (sessionId: string, voucherCode?: string, sessionToken?: string) => {
    const params = voucherCode ? `?voucherCode=${encodeURIComponent(voucherCode)}` : '';
    return request<any>(`/invoices/calculate/${sessionId}${params}`, {
      headers: sessionToken ? { 'x-session-token': sessionToken } : undefined,
    });
  },
  processPayment: (data: any) => request<any>('/invoices/pay', { method: 'POST', body: JSON.stringify(data) }),
  createVNPayPayment: (payload: string | { invoiceId?: string; invoiceNumber?: string; sessionId?: string; voucherCode?: string; bankCode?: string }) => {
    const body = typeof payload === 'string' ? { invoiceId: payload } : payload;
    return request<{
      invoiceId: string;
      invoiceNumber: string;
      paymentId: string;
      transactionCode: string;
      amount: number;
      status: string;
      paymentUrl: string;
      createDate: string;
      expireDate: string;
    }>('/invoices/vnpay/create', { method: 'POST', body: JSON.stringify(body) });
  },
  verifyVNPayReturn: (queryString: string) => {
    const qs = queryString ? (queryString.startsWith('?') ? queryString : `?${queryString}`) : '';
    return request<{
      valid: boolean;
      status: 'PAID' | 'PENDING' | 'FAILED' | 'INVALID';
      message: string;
      invoiceNumber: string | null;
      transactionCode: string | null;
      amount: number | null;
    }>(`/invoices/vnpay/return${qs}`);
  },
  syncLocalVNPayIPN: (queryString: string) => {
    const qs = queryString ? (queryString.startsWith('?') ? queryString : `?${queryString}`) : '';
    return request<{ RspCode: string; Message: string }>(`/invoices/vnpay/ipn${qs}`);
  },
  reconcileVNPayPayment: (payload: { transactionCode?: string; invoiceId?: string }) =>
    request<{
      reconciled: boolean;
      blocked?: boolean;
      idempotent?: boolean;
      status: string;
      invoiceStatus: string;
      message: string;
      payment?: any;
    }>('/invoices/vnpay/reconcile', { method: 'POST', body: JSON.stringify(payload) }),
  refundVNPayPayment: (payload: {
    paymentId?: string;
    transactionCode?: string;
    invoiceId?: string;
    reason: string;
  }) =>
    request<{
      refunded: boolean;
      status: 'REFUNDED' | 'PENDING_VERIFICATION';
      pendingVerification: boolean;
      requestId: string;
      invoiceId: string;
      invoiceNumber: string;
      transactionCode: string;
      amount: number;
      message: string;
    }>('/invoices/vnpay/refund', { method: 'POST', body: JSON.stringify(payload) }),

  // QR Session
  getTableSession: (tableCode: string, sessionToken?: string, branchId?: string) => {
    const params = new URLSearchParams();
    if (branchId) params.set('branchId', branchId);
    if (sessionToken) params.set('sessionToken', sessionToken);
    const qs = params.toString();
    return request<any>(`/sessions/table/${encodeURIComponent(tableCode)}${qs ? `?${qs}` : ''}`, {
      headers: sessionToken ? { 'x-session-token': sessionToken } : undefined,
    });
  },
  getMyActiveSession: () => request<any>('/sessions/my-active'),
  requestWalkIn: (data: { tableCode: string; guestCount: number; branchId?: string }) =>
    request<any>('/sessions/walk-in', { method: 'POST', body: JSON.stringify(data) }),
  requestPayment: (sessionId: string, sessionToken?: string) =>
    request<any>(`/sessions/${sessionId}/request-payment`, {
      method: 'POST',
      headers: sessionToken ? { 'x-session-token': sessionToken } : undefined,
      body: sessionToken ? JSON.stringify({ sessionToken }) : undefined,
    }),
  callStaff: (tableCode: string, reason?: string) =>
    request<any>(`/sessions/table/${tableCode}/call-staff`, { method: 'POST', body: JSON.stringify({ reason }) }),

  // Inventory
  getIngredients: (branchId?: string) =>
    request<any[]>(branchId ? `/inventory/ingredients?branchId=${branchId}` : '/inventory/ingredients'),
  getMovements: (ingredientId?: string, branchId?: string) => {
    const params = new URLSearchParams();
    if (ingredientId) params.append('ingredientId', ingredientId);
    if (branchId) params.append('branchId', branchId);
    const q = params.toString();
    return request<any[]>(q ? `/inventory/movements?${q}` : '/inventory/movements');
  },
  addStockMovement: (data: any) => request<any>('/inventory/movements', { method: 'POST', body: JSON.stringify(data) }),

  // Branch Inventory, Purchase Orders & Stocktake (DEF-FE-04: đúng route /inventory/branches/:id/stock)
  getBranchInventory: (branchId: string) => request<any>(`/inventory/branches/${branchId}/stock`),
  getPurchaseOrders: (params?: { branchId?: string; status?: string; search?: string; page?: number; limit?: number }) => {
    const q = new URLSearchParams();
    if (params?.branchId) q.append('branchId', params.branchId);
    if (params?.status) q.append('status', params.status);
    if (params?.search) q.append('search', params.search);
    if (params?.page) q.append('page', params.page.toString());
    if (params?.limit) q.append('limit', params.limit.toString());
    const qs = q.toString();
    return request<any>(qs ? `/inventory/purchase-orders?${qs}` : '/inventory/purchase-orders');
  },
  getPurchaseOrderById: (id: string) => request<any>(`/inventory/purchase-orders/${id}`),
  createPurchaseOrder: (data: any) => request<any>('/inventory/purchase-orders', { method: 'POST', body: JSON.stringify(data) }),
  updatePurchaseOrderStatus: (id: string, action: string, cancelReason?: string) =>
    request<any>(`/inventory/purchase-orders/${id}/status`, { method: 'PATCH', body: JSON.stringify({ action, cancelReason }) }),
  getPurchaseOrderReceipts: (id: string) => request<any[]>(`/inventory/purchase-orders/${id}/receipts`),
  receivePurchaseOrder: (id: string, data: any) =>
    request<any>(`/inventory/purchase-orders/${id}/receive`, { method: 'POST', body: JSON.stringify(data) }),

  // Stocktake
  getStocktakeSessions: (params?: { branchId?: string; status?: string; page?: number; limit?: number }) => {
    const q = new URLSearchParams();
    if (params?.branchId) q.append('branchId', params.branchId);
    if (params?.status) q.append('status', params.status);
    if (params?.page) q.append('page', params.page.toString());
    if (params?.limit) q.append('limit', params.limit.toString());
    const qs = q.toString();
    return request<any>(qs ? `/inventory/stocktakes?${qs}` : '/inventory/stocktakes');
  },
  getStocktakeSessionById: (id: string) => request<any>(`/inventory/stocktakes/${id}`),
  createStocktakeSession: (data: any) => request<any>('/inventory/stocktakes', { method: 'POST', body: JSON.stringify(data) }),
  updateStocktakeItems: (id: string, items: any[]) =>
    request<any>(`/inventory/stocktakes/${id}/items`, { method: 'PUT', body: JSON.stringify({ items }) }),
  updateStocktakeStatus: (id: string, action: string, payload?: any) =>
    request<any>(`/inventory/stocktakes/${id}/status`, { method: 'PATCH', body: JSON.stringify({ action, ...payload }) }),

  // Promotions
  getVouchers: (includeInactive = false) =>
    request<any[]>(`/promotions${includeInactive ? '?includeInactive=true' : ''}`),
  createVoucher: (data: any) =>
    request<any>('/promotions', { method: 'POST', body: JSON.stringify(data) }),
  updateVoucher: (id: string, data: any) =>
    request<any>(`/promotions/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  validateVoucher: (code: string, orderValue: number) =>
    request<any>('/promotions/validate', { method: 'POST', body: JSON.stringify({ code, orderValue }) }),

  // Reports & AI Forecast
  getDashboardSummary: (params?: { branchId?: string; startDate?: string; endDate?: string }) => {
    const qs = new URLSearchParams();
    if (params?.branchId) qs.set('branchId', params.branchId);
    if (params?.startDate) qs.set('startDate', params.startDate);
    if (params?.endDate) qs.set('endDate', params.endDate);
    const q = qs.toString();
    return request<any>(`/reports/summary${q ? `?${q}` : ''}`);
  },
  exportReportCsv: async (params?: { branchId?: string; startDate?: string; endDate?: string }): Promise<Blob> => {
    const token = getToken();
    const qs = new URLSearchParams();
    if (params?.branchId) qs.set('branchId', params.branchId);
    if (params?.startDate) qs.set('startDate', params.startDate);
    if (params?.endDate) qs.set('endDate', params.endDate);
    const q = qs.toString();
    const res = await fetch(`${API_BASE}/reports/export-csv${q ? `?${q}` : ''}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      let msg = 'Không thể xuất báo cáo CSV';
      try {
        const json = await res.json();
        if (json?.message) msg = json.message;
      } catch {}
      throw new Error(msg);
    }
    return res.blob();
  },
  getRevenueForecast: (params?: { days?: number; branchId?: string }) => {
    const qs = new URLSearchParams();
    if (params?.days) qs.set('days', String(params.days));
    if (params?.branchId) qs.set('branchId', params.branchId);
    const q = qs.toString();
    return request<any>(`/forecasts/revenue${q ? `?${q}` : ''}`);
  },
  getIngredientForecast: (params?: { days?: number; branchId?: string }) => {
    const qs = new URLSearchParams();
    if (params?.days) qs.set('days', String(params.days));
    if (params?.branchId) qs.set('branchId', params.branchId);
    const q = qs.toString();
    return request<any[]>(`/forecasts/ingredients${q ? `?${q}` : ''}`);
  },

  // Users Management (RBAC)
  getUsers: (branchId?: string) => request<any[]>(branchId ? `/users?branchId=${branchId}` : '/users'),
  createUser: (data: any) => request<any>('/users', { method: 'POST', body: JSON.stringify(data) }),
  updateUserStatus: (id: string, isActive: boolean) =>
    request<any>(`/users/${id}/status`, { method: 'PATCH', body: JSON.stringify({ isActive }) }),

  // Audit Logs
  getAuditLogs: (limit?: number) => request<any[]>(limit ? `/audit-logs?limit=${limit}` : '/audit-logs'),

  // Customer Self-Service (Anti-IDOR)
  getMyReservations: () => request<any[]>('/reservations/my'),
  cancelMyReservation: (id: string, cancellationReason?: string) =>
    request<any>(`/reservations/${id}/cancel`, { method: 'PATCH', body: JSON.stringify({ cancellationReason }) }),
  getMyOrders: () => request<any[]>('/orders/my'),

  // Invoices & Refunds
  getInvoices: () => request<any[]>('/invoices'),
  refundInvoice: (id: string, reason: string) =>
    request<any>(`/invoices/${id}/refund`, { method: 'POST', body: JSON.stringify({ reason }) }),

  // Shift Scheduling (Phân ca làm việc)
  getShifts: (params?: { startDate?: string; endDate?: string; branchId?: string }) => {
    const query = new URLSearchParams();
    if (params?.startDate) query.append('startDate', params.startDate);
    if (params?.endDate) query.append('endDate', params.endDate);
    if (params?.branchId) query.append('branchId', params.branchId);
    return request<any[]>(`/shifts?${query.toString()}`);
  },
  createShift: (data: any) => request<any>('/shifts', { method: 'POST', body: JSON.stringify(data) }),
  updateShiftStatus: (id: string, status: string, notes?: string) =>
    request<any>(`/shifts/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status, notes }) }),
  deleteShift: (id: string) => request<any>(`/shifts/${id}`, { method: 'DELETE' }),

  // Global Search
  search: (query: string) => request<any>(`/search?q=${encodeURIComponent(query)}`),
};
