import dotenv from 'dotenv';
import path from 'path';
import {
  PrismaClient,
  Prisma,
  ReservationStatus,
  SessionStatus,
  OrderStatus,
  OrderItemStatus,
  InvoiceStatus,
  PaymentMethod,
  PaymentStatus,
} from '@prisma/client';

const args = process.argv.slice(2);
const isLocalMode = args.includes('--local');
const isProductionConfirmed = args.includes('--confirm-production');
const isDryRun = args.includes('--dry-run');

if (isLocalMode) {
  dotenv.config({ path: path.resolve(process.cwd(), '.env.local'), override: true });
} else {
  dotenv.config({ path: path.resolve(process.cwd(), '.env') });
}

const targetUrl = isLocalMode
  ? process.env.DATABASE_URL_LOCAL || process.env.DATABASE_URL || ''
  : process.env.DATABASE_URL || '';

if (!targetUrl) {
  console.error('❌ Thiếu biến DATABASE_URL. Vui lòng truyền DATABASE_URL hoặc chạy với cờ --local.');
  process.exit(1);
}

if (targetUrl.includes('restaurant_test_db')) {
  console.error('❌ Từ chối chạy seed dữ liệu thật trên database kiểm thử (restaurant_test_db).');
  process.exit(1);
}

const isRemoteOrProd =
  !isLocalMode &&
  (!targetUrl.includes('localhost') && !targetUrl.includes('127.0.0.1') ||
    targetUrl.endsWith('/restaurant_db') ||
    targetUrl.includes('/restaurant_db?'));

if (isRemoteOrProd && !isProductionConfirmed) {
  console.error(
    '❌ Bảo vệ an toàn Production: Để nạp dữ liệu lên database Production/Remote, bắt buộc truyền thêm cờ --confirm-production.'
  );
  process.exit(1);
}

const prisma = new PrismaClient({
  datasources: { db: { url: targetUrl } },
});

const GUEST_NAMES = [
  'Nguyễn Minh Tuấn',
  'Trần Thị Thu Hương',
  'Lê Hoàng Phúc',
  'Phạm Ngọc Anh',
  'Võ Quốc Huy',
  'Đặng Thùy Linh',
  'Bùi Quang Khải',
  'Hoàng Thị Mai Lan',
  'Đỗ Thành Đạt',
  'Ngô Phương Thảo',
  'Dương Gia Bảo',
  'Lý Thanh Trúc',
  'Huỳnh Văn Hùng',
  'Phan Mỹ Duyên',
  'Trương Quốc Việt',
  'Vũ Thị Hải Yến',
  'Hồ Trọng Nhân',
  'Đinh Ngọc Hân',
  'Mai Xuân Trường',
  'Cao Bảo Ngọc',
  'Tô Minh Quân',
  'Lâm Kim Ngân',
  'Châu Tấn Phát',
  'Quách Thu Trang',
  'Lưu Đức Thịnh',
  'Tạ Hồng Nhung',
  'Nghiêm Xuân Bách',
  'Hà Khánh Linh',
  'Kiều Anh Dũng',
  'Thái Tuyết Nhi',
];

const SPECIAL_REQUESTS = [
  'Bàn gần cửa sổ, không gian yên tĩnh',
  'Gia đình có trẻ nhỏ, hỗ trợ chuẩn bị ghế trẻ em',
  'Kỷ niệm ngày cưới',
  'Tiếp khách đối tác buổi tối',
  'Ưu tiên bàn khu vực thoáng mát',
  'Sinh nhật người thân',
  'Khách không ăn cay',
  'Bàn tròn gia đình cuối tuần',
  null,
  null,
];

const DAILY_TIME_SLOTS = [
  { hour: 11, min: 15 },
  { hour: 11, min: 45 },
  { hour: 12, min: 15 },
  { hour: 12, min: 45 },
  { hour: 13, min: 15 },
  { hour: 17, min: 45 },
  { hour: 18, min: 15 },
  { hour: 18, min: 45 },
  { hour: 19, min: 15 },
  { hour: 20, min: 0 },
];

const PAYMENT_METHODS_POOL: PaymentMethod[] = [
  PaymentMethod.CASH,
  PaymentMethod.BANK_TRANSFER,
  PaymentMethod.CREDIT_CARD,
  PaymentMethod.CASH,
  PaymentMethod.BANK_TRANSFER,
];

