import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { PrismaClient, Prisma } from '@prisma/client';

const candidatePaths = [
  path.resolve(process.cwd(), '.env.local'),
  path.resolve(process.cwd(), 'server/.env.local'),
];

let loadedPath: string | null = null;
for (const p of candidatePaths) {
  if (fs.existsSync(p)) {
    dotenv.config({ path: p, override: true });
    loadedPath = p;
    break;
  }
}

if (!loadedPath) {
  console.error('❌ FATAL: Không tìm thấy server/.env.local!');
  process.exit(1);
}

const localUrl = process.env.DATABASE_URL_LOCAL || process.env.DATABASE_URL || '';
let dbName = '';
try {
  dbName = new URL(localUrl).pathname.replace(/^\//, '');
} catch {
  console.error('❌ FATAL: DATABASE_URL_LOCAL không hợp lệ.');
  process.exit(1);
}

if (dbName !== 'restaurant_local_db') {
  console.error(
    `❌ FATAL: CHỈ CHO PHÉP ghi dữ liệu trên "restaurant_local_db", từ chối database "${dbName}".`
  );
  process.exit(1);
}

const prisma = new PrismaClient({ datasources: { db: { url: localUrl } } });

interface IngredientSeed {
  id: string;
  code: string;
  name: string;
  unit: string;
  costPrice: string;
  minStock: string;
  q1Stock: string;
  q3Stock: string;
  supplierId: string;
}

const INGREDIENTS: IngredientSeed[] = [
  // Existing ING-001 .. ING-008 (giữ nguyên mã & cập nhật sạch tên + tồn kho chẵn)
  { id: 'ing-001', code: 'ING-001', name: 'Thịt bò Wagyu A5', unit: 'kg', costPrice: '1200000', minStock: '5', q1Stock: '25.0000', q3Stock: '18.0000', supplierId: 'sup-uat-003' },
  { id: 'ing-002', code: 'ING-002', name: 'Tôm sú tươi loại 1', unit: 'kg', costPrice: '320000', minStock: '6', q1Stock: '30.0000', q3Stock: '22.0000', supplierId: 'sup-uat-002' },
  { id: 'ing-003', code: 'ING-003', name: 'Cá bống sông Trà', unit: 'kg', costPrice: '210000', minStock: '4', q1Stock: '15.0000', q3Stock: '12.0000', supplierId: 'sup-uat-002' },
  { id: 'ing-004', code: 'ING-004', name: 'Gạo thơm ST25', unit: 'kg', costPrice: '38000', minStock: '10', q1Stock: '60.0000', q3Stock: '45.0000', supplierId: 'sup-uat-001' },
  { id: 'ing-005', code: 'ING-005', name: 'Rau củ hữu cơ hỗn hợp', unit: 'kg', costPrice: '45000', minStock: '8', q1Stock: '40.0000', q3Stock: '30.0000', supplierId: 'sup-uat-001' },
  { id: 'ing-006', code: 'ING-006', name: 'Nước mắm Phú Quốc 40 độ đạm', unit: 'lít', costPrice: '95000', minStock: '5', q1Stock: '20.0000', q3Stock: '15.0000', supplierId: 'sup-uat-002' },
  { id: 'ing-007', code: 'ING-007', name: 'Sườn non heo sạch', unit: 'kg', costPrice: '185000', minStock: '5', q1Stock: '24.0000', q3Stock: '16.0000', supplierId: 'sup-uat-003' },
  { id: 'ing-008', code: 'ING-008', name: 'Nấm hương rừng khô', unit: 'kg', costPrice: '450000', minStock: '2', q1Stock: '8.0000', q3Stock: '6.0000', supplierId: 'sup-uat-001' },

  // Thịt & Gia cầm
  { id: 'ing-009', code: 'ING-009', name: 'Thịt bò thăn & bắp bò', unit: 'kg', costPrice: '265000', minStock: '8', q1Stock: '35.0000', q3Stock: '25.0000', supplierId: 'sup-uat-003' },
  { id: 'ing-010', code: 'ING-010', name: 'Thịt ba chỉ heo', unit: 'kg', costPrice: '145000', minStock: '6', q1Stock: '28.0000', q3Stock: '20.0000', supplierId: 'sup-uat-003' },
  { id: 'ing-011', code: 'ING-011', name: 'Thịt nạc dăm heo', unit: 'kg', costPrice: '135000', minStock: '6', q1Stock: '25.0000', q3Stock: '18.0000', supplierId: 'sup-uat-003' },
  { id: 'ing-012', code: 'ING-012', name: 'Gà ta thả vườn', unit: 'kg', costPrice: '130000', minStock: '8', q1Stock: '30.0000', q3Stock: '22.0000', supplierId: 'sup-uat-003' },
  { id: 'ing-013', code: 'ING-013', name: 'Cánh gà tươi', unit: 'kg', costPrice: '110000', minStock: '5', q1Stock: '20.0000', q3Stock: '15.0000', supplierId: 'sup-uat-003' },
  { id: 'ing-014', code: 'ING-014', name: 'Trứng cút tươi', unit: 'quả', costPrice: '900', minStock: '60', q1Stock: '200.0000', q3Stock: '150.0000', supplierId: 'sup-uat-003' },
  { id: 'ing-015', code: 'ING-015', name: 'Trứng gà tươi', unit: 'quả', costPrice: '3200', minStock: '40', q1Stock: '180.0000', q3Stock: '120.0000', supplierId: 'sup-uat-003' },

  // Hải sản
  { id: 'ing-016', code: 'ING-016', name: 'Tôm hùm bông sống', unit: 'kg', costPrice: '1450000', minStock: '3', q1Stock: '10.0000', q3Stock: '8.0000', supplierId: 'sup-uat-002' },
  { id: 'ing-017', code: 'ING-017', name: 'Thịt cua biển Cà Mau', unit: 'kg', costPrice: '520000', minStock: '4', q1Stock: '15.0000', q3Stock: '10.0000', supplierId: 'sup-uat-002' },
  { id: 'ing-018', code: 'ING-018', name: 'Cua thịt Cà Mau nguyên con', unit: 'kg', costPrice: '480000', minStock: '5', q1Stock: '18.0000', q3Stock: '12.0000', supplierId: 'sup-uat-002' },
  { id: 'ing-019', code: 'ING-019', name: 'Ghẹ xanh tươi sống', unit: 'kg', costPrice: '420000', minStock: '5', q1Stock: '18.0000', q3Stock: '12.0000', supplierId: 'sup-uat-002' },
  { id: 'ing-020', code: 'ING-020', name: 'Mực lá / mực ống tươi', unit: 'kg', costPrice: '240000', minStock: '6', q1Stock: '25.0000', q3Stock: '18.0000', supplierId: 'sup-uat-002' },
  { id: 'ing-021', code: 'ING-021', name: 'Bạch tuộc tươi', unit: 'kg', costPrice: '195000', minStock: '4', q1Stock: '15.0000', q3Stock: '12.0000', supplierId: 'sup-uat-002' },
  { id: 'ing-022', code: 'ING-022', name: 'Nghêu trắng tươi sống', unit: 'kg', costPrice: '55000', minStock: '8', q1Stock: '30.0000', q3Stock: '20.0000', supplierId: 'sup-uat-002' },
  { id: 'ing-023', code: 'ING-023', name: 'Sò điệp nửa mảnh', unit: 'kg', costPrice: '220000', minStock: '4', q1Stock: '16.0000', q3Stock: '12.0000', supplierId: 'sup-uat-002' },
  { id: 'ing-024', code: 'ING-024', name: 'Cá chẽm / cá điêu hồng nguyên con', unit: 'kg', costPrice: '165000', minStock: '5', q1Stock: '20.0000', q3Stock: '15.0000', supplierId: 'sup-uat-002' },
  { id: 'ing-025', code: 'ING-025', name: 'Phi lê cá lóc / cá basa', unit: 'kg', costPrice: '125000', minStock: '5', q1Stock: '22.0000', q3Stock: '16.0000', supplierId: 'sup-uat-002' },
  { id: 'ing-026', code: 'ING-026', name: 'Cá kèo tươi sống', unit: 'kg', costPrice: '175000', minStock: '4', q1Stock: '15.0000', q3Stock: '10.0000', supplierId: 'sup-uat-002' },
  { id: 'ing-027', code: 'ING-027', name: 'Chả cá thác lác tươi', unit: 'kg', costPrice: '230000', minStock: '4', q1Stock: '15.0000', q3Stock: '10.0000', supplierId: 'sup-uat-002' },
  { id: 'ing-028', code: 'ING-028', name: 'Cá mặn một nắng', unit: 'kg', costPrice: '260000', minStock: '2', q1Stock: '10.0000', q3Stock: '8.0000', supplierId: 'sup-uat-002' },

  // Rau củ, Nấm, Đậu, Tinh bột, Phô mai
  { id: 'ing-029', code: 'ING-029', name: 'Đậu hũ non & đậu hũ trắng', unit: 'kg', costPrice: '35000', minStock: '6', q1Stock: '25.0000', q3Stock: '18.0000', supplierId: 'sup-uat-001' },
  { id: 'ing-030', code: 'ING-030', name: 'Nấm đùi gà & nấm tổng hợp', unit: 'kg', costPrice: '95000', minStock: '6', q1Stock: '25.0000', q3Stock: '18.0000', supplierId: 'sup-uat-001' },
  { id: 'ing-031', code: 'ING-031', name: 'Ngó sen tươi', unit: 'kg', costPrice: '75000', minStock: '4', q1Stock: '15.0000', q3Stock: '12.0000', supplierId: 'sup-uat-001' },
  { id: 'ing-032', code: 'ING-032', name: 'Khoai tây Đà Lạt', unit: 'kg', costPrice: '32000', minStock: '8', q1Stock: '30.0000', q3Stock: '20.0000', supplierId: 'sup-uat-001' },
  { id: 'ing-033', code: 'ING-033', name: 'Khoai môn cao', unit: 'kg', costPrice: '42000', minStock: '5', q1Stock: '18.0000', q3Stock: '12.0000', supplierId: 'sup-uat-001' },
  { id: 'ing-034', code: 'ING-034', name: 'Bí đỏ hồ lô', unit: 'kg', costPrice: '25000', minStock: '6', q1Stock: '20.0000', q3Stock: '15.0000', supplierId: 'sup-uat-001' },
  { id: 'ing-035', code: 'ING-035', name: 'Măng tây xanh', unit: 'kg', costPrice: '140000', minStock: '3', q1Stock: '12.0000', q3Stock: '8.0000', supplierId: 'sup-uat-001' },
  { id: 'ing-036', code: 'ING-036', name: 'Rau muống tươi', unit: 'kg', costPrice: '24000', minStock: '6', q1Stock: '25.0000', q3Stock: '18.0000', supplierId: 'sup-uat-001' },
  { id: 'ing-037', code: 'ING-037', name: 'Bông cải xanh & cải thìa', unit: 'kg', costPrice: '45000', minStock: '6', q1Stock: '25.0000', q3Stock: '18.0000', supplierId: 'sup-uat-001' },
  { id: 'ing-038', code: 'ING-038', name: 'Bánh tráng cuốn & vỏ chả giò', unit: 'gói', costPrice: '18000', minStock: '15', q1Stock: '60.0000', q3Stock: '45.0000', supplierId: 'sup-uat-001' },
  { id: 'ing-039', code: 'ING-039', name: 'Bún tươi & bánh phở', unit: 'kg', costPrice: '22000', minStock: '8', q1Stock: '35.0000', q3Stock: '25.0000', supplierId: 'sup-uat-001' },
  { id: 'ing-040', code: 'ING-040', name: 'Mì trứng & miến dong', unit: 'kg', costPrice: '48000', minStock: '6', q1Stock: '25.0000', q3Stock: '18.0000', supplierId: 'sup-uat-001' },
  { id: 'ing-041', code: 'ING-041', name: 'Bột chiên giòn & bột gạo', unit: 'kg', costPrice: '45000', minStock: '5', q1Stock: '20.0000', q3Stock: '15.0000', supplierId: 'sup-uat-001' },
  { id: 'ing-042', code: 'ING-042', name: 'Phô mai Mozzarella', unit: 'kg', costPrice: '215000', minStock: '4', q1Stock: '15.0000', q3Stock: '10.0000', supplierId: 'sup-uat-004' },
  { id: 'ing-043', code: 'ING-043', name: 'Bơ lạt & kem tươi nấu ăn', unit: 'kg', costPrice: '180000', minStock: '4', q1Stock: '15.0000', q3Stock: '10.0000', supplierId: 'sup-uat-004' },
  { id: 'ing-044', code: 'ING-044', name: 'Rong biển khô nấu canh', unit: 'kg', costPrice: '320000', minStock: '2', q1Stock: '8.0000', q3Stock: '6.0000', supplierId: 'sup-uat-001' },

  // Tráng miệng & Đồ uống
  { id: 'ing-045', code: 'ING-045', name: 'Trà đen & trà ô long pha chế', unit: 'kg', costPrice: '280000', minStock: '2', q1Stock: '10.0000', q3Stock: '8.0000', supplierId: 'sup-uat-004' },
  { id: 'ing-046', code: 'ING-046', name: 'Đào & vải ngâm đóng hộp', unit: 'hộp', costPrice: '58000', minStock: '10', q1Stock: '40.0000', q3Stock: '30.0000', supplierId: 'sup-uat-004' },
  { id: 'ing-047', code: 'ING-047', name: 'Mật ong hoa nhãn', unit: 'lít', costPrice: '190000', minStock: '3', q1Stock: '12.0000', q3Stock: '10.0000', supplierId: 'sup-uat-004' },
  { id: 'ing-048', code: 'ING-048', name: 'Cam tươi, chanh & tắc', unit: 'kg', costPrice: '35000', minStock: '8', q1Stock: '30.0000', q3Stock: '22.0000', supplierId: 'sup-uat-001' },
  { id: 'ing-049', code: 'ING-049', name: 'Trái cây tươi (dưa hấu, ổi, xoài, chuối)', unit: 'kg', costPrice: '42000', minStock: '10', q1Stock: '40.0000', q3Stock: '30.0000', supplierId: 'sup-uat-001' },
  { id: 'ing-050', code: 'ING-050', name: 'Bơ sáp Đắk Lắk', unit: 'kg', costPrice: '65000', minStock: '5', q1Stock: '20.0000', q3Stock: '15.0000', supplierId: 'sup-uat-001' },
  { id: 'ing-051', code: 'ING-051', name: 'Sữa tươi, sữa đặc & sữa chua', unit: 'lít', costPrice: '36000', minStock: '10', q1Stock: '40.0000', q3Stock: '30.0000', supplierId: 'sup-uat-004' },
  { id: 'ing-052', code: 'ING-052', name: 'Nước cốt dừa & kem dừa', unit: 'lít', costPrice: '48000', minStock: '6', q1Stock: '25.0000', q3Stock: '18.0000', supplierId: 'sup-uat-004' },
  { id: 'ing-053', code: 'ING-053', name: 'Hạt sen, long nhãn & hạnh nhân', unit: 'kg', costPrice: '240000', minStock: '3', q1Stock: '12.0000', q3Stock: '10.0000', supplierId: 'sup-uat-001' },
  { id: 'ing-054', code: 'ING-054', name: 'Nước suối khoáng 500ml', unit: 'chai', costPrice: '4000', minStock: '24', q1Stock: '120.0000', q3Stock: '96.0000', supplierId: 'sup-uat-004' },
  { id: 'ing-055', code: 'ING-055', name: 'Coca-Cola lon 320ml', unit: 'lon', costPrice: '8500', minStock: '24', q1Stock: '120.0000', q3Stock: '96.0000', supplierId: 'sup-uat-004' },
  { id: 'ing-056', code: 'ING-056', name: 'Sprite & nước có ga soda 320ml', unit: 'lon', costPrice: '8500', minStock: '24', q1Stock: '120.0000', q3Stock: '96.0000', supplierId: 'sup-uat-004' },
  { id: 'ing-057', code: 'ING-057', name: 'Bia lon 330ml chế biến', unit: 'lon', costPrice: '14000', minStock: '12', q1Stock: '48.0000', q3Stock: '36.0000', supplierId: 'sup-uat-004' },
];

// Định lượng BOM tương ứng cho TẤT CẢ 93 món (MNU-001 .. MNU-093)
const RECIPES_BY_CODE: Record<string, Array<{ ing: string; qty: string }>> = {
  'MNU-001': [{ ing: 'ing-002', qty: '0.1500' }, { ing: 'ing-010', qty: '0.0800' }, { ing: 'ing-038', qty: '0.4000' }, { ing: 'ing-005', qty: '0.1000' }], // Gỏi cuốn tôm thịt Hương Việt
  'MNU-002': [{ ing: 'ing-001', qty: '0.2500' }], // Bò Wagyu nướng đá muối Himalaya
  'MNU-003': [{ ing: 'ing-003', qty: '0.3000' }, { ing: 'ing-006', qty: '0.0500' }], // Cá bống sông Trà kho tộ
  'MNU-004': [{ ing: 'ing-002', qty: '0.2500' }, { ing: 'ing-020', qty: '0.2000' }, { ing: 'ing-022', qty: '0.3000' }, { ing: 'ing-005', qty: '0.3000' }], // Lẩu hải sản Hương Việt
  'MNU-005': [{ ing: 'ing-009', qty: '0.1800' }, { ing: 'ing-039', qty: '0.2200' }, { ing: 'ing-005', qty: '0.0800' }], // Phở bò đặc biệt nước trong
  'MNU-006': [{ ing: 'ing-007', qty: '0.3500' }, { ing: 'ing-047', qty: '0.0400' }], // Sườn non nướng mật ong
  'MNU-007': [{ ing: 'ing-011', qty: '0.1500' }, { ing: 'ing-008', qty: '0.0400' }, { ing: 'ing-038', qty: '0.5000' }], // Nem rán Hà Nội nấm hương
  'MNU-008': [{ ing: 'ing-004', qty: '0.2500' }, { ing: 'ing-002', qty: '0.1200' }, { ing: 'ing-020', qty: '0.1000' }, { ing: 'ing-015', qty: '1.0000' }], // Cơm chiên hải sản gạo ST25
  'MNU-009': [{ ing: 'ing-051', qty: '0.1800' }, { ing: 'ing-053', qty: '0.0300' }], // Chè khúc bạch hạnh nhân
  'MNU-010': [{ ing: 'ing-045', qty: '0.0150' }, { ing: 'ing-046', qty: '0.2000' }, { ing: 'ing-048', qty: '0.0800' }], // Trà đào cam sả
  'MNU-011': [{ ing: 'ing-054', qty: '1.0000' }], // Nước suối khoáng tinh khiết
  'MNU-012': [{ ing: 'ing-016', qty: '0.5500' }, { ing: 'ing-042', qty: '0.0800' }, { ing: 'ing-043', qty: '0.0300' }], // Tôm hùm bông nướng phô mai
  'MNU-013': [{ ing: 'ing-031', qty: '0.1800' }, { ing: 'ing-002', qty: '0.1000' }, { ing: 'ing-010', qty: '0.0800' }, { ing: 'ing-006', qty: '0.0300' }], // Gỏi ngó sen tôm thịt
  'MNU-014': [{ ing: 'ing-009', qty: '0.1500' }, { ing: 'ing-005', qty: '0.1500' }, { ing: 'ing-006', qty: '0.0300' }], // Gỏi bò bóp thấu
  'MNU-015': [{ ing: 'ing-002', qty: '0.1200' }, { ing: 'ing-020', qty: '0.1000' }, { ing: 'ing-038', qty: '0.5000' }], // Chả giò hải sản
  'MNU-016': [{ ing: 'ing-011', qty: '0.1800' }, { ing: 'ing-038', qty: '0.5000' }, { ing: 'ing-005', qty: '0.1200' }], // Nem nướng cuốn bánh tráng
  'MNU-017': [{ ing: 'ing-033', qty: '0.2500' }, { ing: 'ing-041', qty: '0.0500' }], // Khoai môn lệ phố
  'MNU-018': [{ ing: 'ing-029', qty: '0.2500' }, { ing: 'ing-005', qty: '0.0500' }], // Đậu hũ chiên sả
  'MNU-019': [{ ing: 'ing-002', qty: '0.1200' }, { ing: 'ing-041', qty: '0.1500' }, { ing: 'ing-006', qty: '0.0300' }], // Bánh khọt tôm
  'MNU-020': [{ ing: 'ing-017', qty: '0.0600' }, { ing: 'ing-014', qty: '4.0000' }, { ing: 'ing-015', qty: '1.0000' }], // Súp cua trứng cút
  'MNU-021': [{ ing: 'ing-002', qty: '0.0800' }, { ing: 'ing-020', qty: '0.0800' }, { ing: 'ing-015', qty: '1.0000' }], // Súp hải sản
  'MNU-022': [{ ing: 'ing-012', qty: '0.1200' }, { ing: 'ing-030', qty: '0.0800' }, { ing: 'ing-015', qty: '1.0000' }], // Súp gà nấm
  'MNU-023': [{ ing: 'ing-034', qty: '0.2500' }, { ing: 'ing-043', qty: '0.0500' }], // Súp bí đỏ kem tươi
  'MNU-024': [{ ing: 'ing-017', qty: '0.0700' }, { ing: 'ing-035', qty: '0.1200' }], // Súp măng tây cua
  'MNU-025': [{ ing: 'ing-024', qty: '0.7000' }, { ing: 'ing-005', qty: '0.1000' }], // Cá hấp Hong Kong
  'MNU-026': [{ ing: 'ing-002', qty: '0.3500' }, { ing: 'ing-057', qty: '1.0000' }], // Tôm hấp bia
  'MNU-027': [{ ing: 'ing-020', qty: '0.3500' }, { ing: 'ing-005', qty: '0.0600' }], // Mực hấp gừng
  'MNU-028': [{ ing: 'ing-022', qty: '0.6000' }, { ing: 'ing-005', qty: '0.0500' }], // Nghêu hấp sả
  'MNU-029': [{ ing: 'ing-012', qty: '0.6500' }, { ing: 'ing-005', qty: '0.0500' }], // Gà hấp lá chanh
  'MNU-030': [{ ing: 'ing-029', qty: '0.2500' }, { ing: 'ing-008', qty: '0.0400' }], // Đậu hũ hấp nấm đông cô
  'MNU-031': [{ ing: 'ing-013', qty: '0.3500' }, { ing: 'ing-006', qty: '0.0400' }], // Cánh gà chiên nước mắm
  'MNU-032': [{ ing: 'ing-007', qty: '0.3200' }, { ing: 'ing-041', qty: '0.0500' }], // Sườn non chiên giòn
  'MNU-033': [{ ing: 'ing-020', qty: '0.2800' }, { ing: 'ing-041', qty: '0.0600' }], // Mực chiên giòn
  'MNU-034': [{ ing: 'ing-002', qty: '0.2800' }, { ing: 'ing-041', qty: '0.0500' }, { ing: 'ing-015', qty: '1.0000' }], // Tôm chiên hoàng kim
  'MNU-035': [{ ing: 'ing-025', qty: '0.2800' }, { ing: 'ing-041', qty: '0.0600' }], // Cá phi lê chiên xù
  'MNU-036': [{ ing: 'ing-009', qty: '0.2500' }, { ing: 'ing-032', qty: '0.2000' }, { ing: 'ing-005', qty: '0.0800' }], // Bò lúc lắc khoai tây
  'MNU-037': [{ ing: 'ing-009', qty: '0.1800' }, { ing: 'ing-037', qty: '0.2500' }], // Bò xào bông cải
  'MNU-038': [{ ing: 'ing-020', qty: '0.3000' }, { ing: 'ing-005', qty: '0.1000' }], // Mực xào sa tế
  'MNU-039': [{ ing: 'ing-036', qty: '0.3500' }], // Rau muống xào tỏi
  'MNU-040': [{ ing: 'ing-037', qty: '0.2500' }, { ing: 'ing-030', qty: '0.1200' }], // Cải thìa xào nấm
  'MNU-041': [{ ing: 'ing-010', qty: '0.3000' }, { ing: 'ing-006', qty: '0.0400' }], // Ba chỉ kho tiêu
  'MNU-042': [{ ing: 'ing-007', qty: '0.3000' }, { ing: 'ing-006', qty: '0.0400' }], // Sườn non kho thơm
  'MNU-043': [{ ing: 'ing-010', qty: '0.3200' }, { ing: 'ing-005', qty: '0.0500' }], // Ba chỉ nướng riềng mẻ
  'MNU-044': [{ ing: 'ing-009', qty: '0.2000' }, { ing: 'ing-005', qty: '0.0800' }], // Bò nướng lá lốt
  'MNU-045': [{ ing: 'ing-012', qty: '0.6000' }], // Gà nướng muối ớt
  'MNU-046': [{ ing: 'ing-002', qty: '0.3000' }, { ing: 'ing-042', qty: '0.0700' }, { ing: 'ing-043', qty: '0.0200' }], // Tôm nướng phô mai
  'MNU-047': [{ ing: 'ing-020', qty: '0.3200' }], // Mực nướng sa tế
  'MNU-048': [{ ing: 'ing-025', qty: '0.4500' }, { ing: 'ing-005', qty: '0.1000' }], // Cá nướng giấy bạc
  'MNU-049': [{ ing: 'ing-004', qty: '0.2500' }, { ing: 'ing-028', qty: '0.0700' }, { ing: 'ing-015', qty: '1.0000' }], // Cơm chiên cá mặn
  'MNU-050': [{ ing: 'ing-004', qty: '0.2500' }, { ing: 'ing-009', qty: '0.1600' }, { ing: 'ing-015', qty: '1.0000' }], // Cơm chiên bò lúc lắc
  'MNU-051': [{ ing: 'ing-004', qty: '0.2500' }, { ing: 'ing-012', qty: '0.2500' }], // Cơm gà xối mỡ
  'MNU-052': [{ ing: 'ing-004', qty: '0.2500' }, { ing: 'ing-007', qty: '0.2000' }, { ing: 'ing-006', qty: '0.0200' }], // Cơm sườn nướng
  'MNU-053': [{ ing: 'ing-040', qty: '0.2000' }, { ing: 'ing-002', qty: '0.1000' }, { ing: 'ing-020', qty: '0.1000' }, { ing: 'ing-037', qty: '0.1000' }], // Mì xào hải sản
  'MNU-054': [{ ing: 'ing-040', qty: '0.2000' }, { ing: 'ing-009', qty: '0.1500' }, { ing: 'ing-037', qty: '0.1200' }], // Mì xào bò
  'MNU-055': [{ ing: 'ing-040', qty: '0.1800' }, { ing: 'ing-017', qty: '0.1200' }, { ing: 'ing-005', qty: '0.1000' }], // Miến xào cua
  'MNU-056': [{ ing: 'ing-039', qty: '0.2200' }, { ing: 'ing-009', qty: '0.1500' }, { ing: 'ing-005', qty: '0.1200' }], // Bún bò Nam Bộ
  'MNU-057': [{ ing: 'ing-002', qty: '0.2500' }, { ing: 'ing-020', qty: '0.2000' }, { ing: 'ing-022', qty: '0.3000' }, { ing: 'ing-030', qty: '0.1500' }, { ing: 'ing-005', qty: '0.3000' }], // Lẩu thái hải sản
  'MNU-058': [{ ing: 'ing-017', qty: '0.1800' }, { ing: 'ing-009', qty: '0.2500' }, { ing: 'ing-029', qty: '0.2000' }, { ing: 'ing-005', qty: '0.3000' }], // Lẩu riêu cua bắp bò
  'MNU-059': [{ ing: 'ing-012', qty: '0.8000' }, { ing: 'ing-030', qty: '0.1500' }, { ing: 'ing-005', qty: '0.2500' }], // Lẩu gà lá é
  'MNU-060': [{ ing: 'ing-026', qty: '0.5000' }, { ing: 'ing-005', qty: '0.3000' }, { ing: 'ing-039', qty: '0.2500' }], // Lẩu cá kèo lá giang
  'MNU-061': [{ ing: 'ing-027', qty: '0.3500' }, { ing: 'ing-005', qty: '0.3000' }, { ing: 'ing-039', qty: '0.2500' }], // Lẩu cá thác lác khổ qua
  'MNU-062': [{ ing: 'ing-029', qty: '0.2500' }, { ing: 'ing-030', qty: '0.1500' }], // Đậu hũ sốt nấm
  'MNU-063': [{ ing: 'ing-030', qty: '0.3000' }], // Nấm đùi gà nướng
  'MNU-064': [{ ing: 'ing-005', qty: '0.3500' }, { ing: 'ing-029', qty: '0.1000' }], // Rau củ kho quẹt chay
  'MNU-065': [{ ing: 'ing-004', qty: '0.2500' }, { ing: 'ing-005', qty: '0.1800' }], // Cơm chiên rau củ
  'MNU-066': [{ ing: 'ing-040', qty: '0.2000' }, { ing: 'ing-030', qty: '0.1200' }, { ing: 'ing-037', qty: '0.1500' }], // Mì xào rau nấm
  'MNU-067': [{ ing: 'ing-031', qty: '0.2000' }, { ing: 'ing-029', qty: '0.1000' }, { ing: 'ing-005', qty: '0.1000' }], // Gỏi ngó sen chay
  'MNU-068': [{ ing: 'ing-044', qty: '0.0300' }, { ing: 'ing-029', qty: '0.1800' }, { ing: 'ing-030', qty: '0.0800' }], // Canh rong biển đậu hũ
  'MNU-069': [{ ing: 'ing-030', qty: '0.4500' }, { ing: 'ing-029', qty: '0.2500' }, { ing: 'ing-005', qty: '0.3500' }], // Lẩu nấm chay
  'MNU-070': [{ ing: 'ing-002', qty: '0.3500' }], // Tôm rang muối
  'MNU-071': [{ ing: 'ing-002', qty: '0.3500' }, { ing: 'ing-043', qty: '0.0400' }], // Tôm sốt bơ tỏi
  'MNU-072': [{ ing: 'ing-018', qty: '0.5500' }], // Cua rang me
  'MNU-073': [{ ing: 'ing-019', qty: '0.5500' }, { ing: 'ing-057', qty: '1.0000' }], // Ghẹ hấp bia
  'MNU-074': [{ ing: 'ing-022', qty: '0.6000' }, { ing: 'ing-043', qty: '0.0300' }], // Nghêu xào bơ tỏi
  'MNU-075': [{ ing: 'ing-023', qty: '0.3500' }, { ing: 'ing-005', qty: '0.0400' }], // Sò điệp nướng mỡ hành
  'MNU-076': [{ ing: 'ing-021', qty: '0.3500' }], // Bạch tuộc nướng sa tế
  'MNU-077': [{ ing: 'ing-053', qty: '0.0600' }], // Chè sen long nhãn
  'MNU-078': [{ ing: 'ing-052', qty: '0.1800' }], // Rau câu dừa
  'MNU-079': [{ ing: 'ing-051', qty: '0.1200' }, { ing: 'ing-015', qty: '2.0000' }], // Flan caramel
  'MNU-080': [{ ing: 'ing-051', qty: '0.1500' }, { ing: 'ing-049', qty: '0.1500' }], // Sữa chua trái cây
  'MNU-081': [{ ing: 'ing-049', qty: '0.4500' }], // Trái cây theo mùa
  'MNU-082': [{ ing: 'ing-049', qty: '0.1800' }, { ing: 'ing-052', qty: '0.1000' }, { ing: 'ing-041', qty: '0.0500' }], // Bánh chuối hấp
  'MNU-083': [{ ing: 'ing-052', qty: '0.1800' }, { ing: 'ing-053', qty: '0.0200' }], // Kem dừa
  'MNU-084': [{ ing: 'ing-045', qty: '0.0150' }, { ing: 'ing-047', qty: '0.0300' }, { ing: 'ing-048', qty: '0.0800' }], // Trà tắc mật ong
  'MNU-085': [{ ing: 'ing-045', qty: '0.0150' }, { ing: 'ing-046', qty: '0.2000' }], // Trà vải
  'MNU-086': [{ ing: 'ing-048', qty: '0.3500' }], // Nước ép cam
  'MNU-087': [{ ing: 'ing-049', qty: '0.4000' }], // Nước ép dưa hấu
  'MNU-088': [{ ing: 'ing-049', qty: '0.3500' }], // Nước ép ổi
  'MNU-089': [{ ing: 'ing-050', qty: '0.2500' }, { ing: 'ing-051', qty: '0.1200' }], // Sinh tố bơ
  'MNU-090': [{ ing: 'ing-049', qty: '0.2800' }, { ing: 'ing-051', qty: '0.1000' }], // Sinh tố xoài
  'MNU-091': [{ ing: 'ing-055', qty: '1.0000' }], // Coca-Cola
  'MNU-092': [{ ing: 'ing-056', qty: '1.0000' }], // Sprite
  'MNU-093': [{ ing: 'ing-056', qty: '1.0000' }, { ing: 'ing-048', qty: '0.0800' }], // Soda chanh
};

async function main() {
  const rows = await prisma.$queryRawUnsafe<
    Array<{ current_database: string; current_user: string; inet_server_port: number }>
  >('SELECT current_database(), current_user, inet_server_port()');
  const physicalDb = rows[0]?.current_database;

  if (physicalDb !== 'restaurant_local_db') {
    throw new Error(`Physical DB guard mismatch: expected "restaurant_local_db", got "${physicalDb}"`);
  }
  console.log(`🛡️ Đã xác minh PostgreSQL: ${JSON.stringify(rows[0])}`);

  // 1. Upsert 2 NCC bổ sung (giữ nguyên 2 NCC cũ sup-uat-001, sup-uat-002)
  await prisma.supplier.upsert({
    where: { id: 'sup-uat-003' },
    update: { name: 'Trang Trại Thịt Sạch & Gia Cầm Sài Gòn' },
    create: {
      id: 'sup-uat-003',
      name: 'Trang Trại Thịt Sạch & Gia Cầm Sài Gòn',
      contactPerson: 'Anh Minh Tuấn',
      phone: '028 3890 1122',
      email: 'sales@thitsachsaigon.vn',
      address: 'KCN Tân Bình, TP. Hồ Chí Minh',
      isActive: true,
    },
  });

  await prisma.supplier.upsert({
    where: { id: 'sup-uat-004' },
    update: { name: 'Nhà Phân Phối Nguyên Liệu Pha Chế & Đồ Uống' },
    create: {
      id: 'sup-uat-004',
      name: 'Nhà Phân Phối Nguyên Liệu Pha Chế & Đồ Uống',
      contactPerson: 'Chị Thảo Vy',
      phone: '028 3912 4455',
      email: 'order@beveragevn.vn',
      address: 'Quận 3, TP. Hồ Chí Minh',
      isActive: true,
    },
  });

  // 2. Upsert toàn bộ 57 nguyên liệu + tồn kho 2 chi nhánh Q1 & Q3
  for (const ing of INGREDIENTS) {
    const totalStock = new Prisma.Decimal(ing.q1Stock).add(new Prisma.Decimal(ing.q3Stock));
    await prisma.ingredient.upsert({
      where: { code: ing.code },
      update: {
        name: ing.name,
        unit: ing.unit,
        currentStock: totalStock,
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

    for (const [bId, qty] of [
      ['branch-001', ing.q1Stock],
      ['branch-002', ing.q3Stock],
    ] as const) {
      await prisma.branchInventory.upsert({
        where: { branchId_ingredientId: { branchId: bId, ingredientId: ing.id } },
        update: {
          currentStock: new Prisma.Decimal(qty),
          minStockAlert: new Prisma.Decimal(ing.minStock),
          averageCost: new Prisma.Decimal(ing.costPrice),
          lastPurchasePrice: new Prisma.Decimal(ing.costPrice),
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
    }
  }

  // 3. Ánh xạ định lượng BOM (RecipeItem) cho tất cả 93 món
  const menuItems = await prisma.menuItem.findMany({
    select: { id: true, code: true, name: true },
  });

  let mappedDishes = 0;
  let totalRecipeRows = 0;
  const unmapped: string[] = [];

  for (const item of menuItems) {
    const bom = RECIPES_BY_CODE[item.code];
    if (!bom || bom.length === 0) {
      unmapped.push(`${item.code} (${item.name})`);
      continue;
    }

    // Replace BOM cleanly for each dish so it matches exactly the updated recipe
    await prisma.recipeItem.deleteMany({ where: { menuItemId: item.id } });
    for (const r of bom) {
      await prisma.recipeItem.create({
        data: {
          menuItemId: item.id,
          ingredientId: r.ing,
          quantityNeeded: new Prisma.Decimal(r.qty),
        },
      });
      totalRecipeRows++;
    }
    mappedDishes++;
  }

  const finalCounts = {
    suppliers: await prisma.supplier.count(),
    ingredients: await prisma.ingredient.count(),
    branchInventory: await prisma.branchInventory.count(),
    menuItems: menuItems.length,
    mappedDishes,
    totalRecipeRows,
    unmapped,
  };

  console.log('\n✅ Hoàn tất cập nhật nguyên liệu & định lượng BOM:');
  console.log(JSON.stringify(finalCounts, null, 2));
}

main()
  .catch((err) => {
    console.error('❌ ERROR:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
