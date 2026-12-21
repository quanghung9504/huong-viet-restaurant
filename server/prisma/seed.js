"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.main = main;
const client_1 = require("@prisma/client");
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const prisma = new client_1.PrismaClient();
async function main() {
    console.log('🌱 Bắt đầu khởi tạo dữ liệu mẫu (Seeding database)...');
    // 1. Tạo Nhà hàng
    const restaurant = await prisma.restaurant.upsert({
        where: { id: 'rest-huongviet-001' },
        update: {},
        create: {
            id: 'rest-huongviet-001',
            name: 'Nhà Hàng Ẩm Thực Hương Việt',
            tagline: 'Tinh hoa ẩm thực truyền thống & đương đại Việt Nam',
            description: 'Không gian sang trọng, nguyên liệu tươi sạch chuẩn Organic, phục vụ chuyên nghiệp chuẩn 5 sao.',
            logoUrl: 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=400',
            phone: '1900 6868',
            email: 'contact@huongviet.com.vn',
            taxRate: 0.08, // 8% VAT
            serviceFeeRate: 0.05, // 5% Service Charge
            depositRequiredGuest: 6,
            defaultDepositAmount: 200000,
            bufferTimeMinutes: 15,
            tableHoldMinutes: 90,
        },
    });
    // 2. Tạo Chi nhánh 1 & 2
    const branch = await prisma.branch.upsert({
        where: { code: 'HV-Q1' },
        update: {},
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
    const branch2 = await prisma.branch.upsert({
        where: { code: 'HV-Q3' },
        update: {},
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
    // 3. Tạo Khu vực
    const area1 = await prisma.area.upsert({
        where: { id: 'area-001' },
        update: {},
        create: {
            id: 'area-001',
            branchId: branch.id,
            name: 'Sảnh Trệt (Trong nhà)',
            floor: 1,
            description: 'Không gian mở ấm cúng, phù hợp gia đình và nhóm bạn',
        },
    });
    const area2 = await prisma.area.upsert({
        where: { id: 'area-002' },
        update: {},
        create: {
            id: 'area-002',
            branchId: branch.id,
            name: 'Sân Vườn Sinh Thái',
            floor: 1,
            description: 'Không gian thoáng mát nhiều cây xanh ngoài trời',
        },
    });
    const area3 = await prisma.area.upsert({
        where: { id: 'area-003' },
        update: {},
        create: {
            id: 'area-003',
            branchId: branch.id,
            name: 'Phòng VIP Hoàng Gia',
            floor: 2,
            description: 'Phòng riêng sang trọng, cách âm riêng tư cho tiệc tiếp khách',
        },
    });
    // 4. Tạo Bàn ăn
    const tablesData = [
        { code: 'B01', areaId: area1.id, capacity: 2, positionX: 50, positionY: 50 },
        { code: 'B02', areaId: area1.id, capacity: 4, positionX: 180, positionY: 50 },
        { code: 'B03', areaId: area1.id, capacity: 4, positionX: 310, positionY: 50 },
        { code: 'B04', areaId: area1.id, capacity: 6, positionX: 50, positionY: 180 },
        { code: 'B05', areaId: area1.id, capacity: 8, positionX: 180, positionY: 180 },
        { code: 'SV-01', areaId: area2.id, capacity: 4, positionX: 50, positionY: 50 },
        { code: 'SV-02', areaId: area2.id, capacity: 4, positionX: 180, positionY: 50 },
        { code: 'SV-03', areaId: area2.id, capacity: 6, positionX: 310, positionY: 50 },
        { code: 'VIP-01', areaId: area3.id, capacity: 8, positionX: 100, positionY: 80 },
        { code: 'VIP-02', areaId: area3.id, capacity: 12, positionX: 250, positionY: 80 },
    ];
    for (const t of tablesData) {
        await prisma.restaurantTable.upsert({
            where: { branchId_code: { branchId: branch.id, code: t.code } },
            update: {},
            create: {
                branchId: branch.id,
                areaId: t.areaId,
                code: t.code,
                capacity: t.capacity,
                status: client_1.TableStatus.AVAILABLE,
                positionX: t.positionX,
                positionY: t.positionY,
            },
        });
    }
    // 5. Tạo Users theo 8 Roles (Mật khẩu: Admin@123456)
    const defaultPasswordHash = await bcryptjs_1.default.hash('Admin@123456', 10);
    const usersData = [
        { email: 'admin@huongviet.com', fullName: 'Võ Minh Quân (Admin)', role: client_1.UserRole.SUPER_ADMIN, phone: '0901000001', branchId: null },
        { email: 'quanly@huongviet.com', fullName: 'Trần Thị Thu Trang', role: client_1.UserRole.MANAGER, phone: '0901000002', branchId: branch.id, code: 'EMP-MGR-01', position: 'Quản Lý Chi Nhánh Q1' },
        { email: 'letan@huongviet.com', fullName: 'Nguyễn Bích Phương', role: client_1.UserRole.RECEPTIONIST, phone: '0901000003', branchId: branch.id, code: 'EMP-REC-01', position: 'Lễ Tân Tiếp Đón' },
        { email: 'phucvu@huongviet.com', fullName: 'Lê Hoàng Nam', role: client_1.UserRole.WAITER, phone: '0901000004', branchId: branch.id, code: 'EMP-WTR-01', position: 'Bồi Bàn Phục Vụ' },
        { email: 'bep@huongviet.com', fullName: 'Phạm Hải Đăng (Bếp Trưởng)', role: client_1.UserRole.CHEF, phone: '0901000005', branchId: branch.id, code: 'EMP-CHF-01', position: 'Bếp Trưởng Điều Hành' },
        { email: 'thungan@huongviet.com', fullName: 'Hoàng Kim Chi', role: client_1.UserRole.CASHIER, phone: '0901000006', branchId: branch.id, code: 'EMP-CSH-01', position: 'Thu Ngân POS' },
        { email: 'kho@huongviet.com', fullName: 'Đặng Tuấn Anh', role: client_1.UserRole.INVENTORY_MANAGER, phone: '0901000007', branchId: branch.id, code: 'EMP-INV-01', position: 'Thủ Kho Nguyên Liệu' },
        { email: 'quanly.q3@huongviet.com', fullName: 'Lê Văn Quản Lý Q3', role: client_1.UserRole.MANAGER, phone: '0901000008', branchId: branch2.id, code: 'EMP-MGR-02', position: 'Quản Lý Chi Nhánh Q3' },
        { email: 'khachhang@gmail.com', fullName: 'Nguyễn Văn Khách', role: client_1.UserRole.CUSTOMER, phone: '0909123456', branchId: null },
    ];
    for (const u of usersData) {
        const createdUser = await prisma.user.upsert({
            where: { email: u.email },
            update: {
                branchId: u.branchId,
                role: u.role,
                fullName: u.fullName,
            },
            create: {
                email: u.email,
                phone: u.phone,
                passwordHash: defaultPasswordHash,
                fullName: u.fullName,
                role: u.role,
                branchId: u.branchId,
                isActive: true,
            },
        });
        if (u.code && u.branchId) {
            await prisma.employeeProfile.upsert({
                where: { userId: createdUser.id },
                update: {
                    branchId: u.branchId,
                    position: u.position || 'Nhân viên',
                },
                create: {
                    userId: createdUser.id,
                    branchId: u.branchId,
                    employeeCode: u.code,
                    position: u.position || 'Nhân viên',
                },
            });
        }
    }
    // 6. Danh mục thực đơn & Món ăn
    const catAppetizer = await prisma.menuCategory.upsert({
        where: { slug: 'khai-vi' },
        update: {},
        create: { name: 'Khai Vị Tinh Tế', slug: 'khai-vi', displayOrder: 1 },
    });
    const catMain = await prisma.menuCategory.upsert({
        where: { slug: 'mon-chinh' },
        update: {},
        create: { name: 'Món Chính Đặc Sắc', slug: 'mon-chinh', displayOrder: 2 },
    });
    const catHotpot = await prisma.menuCategory.upsert({
        where: { slug: 'lau-nguong' },
        update: {},
        create: { name: 'Lẩu Hương Vị Việt', slug: 'lau-nguong', displayOrder: 3 },
    });
    const catDrink = await prisma.menuCategory.upsert({
        where: { slug: 'thuc-uong' },
        update: {},
        create: { name: 'Thức Uống & Tráng Miệng', slug: 'thuc-uong', displayOrder: 4 },
    });
    const menuItemsData = [
        {
            categoryId: catAppetizer.id,
            code: 'KV-01',
            name: 'Gỏi Cuốn Tôm Thịt Cung Đình',
            description: 'Tôm sông tươi kết hợp thịt ba chỉ cuộn rau sống hữu cơ, chấm tương đậu xay bùi béo.',
            basePrice: 85000,
            preparationMinutes: 10,
            spiceLevel: 0,
            imageUrl: 'https://images.unsplash.com/photo-1544025162-d76694265947?w=500',
            isFeatured: true,
        },
        {
            categoryId: catAppetizer.id,
            code: 'KV-02',
            name: 'Chả Giò Hương Việt Hải Sản',
            description: 'Vỏ giòn rụm với nhân tôm cua tươi, miến dong và nấm hương thượng hạng.',
            basePrice: 110000,
            preparationMinutes: 12,
            spiceLevel: 1,
            imageUrl: 'https://images.unsplash.com/photo-1563245372-f21724e3856d?w=500',
            isFeatured: false,
        },
        {
            categoryId: catMain.id,
            code: 'MC-01',
            name: 'Cá Bống Kho Tộ Niêu Đất',
            description: 'Kho liu riu bằng nồi đất nung theo công thức miền Tây đậm đà, óng ánh sắc màu đường thốt nốt.',
            basePrice: 165000,
            preparationMinutes: 20,
            spiceLevel: 2,
            imageUrl: 'https://images.unsplash.com/photo-1589302168068-964664d93dc0?w=500',
            isFeatured: true,
        },
        {
            categoryId: catMain.id,
            code: 'MC-02',
            name: 'Bò Wagyu Nướng Ống Tre',
            description: 'Bò vân mỡ mềm tan thơm hương khói tre tự nhiên ăn kèm muối kiến vàng Phú Yên.',
            basePrice: 320000,
            preparationMinutes: 18,
            spiceLevel: 1,
            imageUrl: 'https://images.unsplash.com/photo-1544025162-d76694265947?w=500',
            isFeatured: true,
        },
        {
            categoryId: catHotpot.id,
            code: 'LAU-01',
            name: 'Lẩu Cua Đồng Bắp Bò Hoa',
            description: 'Riêu cua giã tay thơm lừng kết hợp bắp hoa bò Úc và mớ rau quê dân dã đồng bằng.',
            basePrice: 395000,
            preparationMinutes: 20,
            spiceLevel: 1,
            imageUrl: 'https://images.unsplash.com/photo-1547928576-a4a33237cbc3?w=500',
            isFeatured: true,
        },
        {
            categoryId: catDrink.id,
            code: 'TU-01',
            name: 'Trà Sen Vàng Hạt Sen Long Nhãn',
            description: 'Hương trà ô long ướp sen thanh mát phối hợp hạt sen bùi ngọt tự nhiên và long nhãn giòn sần sật.',
            basePrice: 55000,
            preparationMinutes: 5,
            spiceLevel: 0,
            imageUrl: 'https://images.unsplash.com/photo-1556679343-c7306c1976bc?w=500',
            isFeatured: false,
        },
    ];
    for (const m of menuItemsData) {
        await prisma.menuItem.upsert({
            where: { code: m.code },
            update: {},
            create: m,
        });
    }
    // 7. Nhà cung cấp & Nguyên liệu tồn kho
    const supplier = await prisma.supplier.upsert({
        where: { id: 'sup-dalat-001' },
        update: {},
        create: {
            id: 'sup-dalat-001',
            name: 'Nông Sản Xanh Dalat Farm',
            contactPerson: 'Trần Văn Hòa',
            phone: '0988777666',
            email: 'dalatfarm@supply.vn',
            address: 'Đơn Dương, Lâm Đồng',
        },
    });
    const ingBeef = await prisma.ingredient.upsert({
        where: { code: 'ING-BO-01' },
        update: {},
        create: {
            code: 'ING-BO-01',
            name: 'Bò Bắp Hoa Thượng Hạng',
            unit: 'kg',
            currentStock: 35.5,
            minStockAlert: 10,
            costPrice: 240000,
            supplierId: supplier.id,
        },
    });
    const ingCrab = await prisma.ingredient.upsert({
        where: { code: 'ING-CUA-01' },
        update: {},
        create: {
            code: 'ING-CUA-01',
            name: 'Cua Đồng Tự Nhiên',
            unit: 'kg',
            currentStock: 22.0,
            minStockAlert: 8,
            costPrice: 150000,
            supplierId: supplier.id,
        },
    });
    // 8. Khuyến mãi Voucher
    await prisma.voucher.upsert({
        where: { code: 'HUONGVIET10' },
        update: {},
        create: {
            code: 'HUONGVIET10',
            description: 'Giảm 10% tổng hóa đơn nhân dịp ra mắt hệ thống',
            discountPercent: 10,
            maxDiscount: 150000,
            minOrderValue: 200000,
            maxUsage: 500,
            startDate: new Date('2026-01-01'),
            endDate: new Date('2026-12-31'),
            isActive: true,
        },
    });
    await prisma.voucher.upsert({
        where: { code: 'GIAM50K' },
        update: {},
        create: {
            code: 'GIAM50K',
            description: 'Giảm ngay 50.000 VND cho đơn từ 300.000 VND',
            discountAmount: 50000,
            minOrderValue: 300000,
            maxUsage: 300,
            startDate: new Date('2026-01-01'),
            endDate: new Date('2026-12-31'),
            isActive: true,
        },
    });
    console.log('✅ Khởi tạo dữ liệu mẫu hoàn tất!');
}
main()
    .catch((e) => {
    console.error('Lỗi khi seed dữ liệu:', e);
    process.exit(1);
})
    .finally(async () => {
    await prisma.$disconnect();
});
