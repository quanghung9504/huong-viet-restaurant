import { prisma, isPersistentDatabaseRequired } from '../../lib/prisma.js';
import { hasPermission } from '../../lib/permissions.js';
import { logger } from '../../lib/logger.js';
import { TokenPayload } from '../../lib/jwt.js';

export interface SearchResultItem {
  id: string;
  type: 'feature' | 'table' | 'reservation' | 'menu' | 'order' | 'invoice' | 'user';
  title: string;
  subtitle?: string;
  description?: string;
  path: string;
  badge?: string;
  badgeColor?: string;
  meta?: Record<string, any>;
}

export interface SearchResponse {
  query: string;
  total: number;
  groups: {
    features: SearchResultItem[];
    tables: SearchResultItem[];
    reservations: SearchResultItem[];
    menuItems: SearchResultItem[];
    orders: SearchResultItem[];
    invoices: SearchResultItem[];
    users: SearchResultItem[];
  };
}

// Danh mục chức năng hệ thống có RBAC phân quyền chặt chẽ
const SYSTEM_FEATURES = [
  {
    title: 'Trang Chủ Nhà Hàng',
    description: 'Giới thiệu thương hiệu Hương Việt, phong vị ẩm thực và thông tin liên hệ',
    keywords: ['home', 'trang chu', 'gioi thieu', 'nha hang', 'lien he', 'huong viet'],
    path: '/',
    roles: ['*'],
  },
  {
    title: 'Thực Đơn & Bảng Giá',
    description: 'Xem toàn bộ các món ăn đặc sắc, hình ảnh và giá niêm yết',
    keywords: ['thuc don', 'menu', 'mon an', 'gia', 'khai vi', 'mon chinh', 'do uong'],
    path: '/menu',
    roles: ['*'],
  },
  {
    title: 'Đặt Bàn Trực Tuyến',
    description: 'Khách hàng đặt bàn giữ chỗ online với thời gian và số lượng khách tùy chọn',
    keywords: ['dat ban', 'booking', 'reservation', 'giu cho', 'tiec'],
    path: '/reservation',
    roles: ['*'],
  },
  {
    title: 'Tra Cứu Đặt Bàn',
    description: 'Kiểm tra trạng thái đặt bàn bằng mã đặt chỗ hoặc số điện thoại',
    keywords: ['tra cuu', 'lookup', 'kiem tra dat ban', 'ma dat ban'],
    path: '/lookup',
    roles: ['*'],
  },
  {
    title: 'Gọi Món Tại Bàn',
    description: 'Trang tự gọi món dành cho thực khách quét mã hoặc chọn bàn ăn',
    keywords: ['goi mon', 'order', 'self order', 'order tai ban', 'menu qr', 'qr'],
    path: '/order',
    roles: ['*'],
  },
  {
    title: 'Cổng Thông Tin Khách Hàng',
    description: 'Xem lịch sử đặt bàn, đơn gọi món và tích điểm thành viên',
    keywords: ['khach hang', 'customer', 'lich su', 'tich diem', 'thanh vien', 'portal'],
    path: '/customer',
    roles: ['CUSTOMER', 'SUPER_ADMIN'],
  },
  {
    title: 'Sơ Đồ Bàn Nhà Hàng',
    description: 'Sơ đồ bàn trực quan 2D theo khu vực, trạng thái thời gian thực và tiếp nhận đặt bàn',
    keywords: ['so do ban', 'ban an', 'reception', 'le tan', 'khu vuc', '2d map', 'table map'],
    path: '/reception',
    roles: ['SUPER_ADMIN', 'MANAGER', 'ADMIN', 'RESTAURANT_MANAGER', 'RECEPTIONIST'],
  },
  {
    title: 'Quản Lý Bồi Bàn & Phục Vụ (Waiter)',
    description: 'Điều phối gọi món tại bàn, gửi đơn vào bếp và theo dõi trạng thái món',
    keywords: ['boi ban', 'waiter', 'phuc vu', 'goi mon', 'don hang'],
    path: '/waiter',
    roles: ['SUPER_ADMIN', 'MANAGER', 'ADMIN', 'RESTAURANT_MANAGER', 'WAITER'],
  },
  {
    title: 'Màn Hình Bếp KDS (Kitchen Display System)',
    description: 'Điều phối chế biến món ăn thời gian thực theo thứ tự order',
    keywords: ['bep', 'kitchen', 'kds', 'che bien', 'nau', 'dau bep', 'chef'],
    path: '/kitchen',
    roles: ['SUPER_ADMIN', 'MANAGER', 'ADMIN', 'RESTAURANT_MANAGER', 'CHEF', 'KITCHEN_STAFF'],
  },
  {
    title: 'Thu Ngân & Thanh Toán POS (Cashier)',
    description: 'Lập hóa đơn thanh toán, áp dụng voucher khuyến mãi và in phiếu thu',
    keywords: ['thu ngan', 'cashier', 'pos', 'hoa don', 'thanh toan', 'vnpay', 'momo', 'tien mat'],
    path: '/cashier',
    roles: ['SUPER_ADMIN', 'MANAGER', 'ADMIN', 'RESTAURANT_MANAGER', 'CASHIER'],
  },
  {
    title: 'Quản Lý Kho & Nhập Xuất Nguyên Liệu',
    description: 'Theo dõi tồn kho, cảnh báo mức tối thiểu và ghi nhận nhập xuất kho',
    keywords: ['kho', 'inventory', 'nguyen lieu', 'nhap kho', 'xuat kho', 'ton kho', 'bom'],
    path: '/inventory',
    roles: ['SUPER_ADMIN', 'MANAGER', 'ADMIN', 'RESTAURANT_MANAGER', 'INVENTORY_MANAGER'],
  },
  {
    title: 'Dashboard Quản Trị Nhà Hàng',
    description: 'Tổng quan doanh thu, số lượng đơn hàng, công suất bàn và phân tích kinh doanh',
    keywords: ['admin', 'dashboard', 'quan tri', 'doanh thu', 'bao cao', 'thong ke'],
    path: '/admin',
    roles: ['SUPER_ADMIN', 'MANAGER', 'ADMIN', 'RESTAURANT_MANAGER'],
  },
  {
    title: 'Dự Báo AI Doanh Thu & Nguyên Liệu',
    description: 'Mô hình AI dự báo nhu cầu khách hàng, doanh thu và định lượng mua sắm',
    keywords: ['ai', 'du bao', 'forecast', 'du bao doanh thu', 'tri tue nhan tao', 'machine learning'],
    path: '/admin/forecast',
    roles: ['SUPER_ADMIN', 'MANAGER', 'ADMIN', 'RESTAURANT_MANAGER', 'INVENTORY_MANAGER'],
  },
  {
    title: 'Quản Lý Khuyến Mãi & Voucher',
    description: 'Thiết lập mã giảm giá, chương trình ưu đãi và điều kiện áp dụng',
    keywords: ['khuyen mai', 'voucher', 'giam gia', 'promotion', 'ma giam gia'],
    path: '/admin/promotions',
    roles: ['SUPER_ADMIN', 'MANAGER', 'ADMIN', 'RESTAURANT_MANAGER'],
  },
  {
    title: 'Quản Lý Thực Đơn & Định Lượng Món (BOM)',
    description: 'Chỉnh sửa món ăn, danh mục, giá bán và công thức định lượng nguyên liệu',
    keywords: ['quan ly thuc don', 'menu management', 'bom', 'cong thuc', 'mon an admin'],
    path: '/admin/menu',
    roles: ['SUPER_ADMIN', 'MANAGER', 'ADMIN', 'RESTAURANT_MANAGER'],
  },
  {
    title: 'Phân Ca Làm Việc Nhân Viên (Shifts)',
    description: 'Lập lịch phân ca làm việc theo tuần cho nhân sự các bộ phận',
    keywords: ['phan ca', 'ca lam viec', 'shift', 'lich lam', 'nhan su', 'cham cong'],
    path: '/admin/shifts',
    roles: ['SUPER_ADMIN', 'MANAGER', 'ADMIN', 'RESTAURANT_MANAGER'],
  },
  {
    title: 'Super Admin Command Center',
    description: 'Trung tâm quản trị toàn bộ cụm chi nhánh, phân quyền người dùng và audit logs',
    keywords: ['super admin', 'he thong', 'chi nhanh', 'nguoi dung', 'users', 'audit log'],
    path: '/super-admin',
    roles: ['SUPER_ADMIN'],
  },
  {
    title: 'Quản Lý Người Dùng & Nhân Sự',
    description: 'Quản trị danh sách nhân viên, tài khoản đăng nhập và cấp quyền hệ thống',
    keywords: ['nhan vien', 'staff', 'tai khoan', 'users', 'phan quyen'],
    path: '/admin/staff',
    roles: ['SUPER_ADMIN'],
  },
];

