import {
  Home,
  BookOpen,
  CalendarCheck,
  Search,
  UtensilsCrossed,
  User,
  MapPin,
  ChefHat,
  Receipt,
  Boxes,
  LayoutDashboard,
  Sparkles,
  Ticket,
  Calendar,
  ShieldCheck,
  Users,
} from 'lucide-react';

export interface NavItemConfig {
  to: string;
  label: string;
  icon: any;
  badge?: string;
  allowedRoles: string[]; // Danh sách roles được phép; ['*'] nếu dùng cho public / guest
  exact?: boolean;
}

export interface NavCategoryConfig {
  id: string;
  title: string;
  allowedRoles: string[];
  items: NavItemConfig[];
}

/**
 * Danh sách toàn bộ nhóm Menu điều hướng theo phân hệ RBAC
 */
export const ALL_NAVIGATION_CATEGORIES: NavCategoryConfig[] = [
  // 1. DÀNH CHO KHÁCH HÀNG & KHÁCH VÃNG LAI (PUBLIC)
  {
    id: 'public_explore',
    title: 'Khám Phá Hương Việt',
    allowedRoles: ['GUEST', 'CUSTOMER'],
    items: [
      { to: '/', label: 'Trang chủ', icon: Home, allowedRoles: ['GUEST', 'CUSTOMER'], exact: true },
      { to: '/menu', label: 'Thực đơn & Giá', icon: BookOpen, allowedRoles: ['GUEST', 'CUSTOMER'] },
      { to: '/reservation', label: 'Đặt bàn trực tuyến', icon: CalendarCheck, allowedRoles: ['GUEST', 'CUSTOMER'] },
      { to: '/lookup', label: 'Tra cứu đặt bàn', icon: Search, allowedRoles: ['GUEST', 'CUSTOMER'] },
      { to: '/order', label: 'Gọi món tại bàn', icon: UtensilsCrossed, allowedRoles: ['GUEST', 'CUSTOMER'] },
    ],
  },

  // 2. TÀI KHOẢN KHÁCH HÀNG THÀNH VIÊN
  {
    id: 'customer_portal',
    title: 'Tài Khoản Thực Khách',
    allowedRoles: ['CUSTOMER'],
    items: [
      {
        to: '/customer',
        label: 'Cổng thông tin thành viên',
        icon: User,
        badge: 'Ưu đãi & Điểm',
        allowedRoles: ['CUSTOMER'],
      },
    ],
  },

  // 3. TIẾP ĐÓN & ĐẶT BÀN (RECEPTIONIST)
  {
    id: 'reception_hub',
    title: 'Tiếp Đón & Đặt Bàn',
    allowedRoles: ['RECEPTIONIST'],
    items: [
      {
        to: '/reception',
        label: 'Sơ đồ bàn & Đón khách',
        icon: MapPin,
        badge: '2D Live',
        allowedRoles: ['RECEPTIONIST'],
      },
      {
        to: '/reservation',
        label: 'Tiếp nhận đặt bàn mới',
        icon: CalendarCheck,
        allowedRoles: ['RECEPTIONIST'],
      },
      {
        to: '/lookup',
        label: 'Tra cứu thông tin đặt bàn',
        icon: Search,
        allowedRoles: ['RECEPTIONIST'],
      },
    ],
  },

  // 4. PHỤC VỤ BÀN (WAITER)
  {
    id: 'waiter_hub',
    title: 'Phục Vụ Bàn',
    allowedRoles: ['WAITER'],
    items: [
      {
        to: '/waiter',
        label: 'Bồi bàn phục vụ',
        icon: UtensilsCrossed,
        badge: 'Tại Bàn',
        allowedRoles: ['WAITER'],
      },
      {
        to: '/reception',
        label: 'Sơ đồ bàn phục vụ',
        icon: MapPin,
        badge: '2D',
        allowedRoles: ['WAITER'],
      },
    ],
  },

  // 5. BẾP KDS (CHEF)
  {
    id: 'kitchen_hub',
    title: 'Bếp Nấu KDS',
    allowedRoles: ['CHEF', 'KITCHEN_STAFF'],
    items: [
      {
        to: '/kitchen',
        label: 'Màn hình Bếp KDS',
        icon: ChefHat,
        badge: 'Live',
        allowedRoles: ['CHEF', 'KITCHEN_STAFF'],
      },
    ],
  },

  // 6. THU NGÂN POS (CASHIER)
  {
    id: 'cashier_hub',
    title: 'Thu Ngân POS',
    allowedRoles: ['CASHIER'],
    items: [
      {
        to: '/cashier',
        label: 'Thu ngân & Tính tiền',
        icon: Receipt,
        badge: 'POS',
        allowedRoles: ['CASHIER'],
      },
    ],
  },

  // 7. QUẢN LÝ KHO & BOM (INVENTORY)
  {
    id: 'inventory_hub',
    title: 'Quản Lý Kho & BOM',
    allowedRoles: ['INVENTORY_MANAGER', 'INVENTORY_STAFF'],
    items: [
      {
        to: '/inventory',
        label: 'Tồn kho & Định lượng BOM',
        icon: Boxes,
        badge: 'Kho',
        allowedRoles: ['INVENTORY_MANAGER', 'INVENTORY_STAFF'],
      },
      {
        to: '/admin/forecast',
        label: 'Dự báo nhu cầu AI',
        icon: Sparkles,
        badge: 'AI',
        allowedRoles: ['INVENTORY_MANAGER', 'INVENTORY_STAFF'],
      },
    ],
  },

  // 8. TRA CỨU CHUNG CHO NHÂN VIÊN VẬN HÀNH (Staff Reference)
  {
    id: 'staff_reference',
    title: 'Tra Cứu Thực Đơn',
    allowedRoles: ['RECEPTIONIST', 'WAITER', 'CHEF', 'KITCHEN_STAFF', 'CASHIER', 'INVENTORY_MANAGER', 'INVENTORY_STAFF'],
    items: [
      {
        to: '/menu',
        label: 'Thực đơn & Bảng giá niêm yết',
        icon: BookOpen,
        allowedRoles: ['RECEPTIONIST', 'WAITER', 'CHEF', 'KITCHEN_STAFF', 'CASHIER', 'INVENTORY_MANAGER', 'INVENTORY_STAFF'],
      },
    ],
  },

  // 9. QUẢN LÝ CHI NHÁNH & BÁO CÁO (MANAGER)
  {
    id: 'manager_overview',
    title: 'Quản Lý & Báo Cáo',
    allowedRoles: ['MANAGER', 'ADMIN', 'RESTAURANT_MANAGER'],
    items: [
      {
        to: '/admin',
        label: 'Dashboard tổng quan chi nhánh',
        icon: LayoutDashboard,
        badge: 'Báo Cáo',
        allowedRoles: ['MANAGER', 'ADMIN', 'RESTAURANT_MANAGER'],
        exact: true,
      },
      {
        to: '/admin/forecast',
        label: 'AI Dự báo doanh thu & kho',
        icon: Sparkles,
        badge: 'AI',
        allowedRoles: ['MANAGER', 'ADMIN', 'RESTAURANT_MANAGER'],
      },
    ],
  },
  {
    id: 'manager_operations',
    title: 'Giám Sát Vận Hành',
    allowedRoles: ['MANAGER', 'ADMIN', 'RESTAURANT_MANAGER'],
    items: [
      {
        to: '/reception',
        label: 'Sơ đồ bàn & Đặt bàn',
        icon: MapPin,
        badge: '2D',
        allowedRoles: ['MANAGER', 'ADMIN', 'RESTAURANT_MANAGER'],
      },
      {
        to: '/waiter',
        label: 'Giám sát phục vụ bàn',
        icon: UtensilsCrossed,
        allowedRoles: ['MANAGER', 'ADMIN', 'RESTAURANT_MANAGER'],
      },
      {
        to: '/kitchen',
        label: 'Giám sát Bếp KDS',
        icon: ChefHat,
        allowedRoles: ['MANAGER', 'ADMIN', 'RESTAURANT_MANAGER'],
      },
      {
        to: '/cashier',
        label: 'Giám sát Thu ngân POS',
        icon: Receipt,
        allowedRoles: ['MANAGER', 'ADMIN', 'RESTAURANT_MANAGER'],
      },
      {
        to: '/inventory',
        label: 'Giám sát Kho & BOM',
        icon: Boxes,
        allowedRoles: ['MANAGER', 'ADMIN', 'RESTAURANT_MANAGER'],
      },
    ],
  },
  {
    id: 'manager_config',
    title: 'Cấu Hình Vận Hành',
    allowedRoles: ['MANAGER', 'ADMIN', 'RESTAURANT_MANAGER'],
    items: [
      {
        to: '/admin/menu',
        label: 'Quản lý thực đơn & Giá',
        icon: BookOpen,
        allowedRoles: ['MANAGER', 'ADMIN', 'RESTAURANT_MANAGER'],
      },
      {
        to: '/admin/promotions',
        label: 'Quản lý khuyến mãi & Voucher',
        icon: Ticket,
        allowedRoles: ['MANAGER', 'ADMIN', 'RESTAURANT_MANAGER'],
      },
      {
        to: '/admin/shifts',
        label: 'Phân ca nhân viên tuần',
        icon: Calendar,
        allowedRoles: ['MANAGER', 'ADMIN', 'RESTAURANT_MANAGER'],
      },
    ],
  },

  // 10. SUPER ADMIN (QUẢN TRỊ TOÀN HỆ THỐNG)
  {
    id: 'super_admin_core',
    title: 'Quản Trị Hệ Thống',
    allowedRoles: ['SUPER_ADMIN'],
    items: [
      {
        to: '/super-admin',
        label: 'Super Admin Command Center',
        icon: ShieldCheck,
        badge: 'Admin',
        allowedRoles: ['SUPER_ADMIN'],
      },
      {
        to: '/admin/staff',
        label: 'Quản lý nhân sự & Phân quyền',
        icon: Users,
        allowedRoles: ['SUPER_ADMIN'],
      },
      {
        to: '/admin',
        label: 'Báo cáo doanh thu toàn hệ thống',
        icon: LayoutDashboard,
        allowedRoles: ['SUPER_ADMIN'],
        exact: true,
      },
    ],
  },
  {
    id: 'super_admin_config',
    title: 'Cấu Hình & Vận Hành',
    allowedRoles: ['SUPER_ADMIN'],
    items: [
      {
        to: '/admin/menu',
        label: 'Quản lý thực đơn & BOM',
        icon: BookOpen,
        allowedRoles: ['SUPER_ADMIN'],
      },
      {
        to: '/admin/promotions',
        label: 'Quản lý khuyến mãi',
        icon: Ticket,
        allowedRoles: ['SUPER_ADMIN'],
      },
      {
        to: '/admin/shifts',
        label: 'Phân ca làm việc',
        icon: Calendar,
        allowedRoles: ['SUPER_ADMIN'],
      },
      {
        to: '/admin/forecast',
        label: 'Dự báo AI toàn hệ thống',
        icon: Sparkles,
        badge: 'AI',
        allowedRoles: ['SUPER_ADMIN'],
      },
    ],
  },
  {
    id: 'super_admin_operations',
    title: 'Giám Sát Nghiệp Vụ',
    allowedRoles: ['SUPER_ADMIN'],
    items: [
      {
        to: '/reception',
        label: 'Sơ đồ bàn nhà hàng',
        icon: MapPin,
        badge: '2D',
        allowedRoles: ['SUPER_ADMIN'],
      },
      {
        to: '/waiter',
        label: 'Bồi bàn phục vụ',
        icon: UtensilsCrossed,
        allowedRoles: ['SUPER_ADMIN'],
      },
      {
        to: '/kitchen',
        label: 'Bếp KDS',
        icon: ChefHat,
        allowedRoles: ['SUPER_ADMIN'],
      },
      {
        to: '/cashier',
        label: 'Thu ngân POS',
        icon: Receipt,
        allowedRoles: ['SUPER_ADMIN'],
      },
      {
        to: '/inventory',
        label: 'Quản lý kho & BOM',
        icon: Boxes,
        allowedRoles: ['SUPER_ADMIN'],
      },
    ],
  },
];

