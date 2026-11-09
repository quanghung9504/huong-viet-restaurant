const API_BASE = '/api/v1';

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
  createOrder: (data: any) => request<any>('/orders', { method: 'POST', body: JSON.stringify(data) }),
  getSessionOrders: (sessionId: string) => request<any[]>(`/orders/session/${sessionId}`),
  getKitchenActive: () => request<any[]>('/orders/kitchen/active'),
  updateOrderItemStatus: (itemId: string, status: string) =>
    request<any>(`/orders/items/${itemId}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),

  // Invoices & Billing
  calculateBill: (sessionId: string, voucherCode?: string) => {
    const params = voucherCode ? `?voucherCode=${encodeURIComponent(voucherCode)}` : '';
    return request<any>(`/invoices/calculate/${sessionId}${params}`);
  },
  processPayment: (data: any) => request<any>('/invoices/pay', { method: 'POST', body: JSON.stringify(data) }),

  // QR Session
  getTableSession: (tableCode: string) => request<any>(`/sessions/table/${tableCode}`),
  getMyActiveSession: () => request<any>('/sessions/my-active'),
  requestWalkIn: (data: { tableCode: string; guestCount: number; branchId?: string }) =>
    request<any>('/sessions/walk-in', { method: 'POST', body: JSON.stringify(data) }),
  requestPayment: (sessionId: string) =>
    request<any>(`/sessions/${sessionId}/request-payment`, { method: 'POST' }),
  callStaff: (tableCode: string, reason?: string) =>
    request<any>(`/sessions/table/${tableCode}/call-staff`, { method: 'POST', body: JSON.stringify({ reason }) }),

  // Inventory
  getIngredients: () => request<any[]>('/inventory/ingredients'),
  getMovements: (ingredientId?: string) =>
    request<any[]>(ingredientId ? `/inventory/movements?ingredientId=${ingredientId}` : '/inventory/movements'),
  addStockMovement: (data: any) => request<any>('/inventory/movements', { method: 'POST', body: JSON.stringify(data) }),

  // Promotions
  getVouchers: () => request<any[]>('/promotions'),
  validateVoucher: (code: string, orderValue: number) =>
    request<any>('/promotions/validate', { method: 'POST', body: JSON.stringify({ code, orderValue }) }),

  // Reports & AI Forecast
  getDashboardSummary: () => request<any>('/reports/summary'),
  getRevenueForecast: () => request<any>('/forecasts/revenue'),
  getIngredientForecast: () => request<any[]>('/forecasts/ingredients'),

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
