export type UserRole =
  | 'SUPER_ADMIN'
  | 'MANAGER'
  | 'RECEPTIONIST'
  | 'WAITER'
  | 'CHEF'
  | 'CASHIER'
  | 'INVENTORY_MANAGER'
  | 'CUSTOMER';

export interface User {
  id: string;
  email: string;
  fullName: string;
  phone?: string;
  role: UserRole;
  loyaltyPoints?: number;
  membershipTier?: string;
}

export interface Area {
  id: string;
  branchId: string;
  name: string;
  floor: number;
  description?: string;
}

export interface Table {
  id: string;
  branchId: string;
  areaId: string;
  code: string;
  capacity: number;
  status: 'AVAILABLE' | 'OCCUPIED' | 'RESERVED' | 'CLEANING' | 'MAINTENANCE';
  positionX: number;
  positionY: number;
  area?: Area;
  serviceSessions?: any[];
  reservations?: Reservation[];
}

export interface Branch {
  id: string;
  name: string;
  code: string;
  address: string;
  phone: string;
  openTime: string;
  closeTime: string;
  areas?: Area[];
}

export interface MenuItem {
  id: string;
  categoryId: string;
  code: string;
  name: string;
  description?: string;
  imageUrl?: string;
  basePrice: number;
  preparationMinutes: number;
  spiceLevel: number;
  isVegetarian: boolean;
  allergens?: string;
  isFeatured: boolean;
  status: 'AVAILABLE' | 'OUT_OF_STOCK' | 'DISCONTINUED';
}

export interface MenuCategory {
  id: string;
  name: string;
  slug: string;
  displayOrder: number;
  menuItems?: MenuItem[];
}

export interface Reservation {
  id: string;
  reservationCode: string;
  branchId: string;
  tableId?: string | null;
  guestName: string;
  guestPhone: string;
  guestEmail?: string | null;
  guestCount: number;
  reservationTime: string;
  durationMinutes: number;
  status: 'PENDING' | 'CONFIRMED' | 'CHECKED_IN' | 'CANCELLED' | 'NO_SHOW' | 'COMPLETED';
  depositAmount: number;
  depositPaid: boolean;
  specialRequests?: string | null;
  mergedTableIds?: string | null;
  cancellationReason?: string;
  createdAt: string;
  table?: Table;
  branch?: Branch;
}

export interface OrderItem {
  id: string;
  orderId: string;
  menuItemId: string;
  itemName: string;
  itemPrice: number;
  quantity: number;
  variantName?: string | null;
  notes?: string | null;
  status: 'PENDING' | 'COOKING' | 'READY' | 'SERVED' | 'CANCELLED';
  cookingStartedAt?: string;
  readyAt?: string;
  servedAt?: string;
  order?: {
    orderNumber: string;
    table?: { code: string };
    session?: {
      table?: { code: string };
    };
  };
}

export interface Order {
  id: string;
  sessionId: string;
  orderNumber: string;
  status: 'PENDING' | 'IN_PROGRESS' | 'SERVED' | 'CANCELLED';
  totalEstimatedAmount: number;
  createdAt: string;
  orderItems?: OrderItem[];
  items?: OrderItem[];
  tableCode?: string;
}

export interface ServiceSession {
  id: string;
  branchId: string;
  tableId: string;
  openedById: string;
  sessionToken: string;
  status: 'OPEN' | 'PAYMENT_PENDING' | 'CLOSED';
  guestCount: number;
  openedAt: string;
  closedAt?: string | null;
  table?: Table;
  orders?: Order[];
}

export interface Invoice {
  id: string;
  sessionId: string;
  invoiceNumber: string;
  subtotal: number;
  taxAmount: number;
  serviceFeeAmount: number;
  discountAmount: number;
  depositDeducted: number;
  finalAmount: number;
  status: 'PENDING' | 'PAID' | 'CANCELLED' | 'REFUNDED';
  paymentMethod: string;
  paidAt?: string;
}

export interface Ingredient {
  id: string;
  code: string;
  name: string;
  unit: string;
  currentStock: number;
  minStockAlert: number;
  costPrice: number;
  isLowStock?: boolean;
  expiryDate?: string | null;
  expiryStatus?: 'OK' | 'NEAR_EXPIRY' | 'EXPIRED';
}

export interface InventoryMovement {
  id: string;
  ingredientId: string;
  type: 'IMPORT' | 'EXPORT_RECIPE' | 'EXPORT_SPOILAGE' | 'ADJUSTMENT';
  quantity: number;
  balanceAfter: number;
  unitPrice?: number;
  reason?: string;
  createdAt: string;
  ingredient?: Ingredient;
}

export interface Voucher {
  id: string;
  code: string;
  description: string;
  discountPercent?: number;
  discountAmount?: number;
  maxDiscount?: number;
  minOrderValue: number;
}
