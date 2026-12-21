import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import bcrypt from 'bcryptjs';
import {
  PrismaClient,
  Prisma,
  UserRole,
  TableStatus,
  ReservationStatus,
  SessionStatus,
  OrderStatus,
  OrderItemStatus,
  InvoiceStatus,
  PaymentMethod,
  PaymentStatus,
  InventoryMovementType,
  PurchaseOrderStatus,
  PurchaseOrderItemStatus,
  ReceiptStatus,
  StocktakeStatus,
} from '@prisma/client';

export const LOCAL_UAT_SEED_VERSION = 'LOCAL_UAT_SEED_V1';
export const LOCAL_UAT_DEFAULT_PASSWORD = process.env.LOCAL_UAT_PASSWORD || 'HuongViet@2026';

// Strictly load server/.env.local
const candidateEnvPaths = [
  path.resolve(process.cwd(), '.env.local'),
  path.resolve(process.cwd(), 'server/.env.local'),
];
for (const p of candidateEnvPaths) {
  if (fs.existsSync(p)) {
    dotenv.config({ path: p, override: true });
    break;
  }
}

const localUrl = process.env.DATABASE_URL_LOCAL || process.env.DATABASE_URL || '';

function assertLocalUrlOrExit(url: string) {
  if (!url) {
    throw new Error('❌ [SEED_LOCAL_GUARD]: DATABASE_URL_LOCAL chưa được thiết lập. Hãy kiểm tra server/.env.local.');
  }
  const dbName = new URL(url).pathname.replace(/^\//, '');
  if (dbName !== 'restaurant_local_db') {
    throw new Error(
      `❌ [SEED_LOCAL_GUARD]: NGUY HIỂM! Seed Local UAT CHỈ được phép chạy trên "restaurant_local_db", KHÔNG ĐƯỢC chạy trên "${dbName}"!`
    );
  }
}

async function main() {
  assertLocalUrlOrExit(localUrl);

  const prisma = new PrismaClient({
    datasources: { db: { url: localUrl } },
  });

  try {
    // 0. Physical SQL Guard
    const dbCheck = await prisma.$queryRawUnsafe<
      Array<{ current_database: string; current_user: string; inet_server_port: number }>
    >('SELECT current_database(), current_user, inet_server_port()');
    const physicalDb = dbCheck[0]?.current_database;
    if (physicalDb !== 'restaurant_local_db') {
      throw new Error(
        `❌ [SEED_LOCAL_PHYSICAL_GUARD]: Database vật lý là "${physicalDb}", yêu cầu bắt buộc "restaurant_local_db"!`
      );
    }

    console.log(`🛡️ [SEED_LOCAL]: Physical DB verified -> ${JSON.stringify(dbCheck[0])}`);
    console.log(`🌱 [SEED_LOCAL]: Starting idempotent seed (${LOCAL_UAT_SEED_VERSION})...`);

    const passwordHash = await bcrypt.hash(LOCAL_UAT_DEFAULT_PASSWORD, 10);

    // 1. Restaurant
    const restaurant = await prisma.restaurant.upsert({
      where: { id: 'rest-huongviet-001' },
      update: {
        name: 'Nhà Hàng Ẩm Thực Hương Việt',
        taxRate: new Prisma.Decimal('0.08'),
        serviceFeeRate: new Prisma.Decimal('0.05'),
      },
      create: {
        id: 'rest-huongviet-001',
        name: 'Nhà Hàng Ẩm Thực Hương Việt',
        tagline: 'Tinh hoa ẩm thực truyền thống & đương đại Việt Nam',
        description: 'Không gian tinh tế, nguyên liệu sạch chuẩn kiểm soát kho theo định lượng BOM.',
        logoUrl: 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=400',
        phone: '1900 6868',
        email: 'contact@huongviet.com.vn',
        taxRate: new Prisma.Decimal('0.08'),
        serviceFeeRate: new Prisma.Decimal('0.05'),
        depositRequiredGuest: 6,
        defaultDepositAmount: new Prisma.Decimal('200000'),
        bufferTimeMinutes: 15,
        tableHoldMinutes: 90,
      },
    });

    // 2. Branches (HV-Q1 & HV-Q3)
    const branchQ1 = await prisma.branch.upsert({
      where: { code: 'HV-Q1' },
      update: { name: 'Hương Việt - Chi nhánh Quận 1', isActive: true },
      create: {
        id: 'branch-001',
        restaurantId: restaurant.id,
        name: 'Hương Việt - Chi nhánh Quận 1',
        code: 'HV-Q1',
        address: '136 Nguyễn Du, Phường Bến Thành, Quận 1, TP. Hồ Chí Minh',
        phone: '028 3822 6868',
        openTime: '08:00',
        closeTime: '22:30',
        isActive: true,
      },
    });

    const branchQ3 = await prisma.branch.upsert({
      where: { code: 'HV-Q3' },
      update: { name: 'Hương Việt - Chi nhánh Quận 3', isActive: true },
      create: {
        id: 'branch-002',
        restaurantId: restaurant.id,
        name: 'Hương Việt - Chi nhánh Quận 3',
        code: 'HV-Q3',
        address: '254 Nam Kỳ Khởi Nghĩa, Phường Võ Thị Sáu, Quận 3, TP. Hồ Chí Minh',
        phone: '028 3930 6868',
        openTime: '08:00',
        closeTime: '22:30',
        isActive: true,
      },
    });

    // 3. Users — Strictly 8 Official Prisma UserRole Enum Roles
    const usersSpec: Array<{
      id: string;
      email: string;
      phone: string;
      fullName: string;
      role: UserRole;
      branchId: string | null;
      loyaltyPoints?: number;
      membershipTier?: string;
      empCode?: string;
      position?: string;
    }> = [
      {
        id: 'usr-uat-superadmin',
        email: 'superadmin@huongviet.vn',
        phone: '0900000001',
        fullName: 'Nguyễn Quản Trị (Super Admin)',
        role: UserRole.SUPER_ADMIN,
        branchId: null,
      },
      // Branch Q1 Staff
      {
        id: 'usr-uat-manager-q1',
        email: 'manager.q1@huongviet.vn',
        phone: '0900000101',
        fullName: 'Trần Minh Quân (Quản Lý Q1)',
        role: UserRole.MANAGER,
        branchId: branchQ1.id,
        empCode: 'EMP-Q1-MGR',
        position: 'Quản lý chi nhánh Quận 1',
      },
      {
        id: 'usr-uat-reception-q1',
        email: 'reception.q1@huongviet.vn',
        phone: '0900000102',
        fullName: 'Lê Ngọc Mai (Lễ Tân Q1)',
        role: UserRole.RECEPTIONIST,
        branchId: branchQ1.id,
        empCode: 'EMP-Q1-REC',
        position: 'Lễ tân trưởng Q1',
      },
      {
        id: 'usr-uat-waiter-q1',
        email: 'waiter.q1@huongviet.vn',
        phone: '0900000103',
        fullName: 'Phạm Hoàng Nam (Phục Vụ Q1)',
        role: UserRole.WAITER,
        branchId: branchQ1.id,
        empCode: 'EMP-Q1-WAI',
        position: 'Nhân viên phục vụ Q1',
      },
      {
        id: 'usr-uat-chef-q1',
        email: 'chef.q1@huongviet.vn',
        phone: '0900000104',
        fullName: 'Võ Văn Hùng (Bếp Trưởng Q1)',
        role: UserRole.CHEF,
        branchId: branchQ1.id,
        empCode: 'EMP-Q1-CHF',
        position: 'Bếp trưởng Q1',
      },
      {
        id: 'usr-uat-cashier-q1',
        email: 'cashier.q1@huongviet.vn',
        phone: '0900000105',
        fullName: 'Đặng Thu Hà (Thu Ngân Q1)',
        role: UserRole.CASHIER,
        branchId: branchQ1.id,
        empCode: 'EMP-Q1-CSH',
        position: 'Thu ngân POS Q1',
      },
      {
        id: 'usr-uat-inventory-q1',
        email: 'inventory.q1@huongviet.vn',
        phone: '0900000106',
        fullName: 'Bùi Quốc Bảo (Thủ Kho Q1)',
        role: UserRole.INVENTORY_MANAGER,
        branchId: branchQ1.id,
        empCode: 'EMP-Q1-INV',
        position: 'Quản lý kho Q1',
      },
      // Branch Q3 Staff (for Multi-Branch Isolation & Cross-Branch UAT)
      {
        id: 'usr-uat-manager-q3',
        email: 'manager.q3@huongviet.vn',
        phone: '0900000301',
        fullName: 'Nguyễn Thị Lan (Quản Lý Q3)',
        role: UserRole.MANAGER,
        branchId: branchQ3.id,
        empCode: 'EMP-Q3-MGR',
        position: 'Quản lý chi nhánh Quận 3',
      },
      {
        id: 'usr-uat-reception-q3',
        email: 'reception.q3@huongviet.vn',
        phone: '0900000302',
        fullName: 'Hoàng Thanh Thảo (Lễ Tân Q3)',
        role: UserRole.RECEPTIONIST,
        branchId: branchQ3.id,
        empCode: 'EMP-Q3-REC',
        position: 'Lễ tân Q3',
      },
      {
        id: 'usr-uat-waiter-q3',
        email: 'waiter.q3@huongviet.vn',
        phone: '0900000303',
        fullName: 'Đỗ Tuấn Anh (Phục Vụ Q3)',
        role: UserRole.WAITER,
        branchId: branchQ3.id,
        empCode: 'EMP-Q3-WAI',
        position: 'Nhân viên phục vụ Q3',
      },
      {
        id: 'usr-uat-chef-q3',
        email: 'chef.q3@huongviet.vn',
        phone: '0900000304',
        fullName: 'Lý Quang Vinh (Bếp Trưởng Q3)',
        role: UserRole.CHEF,
        branchId: branchQ3.id,
        empCode: 'EMP-Q3-CHF',
        position: 'Bếp trưởng Q3',
      },
      {
        id: 'usr-uat-cashier-q3',
        email: 'cashier.q3@huongviet.vn',
        phone: '0900000305',
        fullName: 'Trương Mỹ Linh (Thu Ngân Q3)',
        role: UserRole.CASHIER,
        branchId: branchQ3.id,
        empCode: 'EMP-Q3-CSH',
        position: 'Thu ngân POS Q3',
      },
      {
        id: 'usr-uat-inventory-q3',
        email: 'inventory.q3@huongviet.vn',
        phone: '0900000306',
        fullName: 'Phan Đức Thành (Thủ Kho Q3)',
        role: UserRole.INVENTORY_MANAGER,
        branchId: branchQ3.id,
        empCode: 'EMP-Q3-INV',
        position: 'Quản lý kho Q3',
      },
      // Customers
      {
        id: 'usr-uat-customer-1',
        email: 'customer1@huongviet.vn',
        phone: '0901234567',
        fullName: 'Nguyễn Minh Khang (Khách VIP)',
        role: UserRole.CUSTOMER,
        branchId: null,
        loyaltyPoints: 250,
        membershipTier: 'GOLD',
      },
      {
        id: 'usr-uat-customer-2',
        email: 'customer2@huongviet.vn',
        phone: '0907654321',
        fullName: 'Lê Thùy Dung (Khách Thành Viên)',
        role: UserRole.CUSTOMER,
        branchId: null,
        loyaltyPoints: 120,
        membershipTier: 'SILVER',
      },
    ];

    for (const u of usersSpec) {
      await prisma.user.upsert({
        where: { email: u.email },
        update: {
          fullName: u.fullName,
          role: u.role,
          branchId: u.branchId,
          isActive: true,
          failedLoginAttempts: 0,
          lockedUntil: null,
        },
        create: {
          id: u.id,
          email: u.email,
          phone: u.phone,
          passwordHash,
          fullName: u.fullName,
          role: u.role,
          branchId: u.branchId,
          isActive: true,
          loyaltyPoints: u.loyaltyPoints ?? 0,
          membershipTier: u.membershipTier ?? 'BRONZE',
        },
      });

      if (u.empCode && u.branchId) {
        await prisma.employeeProfile.upsert({
          where: { userId: u.id },
          update: { branchId: u.branchId, position: u.position || u.role },
          create: {
            id: `emp-${u.empCode.toLowerCase()}`,
            userId: u.id,
            branchId: u.branchId,
            employeeCode: u.empCode,
            position: u.position || u.role,
            salary: new Prisma.Decimal('12000000'),
          },
        });
      }
    }

    // 4. Areas & Tables (Both HV-Q1 and HV-Q3)
    const areasSpec = [
      { id: 'area-q1-main', branchId: branchQ1.id, name: 'Sảnh Trệt (Trong nhà)', floor: 1, description: 'Khu vực chính thoáng rộng' },
      { id: 'area-q1-garden', branchId: branchQ1.id, name: 'Sân Vườn Sinh Thái', floor: 1, description: 'Không gian cây xanh ngoài trời' },
      { id: 'area-q1-vip', branchId: branchQ1.id, name: 'Phòng VIP Hoàng Gia', floor: 2, description: 'Phòng riêng cách âm tiếp khách' },
      { id: 'area-q3-main', branchId: branchQ3.id, name: 'Sảnh Chính Quận 3', floor: 1, description: 'Sảnh chính chi nhánh Quận 3' },
      { id: 'area-q3-vip', branchId: branchQ3.id, name: 'Phòng VIP Quận 3', floor: 2, description: 'Phòng VIP chi nhánh Quận 3' },
    ];
    for (const a of areasSpec) {
      await prisma.area.upsert({
        where: { id: a.id },
        update: { name: a.name, floor: a.floor },
        create: a,
      });
    }

    const tablesSpec: Array<{
      id: string;
      branchId: string;
      areaId: string;
      code: string;
      capacity: number;
      status: TableStatus;
      positionX: number;
      positionY: number;
    }> = [
      // Q1
      { id: 'tbl-q1-b01', branchId: branchQ1.id, areaId: 'area-q1-main', code: 'B01', capacity: 2, status: TableStatus.AVAILABLE, positionX: 50, positionY: 50 },
      { id: 'tbl-q1-b02', branchId: branchQ1.id, areaId: 'area-q1-main', code: 'B02', capacity: 4, status: TableStatus.OCCUPIED, positionX: 180, positionY: 50 },
      { id: 'tbl-q1-b03', branchId: branchQ1.id, areaId: 'area-q1-main', code: 'B03', capacity: 4, status: TableStatus.RESERVED, positionX: 310, positionY: 50 },
      { id: 'tbl-q1-b04', branchId: branchQ1.id, areaId: 'area-q1-main', code: 'B04', capacity: 6, status: TableStatus.CLEANING, positionX: 50, positionY: 180 },
      { id: 'tbl-q1-b05', branchId: branchQ1.id, areaId: 'area-q1-main', code: 'B05', capacity: 6, status: TableStatus.AVAILABLE, positionX: 180, positionY: 180 },
      { id: 'tbl-q1-sv01', branchId: branchQ1.id, areaId: 'area-q1-garden', code: 'SV-01', capacity: 4, status: TableStatus.AVAILABLE, positionX: 50, positionY: 50 },
      { id: 'tbl-q1-sv02', branchId: branchQ1.id, areaId: 'area-q1-garden', code: 'SV-02', capacity: 4, status: TableStatus.OCCUPIED, positionX: 180, positionY: 50 },
      { id: 'tbl-q1-sv03', branchId: branchQ1.id, areaId: 'area-q1-garden', code: 'SV-03', capacity: 6, status: TableStatus.AVAILABLE, positionX: 310, positionY: 50 },
      { id: 'tbl-q1-vip01', branchId: branchQ1.id, areaId: 'area-q1-vip', code: 'VIP-01', capacity: 8, status: TableStatus.RESERVED, positionX: 100, positionY: 80 },
      { id: 'tbl-q1-vip02', branchId: branchQ1.id, areaId: 'area-q1-vip', code: 'VIP-02', capacity: 12, status: TableStatus.AVAILABLE, positionX: 260, positionY: 80 },
      // Q3
      { id: 'tbl-q3-b01', branchId: branchQ3.id, areaId: 'area-q3-main', code: 'Q3-B01', capacity: 4, status: TableStatus.AVAILABLE, positionX: 50, positionY: 50 },
      { id: 'tbl-q3-b02', branchId: branchQ3.id, areaId: 'area-q3-main', code: 'Q3-B02', capacity: 4, status: TableStatus.OCCUPIED, positionX: 180, positionY: 50 },
      { id: 'tbl-q3-b03', branchId: branchQ3.id, areaId: 'area-q3-main', code: 'Q3-B03', capacity: 6, status: TableStatus.RESERVED, positionX: 310, positionY: 50 },
      { id: 'tbl-q3-b04', branchId: branchQ3.id, areaId: 'area-q3-main', code: 'Q3-B04', capacity: 4, status: TableStatus.CLEANING, positionX: 50, positionY: 180 },
      { id: 'tbl-q3-vip01', branchId: branchQ3.id, areaId: 'area-q3-vip', code: 'Q3-VIP01', capacity: 10, status: TableStatus.AVAILABLE, positionX: 100, positionY: 80 },
    ];
    for (const t of tablesSpec) {
      await prisma.restaurantTable.upsert({
        where: { branchId_code: { branchId: t.branchId, code: t.code } },
        update: { capacity: t.capacity, areaId: t.areaId },
        create: t,
      });
    }

    // 5. Menu Categories & Menu Items
    const categoriesSpec = [
      { id: 'cat-khai-vi', name: 'Khai vị', slug: 'khai-vi', displayOrder: 1 },
      { id: 'cat-mon-chinh', name: 'Món chính', slug: 'mon-chinh', displayOrder: 2 },
      { id: 'cat-lau-nuong', name: 'Lẩu & Nướng', slug: 'lau-nuong', displayOrder: 3 },
      { id: 'cat-trang-mieng', name: 'Tráng miệng', slug: 'trang-mieng', displayOrder: 4 },
      { id: 'cat-do-uong', name: 'Đồ uống', slug: 'do-uong', displayOrder: 5 },
    ];
    for (const c of categoriesSpec) {
      await prisma.menuCategory.upsert({
        where: { slug: c.slug },
        update: { name: c.name, displayOrder: c.displayOrder, isActive: true },
        create: { ...c, isActive: true },
      });
    }

    const menuItemsSpec = [
      {
        id: 'mnu-001',
        categoryId: 'cat-khai-vi',
        code: 'MNU-001',
        name: 'Gỏi cuốn tôm thịt Hương Việt',
        description: 'Tôm sú tươi, thịt ba chỉ luộc, rau sống hữu cơ cuốn bánh tráng mỏng kèm nước chấm tương đậu.',
        imageUrl: '/images/dishes/goi-cuon.jpg',
        basePrice: '85000',
        preparationMinutes: 10,
        isFeatured: true,
        status: 'AVAILABLE',
      },
      {
        id: 'mnu-002',
        categoryId: 'cat-mon-chinh',
        code: 'MNU-002',
        name: 'Bò Wagyu nướng đá muối Himalaya',
        description: 'Thịt bò Wagyu thượng hạng áp chảo trên đá muối nóng, dùng kèm tiêu xanh Phú Quốc.',
        imageUrl: '/images/dishes/bo-wagyu.jpg',
        basePrice: '480000',
        preparationMinutes: 20,
        isFeatured: true,
        status: 'AVAILABLE',
      },
      {
        id: 'mnu-003',
        categoryId: 'cat-mon-chinh',
        code: 'MNU-003',
        name: 'Cá bống sông Trà kho tộ',
        description: 'Cá bống kho nước mắm Phú Quốc nguyên chất, tiêu đen, ăn kèm cơm gạo ST25.',
        imageUrl: '/images/dishes/ca-kho-to.jpg',
        basePrice: '165000',
        preparationMinutes: 18,
        isFeatured: true,
        status: 'AVAILABLE',
      },
      {
        id: 'mnu-004',
        categoryId: 'cat-lau-nuong',
        code: 'MNU-004',
        name: 'Lẩu hải sản Hương Việt',
        description: 'Nước dùng chua cay thanh ngọt cùng tôm sú, mực ống và rau nấm tươi theo mùa.',
        imageUrl: '/images/dishes/lau-cua-dong.jpg',
        basePrice: '390000',
        preparationMinutes: 25,
        spiceLevel: 1,
        isFeatured: true,
        status: 'AVAILABLE',
      },
      {
        id: 'mnu-005',
        categoryId: 'cat-mon-chinh',
        code: 'MNU-005',
        name: 'Phở bò đặc biệt nước trong',
        description: 'Nước dùng ninh xương 18 giờ, thịt bò tái nạm gầu mềm thơm.',
        imageUrl: 'https://images.unsplash.com/photo-1582878826629-29b7ad1cdc43?auto=format&fit=crop&w=600&q=80',
        basePrice: '110000',
        preparationMinutes: 12,
        isFeatured: false,
        status: 'AVAILABLE',
      },
      {
        id: 'mnu-006',
        categoryId: 'cat-lau-nuong',
        code: 'MNU-006',
        name: 'Sườn non nướng mật ong',
        description: 'Sườn non ướp mật ong rừng và ngũ vị, nướng than hoa thơm lừng.',
        imageUrl: 'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=600&q=80',
        basePrice: '245000',
        preparationMinutes: 20,
        isFeatured: false,
        status: 'AVAILABLE',
      },
      {
        id: 'mnu-007',
        categoryId: 'cat-khai-vi',
        code: 'MNU-007',
        name: 'Nem rán Hà Nội nấm hương',
        description: 'Nem rán giòn rụm nhân thịt băm, mộc nhĩ và nấm hương rừng.',
        imageUrl: '/images/dishes/cha-gio.jpg',
        basePrice: '95000',
        preparationMinutes: 15,
        isFeatured: false,
        status: 'AVAILABLE',
      },
      {
        id: 'mnu-008',
        categoryId: 'cat-mon-chinh',
        code: 'MNU-008',
        name: 'Cơm chiên hải sản gạo ST25',
        description: 'Gạo ST25 chiên tơi cùng tôm sú và rau củ hữu cơ.',
        imageUrl: '/images/dishes/com-chien.jpg',
        basePrice: '145000',
        preparationMinutes: 14,
        isFeatured: false,
        status: 'AVAILABLE',
      },
      // Items WITHOUT BOM (non-tracked / beverage / dessert)
      {
        id: 'mnu-009',
        categoryId: 'cat-trang-mieng',
        code: 'MNU-009',
        name: 'Chè khúc bạch hạnh nhân',
        description: 'Khúc bạch mềm mịn, nhãn lồng và hạnh nhân lát rang thơm.',
        imageUrl: '/images/dishes/che-sen.jpg',
        basePrice: '55000',
        preparationMinutes: 5,
        isFeatured: false,
        status: 'AVAILABLE',
      },
      {
        id: 'mnu-010',
        categoryId: 'cat-do-uong',
        code: 'MNU-010',
        name: 'Trà đào cam sả',
        description: 'Trà đen ủ lạnh pha cam vàng, sả tươi và đào ngâm giòn.',
        imageUrl: '/images/dishes/tra-sen-vang.jpg',
        basePrice: '59000',
        preparationMinutes: 5,
        isFeatured: true,
        status: 'AVAILABLE',
      },
      {
        id: 'mnu-011',
        categoryId: 'cat-do-uong',
        code: 'MNU-011',
        name: 'Nước suối khoáng tinh khiết',
        description: 'Chai thủy tinh 500ml.',
        imageUrl: 'https://images.unsplash.com/photo-1548839140-29a749e1cf4d?auto=format&fit=crop&w=600&q=80',
        basePrice: '25000',
        preparationMinutes: 2,
        isFeatured: false,
        status: 'AVAILABLE',
      },
      // OUT_OF_STOCK Item
      {
        id: 'mnu-012',
        categoryId: 'cat-lau-nuong',
        code: 'MNU-012',
        name: 'Tôm hùm bông nướng phô mai',
        description: 'Món đặc sản theo mùa (tạm hết hàng trong ngày).',
        imageUrl: '/images/dishes/tom-hum-bong-pho-mai.jpg',
        basePrice: '1250000',
        preparationMinutes: 30,
        isFeatured: false,
        status: 'OUT_OF_STOCK',
      },
    ];

    for (const m of menuItemsSpec) {
      await prisma.menuItem.upsert({
        where: { code: m.code },
        update: {
          name: m.name,
          imageUrl: (m as any).imageUrl || null,
          basePrice: new Prisma.Decimal(m.basePrice),
          status: m.status,
          categoryId: m.categoryId,
        },
        create: {
          id: m.id,
          categoryId: m.categoryId,
          code: m.code,
          name: m.name,
          description: m.description,
          imageUrl: (m as any).imageUrl || null,
          basePrice: new Prisma.Decimal(m.basePrice),
          preparationMinutes: m.preparationMinutes,
          spiceLevel: (m as any).spiceLevel ?? 0,
          isFeatured: m.isFeatured,
          status: m.status,
        },
      });
    }

    // 6. Suppliers, Ingredients, BranchInventory (Q1 & Q3), BOM (RecipeItem)
    const sup1 = await prisma.supplier.upsert({
      where: { id: 'sup-uat-001' },
      update: { name: 'Công ty Thực Phẩm Sạch Đà Lạt' },
      create: {
        id: 'sup-uat-001',
        name: 'Công ty Thực Phẩm Sạch Đà Lạt',
        contactPerson: 'Anh Minh Đức',
        phone: '0263 3822 111',
        email: 'sales@dalatfresh.vn',
        address: '12 Phan Đình Phùng, TP. Đà Lạt',
        isActive: true,
      },
    });

    const sup2 = await prisma.supplier.upsert({
      where: { id: 'sup-uat-002' },
      update: { name: 'Hải Sản Tươi Sống Phan Thiết' },
      create: {
        id: 'sup-uat-002',
        name: 'Hải Sản Tươi Sống Phan Thiết',
        contactPerson: 'Chị Ngọc Hân',
        phone: '0252 3811 222',
        email: 'order@phanthietseafood.vn',
        address: '88 Nguyễn Đình Chiểu, TP. Phan Thiết',
        isActive: true,
      },
    });

    const ingredientsSpec = [
      { id: 'ing-001', code: 'ING-001', name: 'Thịt bò Wagyu A5', unit: 'kg', costPrice: '1200000', minStock: '5', q1Stock: '25.0000', q3Stock: '18.0000', supplierId: sup1.id },
      { id: 'ing-002', code: 'ING-002', name: 'Tôm sú tươi loại 1', unit: 'kg', costPrice: '320000', minStock: '6', q1Stock: '30.0000', q3Stock: '22.0000', supplierId: sup2.id },
      { id: 'ing-003', code: 'ING-003', name: 'Cá bống sông Trà', unit: 'kg', costPrice: '210000', minStock: '4', q1Stock: '15.0000', q3Stock: '12.0000', supplierId: sup2.id },
      { id: 'ing-004', code: 'ING-004', name: 'Gạo thơm ST25', unit: 'kg', costPrice: '38000', minStock: '10', q1Stock: '60.0000', q3Stock: '45.0000', supplierId: sup1.id },
      { id: 'ing-005', code: 'ING-005', name: 'Rau củ hữu cơ hỗn hợp', unit: 'kg', costPrice: '45000', minStock: '8', q1Stock: '40.0000', q3Stock: '30.0000', supplierId: sup1.id },
      { id: 'ing-006', code: 'ING-006', name: 'Nước mắm Phú Quốc 40 độ đạm', unit: 'lít', costPrice: '95000', minStock: '5', q1Stock: '20.0000', q3Stock: '15.0000', supplierId: sup2.id },
      { id: 'ing-007', code: 'ING-007', name: 'Sườn non heo sạch', unit: 'kg', costPrice: '185000', minStock: '5', q1Stock: '24.0000', q3Stock: '16.0000', supplierId: sup1.id },
      // Scarce / Low-stock ingredient for low-stock warning & BOM shortage testing
      { id: 'ing-008', code: 'ING-008', name: 'Nấm hương rừng khô (Tồn thấp)', unit: 'kg', costPrice: '450000', minStock: '5', q1Stock: '0.8000', q3Stock: '1.2000', supplierId: sup1.id },
    ];

    for (const ing of ingredientsSpec) {
      const totalStock = new Prisma.Decimal(ing.q1Stock).add(new Prisma.Decimal(ing.q3Stock));
      await prisma.ingredient.upsert({
        where: { code: ing.code },
        update: {
          name: ing.name,
          unit: ing.unit,
          minStockAlert: new Prisma.Decimal(ing.minStock),
          costPrice: new Prisma.Decimal(ing.costPrice),
          supplierId: ing.supplierId,
        },
        create: {
          id: ing.id,
          code: ing.code,
          name: ing.name,
          unit: ing.unit,
          currentStock: totalStock,
          minStockAlert: new Prisma.Decimal(ing.minStock),
          costPrice: new Prisma.Decimal(ing.costPrice),
          supplierId: ing.supplierId,
        },
      });

      // BranchInventory Q1 & Q3
      for (const [bId, qty] of [
        [branchQ1.id, ing.q1Stock],
        [branchQ3.id, ing.q3Stock],
      ] as const) {
        await prisma.branchInventory.upsert({
          where: { branchId_ingredientId: { branchId: bId, ingredientId: ing.id } },
          update: {
            minStockAlert: new Prisma.Decimal(ing.minStock),
            averageCost: new Prisma.Decimal(ing.costPrice),
          },
          create: {
            branchId: bId,
            ingredientId: ing.id,
            currentStock: new Prisma.Decimal(qty),
            minStockAlert: new Prisma.Decimal(ing.minStock),
            averageCost: new Prisma.Decimal(ing.costPrice),
            lastPurchasePrice: new Prisma.Decimal(ing.costPrice),
          },
        });

        // Idempotent OPENING_BALANCE InventoryMovement
        const refId = `SEED-OPEN-${bId}-${ing.code}`;
        await prisma.inventoryMovement.upsert({
          where: {
            referenceType_referenceId_ingredientId: {
              referenceType: 'OPENING_SEED',
              referenceId: refId,
              ingredientId: ing.id,
            },
          },
          update: {},
          create: {
            ingredientId: ing.id,
            branchId: bId,
            type: InventoryMovementType.OPENING_BALANCE,
            quantity: new Prisma.Decimal(qty),
            balanceBefore: new Prisma.Decimal('0'),
            balanceAfter: new Prisma.Decimal(qty),
            unitPrice: new Prisma.Decimal(ing.costPrice),
            unitCost: new Prisma.Decimal(ing.costPrice),
            reason: `Số dư đầu kỳ UAT (${LOCAL_UAT_SEED_VERSION})`,
            referenceType: 'OPENING_SEED',
            referenceId: refId,
            createdById: 'usr-uat-superadmin',
          },
        });
      }
    }

    // BOM Recipes (RecipeItem)
    const recipesSpec = [
      { menuItemId: 'mnu-001', ingredientId: 'ing-002', qty: '0.1500' }, // Gỏi cuốn -> Tôm sú
      { menuItemId: 'mnu-001', ingredientId: 'ing-005', qty: '0.1000' }, // Gỏi cuốn -> Rau củ
      { menuItemId: 'mnu-002', ingredientId: 'ing-001', qty: '0.2500' }, // Bò Wagyu -> 0.25kg Wagyu
      { menuItemId: 'mnu-003', ingredientId: 'ing-003', qty: '0.3000' }, // Cá bống kho tộ -> 0.3kg Cá bống
      { menuItemId: 'mnu-003', ingredientId: 'ing-006', qty: '0.0500' }, // Cá bống kho tộ -> 0.05L Nước mắm
      { menuItemId: 'mnu-004', ingredientId: 'ing-002', qty: '0.3500' }, // Lẩu hải sản -> Tôm sú
      { menuItemId: 'mnu-004', ingredientId: 'ing-005', qty: '0.3000' }, // Lẩu hải sản -> Rau củ
      { menuItemId: 'mnu-005', ingredientId: 'ing-001', qty: '0.1500' }, // Phở bò -> Bò
      { menuItemId: 'mnu-006', ingredientId: 'ing-007', qty: '0.3500' }, // Sườn non nướng -> Sườn non
      { menuItemId: 'mnu-007', ingredientId: 'ing-008', qty: '0.5000' }, // Nem rán nấm hương -> 0.5kg Nấm hương (tồn 0.8kg -> gọi 2 phần sẽ vượt tồn!)
      { menuItemId: 'mnu-008', ingredientId: 'ing-004', qty: '0.2500' }, // Cơm chiên -> Gạo ST25
      { menuItemId: 'mnu-008', ingredientId: 'ing-002', qty: '0.1500' }, // Cơm chiên -> Tôm sú
    ];
    for (const r of recipesSpec) {
      await prisma.recipeItem.upsert({
        where: { menuItemId_ingredientId: { menuItemId: r.menuItemId, ingredientId: r.ingredientId } },
        update: { quantityNeeded: new Prisma.Decimal(r.qty) },
        create: {
          menuItemId: r.menuItemId,
          ingredientId: r.ingredientId,
          quantityNeeded: new Prisma.Decimal(r.qty),
        },
      });
    }

    // 7. Vouchers (Active with quota + Exhausted quota)
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const nextYear = new Date(now.getFullYear() + 1, now.getMonth(), 28);

    const vouchersSpec = [
      {
        id: 'vch-uat-20pct',
        code: 'HUONGVIET20',
        description: 'Giảm 20% tối đa 200.000đ cho đơn từ 300.000đ',
        discountPercent: 20,
        discountAmount: null,
        maxDiscount: new Prisma.Decimal('200000'),
        minOrderValue: new Prisma.Decimal('300000'),
        maxUsage: 100,
        usedCount: 5,
        startDate: startOfMonth,
        endDate: nextYear,
        isActive: true,
      },
      {
        id: 'vch-uat-50k',
        code: 'WELCOME50K',
        description: 'Giảm trực tiếp 50.000đ cho khách hàng thành viên',
        discountPercent: null,
        discountAmount: new Prisma.Decimal('50000'),
        maxDiscount: new Prisma.Decimal('50000'),
        minOrderValue: new Prisma.Decimal('150000'),
        maxUsage: 50,
        usedCount: 2,
        startDate: startOfMonth,
        endDate: nextYear,
        isActive: true,
      },
      {
        id: 'vch-uat-exhausted',
        code: 'EXHAUSTED100',
        description: 'Voucher đã hết lượt sử dụng (UAT kiểm tra quota)',
        discountPercent: 15,
        discountAmount: null,
        maxDiscount: new Prisma.Decimal('100000'),
        minOrderValue: new Prisma.Decimal('100000'),
        maxUsage: 10,
        usedCount: 10,
        startDate: startOfMonth,
        endDate: nextYear,
        isActive: true,
      },
    ];
    for (const v of vouchersSpec) {
      await prisma.voucher.upsert({
        where: { code: v.code },
        update: { description: v.description, isActive: v.isActive },
        create: v,
      });
    }

    // 8. Reservations (PENDING, CONFIRMED, CHECKED_IN, CANCELLED, near-conflict, Q3)
    const todayPlus2h = new Date(now.getTime() + 2 * 60 * 60 * 1000);
    const tomorrow19h = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 19, 0, 0);
    const yesterday18h = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 18, 0, 0);

    const reservationsSpec = [
      {
        id: 'res-uat-q1-pending',
        reservationCode: 'RES-UAT-Q1-001',
        branchId: branchQ1.id,
        tableId: 'tbl-q1-b05',
        userId: 'usr-uat-customer-1',
        guestName: 'Nguyễn Minh Khang',
        guestPhone: '0901234567',
        guestEmail: 'customer1@huongviet.vn',
        guestCount: 4,
        reservationTime: tomorrow19h,
        status: ReservationStatus.PENDING,
        specialRequests: 'Bàn gần cửa sổ (UAT Pending)',
      },
      {
        id: 'res-uat-q1-confirmed',
        reservationCode: 'RES-UAT-Q1-002',
        branchId: branchQ1.id,
        tableId: 'tbl-q1-b03',
        userId: 'usr-uat-customer-1',
        guestName: 'Nguyễn Minh Khang',
        guestPhone: '0901234567',
        guestEmail: 'customer1@huongviet.vn',
        guestCount: 4,
        reservationTime: todayPlus2h,
        status: ReservationStatus.CONFIRMED,
        specialRequests: 'Chuẩn bị ghế trẻ em (UAT Confirmed)',
      },
      {
        id: 'res-uat-q1-checkedin',
        reservationCode: 'RES-UAT-Q1-003',
        branchId: branchQ1.id,
        tableId: 'tbl-q1-b02',
        userId: 'usr-uat-customer-2',
        guestName: 'Lê Thùy Dung',
        guestPhone: '0907654321',
        guestEmail: 'customer2@huongviet.vn',
        guestCount: 3,
        reservationTime: now,
        status: ReservationStatus.CHECKED_IN,
        checkedInAt: now,
        specialRequests: 'Khách đã check-in bàn B02',
      },
      {
        id: 'res-uat-q1-cancelled',
        reservationCode: 'RES-UAT-Q1-004',
        branchId: branchQ1.id,
        tableId: 'tbl-q1-vip01',
        userId: 'usr-uat-customer-2',
        guestName: 'Lê Thùy Dung',
        guestPhone: '0907654321',
        guestEmail: 'customer2@huongviet.vn',
        guestCount: 8,
        reservationTime: yesterday18h,
        status: ReservationStatus.CANCELLED,
        cancellationReason: 'Thay đổi lịch hẹn (UAT Cancelled)',
      },
      {
        id: 'res-uat-q1-conflict',
        reservationCode: 'RES-UAT-Q1-005',
        branchId: branchQ1.id,
        tableId: 'tbl-q1-vip01',
        userId: 'usr-uat-customer-1',
        guestName: 'Trần Hoàng Gia',
        guestPhone: '0909998877',
        guestEmail: 'vipguest@huongviet.vn',
        guestCount: 8,
        reservationTime: todayPlus2h,
        status: ReservationStatus.CONFIRMED,
        depositAmount: new Prisma.Decimal('200000'),
        depositPaid: true,
        specialRequests: 'Tiệc tiếp khách VIP-01 (UAT Conflict Slot)',
      },
      {
        id: 'res-uat-q3-confirmed',
        reservationCode: 'RES-UAT-Q3-001',
        branchId: branchQ3.id,
        tableId: 'tbl-q3-b03',
        userId: 'usr-uat-customer-2',
        guestName: 'Lê Thùy Dung (Chi nhánh Q3)',
        guestPhone: '0907654321',
        guestEmail: 'customer2@huongviet.vn',
        guestCount: 4,
        reservationTime: todayPlus2h,
        status: ReservationStatus.CONFIRMED,
        specialRequests: 'Đặt bàn chi nhánh Quận 3 (Multi-Branch UAT)',
      },
    ];
    for (const r of reservationsSpec) {
      await prisma.reservation.upsert({
        where: { reservationCode: r.reservationCode },
        update: {},
        create: r,
      });
    }

    // 9. ServiceSessions, Orders, OrderItems, Invoices, Payments
    // 9a. Active Session Q1 B02 (mixed item statuses: PENDING, COOKING, READY, SERVED, CANCELLED)
    await prisma.serviceSession.upsert({
      where: { id: 'sess-uat-q1-active' },
      update: {},
      create: {
        id: 'sess-uat-q1-active',
        branchId: branchQ1.id,
        tableId: 'tbl-q1-b02',
        reservationId: 'res-uat-q1-checkedin',
        openedById: 'usr-uat-waiter-q1',
        sessionToken: 'TOKEN-UAT-Q1-B02',
        status: SessionStatus.OPEN,
        guestCount: 3,
        notes: 'Phiên đang phục vụ — có đủ trạng thái món KDS',
      },
    });

    await prisma.order.upsert({
      where: { id: 'ord-uat-q1-active-1' },
      update: {},
      create: {
        id: 'ord-uat-q1-active-1',
        sessionId: 'sess-uat-q1-active',
        orderNumber: 'ORD-UAT-Q1-001',
        status: OrderStatus.IN_PROGRESS,
        createdById: 'usr-uat-waiter-q1',
        totalEstimatedAmount: new Prisma.Decimal('840000'),
        notes: 'Đơn gọi món UAT Q1 B02',
      },
    });

    const mixedOrderItems = [
      { id: 'oi-uat-1', orderId: 'ord-uat-q1-active-1', menuItemId: 'mnu-001', itemName: 'Gỏi cuốn tôm thịt Hương Việt', itemPrice: '85000', quantity: 2, status: OrderItemStatus.SERVED },
      { id: 'oi-uat-2', orderId: 'ord-uat-q1-active-1', menuItemId: 'mnu-003', itemName: 'Cá bống sông Trà kho tộ', itemPrice: '165000', quantity: 1, status: OrderItemStatus.READY },
      { id: 'oi-uat-3', orderId: 'ord-uat-q1-active-1', menuItemId: 'mnu-006', itemName: 'Sườn non nướng mật ong', itemPrice: '245000', quantity: 1, status: OrderItemStatus.COOKING },
      { id: 'oi-uat-4', orderId: 'ord-uat-q1-active-1', menuItemId: 'mnu-008', itemName: 'Cơm chiên hải sản gạo ST25', itemPrice: '145000', quantity: 1, status: OrderItemStatus.PENDING },
      { id: 'oi-uat-5', orderId: 'ord-uat-q1-active-1', menuItemId: 'mnu-010', itemName: 'Trà đào cam sả', itemPrice: '59000', quantity: 1, status: OrderItemStatus.CANCELLED, cancelReason: 'Khách đổi ý (UAT)' },
    ];
    for (const oi of mixedOrderItems) {
      await prisma.orderItem.upsert({
        where: { id: oi.id },
        update: {},
        create: {
          ...oi,
          itemPrice: new Prisma.Decimal(oi.itemPrice),
        },
      });
    }

    // 9b. Active Session Q1 SV-02 (ALL items SERVED -> ready for POS checkout UAT)
    await prisma.serviceSession.upsert({
      where: { id: 'sess-uat-q1-ready-pay' },
      update: {},
      create: {
        id: 'sess-uat-q1-ready-pay',
        branchId: branchQ1.id,
        tableId: 'tbl-q1-sv02',
        openedById: 'usr-uat-waiter-q1',
        sessionToken: 'TOKEN-UAT-Q1-SV02',
        status: SessionStatus.OPEN,
        guestCount: 2,
        notes: 'Phiên sẵn sàng thanh toán POS (tất cả món đã SERVED)',
      },
    });
    await prisma.order.upsert({
      where: { id: 'ord-uat-q1-ready-pay' },
      update: {},
      create: {
        id: 'ord-uat-q1-ready-pay',
        sessionId: 'sess-uat-q1-ready-pay',
        orderNumber: 'ORD-UAT-Q1-002',
        status: OrderStatus.SERVED,
        createdById: 'usr-uat-waiter-q1',
        totalEstimatedAmount: new Prisma.Decimal('598000'),
      },
    });
    await prisma.orderItem.upsert({
      where: { id: 'oi-uat-rp-1' },
      update: {},
      create: {
        id: 'oi-uat-rp-1',
        orderId: 'ord-uat-q1-ready-pay',
        menuItemId: 'mnu-002',
        itemName: 'Bò Wagyu nướng đá muối Himalaya',
        itemPrice: new Prisma.Decimal('480000'),
        quantity: 1,
        status: OrderItemStatus.SERVED,
      },
    });
    await prisma.orderItem.upsert({
      where: { id: 'oi-uat-rp-2' },
      update: {},
      create: {
        id: 'oi-uat-rp-2',
        orderId: 'ord-uat-q1-ready-pay',
        menuItemId: 'mnu-010',
        itemName: 'Trà đào cam sả',
        itemPrice: new Prisma.Decimal('59000'),
        quantity: 2,
        status: OrderItemStatus.SERVED,
      },
    });

    // 9c. Closed Paid Session Q1 B01 (PAID Invoice -> Refundable UAT)
    await prisma.serviceSession.upsert({
      where: { id: 'sess-uat-q1-paid' },
      update: {},
      create: {
        id: 'sess-uat-q1-paid',
        branchId: branchQ1.id,
        tableId: 'tbl-q1-b01',
        openedById: 'usr-uat-waiter-q1',
        sessionToken: 'TOKEN-UAT-Q1-PAID',
        status: SessionStatus.CLOSED,
        guestCount: 2,
        closedAt: now,
        notes: 'Phiên đã thanh toán (UAT kiểm tra hoàn tiền & báo cáo)',
      },
    });
    await prisma.order.upsert({
      where: { id: 'ord-uat-q1-paid' },
      update: {},
      create: {
        id: 'ord-uat-q1-paid',
        sessionId: 'sess-uat-q1-paid',
        orderNumber: 'ORD-UAT-Q1-PAID',
        status: OrderStatus.SERVED,
        createdById: 'usr-uat-waiter-q1',
        totalEstimatedAmount: new Prisma.Decimal('390000'),
      },
    });
    await prisma.orderItem.upsert({
      where: { id: 'oi-uat-paid-1' },
      update: {},
      create: {
        id: 'oi-uat-paid-1',
        orderId: 'ord-uat-q1-paid',
        menuItemId: 'mnu-004',
        itemName: 'Lẩu hải sản Hương Việt',
        itemPrice: new Prisma.Decimal('390000'),
        quantity: 1,
        status: OrderItemStatus.SERVED,
      },
    });
    await prisma.invoice.upsert({
      where: { invoiceNumber: 'INV-UAT-Q1-PAID' },
      update: {},
      create: {
        id: 'inv-uat-q1-paid',
        sessionId: 'sess-uat-q1-paid',
        invoiceNumber: 'INV-UAT-Q1-PAID',
        subtotal: new Prisma.Decimal('390000'),
        taxAmount: new Prisma.Decimal('31200'),
        serviceFeeAmount: new Prisma.Decimal('19500'),
        discountAmount: new Prisma.Decimal('0'),
        depositDeducted: new Prisma.Decimal('0'),
        finalAmount: new Prisma.Decimal('440700'),
        status: InvoiceStatus.PAID,
        cashierId: 'usr-uat-cashier-q1',
        paymentMethod: PaymentMethod.CASH,
        paidAt: now,
      },
    });
    await prisma.payment.upsert({
      where: { transactionCode: 'TXN-UAT-Q1-PAID' },
      update: {},
      create: {
        id: 'pay-uat-q1-paid',
        invoiceId: 'inv-uat-q1-paid',
        transactionCode: 'TXN-UAT-Q1-PAID',
        amount: new Prisma.Decimal('440700'),
        paymentMethod: PaymentMethod.CASH,
        status: PaymentStatus.SUCCESS,
        idempotencyKey: 'IDEMP-UAT-Q1-PAID',
      },
    });

    // 9d. Payment-Pending Session with FAILED payment (UAT payment failure / retry test)
    await prisma.serviceSession.upsert({
      where: { id: 'sess-uat-q1-failed-pay' },
      update: {},
      create: {
        id: 'sess-uat-q1-failed-pay',
        branchId: branchQ1.id,
        tableId: 'tbl-q1-b04',
        openedById: 'usr-uat-waiter-q1',
        sessionToken: 'TOKEN-UAT-Q1-FAILED',
        status: SessionStatus.PAYMENT_PENDING,
        guestCount: 2,
        notes: 'Phiên có hóa đơn PENDING & 1 giao dịch FAILED (UAT)',
      },
    });
    await prisma.order.upsert({
      where: { id: 'ord-uat-q1-failed-pay' },
      update: {},
      create: {
        id: 'ord-uat-q1-failed-pay',
        sessionId: 'sess-uat-q1-failed-pay',
        orderNumber: 'ORD-UAT-Q1-FAIL',
        status: OrderStatus.SERVED,
        createdById: 'usr-uat-waiter-q1',
        totalEstimatedAmount: new Prisma.Decimal('165000'),
      },
    });
    await prisma.orderItem.upsert({
      where: { id: 'oi-uat-fail-1' },
      update: {},
      create: {
        id: 'oi-uat-fail-1',
        orderId: 'ord-uat-q1-failed-pay',
        menuItemId: 'mnu-003',
        itemName: 'Cá bống sông Trà kho tộ',
        itemPrice: new Prisma.Decimal('165000'),
        quantity: 1,
        status: OrderItemStatus.SERVED,
      },
    });
    await prisma.invoice.upsert({
      where: { invoiceNumber: 'INV-UAT-Q1-PENDING' },
      update: {},
      create: {
        id: 'inv-uat-q1-pending',
        sessionId: 'sess-uat-q1-failed-pay',
        invoiceNumber: 'INV-UAT-Q1-PENDING',
        subtotal: new Prisma.Decimal('165000'),
        taxAmount: new Prisma.Decimal('13200'),
        serviceFeeAmount: new Prisma.Decimal('8250'),
        discountAmount: new Prisma.Decimal('0'),
        depositDeducted: new Prisma.Decimal('0'),
        finalAmount: new Prisma.Decimal('186450'),
        status: InvoiceStatus.PENDING,
        cashierId: 'usr-uat-cashier-q1',
        paymentMethod: PaymentMethod.VNPAY,
      },
    });
    await prisma.payment.upsert({
      where: { transactionCode: 'TXN-UAT-Q1-FAILED' },
      update: {},
      create: {
        id: 'pay-uat-q1-failed',
        invoiceId: 'inv-uat-q1-pending',
        transactionCode: 'TXN-UAT-Q1-FAILED',
        amount: new Prisma.Decimal('186450'),
        paymentMethod: PaymentMethod.VNPAY,
        status: PaymentStatus.FAILED,
        idempotencyKey: 'IDEMP-UAT-Q1-FAILED',
        gatewayResponse: { vnp_ResponseCode: '24', message: 'Customer cancelled transaction (UAT Seed)' },
      },
    });

    // 9e. Active Session Q3 Q3-B02 (for Multi-Branch Isolation)
    await prisma.serviceSession.upsert({
      where: { id: 'sess-uat-q3-active' },
      update: {},
      create: {
        id: 'sess-uat-q3-active',
        branchId: branchQ3.id,
        tableId: 'tbl-q3-b02',
        openedById: 'usr-uat-waiter-q3',
        sessionToken: 'TOKEN-UAT-Q3-B02',
        status: SessionStatus.OPEN,
        guestCount: 4,
        notes: 'Phiên đang phục vụ Chi nhánh Q3 (Multi-Branch UAT)',
      },
    });
    await prisma.order.upsert({
      where: { id: 'ord-uat-q3-active-1' },
      update: {},
      create: {
        id: 'ord-uat-q3-active-1',
        sessionId: 'sess-uat-q3-active',
        orderNumber: 'ORD-UAT-Q3-001',
        status: OrderStatus.IN_PROGRESS,
        createdById: 'usr-uat-waiter-q3',
        totalEstimatedAmount: new Prisma.Decimal('220000'),
      },
    });
    await prisma.orderItem.upsert({
      where: { id: 'oi-uat-q3-1' },
      update: {},
      create: {
        id: 'oi-uat-q3-1',
        orderId: 'ord-uat-q3-active-1',
        menuItemId: 'mnu-005',
        itemName: 'Phở bò đặc biệt nước trong',
        itemPrice: new Prisma.Decimal('110000'),
        quantity: 2,
        status: OrderItemStatus.PENDING,
      },
    });

    // 10. Purchase Orders (DRAFT, SUBMITTED, APPROVED, PARTIALLY_RECEIVED + Q3 SUBMITTED)
    await prisma.purchaseOrder.upsert({
      where: { poNumber: 'PO-UAT-Q1-DRAFT' },
      update: {},
      create: {
        id: 'po-uat-q1-draft',
        poNumber: 'PO-UAT-Q1-DRAFT',
        branchId: branchQ1.id,
        supplierId: sup1.id,
        supplierName: sup1.name,
        status: PurchaseOrderStatus.DRAFT,
        totalEstimatedAmount: new Prisma.Decimal('6000000'),
        createdById: 'usr-uat-inventory-q1',
        notes: 'Phiếu nháp chờ gửi duyệt (UAT)',
      },
    });
    await prisma.purchaseOrderItem.upsert({
      where: { purchaseOrderId_ingredientId: { purchaseOrderId: 'po-uat-q1-draft', ingredientId: 'ing-001' } },
      update: {},
      create: {
        id: 'poi-uat-draft-1',
        purchaseOrderId: 'po-uat-q1-draft',
        ingredientId: 'ing-001',
        expectedQty: new Prisma.Decimal('5.0000'),
        receivedQty: new Prisma.Decimal('0'),
        unitPrice: new Prisma.Decimal('1200000'),
        unit: 'kg',
        status: PurchaseOrderItemStatus.PENDING,
      },
    });

    await prisma.purchaseOrder.upsert({
      where: { poNumber: 'PO-UAT-Q1-SUBMITTED' },
      update: {},
      create: {
        id: 'po-uat-q1-submitted',
        poNumber: 'PO-UAT-Q1-SUBMITTED',
        branchId: branchQ1.id,
        supplierId: sup2.id,
        supplierName: sup2.name,
        status: PurchaseOrderStatus.SUBMITTED,
        totalEstimatedAmount: new Prisma.Decimal('3200000'),
        createdById: 'usr-uat-inventory-q1',
        notes: 'Phiếu đã nộp — Manager Q1 duyệt theo Four-Eyes (UAT)',
      },
    });
    await prisma.purchaseOrderItem.upsert({
      where: { purchaseOrderId_ingredientId: { purchaseOrderId: 'po-uat-q1-submitted', ingredientId: 'ing-002' } },
      update: {},
      create: {
        id: 'poi-uat-sub-1',
        purchaseOrderId: 'po-uat-q1-submitted',
        ingredientId: 'ing-002',
        expectedQty: new Prisma.Decimal('10.0000'),
        receivedQty: new Prisma.Decimal('0'),
        unitPrice: new Prisma.Decimal('320000'),
        unit: 'kg',
        status: PurchaseOrderItemStatus.PENDING,
      },
    });

    await prisma.purchaseOrder.upsert({
      where: { poNumber: 'PO-UAT-Q1-APPROVED' },
      update: {},
      create: {
        id: 'po-uat-q1-approved',
        poNumber: 'PO-UAT-Q1-APPROVED',
        branchId: branchQ1.id,
        supplierId: sup1.id,
        supplierName: sup1.name,
        status: PurchaseOrderStatus.APPROVED,
        totalEstimatedAmount: new Prisma.Decimal('2250000'),
        createdById: 'usr-uat-inventory-q1',
        approvedById: 'usr-uat-manager-q1',
        approvedAt: now,
        notes: 'Phiếu đã duyệt — sẵn sàng nhận hàng nhiều đợt (UAT)',
      },
    });
    await prisma.purchaseOrderItem.upsert({
      where: { purchaseOrderId_ingredientId: { purchaseOrderId: 'po-uat-q1-approved', ingredientId: 'ing-008' } },
      update: {},
      create: {
        id: 'poi-uat-app-1',
        purchaseOrderId: 'po-uat-q1-approved',
        ingredientId: 'ing-008',
        expectedQty: new Prisma.Decimal('5.0000'),
        receivedQty: new Prisma.Decimal('0'),
        unitPrice: new Prisma.Decimal('450000'),
        unit: 'kg',
        status: PurchaseOrderItemStatus.PENDING,
      },
    });

    await prisma.purchaseOrder.upsert({
      where: { poNumber: 'PO-UAT-Q1-PARTIAL' },
      update: {},
      create: {
        id: 'po-uat-q1-partial',
        poNumber: 'PO-UAT-Q1-PARTIAL',
        branchId: branchQ1.id,
        supplierId: sup1.id,
        supplierName: sup1.name,
        status: PurchaseOrderStatus.PARTIALLY_RECEIVED,
        totalEstimatedAmount: new Prisma.Decimal('1850000'),
        totalActualAmount: new Prisma.Decimal('740000'),
        createdById: 'usr-uat-inventory-q1',
        approvedById: 'usr-uat-manager-q1',
        approvedAt: now,
        notes: 'Phiếu đã nhận 4/10 kg sườn non (UAT)',
      },
    });
    await prisma.purchaseOrderItem.upsert({
      where: { purchaseOrderId_ingredientId: { purchaseOrderId: 'po-uat-q1-partial', ingredientId: 'ing-007' } },
      update: {},
      create: {
        id: 'poi-uat-part-1',
        purchaseOrderId: 'po-uat-q1-partial',
        ingredientId: 'ing-007',
        expectedQty: new Prisma.Decimal('10.0000'),
        receivedQty: new Prisma.Decimal('4.0000'),
        unitPrice: new Prisma.Decimal('185000'),
        unit: 'kg',
        status: PurchaseOrderItemStatus.PARTIALLY_RECEIVED,
      },
    });
    await prisma.purchaseOrderReceipt.upsert({
      where: { receiptNumber: 'REC-UAT-Q1-PARTIAL-01' },
      update: {},
      create: {
        id: 'rec-uat-q1-partial-1',
        receiptNumber: 'REC-UAT-Q1-PARTIAL-01',
        purchaseOrderId: 'po-uat-q1-partial',
        branchId: branchQ1.id,
        deliveryNoteNumber: 'DN-UAT-001',
        status: ReceiptStatus.RECEIVED,
        receivedById: 'usr-uat-inventory-q1',
        idempotencyKey: 'IDEMP-REC-UAT-Q1-PARTIAL-01',
        notes: 'Nhận đợt 1 (4kg/10kg)',
      },
    });
    await prisma.purchaseOrderReceiptItem.upsert({
      where: { id: 'reci-uat-q1-partial-1' },
      update: {},
      create: {
        id: 'reci-uat-q1-partial-1',
        receiptId: 'rec-uat-q1-partial-1',
        purchaseOrderItemId: 'poi-uat-part-1',
        ingredientId: 'ing-007',
        receivedQty: new Prisma.Decimal('4.0000'),
        rejectedQty: new Prisma.Decimal('0'),
        actualUnitPrice: new Prisma.Decimal('185000'),
      },
    });

    await prisma.purchaseOrder.upsert({
      where: { poNumber: 'PO-UAT-Q3-SUBMITTED' },
      update: {},
      create: {
        id: 'po-uat-q3-submitted',
        poNumber: 'PO-UAT-Q3-SUBMITTED',
        branchId: branchQ3.id,
        supplierId: sup2.id,
        supplierName: sup2.name,
        status: PurchaseOrderStatus.SUBMITTED,
        totalEstimatedAmount: new Prisma.Decimal('2100000'),
        createdById: 'usr-uat-inventory-q3',
        notes: 'Phiếu mua hàng Chi nhánh Q3 (Multi-Branch UAT)',
      },
    });
    await prisma.purchaseOrderItem.upsert({
      where: { purchaseOrderId_ingredientId: { purchaseOrderId: 'po-uat-q3-submitted', ingredientId: 'ing-003' } },
      update: {},
      create: {
        id: 'poi-uat-q3-1',
        purchaseOrderId: 'po-uat-q3-submitted',
        ingredientId: 'ing-003',
        expectedQty: new Prisma.Decimal('10.0000'),
        receivedQty: new Prisma.Decimal('0'),
        unitPrice: new Prisma.Decimal('210000'),
        unit: 'kg',
        status: PurchaseOrderItemStatus.PENDING,
      },
    });

    // 11. Stocktake Sessions (Respect partial unique index: <= 1 active session per branch)
    // Q1 Historical Finalized
    await prisma.stocktakeSession.upsert({
      where: { sessionNumber: 'STK-UAT-Q1-FINAL' },
      update: {},
      create: {
        id: 'stk-uat-q1-final',
        sessionNumber: 'STK-UAT-Q1-FINAL',
        branchId: branchQ1.id,
        status: StocktakeStatus.FINALIZED,
        cutoffAt: yesterday18h,
        startedAt: yesterday18h,
        submittedAt: yesterday18h,
        approvedAt: yesterday18h,
        finalizedAt: yesterday18h,
        createdById: 'usr-uat-inventory-q1',
        submittedById: 'usr-uat-inventory-q1',
        approvedById: 'usr-uat-manager-q1',
        finalizedById: 'usr-uat-superadmin',
        totalItems: 1,
        totalVarianceQty: new Prisma.Decimal('0'),
        totalVarianceAmount: new Prisma.Decimal('0'),
        notes: 'Phiên kiểm kê đã hoàn tất kỳ trước (UAT)',
        createIdempotencyKey: 'IDEMP-STK-Q1-FINAL',
      },
    });
    await prisma.stocktakeItem.upsert({
      where: { stocktakeSessionId_ingredientId: { stocktakeSessionId: 'stk-uat-q1-final', ingredientId: 'ing-004' } },
      update: {},
      create: {
        stocktakeSessionId: 'stk-uat-q1-final',
        ingredientId: 'ing-004',
        systemQtySnapshot: new Prisma.Decimal('60.0000'),
        actualQty: new Prisma.Decimal('60.0000'),
        varianceQty: new Prisma.Decimal('0.0000'),
        unit: 'kg',
        unitCostSnapshot: new Prisma.Decimal('38000'),
        varianceAmount: new Prisma.Decimal('0.00'),
      },
    });

    // Q1 Active (COUNTING)
    await prisma.stocktakeSession.upsert({
      where: { sessionNumber: 'STK-UAT-Q1-COUNTING' },
      update: {},
      create: {
        id: 'stk-uat-q1-counting',
        sessionNumber: 'STK-UAT-Q1-COUNTING',
        branchId: branchQ1.id,
        status: StocktakeStatus.COUNTING,
        cutoffAt: now,
        startedAt: now,
        createdById: 'usr-uat-inventory-q1',
        totalItems: 2,
        totalVarianceQty: new Prisma.Decimal('-0.5000'),
        totalVarianceAmount: new Prisma.Decimal('-160000.00'),
        notes: 'Phiên kiểm kê Q1 đang đếm thực tế (UAT)',
        createIdempotencyKey: 'IDEMP-STK-Q1-COUNTING',
      },
    });
    await prisma.stocktakeItem.upsert({
      where: { stocktakeSessionId_ingredientId: { stocktakeSessionId: 'stk-uat-q1-counting', ingredientId: 'ing-002' } },
      update: {},
      create: {
        stocktakeSessionId: 'stk-uat-q1-counting',
        ingredientId: 'ing-002',
        systemQtySnapshot: new Prisma.Decimal('30.0000'),
        actualQty: new Prisma.Decimal('29.5000'),
        varianceQty: new Prisma.Decimal('-0.5000'),
        unit: 'kg',
        unitCostSnapshot: new Prisma.Decimal('320000'),
        varianceAmount: new Prisma.Decimal('-160000.00'),
      },
    });
    await prisma.stocktakeItem.upsert({
      where: { stocktakeSessionId_ingredientId: { stocktakeSessionId: 'stk-uat-q1-counting', ingredientId: 'ing-005' } },
      update: {},
      create: {
        stocktakeSessionId: 'stk-uat-q1-counting',
        ingredientId: 'ing-005',
        systemQtySnapshot: new Prisma.Decimal('40.0000'),
        actualQty: new Prisma.Decimal('40.0000'),
        varianceQty: new Prisma.Decimal('0.0000'),
        unit: 'kg',
        unitCostSnapshot: new Prisma.Decimal('45000'),
        varianceAmount: new Prisma.Decimal('0.00'),
      },
    });

    // Q3 Active (SUBMITTED -> ready for manager.q3 to approve)
    await prisma.stocktakeSession.upsert({
      where: { sessionNumber: 'STK-UAT-Q3-SUBMITTED' },
      update: {},
      create: {
        id: 'stk-uat-q3-submitted',
        sessionNumber: 'STK-UAT-Q3-SUBMITTED',
        branchId: branchQ3.id,
        status: StocktakeStatus.SUBMITTED,
        cutoffAt: now,
        startedAt: now,
        submittedAt: now,
        createdById: 'usr-uat-inventory-q3',
        submittedById: 'usr-uat-inventory-q3',
        totalItems: 1,
        totalVarianceQty: new Prisma.Decimal('-1.0000'),
        totalVarianceAmount: new Prisma.Decimal('-210000.00'),
        notes: 'Phiên kiểm kê Q3 chờ duyệt (UAT)',
        createIdempotencyKey: 'IDEMP-STK-Q3-SUBMITTED',
      },
    });
    await prisma.stocktakeItem.upsert({
      where: { stocktakeSessionId_ingredientId: { stocktakeSessionId: 'stk-uat-q3-submitted', ingredientId: 'ing-003' } },
      update: {},
      create: {
        stocktakeSessionId: 'stk-uat-q3-submitted',
        ingredientId: 'ing-003',
        systemQtySnapshot: new Prisma.Decimal('12.0000'),
        actualQty: new Prisma.Decimal('11.0000'),
        varianceQty: new Prisma.Decimal('-1.0000'),
        unit: 'kg',
        unitCostSnapshot: new Prisma.Decimal('210000'),
        varianceAmount: new Prisma.Decimal('-210000.00'),
      },
    });

    // 12. Shifts (idempotent fixed IDs)
    const todayDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    await prisma.shift.upsert({
      where: { id: 'shift-uat-q1-waiter-1' },
      update: {},
      create: {
        id: 'shift-uat-q1-waiter-1',
        employeeProfileId: 'emp-emp-q1-wai',
        shiftName: 'Ca Sáng (08:00 - 16:00)',
        date: todayDate,
        startTime: '08:00',
        endTime: '16:00',
        status: 'ACTIVE',
      },
    });
    await prisma.shift.upsert({
      where: { id: 'shift-uat-q1-chef-1' },
      update: {},
      create: {
        id: 'shift-uat-q1-chef-1',
        employeeProfileId: 'emp-emp-q1-chf',
        shiftName: 'Ca Tối (16:00 - 23:00)',
        date: todayDate,
        startTime: '16:00',
        endTime: '23:00',
        status: 'SCHEDULED',
      },
    });

    // 13. Historical 21-Day PAID Invoices & BOM Exports (for realistic AI Holt-Winters Training on Local UAT)
    // Authentic Vietnamese restaurant seasonality: Thu/Fri ramp-up, Sat/Sun peak, gentle +1.5%/week growth
    const dowMultipliers: Record<number, number> = {
      0: 1.48, // Chủ Nhật
      1: 0.78, // Thứ 2
      2: 0.82, // Thứ 3
      3: 0.88, // Thứ 4
      4: 0.96, // Thứ 5
      5: 1.24, // Thứ 6
      6: 1.56, // Thứ 7
    };

    const historicalBranches = [
      { branchId: branchQ1.id, tableId: 'tbl-q1-b01', waiterId: 'usr-uat-waiter-q1', cashierId: 'usr-uat-cashier-q1', baseRev: 14500000, baseGuests: 56, tag: 'Q1' },
      { branchId: branchQ3.id, tableId: 'tbl-q3-b01', waiterId: 'usr-uat-waiter-q3', cashierId: 'usr-uat-cashier-q3', baseRev: 10200000, baseGuests: 40, tag: 'Q3' },
    ];

    for (const hb of historicalBranches) {
      for (let daysAgo = 21; daysAgo >= 1; daysAgo--) {
        const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo, 20, 15, 0);
        const dow = d.getDay();
        const mult = dowMultipliers[dow] ?? 1.0;
        const trendFactor = 1 + (21 - daysAgo) * 0.004; // Gentle upward trend
        // Deterministic mild daily variance (-4%..+4%)
        const wave = 1 + (((daysAgo * 7 + (hb.tag === 'Q1' ? 3 : 5)) % 9) - 4) * 0.01;
        const subtotal = Math.round((hb.baseRev * mult * trendFactor * wave) / 1000) * 1000;
        const taxAmount = Math.round(subtotal * 0.08);
        const serviceFeeAmount = Math.round(subtotal * 0.05);
        const finalAmount = subtotal + taxAmount + serviceFeeAmount;
        const guestCount = Math.max(12, Math.round(hb.baseGuests * mult * trendFactor * wave));

        const sessId = `sess-hist-${hb.tag.toLowerCase()}-d${daysAgo}`;
        const invNum = `INV-HIST-${hb.tag}-D${String(daysAgo).padStart(2, '0')}`;
        const txnCode = `TXN-HIST-${hb.tag}-D${String(daysAgo).padStart(2, '0')}`;

        await prisma.serviceSession.upsert({
          where: { id: sessId },
          update: {},
          create: {
            id: sessId,
            branchId: hb.branchId,
            tableId: hb.tableId,
            openedById: hb.waiterId,
            sessionToken: `TOKEN-HIST-${hb.tag}-D${daysAgo}`,
            status: SessionStatus.CLOSED,
            guestCount,
            openedAt: new Date(d.getTime() - 90 * 60 * 1000),
            closedAt: d,
            notes: `Lịch sử phục vụ ngày -${daysAgo} (${LOCAL_UAT_SEED_VERSION})`,
          },
        });

        await prisma.invoice.upsert({
          where: { invoiceNumber: invNum },
          update: {},
          create: {
            id: `inv-hist-${hb.tag.toLowerCase()}-d${daysAgo}`,
            sessionId: sessId,
            invoiceNumber: invNum,
            subtotal: new Prisma.Decimal(String(subtotal)),
            taxAmount: new Prisma.Decimal(String(taxAmount)),
            serviceFeeAmount: new Prisma.Decimal(String(serviceFeeAmount)),
            discountAmount: new Prisma.Decimal('0'),
            depositDeducted: new Prisma.Decimal('0'),
            finalAmount: new Prisma.Decimal(String(finalAmount)),
            status: InvoiceStatus.PAID,
            cashierId: hb.cashierId,
            paymentMethod: daysAgo % 2 === 0 ? PaymentMethod.BANK_TRANSFER : PaymentMethod.CASH,
            paidAt: d,
            createdAt: d,
          },
        });

        await prisma.payment.upsert({
          where: { transactionCode: txnCode },
          update: {},
          create: {
            id: `pay-hist-${hb.tag.toLowerCase()}-d${daysAgo}`,
            invoiceId: `inv-hist-${hb.tag.toLowerCase()}-d${daysAgo}`,
            transactionCode: txnCode,
            amount: new Prisma.Decimal(String(finalAmount)),
            paymentMethod: daysAgo % 2 === 0 ? PaymentMethod.BANK_TRANSFER : PaymentMethod.CASH,
            status: PaymentStatus.SUCCESS,
            idempotencyKey: `IDEMP-${txnCode}`,
            createdAt: d,
          },
        });
      }

      // Seed recent 14-day BOM consumption movements so Ingredient Forecast uses real BOM_HISTORY velocity
      const bomUsageSpecs = [
        { ingId: 'ing-001', qty14d: hb.tag === 'Q1' ? '-18.5000' : '-12.0000' },
        { ingId: 'ing-002', qty14d: hb.tag === 'Q1' ? '-24.0000' : '-16.5000' },
        { ingId: 'ing-003', qty14d: hb.tag === 'Q1' ? '-11.2000' : '-8.4000' },
        { ingId: 'ing-004', qty14d: hb.tag === 'Q1' ? '-35.0000' : '-25.0000' },
        { ingId: 'ing-005', qty14d: hb.tag === 'Q1' ? '-28.0000' : '-19.0000' },
        { ingId: 'ing-007', qty14d: hb.tag === 'Q1' ? '-19.5000' : '-13.0000' },
        { ingId: 'ing-008', qty14d: hb.tag === 'Q1' ? '-4.2000' : '-3.0000' },
      ];
      const recentExportDate = new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000);
      for (const bu of bomUsageSpecs) {
        const refId = `SEED-BOM14D-${hb.tag}-${bu.ingId}`;
        await prisma.inventoryMovement.upsert({
          where: {
            referenceType_referenceId_ingredientId: {
              referenceType: 'ORDER_BOM',
              referenceId: refId,
              ingredientId: bu.ingId,
            },
          },
          update: {},
          create: {
            ingredientId: bu.ingId,
            branchId: hb.branchId,
            type: InventoryMovementType.EXPORT_RECIPE,
            quantity: new Prisma.Decimal(bu.qty14d),
            balanceAfter: new Prisma.Decimal('10.0000'),
            reason: `Tổng hợp xuất kho định lượng 14 ngày (${LOCAL_UAT_SEED_VERSION})`,
            referenceType: 'ORDER_BOM',
            referenceId: refId,
            createdById: hb.waiterId,
            createdAt: recentExportDate,
          },
        });
      }
    }

    // Forecast Records (idempotent fixed IDs)
    for (let d = 1; d <= 5; d++) {
      const fDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + d);
      await prisma.forecastRecord.upsert({
        where: { id: `fc-uat-rev-${d}` },
        update: {},
        create: {
          id: `fc-uat-rev-${d}`,
          forecastDate: fDate,
          targetMetric: 'REVENUE',
          predictedValue: new Prisma.Decimal(String(18500000 + d * 1200000)),
          method: 'HOLT_WINTERS',
        },
      });
    }

    // 14. Seed Version Audit Marker (idempotent fixed ID)
    await prisma.auditLog.upsert({
      where: { id: 'audit-seed-local-uat-v1' },
      update: {
        newValues: { version: LOCAL_UAT_SEED_VERSION, lastRunAt: now.toISOString(), database: 'restaurant_local_db' },
      },
      create: {
        id: 'audit-seed-local-uat-v1',
        userId: 'usr-uat-superadmin',
        userEmail: 'superadmin@huongviet.vn',
        action: 'SEED_LOCAL_UAT',
        entity: 'System',
        entityId: LOCAL_UAT_SEED_VERSION,
        newValues: { version: LOCAL_UAT_SEED_VERSION, lastRunAt: now.toISOString(), database: 'restaurant_local_db' },
      },
    });

    // Summary counts
    const counts = {
      branches: await prisma.branch.count(),
      users: await prisma.user.count(),
      areas: await prisma.area.count(),
      tables: await prisma.restaurantTable.count(),
      categories: await prisma.menuCategory.count(),
      menuItems: await prisma.menuItem.count(),
      ingredients: await prisma.ingredient.count(),
      branchInventories: await prisma.branchInventory.count(),
      recipeItems: await prisma.recipeItem.count(),
      inventoryMovements: await prisma.inventoryMovement.count(),
      vouchers: await prisma.voucher.count(),
      reservations: await prisma.reservation.count(),
      serviceSessions: await prisma.serviceSession.count(),
      orders: await prisma.order.count(),
      orderItems: await prisma.orderItem.count(),
      invoices: await prisma.invoice.count(),
      payments: await prisma.payment.count(),
      purchaseOrders: await prisma.purchaseOrder.count(),
      stocktakeSessions: await prisma.stocktakeSession.count(),
      shifts: await prisma.shift.count(),
      forecastRecords: await prisma.forecastRecord.count(),
    };

    console.log('✅ [SEED_LOCAL]: Seed completed cleanly! Row counts:');
    console.log(JSON.stringify(counts, null, 2));
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('❌ [SEED_LOCAL ERROR]:', err);
  process.exit(1);
});
