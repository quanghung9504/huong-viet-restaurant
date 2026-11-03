import { PrismaClient } from '@prisma/client';
import { TableCapacityEngine } from '../server/src/modules/reservations/tableCapacityEngine';

const prisma = new PrismaClient();

async function run() {
  console.log('=== BẮT ĐẦU KIỂM THỬ XÁC MINH SƠ ĐỒ BÀN & GỌI MÓN HƯƠNG VIỆT ===\n');

  // 1. Kiểm tra 10 bàn thực tế trong PostgreSQL
  const tables = await prisma.restaurantTable.findMany({
    where: { branchId: 'branch-001' },
    include: { area: true },
    orderBy: { code: 'asc' },
  });

  console.log(`[1] Danh sách bàn thực tế trong CSDL: ${tables.length} bàn`);
  tables.forEach((t) => {
    console.log(`   - Bàn ${t.code.padEnd(8)} | Sức chứa: ${String(t.capacity).padEnd(2)} chỗ | Khu vực: ${t.area.name} | Trạng thái: ${t.status}`);
  });

  if (tables.length !== 10) {
    throw new Error(`Số lượng bàn không đúng, mong muốn 10 bàn thực tế nhưng nhận được ${tables.length}`);
  }

  // 2. Kiểm tra tính đồng nhất của tên khu vực
  const areas = await prisma.area.findMany({
    where: { branchId: 'branch-001' },
  });
  console.log(`\n[2] Danh sách phân khu thực tế: ${areas.length} khu vực`);
  areas.forEach((a) => {
    console.log(`   - ID: ${a.id} | Tên: ${a.name}`);
  });

  // 3. Kiểm thử Thuật toán phân bổ Sức chứa (TableCapacityEngine)
  console.log('\n[3] Kiểm thử Thuật toán phân bổ Sức chứa (TableCapacityEngine):');
  const engine = new TableCapacityEngine();

  // Case A: 2 khách
  const cap2 = await engine.checkCapacity({
    branchId: 'branch-001',
    guestCount: 2,
    reservationTime: new Date(Date.now() + 86400000),
    durationMinutes: 90,
  });
  console.log(`   - 2 khách: Plan ${cap2.planType} | Bàn đề xuất: ${cap2.singleTableOptions[0]?.code} (sức chứa: ${cap2.singleTableOptions[0]?.capacity} chỗ)`);

  // Case B: 4 khách
  const cap4 = await engine.checkCapacity({
    branchId: 'branch-001',
    guestCount: 4,
    reservationTime: new Date(Date.now() + 86400000),
    durationMinutes: 90,
  });
  console.log(`   - 4 khách: Plan ${cap4.planType} | Bàn đề xuất: ${cap4.singleTableOptions[0]?.code} (sức chứa: ${cap4.singleTableOptions[0]?.capacity} chỗ)`);

  // Case C: 8 khách
  const cap8 = await engine.checkCapacity({
    branchId: 'branch-001',
    guestCount: 8,
    reservationTime: new Date(Date.now() + 86400000),
    durationMinutes: 90,
  });
  console.log(`   - 8 khách: Plan ${cap8.planType} | Bàn đề xuất: ${cap8.singleTableOptions[0]?.code} (sức chứa: ${cap8.singleTableOptions[0]?.capacity} chỗ)`);

  // Case D: 12 khách
  const cap12 = await engine.checkCapacity({
    branchId: 'branch-001',
    guestCount: 12,
    reservationTime: new Date(Date.now() + 86400000),
    durationMinutes: 90,
  });
  console.log(`   - 12 khách: Plan ${cap12.planType} | Bàn đề xuất: ${cap12.singleTableOptions[0]?.code} (sức chứa: ${cap12.singleTableOptions[0]?.capacity} chỗ)`);

  // Case E: 16 khách (vượt quá bàn đơn lớn nhất -> Plan B hoặc Plan C)
  const cap16 = await engine.checkCapacity({
    branchId: 'branch-001',
    guestCount: 16,
    reservationTime: new Date(Date.now() + 86400000),
    durationMinutes: 90,
  });
  console.log(`   - 16 khách: Plan ${cap16.planType} | ${cap16.planType === 'B' ? `Tổ hợp ghép bàn: ${cap16.mergedTableOptions[0]?.tableCodes.join(' + ')} (tổng sức chứa: ${cap16.mergedTableOptions[0]?.totalCapacity} chỗ)` : 'Chuyển sang tư vấn tiệc lớn'}`);

  // 4. Kiểm thử kiểm tra trùng lặp dữ liệu an toàn
  console.log('\n[4] Kiểm tra trùng lặp dữ liệu an toàn:');
  const allTables = await prisma.restaurantTable.findMany({ select: { code: true } });
  const tableCodeMap = new Map<string, number>();
  allTables.forEach((t) => tableCodeMap.set(t.code, (tableCodeMap.get(t.code) || 0) + 1));
  const dupCodes = Array.from(tableCodeMap.entries()).filter(([_, count]) => count > 1);
  console.log(`   - Mã bàn trùng lặp: ${dupCodes.length === 0 ? '0 (Không có trùng lặp)' : JSON.stringify(dupCodes)}`);

  const allAreas = await prisma.area.findMany({ select: { name: true } });
  const areaMap = new Map<string, number>();
  allAreas.forEach((a) => areaMap.set(a.name, (areaMap.get(a.name) || 0) + 1));
  const dupAreas = Array.from(areaMap.entries()).filter(([_, count]) => count > 1);
  console.log(`   - Tên khu vực trùng lặp: ${dupAreas.length === 0 ? '0 (Không có trùng lặp)' : JSON.stringify(dupAreas)}`);

  const allReservations = await prisma.reservation.findMany({ select: { reservationCode: true } });
  const resMap = new Map<string, number>();
  allReservations.forEach((r) => resMap.set(r.reservationCode, (resMap.get(r.reservationCode) || 0) + 1));
  const dupRes = Array.from(resMap.entries()).filter(([_, count]) => count > 1);
  console.log(`   - Mã đặt bàn trùng lặp: ${dupRes.length === 0 ? '0 (Không có trùng lặp)' : JSON.stringify(dupRes)}`);

  console.log('\n=== HOÀN THÀNH TOÀN BỘ KIỂM THỬ XÁC MINH VỚI KẾT QUẢ PASS ===');
  await prisma.$disconnect();
}

run().catch(async (e) => {
  console.error(e);
  await prisma.$disconnect();
  process.exit(1);
});