export class SearchService {
  async search(rawQuery: string, user?: TokenPayload): Promise<SearchResponse> {
    const q = rawQuery.trim();
    if (!q) {
      return {
        query: '',
        total: 0,
        groups: {
          features: [],
          tables: [],
          reservations: [],
          menuItems: [],
          orders: [],
          invoices: [],
          users: [],
        },
      };
    }

    const role = user?.role || 'GUEST';
    const isSuperAdmin = role === 'SUPER_ADMIN';
    const branchId = user?.branchId;

    const lowerQ = q.toLowerCase();

    // 1. TÌM KIẾM CHỨC NĂNG (FEATURES)
    const matchedFeatures: SearchResultItem[] = SYSTEM_FEATURES.filter((feat) => {
      // Kiểm tra quyền truy cập route
      const hasAccess =
        feat.roles.includes('*') ||
        isSuperAdmin ||
        (role !== 'GUEST' && feat.roles.includes(role));
      if (!hasAccess) return false;

      // So khớp từ khóa
      const titleMatch = feat.title.toLowerCase().includes(lowerQ);
      const descMatch = feat.description.toLowerCase().includes(lowerQ);
      const kwMatch = feat.keywords.some((k) => k.includes(lowerQ) || lowerQ.includes(k));
      return titleMatch || descMatch || kwMatch;
    }).slice(0, 6).map((feat) => ({
      id: `feat-${feat.path}`,
      type: 'feature',
      title: feat.title,
      description: feat.description,
      path: feat.path,
      badge: 'Chức năng',
      badgeColor: 'bg-stone-100 text-stone-800',
    }));

    // 2. TÌM BÀN ĂN (TABLES)
    let matchedTables: SearchResultItem[] = [];
    try {
      const tableWhere: any = {
        isActive: true,
        OR: [
          { code: { contains: q, mode: 'insensitive' } },
          { area: { name: { contains: q, mode: 'insensitive' } } },
        ],
      };
      if (branchId && !isSuperAdmin) {
        tableWhere.branchId = branchId;
      }

      const tables = await prisma.restaurantTable.findMany({
        where: tableWhere,
        include: { area: true },
        take: 6,
        orderBy: { code: 'asc' },
      });

      const statusMap: Record<string, { label: string; color: string }> = {
        AVAILABLE: { label: 'Trống sẵn sàng', color: 'bg-emerald-100 text-emerald-800' },
        OCCUPIED: { label: 'Đang dùng bữa', color: 'bg-amber-100 text-amber-800' },
        RESERVED: { label: 'Đã đặt trước', color: 'bg-blue-100 text-blue-800' },
        CLEANING: { label: 'Đang dọn dẹp', color: 'bg-purple-100 text-purple-800' },
        MAINTENANCE: { label: 'Bảo trì', color: 'bg-stone-200 text-stone-700' },
      };

      matchedTables = tables.map((t) => {
        const statusInfo = statusMap[t.status] || { label: t.status, color: 'bg-stone-100 text-stone-700' };
        return {
          id: t.id,
          type: 'table',
          title: `Bàn ${t.code}`,
          subtitle: `${t.area?.name || 'Sảnh'} • ${t.capacity} chỗ ngồi`,
          path: `/reception?table=${t.code}`,
          badge: statusInfo.label,
          badgeColor: statusInfo.color,
          meta: { code: t.code, capacity: t.capacity, status: t.status, area: t.area?.name },
        };
      });
    } catch (err: any) {
      if (isPersistentDatabaseRequired()) throw err;
      logger.warn('Search tables failed: ' + err.message);
    }

    // 3. TÌM ĐẶT BÀN (RESERVATIONS)
    let matchedReservations: SearchResultItem[] = [];
    const canReadReservations =
      isSuperAdmin || hasPermission(role, 'reservations.read');
    const isCustomer = role === 'CUSTOMER';

    if (canReadReservations || isCustomer) {
      try {
        const resWhere: any = {};
        if (branchId && !isSuperAdmin) {
          resWhere.branchId = branchId;
        }

        if (canReadReservations) {
          resWhere.OR = [
            { reservationCode: { contains: q, mode: 'insensitive' } },
            { guestName: { contains: q, mode: 'insensitive' } },
            { guestPhone: { contains: q } },
          ];
        } else if (isCustomer && user?.userId) {
          // Khách hàng chỉ tìm thấy đặt bàn của chính mình
          resWhere.userId = user.userId;
          resWhere.OR = [
            { reservationCode: { contains: q, mode: 'insensitive' } },
          ];
        }

        const resList = await prisma.reservation.findMany({
          where: resWhere,
          include: { table: true },
          take: 6,
          orderBy: { reservationTime: 'desc' },
        });

        const resStatusMap: Record<string, { label: string; color: string }> = {
          PENDING: { label: 'Chờ duyệt', color: 'bg-yellow-100 text-yellow-800' },
          CONFIRMED: { label: 'Đã xác nhận', color: 'bg-blue-100 text-blue-800' },
          CHECKED_IN: { label: 'Đã vào bàn', color: 'bg-emerald-100 text-emerald-800' },
          COMPLETED: { label: 'Hoàn tất', color: 'bg-stone-100 text-stone-700' },
          CANCELLED: { label: 'Đã hủy', color: 'bg-red-100 text-red-700' },
        };

        matchedReservations = resList.map((r) => {
          const st = resStatusMap[r.status] || { label: r.status, color: 'bg-stone-100 text-stone-700' };
          const timeStr = new Date(r.reservationTime).toLocaleTimeString('vi-VN', {
            hour: '2-digit',
            minute: '2-digit',
          });
          const dateStr = new Date(r.reservationTime).toLocaleDateString('vi-VN');

          return {
            id: r.id,
            type: 'reservation',
            title: `${r.reservationCode} — ${r.guestName}`,
            subtitle: `${r.guestCount} khách • ${timeStr} ${dateStr} • Bàn: ${r.table?.code || 'Chưa gán'}`,
            path: canReadReservations ? `/reception?search=${r.reservationCode}` : `/lookup?code=${r.reservationCode}`,
            badge: st.label,
            badgeColor: st.color,
            meta: { code: r.reservationCode, guestName: r.guestName, status: r.status },
          };
        });
      } catch (err: any) {
        if (isPersistentDatabaseRequired()) throw err;
        logger.warn('Search reservations failed: ' + err.message);
      }
    }

    // 4. TÌM THỰC ĐƠN (MENU ITEMS) - Công khai cho tất cả, lọc bỏ fixture synthetic ITEM-*
    let matchedMenuItems: SearchResultItem[] = [];
    try {
      const items = await prisma.menuItem.findMany({
        where: {
          NOT: { code: { startsWith: 'ITEM-' } },
          OR: [
            { name: { contains: q, mode: 'insensitive' } },
            { code: { contains: q, mode: 'insensitive' } },
            { category: { name: { contains: q, mode: 'insensitive' } } },
          ],
        },
        include: { category: true },
        take: 6,
        orderBy: { name: 'asc' },
      });

      matchedMenuItems = items.map((item) => ({
        id: item.id,
        type: 'menu',
        title: item.name,
        subtitle: `${item.category?.name || 'Món ăn'} • ${new Intl.NumberFormat('vi-VN').format(Number(item.basePrice))} đ`,
        description: item.description || undefined,
        path: `/menu?item=${encodeURIComponent(item.code)}`,
        badge: item.code,
        badgeColor: 'bg-amber-100 text-amber-800',
        meta: {
          code: item.code,
          price: Number(item.basePrice),
          category: item.category?.name,
          imageUrl: item.imageUrl,
          status: item.status,
        },
      }));
    } catch (err: any) {
      if (isPersistentDatabaseRequired()) throw err;
      logger.warn('Search menu items failed: ' + err.message);
    }

    // 5. TÌM ĐƠN HÀNG (ORDERS) - Yêu cầu quyền orders.read
    let matchedOrders: SearchResultItem[] = [];
    const canReadOrders = isSuperAdmin || hasPermission(role, 'orders.read');
    if (canReadOrders) {
      try {
        const orderWhere: any = {
          OR: [
            { orderNumber: { contains: q, mode: 'insensitive' } },
            { session: { table: { code: { contains: q, mode: 'insensitive' } } } },
          ],
        };
        if (branchId && !isSuperAdmin) {
          orderWhere.session = { branchId };
        }

        const orders = await prisma.order.findMany({
          where: orderWhere,
          include: {
            session: {
              include: { table: true },
            },
            orderItems: true,
          },
          take: 6,
          orderBy: { createdAt: 'desc' },
        });

        const orderStatusMap: Record<string, { label: string; color: string }> = {
          PENDING: { label: 'Chờ duyệt', color: 'bg-yellow-100 text-yellow-800' },
          IN_PROGRESS: { label: 'Đang nấu', color: 'bg-blue-100 text-blue-800' },
          SERVED: { label: 'Đã phục vụ', color: 'bg-emerald-100 text-emerald-800' },
          CANCELLED: { label: 'Đã hủy', color: 'bg-red-100 text-red-700' },
        };

        matchedOrders = orders.map((o) => {
          const st = orderStatusMap[o.status] || { label: o.status, color: 'bg-stone-100 text-stone-700' };
          const tbl = o.session?.table?.code ? `Bàn ${o.session.table.code}` : 'Mang đi/Khác';
          const totalStr = new Intl.NumberFormat('vi-VN').format(Number(o.totalEstimatedAmount)) + ' đ';

          return {
            id: o.id,
            type: 'order',
            title: `Đơn ${o.orderNumber} (${tbl})`,
            subtitle: `${o.orderItems.length} món • ${totalStr}`,
            path: `/waiter?order=${o.orderNumber}`,
            badge: st.label,
            badgeColor: st.color,
            meta: { orderNumber: o.orderNumber, status: o.status, total: Number(o.totalEstimatedAmount) },
          };
        });
      } catch (err: any) {
        if (isPersistentDatabaseRequired()) throw err;
        logger.warn('Search orders failed: ' + err.message);
      }
    }

    // 6. TÌM HÓA ĐƠN (INVOICES) - Yêu cầu quyền invoices.read / payments.read
    let matchedInvoices: SearchResultItem[] = [];
    const canReadInvoices =
      isSuperAdmin || hasPermission(role, 'invoices.read') || hasPermission(role, 'payments.read');
    if (canReadInvoices) {
      try {
        const invWhere: any = {
          OR: [
            { invoiceNumber: { contains: q, mode: 'insensitive' } },
            { session: { table: { code: { contains: q, mode: 'insensitive' } } } },
          ],
        };
        if (branchId && !isSuperAdmin) {
          invWhere.session = { branchId };
        }

        const invoices = await prisma.invoice.findMany({
          where: invWhere,
          include: {
            session: {
              include: { table: true },
            },
          },
          take: 6,
          orderBy: { createdAt: 'desc' },
        });

        const invoiceStatusMap: Record<string, { label: string; color: string }> = {
          PENDING: { label: 'Chờ thanh toán', color: 'bg-amber-100 text-amber-800' },
          PAID: { label: 'Đã thanh toán', color: 'bg-emerald-100 text-emerald-800' },
          CANCELLED: { label: 'Đã hủy', color: 'bg-red-100 text-red-700' },
          REFUNDED: { label: 'Đã hoàn tiền', color: 'bg-purple-100 text-purple-800' },
        };

        matchedInvoices = invoices.map((inv) => {
          const st = invoiceStatusMap[inv.status] || { label: inv.status, color: 'bg-stone-100 text-stone-700' };
          const tbl = inv.session?.table?.code ? `Bàn ${inv.session.table.code}` : '';
          const amountStr = new Intl.NumberFormat('vi-VN').format(Number(inv.finalAmount)) + ' đ';

          return {
            id: inv.id,
            type: 'invoice',
            title: `Hóa đơn ${inv.invoiceNumber}`,
            subtitle: `${tbl ? tbl + ' • ' : ''}${amountStr} • ${inv.paymentMethod}`,
            path: `/cashier?invoice=${inv.invoiceNumber}`,
            badge: st.label,
            badgeColor: st.color,
            meta: { invoiceNumber: inv.invoiceNumber, amount: Number(inv.finalAmount), status: inv.status },
          };
        });
      } catch (err: any) {
        if (isPersistentDatabaseRequired()) throw err;
        logger.warn('Search invoices failed: ' + err.message);
      }
    }

    // 7. TÌM NHÂN VIÊN / NGƯỜI DÙNG (USERS) - Yêu cầu quyền users.read
    let matchedUsers: SearchResultItem[] = [];
    const canReadUsers = isSuperAdmin || hasPermission(role, 'users.read');
    if (canReadUsers) {
      try {
        const userWhere: any = {
          OR: [
            { fullName: { contains: q, mode: 'insensitive' } },
            { email: { contains: q, mode: 'insensitive' } },
            { phone: { contains: q } },
          ],
        };
        if (branchId && !isSuperAdmin) {
          userWhere.branchId = branchId;
        }

        const users = await prisma.user.findMany({
          where: userWhere,
          include: { branch: true },
          take: 6,
          orderBy: { fullName: 'asc' },
        });

        const roleDisplay: Record<string, string> = {
          SUPER_ADMIN: 'Super Admin',
          MANAGER: 'Quản Lý',
          RECEPTIONIST: 'Lễ Tân',
          WAITER: 'Bồi Bàn',
          CHEF: 'Bếp Trưởng',
          CASHIER: 'Thu Ngân',
          INVENTORY_MANAGER: 'Thủ Kho',
          CUSTOMER: 'Khách Hàng',
        };

        matchedUsers = users.map((u) => ({
          id: u.id,
          type: 'user',
          title: u.fullName || u.email,
          subtitle: `${u.email} • ${u.phone || 'Chưa có SĐT'}${u.branch ? ` • ${u.branch.name}` : ''}`,
          path: isSuperAdmin ? `/super-admin?user=${u.id}` : `/admin?user=${u.id}`,
          badge: roleDisplay[u.role] || u.role,
          badgeColor: 'bg-indigo-100 text-indigo-800',
          meta: { email: u.email, role: u.role, fullName: u.fullName },
        }));
      } catch (err: any) {
        if (isPersistentDatabaseRequired()) throw err;
        logger.warn('Search users failed: ' + err.message);
      }
    }

    const total =
      matchedFeatures.length +
      matchedTables.length +
      matchedReservations.length +
      matchedMenuItems.length +
      matchedOrders.length +
      matchedInvoices.length +
      matchedUsers.length;

    return {
      query: q,
      total,
      groups: {
        features: matchedFeatures,
        tables: matchedTables,
        reservations: matchedReservations,
        menuItems: matchedMenuItems,
        orders: matchedOrders,
        invoices: matchedInvoices,
        users: matchedUsers,
      },
    };
  }
}

export const searchService = new SearchService();
