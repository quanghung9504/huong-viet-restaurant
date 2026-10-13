const API_BASE = '/api/v1';

export function getToken(): string | null {
  return localStorage.getItem('token');
}

export function setToken(token: string) {
  localStorage.setItem('token', token);
}

export function removeToken() {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
}

export function getCurrentUser() {
  const user = localStorage.getItem('user');
  return user ? JSON.parse(user) : null;
}

export function setCurrentUser(user: any) {
  localStorage.setItem('user', JSON.stringify(user));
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
  getTables: (branchId?: string) => request<any[]>(branchId ? `/tables?branchId=${branchId}` : '/tables'),
  updateTableStatus: (tableId: string, status: string) =>
    request<any>(`/tables/${tableId}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),

  // Reservations
  createReservation: (data: any) => request<any>('/reservations', { method: 'POST', body: JSON.stringify(data) }),
  getReservations: (branchId?: string) =>
    request<any[]>(branchId ? `/reservations?branchId=${branchId}` : '/reservations'),
  lookupReservation: (code: string) => request<any>(`/reservations/lookup/${code}`),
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
};