/**
 * Lọc danh sách menu và nhóm menu cho người dùng cụ thể dựa trên vai trò
 */
export function getNavigationForUser(
  role?: string,
  isAuthenticated: boolean = false
): NavCategoryConfig[] {
  const currentRole = isAuthenticated && role ? role : 'GUEST';

  return ALL_NAVIGATION_CATEGORIES
    .filter((cat) => cat.allowedRoles.includes(currentRole))
    .map((cat) => ({
      ...cat,
      items: cat.items.filter((item) => item.allowedRoles.includes(currentRole)),
    }))
    .filter((cat) => cat.items.length > 0);
}

/**
 * Xác định trang đích mặc định (Landing page) theo từng vai trò nghiệp vụ
 */
export function getDefaultLandingPage(role?: string): string {
  switch (role) {
    case 'SUPER_ADMIN':
      return '/super-admin';
    case 'MANAGER':
    case 'ADMIN':
    case 'RESTAURANT_MANAGER':
      return '/admin';
    case 'RECEPTIONIST':
      return '/reception';
    case 'WAITER':
      return '/waiter';
    case 'CHEF':
    case 'KITCHEN_STAFF':
      return '/kitchen';
    case 'CASHIER':
      return '/cashier';
    case 'INVENTORY_MANAGER':
    case 'INVENTORY_STAFF':
      return '/inventory';
    case 'CUSTOMER':
      return '/customer';
    default:
      return '/';
  }
}

