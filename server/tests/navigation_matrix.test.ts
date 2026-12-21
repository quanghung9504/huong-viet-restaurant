import { describe, it, expect } from 'vitest';
import {
  getNavigationForUser,
  getDefaultLandingPage,
  canRoleAccessRoute,
  getRoleDisplayName,
} from '../../client/src/config/navigationConfig.js';

describe('Frontend Navigation & Role Scoping Matrix (v1.9.6)', () => {
  // 1. GUEST (CHƯA ĐĂNG NHẬP)
  describe('1. Khách Vãng Lai (Guest / Unauthenticated)', () => {
    it('Chỉ nhìn thấy nhóm Khám Phá Hương Việt (5 mục public)', () => {
      const nav = getNavigationForUser(undefined, false);
      expect(nav).toHaveLength(1);
      expect(nav[0].id).toBe('public_explore');
      const paths = nav[0].items.map((i) => i.to);
      expect(paths).toEqual(['/', '/menu', '/reservation', '/lookup', '/order']);
    });

    it('Không nhìn thấy bất kỳ menu vận hành nội bộ nào', () => {
      const nav = getNavigationForUser(undefined, false);
      const allPaths = nav.flatMap((cat) => cat.items.map((i) => i.to));
      expect(allPaths).not.toContain('/reception');
      expect(allPaths).not.toContain('/waiter');
      expect(allPaths).not.toContain('/kitchen');
      expect(allPaths).not.toContain('/cashier');
      expect(allPaths).not.toContain('/inventory');
      expect(allPaths).not.toContain('/admin');
      expect(allPaths).not.toContain('/super-admin');
      expect(allPaths).not.toContain('/customer');
    });

    it('Trang đích mặc định là "/"', () => {
      expect(getDefaultLandingPage(undefined)).toBe('/');
    });
  });

  // 2. CUSTOMER (KHÁCH HÀNG)
  describe('2. Khách Hàng (CUSTOMER)', () => {
    it('Nhìn thấy nhóm Khám phá và nhóm Cổng thành viên', () => {
      const nav = getNavigationForUser('CUSTOMER', true);
      expect(nav.map((c) => c.id)).toEqual(['public_explore', 'customer_portal']);
      const portalItem = nav.find((c) => c.id === 'customer_portal')?.items[0];
      expect(portalItem?.to).toBe('/customer');
    });

    it('Hoàn toàn ẩn mọi phân hệ nhân viên và quản lý', () => {
      const nav = getNavigationForUser('CUSTOMER', true);
      const allPaths = nav.flatMap((cat) => cat.items.map((i) => i.to));
      expect(allPaths).not.toContain('/reception');
      expect(allPaths).not.toContain('/waiter');
      expect(allPaths).not.toContain('/kitchen');
      expect(allPaths).not.toContain('/cashier');
      expect(allPaths).not.toContain('/inventory');
      expect(allPaths).not.toContain('/admin');
      expect(allPaths).not.toContain('/super-admin');
    });

    it('Trang đích mặc định là "/customer"', () => {
      expect(getDefaultLandingPage('CUSTOMER')).toBe('/customer');
    });
  });

  // 3. CASHIER (THU NGÂN)
  describe('3. Thu Ngân (CASHIER)', () => {
    it('Chỉ nhìn thấy nhóm Thu Ngân POS và Tra Cứu Thực Đơn', () => {
      const nav = getNavigationForUser('CASHIER', true);
      expect(nav.map((c) => c.id)).toEqual(['cashier_hub', 'staff_reference']);
      expect(nav[0].items[0].to).toBe('/cashier');
      expect(nav[1].items[0].to).toBe('/menu');
    });

    it('Hoàn toàn ẩn kho, KDS, đặt bàn, bồi bàn và quản trị', () => {
      const nav = getNavigationForUser('CASHIER', true);
      const allPaths = nav.flatMap((cat) => cat.items.map((i) => i.to));
      expect(allPaths).not.toContain('/inventory');
      expect(allPaths).not.toContain('/kitchen');
      expect(allPaths).not.toContain('/waiter');
      expect(allPaths).not.toContain('/reception');
      expect(allPaths).not.toContain('/admin');
      expect(allPaths).not.toContain('/super-admin');
      expect(allPaths).not.toContain('/customer');
    });

    it('Trang đích mặc định là "/cashier"', () => {
      expect(getDefaultLandingPage('CASHIER')).toBe('/cashier');
    });
  });

  // 4. CHEF (BẾP TRƯỞNG)
  describe('4. Bếp Trưởng (CHEF)', () => {
    it('Chỉ nhìn thấy Bếp Nấu KDS và Tra Cứu Thực Đơn', () => {
      const nav = getNavigationForUser('CHEF', true);
      expect(nav.map((c) => c.id)).toEqual(['kitchen_hub', 'staff_reference']);
      expect(nav[0].items[0].to).toBe('/kitchen');
    });

    it('Hoàn toàn ẩn POS, thu ngân, đặt bàn, kho nhập xuất và admin', () => {
      const nav = getNavigationForUser('CHEF', true);
      const allPaths = nav.flatMap((cat) => cat.items.map((i) => i.to));
      expect(allPaths).not.toContain('/cashier');
      expect(allPaths).not.toContain('/inventory');
      expect(allPaths).not.toContain('/reception');
      expect(allPaths).not.toContain('/admin');
      expect(allPaths).not.toContain('/super-admin');
    });

    it('Trang đích mặc định là "/kitchen"', () => {
      expect(getDefaultLandingPage('CHEF')).toBe('/kitchen');
    });
  });

  // 5. INVENTORY_MANAGER (THỦ KHO)
  describe('5. Thủ Kho (INVENTORY_MANAGER)', () => {
    it('Chỉ nhìn thấy Quản lý kho, AI dự báo và Tra cứu nguyên liệu', () => {
      const nav = getNavigationForUser('INVENTORY_MANAGER', true);
      expect(nav.map((c) => c.id)).toEqual(['inventory_hub', 'staff_reference']);
      const paths = nav[0].items.map((i) => i.to);
      expect(paths).toEqual(['/inventory', '/admin/forecast']);
    });

    it('Hoàn toàn ẩn POS, Bếp KDS, Đặt bàn, Quản lý tài khoản', () => {
      const nav = getNavigationForUser('INVENTORY_MANAGER', true);
      const allPaths = nav.flatMap((cat) => cat.items.map((i) => i.to));
      expect(allPaths).not.toContain('/cashier');
      expect(allPaths).not.toContain('/kitchen');
      expect(allPaths).not.toContain('/waiter');
      expect(allPaths).not.toContain('/reception');
      expect(allPaths).not.toContain('/super-admin');
    });

    it('Trang đích mặc định là "/inventory"', () => {
      expect(getDefaultLandingPage('INVENTORY_MANAGER')).toBe('/inventory');
    });
  });

  // 6. WAITER (BỒI BÀN)
  describe('6. Bồi Bàn Phục Vụ (WAITER)', () => {
    it('Nhìn thấy Phục vụ bàn, Sơ đồ bàn và Tra cứu thực đơn', () => {
      const nav = getNavigationForUser('WAITER', true);
      expect(nav.map((c) => c.id)).toEqual(['waiter_hub', 'staff_reference']);
      const paths = nav[0].items.map((i) => i.to);
      expect(paths).toEqual(['/waiter', '/reception']);
    });

    it('Hoàn toàn ẩn POS, Kho, Báo cáo doanh thu, Admin', () => {
      const nav = getNavigationForUser('WAITER', true);
      const allPaths = nav.flatMap((cat) => cat.items.map((i) => i.to));
      expect(allPaths).not.toContain('/cashier');
      expect(allPaths).not.toContain('/inventory');
      expect(allPaths).not.toContain('/admin');
      expect(allPaths).not.toContain('/super-admin');
    });

    it('Trang đích mặc định là "/waiter"', () => {
      expect(getDefaultLandingPage('WAITER')).toBe('/waiter');
    });
  });

  // 7. RECEPTIONIST (LỄ TÂN)
  describe('7. Lễ Tân Tiếp Đón (RECEPTIONIST)', () => {
    it('Nhìn thấy Sơ đồ bàn, Tiếp nhận đặt bàn, Tra cứu đặt bàn và Thực đơn', () => {
      const nav = getNavigationForUser('RECEPTIONIST', true);
      expect(nav.map((c) => c.id)).toEqual(['reception_hub', 'staff_reference']);
      const paths = nav[0].items.map((i) => i.to);
      expect(paths).toEqual(['/reception', '/reception?tab=reservations', '/reservation', '/lookup']);
    });

    it('Hoàn toàn ẩn POS, Bếp, Kho, Bồi bàn, Dashboard doanh thu', () => {
      const nav = getNavigationForUser('RECEPTIONIST', true);
      const allPaths = nav.flatMap((cat) => cat.items.map((i) => i.to));
      expect(allPaths).not.toContain('/cashier');
      expect(allPaths).not.toContain('/kitchen');
      expect(allPaths).not.toContain('/inventory');
      expect(allPaths).not.toContain('/waiter');
      expect(allPaths).not.toContain('/admin');
    });

    it('Trang đích mặc định là "/reception"', () => {
      expect(getDefaultLandingPage('RECEPTIONIST')).toBe('/reception');
    });
  });

  // 8. MANAGER (QUẢN LÝ CHI NHÁNH)
  describe('8. Quản Lý Chi Nhánh (MANAGER)', () => {
    it('Nhìn thấy Quản lý & Báo cáo, Giám sát vận hành, Cấu hình vận hành', () => {
      const nav = getNavigationForUser('MANAGER', true);
      expect(nav.map((c) => c.id)).toEqual([
        'manager_overview',
        'manager_operations',
        'manager_config',
      ]);
    });

    it('Không nhìn thấy menu Super Admin hoặc quản lý phân quyền hệ thống', () => {
      const nav = getNavigationForUser('MANAGER', true);
      const allPaths = nav.flatMap((cat) => cat.items.map((i) => i.to));
      expect(allPaths).not.toContain('/super-admin');
      expect(allPaths).not.toContain('/admin/staff');
    });

    it('Trang đích mặc định là "/admin"', () => {
      expect(getDefaultLandingPage('MANAGER')).toBe('/admin');
    });
  });

  // 9. SUPER ADMIN (QUẢN TRỊ HỆ THỐNG)
  describe('9. Super Admin (SUPER_ADMIN)', () => {
    it('Được phân nhóm thành 3 nhóm rõ ràng, không hiển thị menu dài không phân nhóm', () => {
      const nav = getNavigationForUser('SUPER_ADMIN', true);
      expect(nav.map((c) => c.id)).toEqual([
        'super_admin_core',
        'super_admin_config',
        'super_admin_operations',
      ]);
      const corePaths = nav[0].items.map((i) => i.to);
      expect(corePaths).toEqual(['/super-admin', '/admin/staff', '/admin']);
    });

    it('Trang đích mặc định là "/super-admin"', () => {
      expect(getDefaultLandingPage('SUPER_ADMIN')).toBe('/super-admin');
    });
  });

  // 10. ROUTE GUARD ACCESS CONTROL MATRIX
  describe('10. Route Guard Access Control (canRoleAccessRoute)', () => {
    it('Public routes accessible by all roles and guests', () => {
      const routes = ['/', '/menu', '/reservation', '/lookup', '/order'];
      routes.forEach((r) => {
        expect(canRoleAccessRoute(undefined, r)).toBe(true);
        expect(canRoleAccessRoute('CUSTOMER', r)).toBe(true);
        expect(canRoleAccessRoute('CASHIER', r)).toBe(true);
        expect(canRoleAccessRoute('SUPER_ADMIN', r)).toBe(true);
      });
    });

    it('Chỉ cho phép Receptionist, Waiter, Manager, Super Admin vào /reception', () => {
      expect(canRoleAccessRoute('RECEPTIONIST', '/reception')).toBe(true);
      expect(canRoleAccessRoute('WAITER', '/reception')).toBe(true);
      expect(canRoleAccessRoute('MANAGER', '/reception')).toBe(true);
      expect(canRoleAccessRoute('SUPER_ADMIN', '/reception')).toBe(true);

      expect(canRoleAccessRoute(undefined, '/reception')).toBe(false);
      expect(canRoleAccessRoute('CUSTOMER', '/reception')).toBe(false);
      expect(canRoleAccessRoute('CASHIER', '/reception')).toBe(false);
      expect(canRoleAccessRoute('CHEF', '/reception')).toBe(false);
      expect(canRoleAccessRoute('INVENTORY_MANAGER', '/reception')).toBe(false);
    });

    it('Chỉ cho phép Cashier, Manager, Super Admin vào /cashier', () => {
      expect(canRoleAccessRoute('CASHIER', '/cashier')).toBe(true);
      expect(canRoleAccessRoute('MANAGER', '/cashier')).toBe(true);
      expect(canRoleAccessRoute('SUPER_ADMIN', '/cashier')).toBe(true);

      expect(canRoleAccessRoute('CHEF', '/cashier')).toBe(false);
      expect(canRoleAccessRoute('WAITER', '/cashier')).toBe(false);
      expect(canRoleAccessRoute('INVENTORY_MANAGER', '/cashier')).toBe(false);
      expect(canRoleAccessRoute('CUSTOMER', '/cashier')).toBe(false);
    });

    it('Chỉ cho phép Chef, Manager, Super Admin vào /kitchen', () => {
      expect(canRoleAccessRoute('CHEF', '/kitchen')).toBe(true);
      expect(canRoleAccessRoute('MANAGER', '/kitchen')).toBe(true);
      expect(canRoleAccessRoute('SUPER_ADMIN', '/kitchen')).toBe(true);

      expect(canRoleAccessRoute('CASHIER', '/kitchen')).toBe(false);
      expect(canRoleAccessRoute('INVENTORY_MANAGER', '/kitchen')).toBe(false);
      expect(canRoleAccessRoute('CUSTOMER', '/kitchen')).toBe(false);
    });

    it('Chỉ cho phép Super Admin vào /super-admin', () => {
      expect(canRoleAccessRoute('SUPER_ADMIN', '/super-admin')).toBe(true);
      expect(canRoleAccessRoute('MANAGER', '/super-admin')).toBe(false);
      expect(canRoleAccessRoute('CASHIER', '/super-admin')).toBe(false);
      expect(canRoleAccessRoute('CUSTOMER', '/super-admin')).toBe(false);
    });
  });
});
