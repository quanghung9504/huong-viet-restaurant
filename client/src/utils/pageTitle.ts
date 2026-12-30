/**
 * Tiện ích quản lý tiêu đề và metadata cho từng trang trong hệ thống.
 * Đảm bảo mọi tab trình duyệt đều có định danh rõ ràng theo chuẩn: <Tên Trang> | Restaurant System
 */

export const SYSTEM_NAME = 'Hương Việt – Ẩm thực Tinh hoa';
export const SYSTEM_NAME_VI = 'Hệ thống quản lý nhà hàng và đặt bàn trực tuyến';
export const SYSTEM_SHORT_NAME = 'Hương Việt';

export interface RouteMeta {
  title: string;
  description: string;
}

export const ROUTE_TITLE_MAP: Record<string, RouteMeta> = {
  '/': {
    title: `Trang chủ | ${SYSTEM_SHORT_NAME}`,
    description: 'Trang chủ Hệ thống quản lý nhà hàng và đặt bàn trực tuyến Hương Việt.',
  },
  '/menu': {
    title: `Thực đơn | ${SYSTEM_SHORT_NAME}`,
    description: 'Khám phá thực đơn phong phú với các món ăn truyền thống và hiện đại đặc sắc.',
  },
  '/reservation': {
    title: `Đặt bàn | ${SYSTEM_SHORT_NAME}`,
    description: 'Đặt bàn trực tuyến nhanh chóng, chọn không gian sảnh trệt, sân vườn hoặc phòng VIP.',
  },
  '/lookup': {
    title: `Tra cứu đặt bàn | ${SYSTEM_SHORT_NAME}`,
    description: 'Tra cứu thông tin đặt bàn bằng số điện thoại hoặc mã đặt chỗ.',
  },
  '/order': {
    title: `Gọi món | ${SYSTEM_SHORT_NAME}`,
    description: 'Chọn bàn ăn và gọi món trực tiếp hoặc quét mã QR tại bàn, truyền trực tiếp vào bếp KDS.',
  },
  '/qr-order': {
    title: `Gọi món | ${SYSTEM_SHORT_NAME}`,
    description: 'Gọi món thông minh tại bàn qua mã QR, truyền trực tiếp vào hệ thống bếp KDS.',
  },
  '/login': {
    title: `Đăng nhập | ${SYSTEM_SHORT_NAME}`,
    description: 'Đăng nhập vào Hệ thống quản lý nhà hàng và đặt bàn trực tuyến.',
  },
  '/register': {
    title: `Đăng ký | ${SYSTEM_SHORT_NAME}`,
    description: 'Đăng ký tài khoản khách hàng để nhận ưu đãi và tích điểm thưởng.',
  },
  '/customer': {
    title: `Khách hàng | ${SYSTEM_SHORT_NAME}`,
    description: 'Khu vực quản lý lịch sử đặt bàn, hóa đơn và điểm thành viên của khách hàng.',
  },
  '/super-admin': {
    title: `Quản trị hệ thống | ${SYSTEM_SHORT_NAME}`,
    description: 'Trung tâm chỉ huy Super Admin quản lý đa chi nhánh, phân quyền và kiểm toán.',
  },
  '/admin': {
    title: `Quản lý nhà hàng | ${SYSTEM_SHORT_NAME}`,
    description: 'Dashboard quản lý nhà hàng và theo dõi vận hành chi nhánh.',
  },
  '/admin/forecast': {
    title: `Dự báo & Phân tích thông minh | ${SYSTEM_SHORT_NAME}`,
    description: 'Dự báo doanh thu, lượng khách và nhu cầu nguyên liệu cho các chi nhánh.',
  },
  '/operations': {
    title: `Dashboard vận hành tổng hợp | ${SYSTEM_SHORT_NAME}`,
    description: 'Tổng quan vận hành nhà hàng realtime: doanh thu, bếp, sơ đồ bàn, thanh toán và kho.',
  },
  '/audit-logs': {
    title: `Nhật ký hoạt động | ${SYSTEM_SHORT_NAME}`,
    description: 'Theo dõi lịch sử thao tác hệ thống và kiểm toán dữ liệu theo chi nhánh.',
  },
  '/notifications': {
    title: `Trung tâm thông báo | ${SYSTEM_SHORT_NAME}`,
    description: 'Danh sách thông báo realtime theo vai trò và chi nhánh.',
  },
  '/reception': {
    title: `Lễ tân | ${SYSTEM_SHORT_NAME}`,
    description: 'Khu vực tiếp đón khách, điều phối sơ đồ bàn 2D và quản lý lượt đặt bàn.',
  },
  '/waiter': {
    title: `Nhân viên phục vụ | ${SYSTEM_SHORT_NAME}`,
    description: 'Khu vực bồi bàn phục vụ, mở bàn và lên đơn gọi món trực tiếp.',
  },
  '/kitchen': {
    title: `Quản lý bếp | ${SYSTEM_SHORT_NAME}`,
    description: 'Màn hình hiển thị bếp KDS realtime điều phối chế biến món ăn.',
  },
  '/cashier': {
    title: `Thu ngân | ${SYSTEM_SHORT_NAME}`,
    description: 'Khu vực thu ngân POS lập hóa đơn, thanh toán và xử lý hoàn tiền.',
  },
  '/payment/vnpay-return': {
    title: `Kết quả thanh toán VNPay | ${SYSTEM_SHORT_NAME}`,
    description: 'Xem kết quả xác nhận giao dịch thanh toán qua cổng VNPay.',
  },
  '/inventory': {
    title: `Quản lý kho | ${SYSTEM_SHORT_NAME}`,
    description: 'Quản lý kho nguyên vật liệu, định lượng món ăn (BOM) và thẻ kho nhập xuất tồn.',
  },
  '/forbidden': {
    title: `Không có quyền truy cập | ${SYSTEM_SHORT_NAME}`,
    description: 'Tài khoản của bạn không có quyền truy cập chức năng này.',
  },
  // Các trang quản lý chuyên biệt theo yêu cầu
  '/admin/menu': {
    title: `Quản lý thực đơn | ${SYSTEM_SHORT_NAME}`,
    description: 'Quản lý danh mục món ăn, công thức chế biến và giá niêm yết của nhà hàng.',
  },
  '/admin/reservations': {
    title: `Quản lý đặt bàn | ${SYSTEM_SHORT_NAME}`,
    description: 'Quản lý và giám sát toàn bộ danh sách đặt chỗ và trạng thái bàn ăn.',
  },
  '/admin/orders': {
    title: `Quản lý đơn hàng | ${SYSTEM_SHORT_NAME}`,
    description: 'Quản lý và theo dõi các đơn gọi món của các bàn ăn theo thời gian thực.',
  },
  '/admin/invoices': {
    title: `Quản lý hóa đơn | ${SYSTEM_SHORT_NAME}`,
    description: 'Quản lý danh sách hóa đơn, đối soát doanh thu và lịch sử xuất phiếu thu.',
  },
  '/admin/reports': {
    title: `Báo cáo doanh thu | ${SYSTEM_SHORT_NAME}`,
    description: 'Báo cáo doanh thu chi tiết, thống kê món bán chạy và xuất file CSV.',
  },
  '/admin/staff': {
    title: `Quản lý nhân viên | ${SYSTEM_SHORT_NAME}`,
    description: 'Quản lý danh sách nhân sự, phân quyền vai trò và quản lý ca làm việc.',
  },
  '/admin/users': {
    title: `Quản lý nhân viên | ${SYSTEM_SHORT_NAME}`,
    description: 'Quản lý tài khoản người dùng và nhân viên trong hệ thống.',
  },
  '/admin/promotions': {
    title: `Quản lý khuyến mãi | ${SYSTEM_SHORT_NAME}`,
    description: 'Quản lý mã giảm giá voucher, chiến dịch khuyến mãi và chính sách ưu đãi.',
  },
  '/admin/shifts': {
    title: `Phân ca nhân viên | ${SYSTEM_SHORT_NAME}`,
    description: 'Hệ thống quản lý và phân ca làm việc tuần cho nhân viên nhà hàng.',
  },
};

