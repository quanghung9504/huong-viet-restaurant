import React, { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { ROUTE_TITLE_MAP, SYSTEM_SHORT_NAME, setPageMeta } from '../utils/pageTitle';

export const PageTitleWatcher: React.FC = () => {
  const location = useLocation();

  useEffect(() => {
    const pathname = location.pathname;
    const searchParams = new URLSearchParams(location.search);
    const tab = searchParams.get('tab');

    // Xử lý các sub-tab hoặc query đặc thù
    if (pathname === '/super-admin' && tab === 'users') {
      setPageMeta(
        `Quản lý nhân viên | ${SYSTEM_SHORT_NAME}`,
        'Quản lý danh sách nhân viên, tài khoản và phân quyền vai trò trong toàn hệ thống.'
      );
      return;
    }

    if (pathname === '/super-admin' && tab === 'audit') {
      setPageMeta(
        `Nhật ký kiểm toán | ${SYSTEM_SHORT_NAME}`,
        'Theo dõi nhật ký kiểm toán hệ thống (Audit Logs), truy vết các hành động nhạy cảm.'
      );
      return;
    }

    if (pathname === '/super-admin' && tab === 'branches') {
      setPageMeta(
        `Quản trị chi nhánh | ${SYSTEM_SHORT_NAME}`,
        'Quản lý danh sách các chi nhánh nhà hàng trực thuộc hệ thống Hương Việt.'
      );
      return;
    }

    if (pathname === '/admin' && (tab === 'reports' || tab === 'revenue')) {
      setPageMeta(
        `Báo cáo doanh thu | ${SYSTEM_SHORT_NAME}`,
        'Xem báo cáo doanh thu chi tiết, biểu đồ biến động theo ngày và xuất dữ liệu báo cáo.'
      );
      return;
    }

    // Kiểm tra trực tiếp trong bảng ROUTE_TITLE_MAP
    if (ROUTE_TITLE_MAP[pathname]) {
      const meta = ROUTE_TITLE_MAP[pathname];
      setPageMeta(meta.title, meta.description);
      return;
    }

    // Nếu không khớp route nào (404 Fallback)
    setPageMeta(
      `Không tìm thấy trang | ${SYSTEM_SHORT_NAME}`,
      'Trang bạn đang tìm kiếm không tồn tại hoặc đã bị di chuyển.'
    );
  }, [location.pathname, location.search]);

  return null;
};