/**
 * Bảng quyền truy cập các Route bảo vệ (Route Guard Mapping)
 */
export const ROUTE_ROLE_PERMISSIONS: Record<string, string[]> = {
  '/customer': ['CUSTOMER', 'SUPER_ADMIN'],
  '/reception': ['SUPER_ADMIN', 'MANAGER', 'ADMIN', 'RESTAURANT_MANAGER', 'RECEPTIONIST', 'WAITER'],
  '/waiter': ['SUPER_ADMIN', 'MANAGER', 'ADMIN', 'RESTAURANT_MANAGER', 'WAITER'],
  '/kitchen': ['SUPER_ADMIN', 'MANAGER', 'ADMIN', 'RESTAURANT_MANAGER', 'CHEF', 'KITCHEN_STAFF'],
  '/cashier': ['SUPER_ADMIN', 'MANAGER', 'ADMIN', 'RESTAURANT_MANAGER', 'CASHIER'],
  '/inventory': ['SUPER_ADMIN', 'MANAGER', 'ADMIN', 'RESTAURANT_MANAGER', 'INVENTORY_MANAGER', 'INVENTORY_STAFF'],
  '/super-admin': ['SUPER_ADMIN'],
  '/admin': ['SUPER_ADMIN', 'MANAGER', 'ADMIN', 'RESTAURANT_MANAGER'],
  '/admin/forecast': ['SUPER_ADMIN', 'MANAGER', 'ADMIN', 'RESTAURANT_MANAGER', 'INVENTORY_MANAGER', 'INVENTORY_STAFF'],
  '/admin/promotions': ['SUPER_ADMIN', 'MANAGER', 'ADMIN', 'RESTAURANT_MANAGER'],
  '/admin/menu': ['SUPER_ADMIN', 'MANAGER', 'ADMIN', 'RESTAURANT_MANAGER'],
  '/admin/shifts': ['SUPER_ADMIN', 'MANAGER', 'ADMIN', 'RESTAURANT_MANAGER'],
  '/admin/reservations': ['SUPER_ADMIN', 'MANAGER', 'ADMIN', 'RESTAURANT_MANAGER', 'RECEPTIONIST'],
  '/admin/orders': ['SUPER_ADMIN', 'MANAGER', 'ADMIN', 'RESTAURANT_MANAGER', 'WAITER'],
  '/admin/invoices': ['SUPER_ADMIN', 'MANAGER', 'ADMIN', 'RESTAURANT_MANAGER', 'CASHIER'],
  '/admin/reports': ['SUPER_ADMIN', 'MANAGER', 'ADMIN', 'RESTAURANT_MANAGER'],
  '/admin/staff': ['SUPER_ADMIN'],
  '/admin/users': ['SUPER_ADMIN'],
};