/**
 * Định dạng tiêu đề tab chuẩn theo quy tắc: <Tên Trang> | Restaurant System
 */
export function formatTabTitle(pageName?: string): string {
  if (!pageName || pageName.trim() === '') {
    return `${SYSTEM_SHORT_NAME} - ${SYSTEM_NAME_VI}`;
  }
  // Nếu đã chứa đuôi Restaurant System thì giữ nguyên
  if (pageName.includes(`| ${SYSTEM_SHORT_NAME}`)) {
    return pageName;
  }
  return `${pageName.trim()} | ${SYSTEM_SHORT_NAME}`;
}

/**
 * Cập nhật trực tiếp document.title và các thẻ metadata mô tả
 */
export function setPageMeta(title: string, description?: string): void {
  const fullTitle = formatTabTitle(title);
  if (document.title !== fullTitle) {
    document.title = fullTitle;
  }

  let canonical = document.querySelector('link[rel="canonical"]');
  if (!canonical && typeof window !== 'undefined') {
    canonical = document.createElement('link');
    canonical.setAttribute('rel', 'canonical');
    document.head.appendChild(canonical);
  }
  if (canonical && typeof window !== 'undefined') {
    canonical.setAttribute('href', `${window.location.origin}${window.location.pathname}`);
  }

  if (description) {
    let metaDesc = document.querySelector('meta[name="description"]');
    if (!metaDesc) {
      metaDesc = document.createElement('meta');
      metaDesc.setAttribute('name', 'description');
      document.head.appendChild(metaDesc);
    }
    metaDesc.setAttribute('content', description);

    let ogDesc = document.querySelector('meta[property="og:description"]');
    if (!ogDesc) {
      ogDesc = document.createElement('meta');
      ogDesc.setAttribute('property', 'og:description');
      document.head.appendChild(ogDesc);
    }
    ogDesc.setAttribute('content', description);

    let ogTitle = document.querySelector('meta[property="og:title"]');
    if (!ogTitle) {
      ogTitle = document.createElement('meta');
      ogTitle.setAttribute('property', 'og:title');
      document.head.appendChild(ogTitle);
    }
    ogTitle.setAttribute('content', fullTitle);
  }
}
