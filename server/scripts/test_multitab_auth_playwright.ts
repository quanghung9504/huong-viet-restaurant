import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../.env') });

import { chromium } from 'playwright-core';

interface TokenPayload {
  userId: string;
  email: string;
  role: string;
  branchId?: string;
  exp?: number;
}

function parseJwt(token: string): TokenPayload {
  const base64Url = token.split('.')[1];
  const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
  const jsonPayload = Buffer.from(base64, 'base64').toString('utf8');
  return JSON.parse(jsonPayload);
}

// Seeded users from restaurant_db
const SEEDED_USERS = {
  SUPER_ADMIN: {
    id: '1d5d93cc-c852-4d75-bf70-dad1e3380c01',
    email: 'admin@huongviet.com',
    role: 'SUPER_ADMIN',
    fullName: 'Võ Minh Quân (Admin)',
    branchId: null,
    targetPath: '/super-admin',
  },
  MANAGER: {
    id: '7c355f1f-cc52-405c-bce9-daa80b62b69b',
    email: 'quanly@huongviet.com',
    role: 'MANAGER',
    fullName: 'Trần Thị Thu Trang',
    branchId: 'branch-001',
    targetPath: '/admin',
  },
  RECEPTIONIST: {
    id: 'd6b9efc0-6863-48ee-85b2-cbd1ea37aca2',
    email: 'letan@huongviet.com',
    role: 'RECEPTIONIST',
    fullName: 'Nguyễn Bích Phương',
    branchId: 'branch-001',
    targetPath: '/reception',
  },
  WAITER: {
    id: '917825e6-6c19-4f1e-b521-796f431f67d9',
    email: 'phucvu@huongviet.com',
    role: 'WAITER',
    fullName: 'Lê Hoàng Nam',
    branchId: 'branch-001',
    targetPath: '/waiter',
  },
  CHEF: {
    id: 'd339cf7b-bcda-47ca-87dc-fd446da1aeea',
    email: 'bep@huongviet.com',
    role: 'CHEF',
    fullName: 'Phạm Hải Đăng (Bếp Trưởng)',
    branchId: 'branch-001',
    targetPath: '/kitchen',
  },
  CASHIER: {
    id: 'bede088f-c091-4bbd-bc60-6d910e3b86bd',
    email: 'thungan@huongviet.com',
    role: 'CASHIER',
    fullName: 'Hoàng Kim Chi',
    branchId: 'branch-001',
    targetPath: '/cashier',
  },
  INVENTORY_MANAGER: {
    id: '9533516f-4a76-4e5d-87b3-d931dfc8327c',
    email: 'kho@huongviet.com',
    role: 'INVENTORY_MANAGER',
    fullName: 'Đặng Tuấn Anh',
    branchId: 'branch-001',
    targetPath: '/inventory',
  },
  CUSTOMER: {
    id: 'ee7cad43-d640-4983-b587-f4cc858ffac4',
    email: 'khachhang@gmail.com',
    role: 'CUSTOMER',
    fullName: 'Nguyễn Văn Khách',
    branchId: null,
    targetPath: '/customer',
  },
};