function getIctDateParts(date: Date) {
  const formatted = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
  const [y, m, d] = formatted.split('-').map(Number);
  return { y, m, d, yyyymmdd: formatted.replace(/-/g, ''), isoDate: formatted };
}

function makeIctDate(baseDate: Date, hour: number, min: number): Date {
  const { isoDate } = getIctDateParts(baseDate);
  return new Date(
    `${isoDate}T${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}:00+07:00`
  );
}

function buildPhone(dayIdx: number, slotIdx: number): string {
  const prefixes = ['090', '091', '093', '097', '098', '038', '079', '083'];
  const prefix = prefixes[(dayIdx + slotIdx) % prefixes.length];
  const tail = String(3104200 + dayIdx * 137 + slotIdx * 19).slice(-7).padStart(7, '0');
  return `${prefix}${tail}`;
}

async function main() {
  const dbInfo: Array<{ current_database: string }> =
    await prisma.$queryRaw`SELECT current_database()`;
  const activeDbName = dbInfo[0]?.current_database || 'unknown';
  console.log(`🔌 Kết nối database: ${activeDbName} (${isLocalMode ? 'LOCAL' : 'PRODUCTION/REMOTE'})`);

  const restaurant = await prisma.restaurant.findFirst();
  const taxRate = restaurant ? Number(restaurant.taxRate) : 0.08;
  const serviceFeeRate = restaurant ? Number(restaurant.serviceFeeRate) : 0.05;
  const depositRequiredGuest = restaurant?.depositRequiredGuest ?? 6;
  const defaultDepositAmount = restaurant ? Number(restaurant.defaultDepositAmount) : 200000;

  const branches = await prisma.branch.findMany({
    where: { isActive: true },
    orderBy: { code: 'asc' },
  });
  if (branches.length === 0) {
    throw new Error('❌ Không tìm thấy chi nhánh đang hoạt động trong database.');
  }

  const allTables = await prisma.restaurantTable.findMany({
    where: { isActive: true, status: { not: 'MAINTENANCE' } },
    orderBy: [{ capacity: 'asc' }, { code: 'asc' }],
  });

  const allUsers = await prisma.user.findMany({
    where: { isActive: true },
    select: { id: true, role: true, branchId: true, email: true },
  });

  const allMenuItems = await prisma.menuItem.findMany({
    where: {
      status: 'AVAILABLE',
      NOT: { code: { startsWith: 'ITEM-' } },
    },
    include: { category: { select: { name: true, slug: true } } },
    orderBy: { code: 'asc' },
  });

  if (allMenuItems.length < 4) {
    throw new Error(`❌ Thực đơn có quá ít món AVAILABLE (${allMenuItems.length} món).`);
  }

  const appetizers = allMenuItems.filter((m) =>
    `${m.category?.name || ''} ${m.category?.slug || ''}`.toLowerCase().match(/khai|vị|starter|salad|gỏi/)
  );
  const mains = allMenuItems.filter((m) =>
    `${m.category?.name || ''} ${m.category?.slug || ''}`.toLowerCase().match(/chính|main|cơm|mì|phở|nướng/)
  );
  const hotpots = allMenuItems.filter((m) =>
    `${m.category?.name || ''} ${m.category?.slug || ''}`.toLowerCase().match(/lẩu|hotpot/)
  );
  const drinks = allMenuItems.filter((m) =>
    `${m.category?.name || ''} ${m.category?.slug || ''}`.toLowerCase().match(/uống|trà|nước|bia|drink|beverage/)
  );
  const desserts = allMenuItems.filter((m) =>
    `${m.category?.name || ''} ${m.category?.slug || ''}`.toLowerCase().match(/tráng|chè|dessert/)
  );

  const fallbackPool = allMenuItems;
  const pickFrom = <T>(arr: T[], idx: number): T =>
    arr.length > 0 ? arr[idx % arr.length] : (fallbackPool[idx % fallbackPool.length] as unknown as T);

  const customerUsers = allUsers.filter((u) => u.role === 'CUSTOMER');
  const getBranchStaff = (branchId: string) => {
    const branchStaff = allUsers.filter((u) => u.branchId === branchId);
    const waiter =
      branchStaff.find((u) => u.role === 'WAITER') ||
      allUsers.find((u) => u.role === 'WAITER') ||
      allUsers.find((u) => u.role === 'MANAGER' || u.role === 'SUPER_ADMIN')!;
    const cashier =
      branchStaff.find((u) => u.role === 'CASHIER') ||
      allUsers.find((u) => u.role === 'CASHIER') ||
      waiter;
    return { waiter, cashier };
  };

  // Kiểm tra các mã đặt bàn đã nạp trước đó để chạy lại an toàn (idempotent)
  const existingCodes = new Set(
    (
      await prisma.reservation.findMany({
        where: { reservationCode: { startsWith: 'RES-REAL-' } },
        select: { reservationCode: true },
      })
    ).map((r) => r.reservationCode)
  );

  const now = new Date();
  let totalCreated = 0;
  let totalCompletedWithPayment = 0;
  let totalSkippedExisting = 0;
  let totalRevenueAdded = 0;

  // 30 ngày từ ngày hôm nay đổ lại: daysAgo = 29 .. 0 (30 ngày * 10 lượt/ngày = 300 lượt đặt bàn)
  for (let daysAgo = 29; daysAgo >= 0; daysAgo--) {
    const targetDayDate = new Date(now.getTime() - daysAgo * 24 * 60 * 60 * 1000);
    const { yyyymmdd } = getIctDateParts(targetDayDate);
    const daySeed = 29 - daysAgo; // 0 .. 29

    const usedTableWindows = new Map<string, Array<{ startMs: number; endMs: number }>>();
    const bufferMs = 15 * 60 * 1000;
    const daySlots: Array<() => Promise<void>> = [];

    for (let slotIdx = 0; slotIdx < 10; slotIdx++) {
      const resCode = `RES-REAL-${yyyymmdd}-${String(slotIdx + 1).padStart(2, '0')}`;
      if (existingCodes.has(resCode)) {
        totalSkippedExisting += 1;
        continue;
      }

      // Phân bổ thực tế: 6 lượt chi nhánh chính (Q1), 4 lượt chi nhánh Q3 (nếu có > 1 chi nhánh)
      const branch =
        branches.length >= 2 ? (slotIdx < 6 ? branches[0] : branches[1]) : branches[0];
      const branchTables = allTables.filter((t) => t.branchId === branch.id);
      if (branchTables.length === 0) continue;

      const { waiter, cashier } = getBranchStaff(branch.id);
      const slotTime = DAILY_TIME_SLOTS[slotIdx];
      const reservationTime = makeIctDate(targetDayDate, slotTime.hour, slotTime.min);
      const slotStartMs = reservationTime.getTime();
      const slotEndMs = slotStartMs + 90 * 60 * 1000;

      // Quy mô khách đa dạng 2..8 người, ưu tiên bàn phù hợp sức chứa và không trùng khung giờ
      const guestChoices = [2, 2, 4, 4, 4, 6, 3, 4, 6, 8];
      const desiredGuests = guestChoices[(daySeed + slotIdx) % guestChoices.length];
      const isTableFree = (tblId: string) => {
        const wins = usedTableWindows.get(tblId) || [];
        return !wins.some((w) => slotStartMs < w.endMs + bufferMs && slotEndMs + bufferMs > w.startMs);
      };
      const freeCapTables = branchTables.filter((t) => t.capacity >= desiredGuests && isTableFree(t.id));
      const freeAnyTables = branchTables.filter((t) => isTableFree(t.id));
      const candidatePool =
        freeCapTables.length > 0
          ? freeCapTables
          : freeAnyTables.length > 0
          ? freeAnyTables
          : branchTables;
      const table = candidatePool[(daySeed + slotIdx) % candidatePool.length];
      const guestCount = Math.min(desiredGuests, table.capacity);

      const curWins = usedTableWindows.get(table.id) || [];
      curWins.push({ startMs: slotStartMs, endMs: slotEndMs });
      usedTableWindows.set(table.id, curWins);

      const guestName = GUEST_NAMES[(daySeed * 10 + slotIdx) % GUEST_NAMES.length];
      const guestPhone = buildPhone(daySeed, slotIdx);
      const linkedCustomer =
        slotIdx % 4 === 0 && customerUsers.length > 0
          ? customerUsers[(daySeed + slotIdx) % customerUsers.length]
          : null;
      const specialRequests =
        SPECIAL_REQUESTS[(daySeed + slotIdx * 3) % SPECIAL_REQUESTS.length];

      const requiresDeposit = guestCount >= depositRequiredGuest;
      const depositAmount = requiresDeposit ? defaultDepositAmount : 0;

      // Xác định trạng thái thực tế theo thời gian hiện tại (không ghi thanh toán trước giờ tương lai)
      const sessionCloseTime = new Date(reservationTime.getTime() + (75 + (slotIdx % 3) * 10) * 60 * 1000);
      const isPastCompletedSlot = sessionCloseTime.getTime() <= now.getTime();
      const isMissedSlot = daysAgo > 0 && slotIdx === 9 && daySeed % 2 === 0;
      const isCancelledSlot = daysAgo > 0 && slotIdx === 4 && daySeed % 3 === 0;

      let resStatus: ReservationStatus;
      if (!isPastCompletedSlot) {
        resStatus = ReservationStatus.CONFIRMED;
      } else if (isMissedSlot) {
        resStatus = ReservationStatus.NO_SHOW;
      } else if (isCancelledSlot) {
        resStatus = ReservationStatus.CANCELLED;
      } else {
        resStatus = ReservationStatus.COMPLETED;
      }

      // Chọn đa dạng 4-6 món từ nhiều nhóm khác nhau
      const pickedItemsMap = new Map<
        string,
        { menuItemId: string; itemName: string; itemPrice: number; quantity: number }
      >();

      const candidateDishes = [
        pickFrom(appetizers, daySeed * 3 + slotIdx),
        pickFrom(mains, daySeed * 5 + slotIdx),
        pickFrom(mains, daySeed * 5 + slotIdx + 2),
        ...(guestCount >= 4 ? [pickFrom(hotpots, daySeed + slotIdx)] : []),
        pickFrom(drinks, daySeed * 2 + slotIdx),
        ...(slotIdx % 2 === 0 ? [pickFrom(desserts, daySeed + slotIdx)] : []),
      ];

      for (let idx = 0; idx < candidateDishes.length; idx++) {
        const dish = candidateDishes[idx] as any;
        if (!dish) continue;
        const unitPrice = Number(dish.basePrice);
        const qty =
          dish === candidateDishes[candidateDishes.length - 1] && drinks.includes(dish)
            ? Math.min(4, Math.max(2, Math.ceil(guestCount / 2)))
            : idx === 1 && guestCount >= 6
            ? 2
            : 1;
        const prev = pickedItemsMap.get(dish.id);
        if (prev) {
          prev.quantity += qty;
        } else {
          pickedItemsMap.set(dish.id, {
            menuItemId: dish.id,
            itemName: dish.name,
            itemPrice: unitPrice,
            quantity: qty,
          });
        }
      }

      const orderItemsSpec = Array.from(pickedItemsMap.values());
      const subtotal = orderItemsSpec.reduce(
        (sum, item) => sum + Math.round(item.itemPrice) * item.quantity,
        0
      );
      const taxAmount = Math.round(subtotal * taxRate);
      const serviceFeeAmount = Math.round(subtotal * serviceFeeRate);
      const depositDeducted = resStatus === ReservationStatus.COMPLETED ? depositAmount : 0;
      const finalAmount = Math.max(0, subtotal + taxAmount + serviceFeeAmount - depositDeducted);
      const paymentMethod = PAYMENT_METHODS_POOL[(daySeed + slotIdx) % PAYMENT_METHODS_POOL.length];

      const resId = `res-real-${yyyymmdd}-${String(slotIdx + 1).padStart(2, '0')}`;
      const sessId = `sess-real-${yyyymmdd}-${String(slotIdx + 1).padStart(2, '0')}`;
      const ordId = `ord-real-${yyyymmdd}-${String(slotIdx + 1).padStart(2, '0')}`;
      const invId = `inv-real-${yyyymmdd}-${String(slotIdx + 1).padStart(2, '0')}`;
      const payId = `pay-real-${yyyymmdd}-${String(slotIdx + 1).padStart(2, '0')}`;
      const invNumber = `INV-HV-${yyyymmdd}-${String(slotIdx + 1).padStart(2, '0')}`;
      const txnCode = `TXN-HV-${yyyymmdd}-${String(slotIdx + 1).padStart(2, '0')}`;

      totalCreated += 1;
      if (resStatus === ReservationStatus.COMPLETED) {
        totalCompletedWithPayment += 1;
        totalRevenueAdded += finalAmount;
      }

      if (isDryRun) continue;

      const bookedAt = new Date(
        reservationTime.getTime() - (3 + (slotIdx % 5)) * 3600 * 1000
      );
      const orderCreatedAt = new Date(reservationTime.getTime() + 8 * 60 * 1000);
      const cookingAt = new Date(reservationTime.getTime() + 11 * 60 * 1000);
      const readyAt = new Date(reservationTime.getTime() + 26 * 60 * 1000);
      const servedAt = new Date(reservationTime.getTime() + 30 * 60 * 1000);

      daySlots.push(async () => {
        await prisma.reservation.create({
          data: {
            id: resId,
            reservationCode: resCode,
            branchId: branch.id,
            tableId: table.id,
            userId: linkedCustomer?.id || null,
            guestName,
            guestPhone,
            guestEmail: linkedCustomer?.email || null,
            guestCount,
            reservationTime,
            durationMinutes: 90,
            status: resStatus,
            depositAmount: new Prisma.Decimal(String(depositAmount)),
            depositPaid: requiresDeposit && resStatus !== ReservationStatus.CANCELLED,
            specialRequests,
            checkedInAt: resStatus === ReservationStatus.COMPLETED ? reservationTime : null,
            cancellationReason:
              resStatus === ReservationStatus.CANCELLED
                ? 'Khách chủ động báo hủy lịch trước giờ hẹn'
                : resStatus === ReservationStatus.NO_SHOW
                ? 'Quá 15 phút giữ bàn khách chưa đến'
                : null,
            idempotencyKey: `IDEMP-${resCode}`,
            createdAt: bookedAt,
            ...(resStatus === ReservationStatus.COMPLETED
              ? {
                  serviceSession: {
                    create: {
                      id: sessId,
                      branchId: branch.id,
                      tableId: table.id,
                      openedById: waiter.id,
                      sessionToken: `QR-HV-${yyyymmdd}-${String(slotIdx + 1).padStart(2, '0')}`,
                      status: SessionStatus.CLOSED,
                      guestCount,
                      openedAt: reservationTime,
                      closedAt: sessionCloseTime,
                      notes: `Phục vụ khách đặt bàn ${resCode}`,
                      orders: {
                        create: {
                          id: ordId,
                          orderNumber: `ORD-${yyyymmdd.slice(4)}-${String(slotIdx + 1).padStart(2, '0')}`,
                          status: OrderStatus.SERVED,
                          createdById: waiter.id,
                          totalEstimatedAmount: new Prisma.Decimal(String(subtotal)),
                          createdAt: orderCreatedAt,
                          orderItems: {
                            create: orderItemsSpec.map((itm) => ({
                              menuItemId: itm.menuItemId,
                              itemName: itm.itemName,
                              itemPrice: new Prisma.Decimal(String(itm.itemPrice)),
                              quantity: itm.quantity,
                              status: OrderItemStatus.SERVED,
                              cookingStartedAt: cookingAt,
                              readyAt,
                              servedAt,
                              createdAt: orderCreatedAt,
                            })),
                          },
                        },
                      },
                      invoice: {
                        create: {
                          id: invId,
                          invoiceNumber: invNumber,
                          subtotal: new Prisma.Decimal(String(subtotal)),
                          taxAmount: new Prisma.Decimal(String(taxAmount)),
                          serviceFeeAmount: new Prisma.Decimal(String(serviceFeeAmount)),
                          discountAmount: new Prisma.Decimal('0'),
                          depositDeducted: new Prisma.Decimal(String(depositDeducted)),
                          finalAmount: new Prisma.Decimal(String(finalAmount)),
                          status: InvoiceStatus.PAID,
                          cashierId: cashier.id,
                          paymentMethod,
                          paidAt: sessionCloseTime,
                          createdAt: sessionCloseTime,
                          payments: {
                            create: {
                              id: payId,
                              transactionCode: txnCode,
                              amount: new Prisma.Decimal(String(finalAmount)),
                              paymentMethod,
                              status: PaymentStatus.SUCCESS,
                              idempotencyKey: `IDEMP-${txnCode}`,
                              createdAt: sessionCloseTime,
                            },
                          },
                        },
                      },
                    },
                  },
                }
              : {}),
          },
        });
      });
    }

    if (daySlots.length > 0 && !isDryRun) {
      await Promise.all(daySlots.map((fn) => fn()));
    }
  }

  console.log(
    `✅ Hoàn tất ${isDryRun ? '[DRY RUN]' : ''}: đã tạo ${totalCreated} lượt đặt bàn mới (${totalCompletedWithPayment} đơn hoàn tất + thanh toán thật, tổng thực thu bổ sung ${totalRevenueAdded.toLocaleString('vi-VN')} đ), bỏ qua ${totalSkippedExisting} lượt đã tồn tại.`
  );
}

main()
  .catch((err) => {
    console.error('❌ Lỗi nạp dữ liệu 30 ngày:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
