export type Permission =
  // Users & Staff
  | 'users.read'
  | 'users.create'
  | 'users.update'
  | 'users.disable'
  | 'users.manage_roles'

  // Branches & Settings
  | 'branches.read'
  | 'branches.manage'
  | 'system.manage'

  // Tables
  | 'tables.read'
  | 'tables.manage'
  | 'tables.update_status'

  // Menu & Prices
  | 'menu.read'
  | 'menu.manage'
  | 'menu.update_price'

  // Reservations
  | 'reservations.read'
  | 'reservations.create'
  | 'reservations.update'
  | 'reservations.cancel'
  | 'reservations.check_in'
  | 'reservations.read_own'
  | 'reservations.create_own'
  | 'reservations.cancel_own'

  // Orders & Sessions
  | 'orders.read'
  | 'orders.create'
  | 'orders.update'
  | 'orders.cancel'
  | 'orders.read_own'
  | 'orders.create_own'

  // Kitchen KDS
  | 'kitchen.read'
  | 'kitchen.update_status'

  // Billing & Payments
  | 'invoices.read'
  | 'invoices.create'
  | 'invoices.adjust'
  | 'invoices.cancel'
  | 'payments.read'
  | 'payments.create'
  | 'payments.refund'
  | 'payments.reconcile'

  // Inventory & BOM
  | 'inventory.read'
  | 'inventory.receive'
  | 'inventory.issue'
  | 'inventory.adjust'

  // Reports, Forecast & Audit
  | 'reports.read'
  | 'reports.export'
  | 'forecasts.read'
  | 'audit_logs.read'

  // Customer Profile
  | 'profile.read_own'
  | 'profile.update_own';

export const ROLE_PERMISSIONS: Record<string, Permission[] | ['*']> = {
  SUPER_ADMIN: ['*'],

  MANAGER: [
    'branches.read',
    'users.read',
    'users.create',
    'users.update',
    'users.disable',
    'tables.read',
    'tables.manage',
    'tables.update_status',
    'menu.read',
    'menu.manage',
    'menu.update_price',
    'reservations.read',
    'reservations.create',
    'reservations.update',
    'reservations.cancel',
    'reservations.check_in',
    'orders.read',
    'orders.create',
    'orders.update',
    'orders.cancel',
    'kitchen.read',
    'kitchen.update_status',
    'invoices.read',
    'invoices.create',
    'invoices.adjust',
    'invoices.cancel',
    'payments.read',
    'payments.create',
    'payments.refund',
    'payments.reconcile',
    'inventory.read',
    'inventory.receive',
    'inventory.issue',
    'inventory.adjust',
    'reports.read',
    'reports.export',
    'forecasts.read',
    'audit_logs.read',
    'profile.read_own',
    'profile.update_own',
  ],

  RECEPTIONIST: [
    'branches.read',
    'tables.read',
    'tables.update_status',
    'reservations.read',
    'reservations.create',
    'reservations.update',
    'reservations.cancel',
    'reservations.check_in',
    'profile.read_own',
    'profile.update_own',
  ],

  WAITER: [
    'branches.read',
    'tables.read',
    'tables.update_status',
    'reservations.read',
    'orders.read',
    'orders.create',
    'orders.update',
    'kitchen.read',
    'profile.read_own',
    'profile.update_own',
  ],

  CHEF: [
    'branches.read',
    'kitchen.read',
    'kitchen.update_status',
    'menu.read',
    'inventory.read',
    'profile.read_own',
    'profile.update_own',
  ],

  CASHIER: [
    'branches.read',
    'tables.read',
    'orders.read',
    'invoices.read',
    'invoices.create',
    'payments.read',
    'payments.create',
    'payments.reconcile',
    'profile.read_own',
    'profile.update_own',
  ],

  INVENTORY_MANAGER: [
    'branches.read',
    'inventory.read',
    'inventory.receive',
    'inventory.issue',
    'inventory.adjust',
    'forecasts.read',
    'profile.read_own',
    'profile.update_own',
  ],

  CUSTOMER: [
    'branches.read',
    'menu.read',
    'reservations.create_own',
    'reservations.read_own',
    'reservations.cancel_own',
    'orders.create_own',
    'orders.read_own',
    'profile.read_own',
    'profile.update_own',
  ],
};

export function hasPermission(role: string, permission: Permission): boolean {
  if (role === 'SUPER_ADMIN') return true;
  const permissions = ROLE_PERMISSIONS[role];
  if (!permissions) return false;
  if ((permissions as any[]).includes('*')) return true;
  return (permissions as Permission[]).includes(permission);
}

export function hasAllPermissions(role: string, permissions: Permission[]): boolean {
  return permissions.every((p) => hasPermission(role, p));
}

export function hasAnyPermission(role: string, permissions: Permission[]): boolean {
  return permissions.some((p) => hasPermission(role, p));
}