async function runMultiTabVerification() {
  const { generateToken } = await import('../src/lib/jwt.js');

  console.log('🚀 Bắt đầu kịch bản kiểm thử Multi-Tab Authentication & Role Isolation (Playwright)');
  const browser = await chromium.launch({
    channel: 'msedge',
    headless: true,
  });

  const context = await browser.newContext();
  let passedCount = 0;
  let failedCount = 0;

  function assert(condition: boolean, testName: string) {
    if (condition) {
      console.log(`  ✅ [PASS]: ${testName}`);
      passedCount++;
    } else {
      console.error(`  ❌ [FAIL]: ${testName}`);
      failedCount++;
    }
  }

  try {
    // --------------------------------------------------------------------------
    // TEST 1: Đăng nhập đồng thời Tab A (Chef) và Tab B (Cashier) trong cùng 1 browser context
    // --------------------------------------------------------------------------
    console.log('\n--- KỊCH BẢN 1: Multi-Tab Đăng Nhập Đồng Thời (Chef & Cashier) ---');
    const tabA = await context.newPage();
    const tabB = await context.newPage();

    // Tab A: Login Chef qua form UI
    await tabA.goto('http://localhost:5173/login');
    await tabA.waitForSelector('button[type="submit"]:not([disabled])');
    await tabA.fill('input[type="email"]', 'bep@huongviet.com');
    await tabA.fill('input[type="password"]', 'Admin@123456');
    await tabA.click('button[type="submit"]');
    await tabA.waitForFunction(() => window.location.pathname === '/kitchen', { timeout: 15000 });
    assert(tabA.url().includes('/kitchen'), 'Tab A đăng nhập thành công vào trang KDS Bếp (/kitchen)');

    // Tab B: Login Cashier qua form UI
    await tabB.goto('http://localhost:5173/login');
    await tabB.waitForSelector('button[type="submit"]:not([disabled])');
    await tabB.fill('input[type="email"]', 'thungan@huongviet.com');
    await tabB.fill('input[type="password"]', 'Admin@123456');
    await tabB.click('button[type="submit"]');
    await tabB.waitForFunction(() => window.location.pathname === '/cashier', { timeout: 15000 });
    assert(tabB.url().includes('/cashier'), 'Tab B đăng nhập thành công vào trang Thu Ngân (/cashier)');

    // --------------------------------------------------------------------------
    // TEST 2: Kiểm tra Token Isolation trong sessionStorage của từng Tab
    // --------------------------------------------------------------------------
    console.log('\n--- KỊCH BẢN 2: Kiểm tra Token & User Isolation trong sessionStorage ---');
    const tokenTabA = await tabA.evaluate(() => sessionStorage.getItem('token'));
    const tokenTabB = await tabB.evaluate(() => sessionStorage.getItem('token'));
    const localTokenA = await tabA.evaluate(() => localStorage.getItem('token'));
    const localTokenB = await tabB.evaluate(() => localStorage.getItem('token'));

    assert(!!tokenTabA && !!tokenTabB, 'Cả hai tab đều có token trong sessionStorage');
    assert(tokenTabA !== tokenTabB, 'Token của Tab A và Tab B hoàn toàn khác nhau');
    assert(localTokenA === null && localTokenB === null, 'localStorage không còn lưu token (loại bỏ shared storage)');

    const payloadA = parseJwt(tokenTabA!);
    const payloadB = parseJwt(tokenTabB!);
    assert(payloadA.role === 'CHEF' && payloadA.email === 'bep@huongviet.com', 'Tab A sở hữu đúng token của CHEF');
    assert(payloadB.role === 'CASHIER' && payloadB.email === 'thungan@huongviet.com', 'Tab B sở hữu đúng token của CASHIER');

    // --------------------------------------------------------------------------
    // TEST 3: Chef tại Tab A gọi API KDS thành công (Không bị lỗi 403 Forbidden)
    // --------------------------------------------------------------------------
    console.log('\n--- KỊCH BẢN 3: API Request Isolation — Chef cập nhật KDS không bị lỗi 403 ---');
    const chefApiResult = await tabA.evaluate(async () => {
      try {
        const token = sessionStorage.getItem('token');
        const res = await fetch('/api/v1/orders/kitchen/active', {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json();
        return { status: res.status, success: data.success };
      } catch (e: any) {
        return { status: 500, error: e.message };
      }
    });
    assert(chefApiResult.status === 200 && chefApiResult.success === true, 'Tab A (Chef) gọi /orders/kitchen/active thành công 200 OK không bị 403');

    // --------------------------------------------------------------------------
    // TEST 4: Cashier tại Tab B thực hiện nghiệp vụ thu ngân độc lập
    // --------------------------------------------------------------------------
    console.log('\n--- KỊCH BẢN 4: Tab B (Cashier) thao tác nghiệp vụ hóa đơn độc lập ---');
    const cashierApiResult = await tabB.evaluate(async () => {
      try {
        const token = sessionStorage.getItem('token');
        const res = await fetch('/api/v1/branches/info', {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json();
        return { status: res.status, success: data.success };
      } catch (e: any) {
        return { status: 500, error: e.message };
      }
    });
    assert(cashierApiResult.status === 200 && cashierApiResult.success === true, 'Tab B (Cashier) gọi API nghiệp vụ độc lập thành công 200 OK');

    // --------------------------------------------------------------------------
    // TEST 5: Đăng xuất Tab B không làm ảnh hưởng Tab A
    // --------------------------------------------------------------------------
    console.log('\n--- KỊCH BẢN 5: Đăng xuất Tab B không làm mất phiên của Tab A ---');
    await tabB.evaluate(() => {
      sessionStorage.removeItem('token');
      sessionStorage.removeItem('user');
      window.dispatchEvent(new Event('auth:unauthorized'));
    });
    await tabB.goto('http://localhost:5173/login');
    await tabB.waitForFunction(() => window.location.pathname === '/login', { timeout: 10000 });
    assert(tabB.url().includes('/login'), 'Tab B đã đăng xuất và trở về trang /login');

    // Verify Tab A remains logged in as Chef
    const tokenTabAAfterBLogout = await tabA.evaluate(() => sessionStorage.getItem('token'));
    assert(tokenTabAAfterBLogout === tokenTabA, 'Tab A vẫn giữ nguyên vẹn token của Chef sau khi Tab B logout');
    const tabAStillValid = await tabA.evaluate(async () => {
      const res = await fetch('/api/v1/auth/me', {
        headers: { Authorization: `Bearer ${sessionStorage.getItem('token')}` },
      });
      return res.status;
    });
    assert(tabAStillValid === 200, 'Phiên làm việc của Tab A vẫn hợp lệ 200 OK');

    // --------------------------------------------------------------------------
    // TEST 6: Reload trang từng tab vẫn bảo toàn phiên làm việc
    // --------------------------------------------------------------------------
    console.log('\n--- KỊCH BẢN 6: Reload (F5) từng Tab giữ nguyên vai trò ---');
    await tabA.reload();
    await tabA.waitForFunction(() => window.location.pathname === '/kitchen', { timeout: 15000 });
    assert(tabA.url().includes('/kitchen'), 'Tab A sau khi reload vẫn hiển thị trang KDS Bếp (/kitchen)');
    const tokenAfterReload = await tabA.evaluate(() => sessionStorage.getItem('token'));
    assert(tokenAfterReload === tokenTabA, 'Token của Tab A được bảo toàn 100% trong sessionStorage sau reload');

    // --------------------------------------------------------------------------
    // TEST 7: Mở Tab mới độc lập & Đổi tài khoản Super Admin
    // --------------------------------------------------------------------------
    console.log('\n--- KỊCH BẢN 7: Mở Tab Mới Độc Lập & Thao Tác Song Song ---');
    const tabC = await context.newPage();
    await tabC.goto('http://localhost:5173/login');
    const tabCToken = await tabC.evaluate(() => sessionStorage.getItem('token'));
    assert(tabCToken === null, 'Tab mới mở có sessionStorage hoàn toàn sạch, yêu cầu đăng nhập');

    // Tab C receives Super Admin token with actual DB userId
    const saUser = SEEDED_USERS.SUPER_ADMIN;
    const superAdminToken = generateToken({
      userId: saUser.id,
      email: saUser.email,
      role: saUser.role,
      fullName: saUser.fullName,
      branchId: saUser.branchId,
    });
    await tabC.evaluate(({ token, user }) => {
      sessionStorage.setItem('token', token);
      sessionStorage.setItem('user', JSON.stringify(user));
    }, { token: superAdminToken, user: saUser });
    await tabC.goto('http://localhost:5173/super-admin');
    await tabC.waitForFunction(() => window.location.pathname === '/super-admin', { timeout: 15000 });
    assert(tabC.url().includes('/super-admin'), 'Tab C truy cập Super Admin thành công (/super-admin)');

    // Tab A remains Chef, Tab C is Super Admin
    const tokenC = await tabC.evaluate(() => sessionStorage.getItem('token'));
    assert(tokenC !== null, 'Tab C lưu trữ token Super Admin trong sessionStorage');
    const payloadC = parseJwt(tokenC!);
    assert(payloadC.role === 'SUPER_ADMIN', 'Tab C sở hữu quyền SUPER_ADMIN');

    const tokenAStillChef = await tabA.evaluate(() => sessionStorage.getItem('token'));
    assert(tokenAStillChef !== null, 'Tab A vẫn lưu trữ token Chef trong sessionStorage');
    const payloadAStillChef = parseJwt(tokenAStillChef!);
    assert(payloadAStillChef.role === 'CHEF', 'Tab A vẫn là CHEF, không hề bị ghi đè bởi SUPER_ADMIN của Tab C');

    // --------------------------------------------------------------------------
    // TEST 8: Kiểm thử đầy đủ 8 Roles trong hệ thống
    // --------------------------------------------------------------------------
    console.log('\n--- KỊCH BẢN 8: Kiểm tra đầy đủ 8 Roles trong hệ thống độc lập ---');
    for (const [roleKey, roleUser] of Object.entries(SEEDED_USERS)) {
      const page = await context.newPage();
      const rToken = generateToken({
        userId: roleUser.id,
        email: roleUser.email,
        role: roleUser.role,
        fullName: roleUser.fullName,
        branchId: roleUser.branchId,
      });

      await page.goto('http://localhost:5173/');
      await page.evaluate(({ token, userObj }) => {
        sessionStorage.setItem('token', token);
        sessionStorage.setItem('user', JSON.stringify(userObj));
      }, {
        token: rToken,
        userObj: roleUser,
      });

      await page.goto(`http://localhost:5173${roleUser.targetPath}`);
      await page.waitForFunction(
        (target) => window.location.pathname === target,
        roleUser.targetPath,
        { timeout: 10000 }
      );
      assert(
        page.url().includes(roleUser.targetPath),
        `Role ${roleKey} (${roleUser.role}) truy cập thành công vào trang riêng biệt: ${roleUser.targetPath}`
      );
      await page.close();
    }

    // --------------------------------------------------------------------------
    // TEST 9: Kiểm tra 401 Unauthorized & Token hết hạn
    // --------------------------------------------------------------------------
    console.log('\n--- KỊCH BẢN 9: Xử lý 401 & Token Hết Hạn Cô Lập Từng Tab ---');
    const tabD = await context.newPage();
    await tabD.goto('http://localhost:5173/login');
    // Inject expired token in Tab D
    await tabD.evaluate(() => {
      const expiredPayload = {
        userId: '1d5d93cc-c852-4d75-bf70-dad1e3380c01',
        role: 'SUPER_ADMIN',
        exp: Math.floor(Date.now() / 1000) - 3600, // 1 hour ago
      };
      const base64 = btoa(JSON.stringify(expiredPayload));
      const fakeToken = `eyJhbGciOiJIUzI1NiJ9.${base64}.fakeSignature`;
      sessionStorage.setItem('token', fakeToken);
    });
    await tabD.goto('http://localhost:5173/kitchen');
    await tabD.waitForFunction(() => window.location.pathname === '/login', { timeout: 10000 });
    assert(tabD.url().includes('/login'), 'Tab D phát hiện token hết hạn, xóa phiên và chuyển hướng về /login');
    const tabAAfterD = await tabA.evaluate(() => sessionStorage.getItem('token'));
    assert(tabAAfterD !== null, 'Tab A (Chef) hoàn toàn không bị ảnh hưởng bởi lỗi 401 của Tab D');

    // --------------------------------------------------------------------------
    // TEST 10: Kiểm tra 403 Forbidden (RBAC Guard)
    // --------------------------------------------------------------------------
    console.log('\n--- KỊCH BẢN 10: Kiểm tra RBAC Guard 403 (Không thể vượt quyền) ---');
    const forbiddenResult = await tabA.evaluate(async () => {
      try {
        const token = sessionStorage.getItem('token');
        // Chef attempts to access manager reports
        const res = await fetch('/api/v1/reports/summary', {
          headers: { Authorization: `Bearer ${token}` },
        });
        return { status: res.status };
      } catch (e: any) {
        return { status: 500 };
      }
    });
    assert(forbiddenResult.status === 403, 'Tab A (Chef) bị chặn 403 khi cố truy cập báo cáo tài chính của Super Admin/Manager');

    // Clean up
    await tabA.close();
    await tabB.close();
    await tabC.close();
    await tabD.close();

    console.log('\n================================================================');
    console.log(`🎉 TỔNG KẾT KIỂM THỬ PLAYWRIGHT MULTI-TAB: ${passedCount} PASS, ${failedCount} FAIL`);
    console.log('================================================================\n');
  } finally {
    await browser.close();
  }

  if (failedCount > 0) {
    process.exit(1);
  }
}

runMultiTabVerification().catch((err) => {
  console.error('Lỗi thực thi kiểm thử Playwright:', err);
  process.exit(1);
});