/**
 * Kiểm tra xem một vai trò có quyền truy cập vào một route cụ thể hay không
 */
export function canRoleAccessRoute(role: string | undefined, path: string): boolean {
  // Chuẩn hóa path loại bỏ trailing slash hoặc query
  const cleanPath = path.split('?')[0].replace(/\/+$/, '') || '/';

  // Các route công khai: ai cũng vào được
  const publicRoutes = ['/', '/menu', '/reservation', '/lookup', '/order', '/qr-order', '/login', '/register', '/forbidden'];
  if (publicRoutes.includes(cleanPath)) {
    return true;
  }

  if (!role) return false;
  if (role === 'SUPER_ADMIN') return true;

  const allowedRoles = ROUTE_ROLE_PERMISSIONS[cleanPath];
  if (!allowedRoles) {
    // Route không có trong cấu hình bảo vệ đặc thù: kiểm tra tiền tố /admin
    if (cleanPath.startsWith('/admin')) {
      return ['SUPER_ADMIN', 'MANAGER', 'ADMIN', 'RESTAURANT_MANAGER'].includes(role);
    }
    return true;
  }

  return allowedRoles.includes(role);
}

/**
 * Chuyển đổi mã vai trò sang tên tiếng Việt chuẩn hóa
 */
export function getRoleDisplayName(role?: string): string {
  const map: Record<string, string> = {
    SUPER_ADMIN: 'Super Admin (Quản Trị)',
    MANAGER: 'Quản Lý Chi Nhánh',
    RECEPTIONIST: 'Lễ Tân Tiếp Đón',
    WAITER: 'Bồi Bàn Phục Vụ',
    CHEF: 'Bếp Trưởng Điều Hành',
    CASHIER: 'Thu Ngân POS',
    INVENTORY_MANAGER: 'Quản Lý Kho & BOM',
    CUSTOMER: 'Khách Hàng Thành Viên',
  };
  return (role && map[role]) || role || 'Khách vãng lai';
}
