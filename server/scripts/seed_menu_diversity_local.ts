import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { PrismaClient, Prisma } from '@prisma/client';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../.env.local'), override: true });

const LOCAL_URL = process.env.DATABASE_URL_LOCAL || process.env.DATABASE_URL || '';
if (!LOCAL_URL.includes('/restaurant_local_db')) {
  throw new Error('SAFETY ABORT: seed_menu_diversity_local.ts MUST target ONLY restaurant_local_db');
}

const prisma = new PrismaClient({ datasources: { db: { url: LOCAL_URL } } });

interface NewCategorySpec {
  id: string;
  name: string;
  slug: string;
  displayOrder: number;
}

interface NewMenuItemSpec {
  id: string;
  code: string;
  categoryId: string;
  name: string;
  description: string;
  basePrice: string;
  preparationMinutes: number;
  spiceLevel?: number;
  isVegetarian?: boolean;
  isFeatured?: boolean;
  imageUrl: string;
}

const NEW_CATEGORIES: NewCategorySpec[] = [
  { id: 'cat-mon-sup', name: 'Món súp', slug: 'mon-sup', displayOrder: 2 },
  { id: 'cat-mon-hap', name: 'Món hấp', slug: 'mon-hap', displayOrder: 3 },
  { id: 'cat-mon-chien', name: 'Món chiên', slug: 'mon-chien', displayOrder: 4 },
  { id: 'cat-mon-xao-kho', name: 'Món xào & Kho', slug: 'mon-xao-kho', displayOrder: 5 },
  { id: 'cat-mon-nuong', name: 'Món nướng', slug: 'mon-nuong', displayOrder: 7 },
  { id: 'cat-com-mi', name: 'Cơm & Mì', slug: 'com-mi', displayOrder: 8 },
  { id: 'cat-mon-chay', name: 'Món chay', slug: 'mon-chay', displayOrder: 10 },
  { id: 'cat-hai-san', name: 'Hải sản', slug: 'hai-san', displayOrder: 11 },
];

const NEW_ITEMS: NewMenuItemSpec[] = [
  // 1. Món khai vị (cat-khai-vi) — 7 món mới (đã có MNU-001 Gỏi cuốn, MNU-007 Nem rán)
  {
    id: 'mnu-013', code: 'MNU-013', categoryId: 'cat-khai-vi',
    name: 'Gỏi ngó sen tôm thịt',
    description: 'Ngó sen giòn ngọt trộn tôm sú, thịt ba chỉ, rau răm và nước mắm chua ngọt.',
    basePrice: '115000', preparationMinutes: 10, isFeatured: true,
    imageUrl: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'mnu-014', code: 'MNU-014', categoryId: 'cat-khai-vi',
    name: 'Gỏi bò bóp thấu',
    description: 'Thịt thăn bò tái chanh trộn hành tây, khế chua, chuối chát và đậu phộng rang.',
    basePrice: '135000', preparationMinutes: 12,
    imageUrl: 'https://images.unsplash.com/photo-1505253716362-afaea1d3d1af?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'mnu-015', code: 'MNU-015', categoryId: 'cat-khai-vi',
    name: 'Chả giò hải sản',
    description: 'Chả giò chiên giòn rụm nhân tôm, cua tươi và nấm mèo kèm sốt mayonnaise.',
    basePrice: '105000', preparationMinutes: 12,
    imageUrl: '/images/dishes/cha-gio.jpg',
  },
  {
    id: 'mnu-016', code: 'MNU-016', categoryId: 'cat-khai-vi',
    name: 'Nem nướng cuốn bánh tráng',
    description: 'Nem nướng than hoa thơm lừng cuốn bánh tráng, rau sống và nước chấm tương đặc biệt.',
    basePrice: '110000', preparationMinutes: 12,
    imageUrl: '/images/dishes/goi-cuon.jpg',
  },
  {
    id: 'mnu-017', code: 'MNU-017', categoryId: 'cat-khai-vi',
    name: 'Khoai môn lệ phố',
    description: 'Khoai môn dẻo bùi bọc nhân thịt băm trứng muối chiên vàng giòn.',
    basePrice: '79000', preparationMinutes: 12,
    imageUrl: 'https://images.unsplash.com/photo-1563245372-f21724e3856d?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'mnu-018', code: 'MNU-018', categoryId: 'cat-khai-vi',
    name: 'Đậu hũ chiên sả',
    description: 'Đậu hũ non chiên giòn bên ngoài, mềm bên trong, phủ sả ớt phi thơm.',
    basePrice: '65000', preparationMinutes: 10, spiceLevel: 1,
    imageUrl: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'mnu-019', code: 'MNU-019', categoryId: 'cat-khai-vi',
    name: 'Bánh khọt tôm',
    description: 'Bánh khọt giòn rụm nhân tôm tươi, nước cốt dừa ăn kèm rau sống và nước mắm chua ngọt.',
    basePrice: '95000', preparationMinutes: 15,
    imageUrl: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=600&q=80',
  },

  // 2. Món súp (cat-mon-sup) — 5 món
  {
    id: 'mnu-020', code: 'MNU-020', categoryId: 'cat-mon-sup',
    name: 'Súp cua trứng cút',
    description: 'Thịt cua biển xé tươi nấu cùng trứng cút, nấm tuyết và nước dùng xương gà.',
    basePrice: '75000', preparationMinutes: 10, isFeatured: true,
    imageUrl: 'https://images.unsplash.com/photo-1547592166-23ac45744acd?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'mnu-021', code: 'MNU-021', categoryId: 'cat-mon-sup',
    name: 'Súp hải sản',
    description: 'Súp sánh mịn từ tôm, mực, thanh cua và nấm đông cô thanh ngọt.',
    basePrice: '85000', preparationMinutes: 12,
    imageUrl: 'https://images.unsplash.com/photo-1547928576-a4a33237cbc3?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'mnu-022', code: 'MNU-022', categoryId: 'cat-mon-sup',
    name: 'Súp gà nấm',
    description: 'Ức gà ta xé sợi kết hợp nấm hương, bắp ngọt, ấm bụng và bổ dưỡng.',
    basePrice: '65000', preparationMinutes: 10,
    imageUrl: 'https://images.unsplash.com/photo-1603105037880-880cd4edfb0d?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'mnu-023', code: 'MNU-023', categoryId: 'cat-mon-sup',
    name: 'Súp bí đỏ kem tươi',
    description: 'Bí đỏ Nhật nghiền mịn nấu cùng kem tươi béo nhẹ, dùng kèm bánh mì bơ tỏi.',
    basePrice: '69000', preparationMinutes: 10, isVegetarian: true,
    imageUrl: 'https://images.unsplash.com/photo-1476718406336-bb5a9690ee2a?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'mnu-024', code: 'MNU-024', categoryId: 'cat-mon-sup',
    name: 'Súp măng tây cua',
    description: 'Măng tây xanh giòn ngọt hòa quyện cùng thịt cua tươi và nước dùng thanh tao.',
    basePrice: '89000', preparationMinutes: 12,
    imageUrl: 'https://images.unsplash.com/photo-1588566565463-180a5b2090d2?auto=format&fit=crop&w=600&q=80',
  },

  // 3. Món hấp (cat-mon-hap) — 6 món
  {
    id: 'mnu-025', code: 'MNU-025', categoryId: 'cat-mon-hap',
    name: 'Cá hấp Hong Kong',
    description: 'Cá diêu hồng tươi hấp xì dầu Hong Kong, gừng sợi và hành lá thơm dịu.',
    basePrice: '245000', preparationMinutes: 20, isFeatured: true,
    imageUrl: 'https://images.unsplash.com/photo-1534604973900-c43ab4c2e0ab?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'mnu-026', code: 'MNU-026', categoryId: 'cat-mon-hap',
    name: 'Tôm hấp bia',
    description: 'Tôm sú tươi hấp bia cùng sả đập dập giữ trọn vị ngọt tự nhiên, chấm muối tiêu xanh.',
    basePrice: '215000', preparationMinutes: 15,
    imageUrl: 'https://images.unsplash.com/photo-1565680018434-b513d5e5fd47?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'mnu-027', code: 'MNU-027', categoryId: 'cat-mon-hap',
    name: 'Mực hấp gừng',
    description: 'Mực ống tươi giòn hấp gừng thái chỉ và hành lá, chấm nước mắm gừng cay nồng.',
    basePrice: '195000', preparationMinutes: 15,
    imageUrl: 'https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'mnu-028', code: 'MNU-028', categoryId: 'cat-mon-hap',
    name: 'Nghêu hấp sả',
    description: 'Nghêu trắng hấp sả ớt thơm cay, nước dùng ngọt thanh dễ ăn.',
    basePrice: '115000', preparationMinutes: 12, spiceLevel: 1,
    imageUrl: 'https://images.unsplash.com/photo-1615141982883-c7ad0e69fd62?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'mnu-029', code: 'MNU-029', categoryId: 'cat-mon-hap',
    name: 'Gà hấp lá chanh',
    description: 'Gà ta thả vườn hấp nguyên vị cùng lá chanh non, chấm muối tiêu chanh ớt.',
    basePrice: '235000', preparationMinutes: 25,
    imageUrl: 'https://images.unsplash.com/photo-1598515214211-89d3c73ae83b?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'mnu-030', code: 'MNU-030', categoryId: 'cat-mon-hap',
    name: 'Đậu hũ hấp nấm đông cô',
    description: 'Đậu hũ non mềm mịn hấp cùng nấm đông cô và nước tương thanh đạm.',
    basePrice: '95000', preparationMinutes: 12, isVegetarian: true,
    imageUrl: 'https://images.unsplash.com/photo-1512058564366-18510be2db19?auto=format&fit=crop&w=600&q=80',
  },

  // 4. Món chiên (cat-mon-chien) — 5 món (trừ Chả giò Hương Việt đã có MNU-007)
  {
    id: 'mnu-031', code: 'MNU-031', categoryId: 'cat-mon-chien',
    name: 'Cánh gà chiên nước mắm',
    description: 'Cánh gà chiên vàng giòn áo sốt nước mắm tỏi ớt mặn ngọt đậm đà.',
    basePrice: '125000', preparationMinutes: 15, isFeatured: true,
    imageUrl: 'https://images.unsplash.com/photo-1527477396000-e27163b481c2?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'mnu-032', code: 'MNU-032', categoryId: 'cat-mon-chien',
    name: 'Sườn non chiên giòn',
    description: 'Sườn non tẩm gia vị chiên giòn rụm kèm tỏi phi và rau sống.',
    basePrice: '175000', preparationMinutes: 18,
    imageUrl: 'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'mnu-033', code: 'MNU-033', categoryId: 'cat-mon-chien',
    name: 'Mực chiên giòn',
    description: 'Mực khoanh áo bột chiên giòn vàng ươm, dùng kèm tương ớt xí muội.',
    basePrice: '165000', preparationMinutes: 14,
    imageUrl: 'https://images.unsplash.com/photo-1604909052743-94e838986d24?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'mnu-034', code: 'MNU-034', categoryId: 'cat-mon-chien',
    name: 'Tôm chiên hoàng kim',
    description: 'Tôm sú chiên giòn phủ sốt trứng muối bùi béo thơm ngậy.',
    basePrice: '195000', preparationMinutes: 16,
    imageUrl: 'https://images.unsplash.com/photo-1559847844-5315695dadae?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'mnu-035', code: 'MNU-035', categoryId: 'cat-mon-chien',
    name: 'Cá phi lê chiên xù',
    description: 'Phi lê cá tươi chiên xù giòn tan bên ngoài, mềm ngọt bên trong kèm sốt tartar.',
    basePrice: '145000', preparationMinutes: 15,
    imageUrl: 'https://images.unsplash.com/photo-1580476262798-bddd9f4b7369?auto=format&fit=crop&w=600&q=80',
  },

  // 5. Món xào & Kho (cat-mon-xao-kho) — 7 món (trừ Cá kho tộ đã có MNU-003)
  {
    id: 'mnu-036', code: 'MNU-036', categoryId: 'cat-mon-xao-kho',
    name: 'Bò lúc lắc khoai tây',
    description: 'Thăn bò mềm áp chảo lửa lớn cùng ớt chuông, hành tây và khoai tây chiên.',
    basePrice: '215000', preparationMinutes: 15, isFeatured: true,
    imageUrl: '/images/dishes/bo-wagyu.jpg',
  },
  {
    id: 'mnu-037', code: 'MNU-037', categoryId: 'cat-mon-xao-kho',
    name: 'Bò xào bông cải',
    description: 'Thịt bò mềm xào bông cải xanh giòn ngọt và dầu hào thơm dịu.',
    basePrice: '165000', preparationMinutes: 12,
    imageUrl: 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'mnu-038', code: 'MNU-038', categoryId: 'cat-mon-xao-kho',
    name: 'Mực xào sa tế',
    description: 'Mực tươi xào sa tế tôm cay thơm cùng cần tây và hành tây.',
    basePrice: '185000', preparationMinutes: 14, spiceLevel: 2,
    imageUrl: 'https://images.unsplash.com/photo-1555126634-323283e090fa?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'mnu-039', code: 'MNU-039', categoryId: 'cat-mon-xao-kho',
    name: 'Rau muống xào tỏi',
    description: 'Rau muống đồng xanh giòn xào lửa lớn với tỏi phi thơm lừng.',
    basePrice: '65000', preparationMinutes: 8, isVegetarian: true,
    imageUrl: 'https://images.unsplash.com/photo-1540189549336-e6e99c3679fe?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'mnu-040', code: 'MNU-040', categoryId: 'cat-mon-xao-kho',
    name: 'Cải thìa xào nấm',
    description: 'Cải thìa xanh mướt xào nấm đông cô sốt dầu hào thanh ngọt.',
    basePrice: '79000', preparationMinutes: 10, isVegetarian: true,
    imageUrl: '/images/dishes/rau-kho-quet.jpg',
  },
  {
    id: 'mnu-041', code: 'MNU-041', categoryId: 'cat-mon-xao-kho',
    name: 'Ba chỉ kho tiêu',
    description: 'Thịt ba chỉ kho sệt nước màu đường thốt nốt, đậm vị tiêu xanh cay nhẹ.',
    basePrice: '145000', preparationMinutes: 18,
    imageUrl: '/images/dishes/ca-kho-to.jpg',
  },
  {
    id: 'mnu-042', code: 'MNU-042', categoryId: 'cat-mon-xao-kho',
    name: 'Sườn non kho thơm',
    description: 'Sườn non hầm mềm kho cùng thơm chín chua ngọt hài hòa, đưa cơm.',
    basePrice: '155000', preparationMinutes: 20,
    imageUrl: 'https://images.unsplash.com/photo-1589302168068-964664d93dc0?auto=format&fit=crop&w=600&q=80',
  },

  // 6. Món nướng (cat-mon-nuong) — 6 món (trừ Sườn nướng mật ong đã có MNU-006)
  {
    id: 'mnu-043', code: 'MNU-043', categoryId: 'cat-mon-nuong',
    name: 'Ba chỉ nướng riềng mẻ',
    description: 'Thịt ba chỉ ướp riềng mẻ mắm tôm nướng than hoa xém cạnh thơm nức.',
    basePrice: '165000', preparationMinutes: 18,
    imageUrl: 'https://images.unsplash.com/photo-1529193591184-b1d58069ecdd?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'mnu-044', code: 'MNU-044', categoryId: 'cat-mon-nuong',
    name: 'Bò nướng lá lốt',
    description: 'Thịt bò băm ướp sả tiêu cuốn lá lốt nướng than, ăn kèm bún và mắm nêm.',
    basePrice: '155000', preparationMinutes: 15, isFeatured: true,
    imageUrl: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'mnu-045', code: 'MNU-045', categoryId: 'cat-mon-nuong',
    name: 'Gà nướng muối ớt',
    description: 'Nửa con gà ta da giòn nướng muối ớt cay mặn hấp dẫn, ăn kèm đồ chua.',
    basePrice: '215000', preparationMinutes: 25, spiceLevel: 2,
    imageUrl: 'https://images.unsplash.com/photo-1532550907401-a500c9a57435?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'mnu-046', code: 'MNU-046', categoryId: 'cat-mon-nuong',
    name: 'Tôm nướng phô mai',
    description: 'Tôm càng xanh chẻ đôi phủ phô mai mozzarella nướng béo ngậy.',
    basePrice: '265000', preparationMinutes: 18,
    imageUrl: 'https://images.unsplash.com/photo-1559737558-2f5a35f4523b?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'mnu-047', code: 'MNU-047', categoryId: 'cat-mon-nuong',
    name: 'Mực nướng sa tế',
    description: 'Mực lá dày thịt ướp sa tế ớt sả nướng than hoa giòn ngọt.',
    basePrice: '210000', preparationMinutes: 16, spiceLevel: 2,
    imageUrl: 'https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'mnu-048', code: 'MNU-048', categoryId: 'cat-mon-nuong',
    name: 'Cá nướng giấy bạc',
    description: 'Cá lóc nướng giấy bạc giữ trọn nước ngọt kèm mỡ hành và đậu phộng rang.',
    basePrice: '235000', preparationMinutes: 25,
    imageUrl: 'https://images.unsplash.com/photo-1519708227418-c8fd9a32b7a2?auto=format&fit=crop&w=600&q=80',
  },

  // 7. Cơm & Mì (cat-com-mi) — 8 món (trừ Cơm chiên hải sản đã có MNU-008)
  {
    id: 'mnu-049', code: 'MNU-049', categoryId: 'cat-com-mi',
    name: 'Cơm chiên cá mặn',
    description: 'Cơm gạo ST25 chiên tơi cùng cá mặn thơm dịu, gà xé và cải làn giòn.',
    basePrice: '135000', preparationMinutes: 12,
    imageUrl: '/images/dishes/com-chien.jpg',
  },
  {
    id: 'mnu-050', code: 'MNU-050', categoryId: 'cat-com-mi',
    name: 'Cơm chiên bò lúc lắc',
    description: 'Cơm chiên tỏi thơm lừng ăn kèm thịt bò lúc lắc mềm ngọt đậm vị.',
    basePrice: '165000', preparationMinutes: 15, isFeatured: true,
    imageUrl: 'https://images.unsplash.com/photo-1603133872878-684f208fb84b?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'mnu-051', code: 'MNU-051', categoryId: 'cat-com-mi',
    name: 'Cơm gà xối mỡ',
    description: 'Đùi gà góc tư xối mỡ da giòn rụm kèm cơm chiên gấc và canh cải.',
    basePrice: '115000', preparationMinutes: 15,
    imageUrl: 'https://images.unsplash.com/photo-1604908176997-125f25cc6f3d?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'mnu-052', code: 'MNU-052', categoryId: 'cat-com-mi',
    name: 'Cơm sườn nướng',
    description: 'Cơm tấm hạt tơi ăn kèm sườn cốt lết nướng mật ong, bì chả và đồ chua.',
    basePrice: '99000', preparationMinutes: 12,
    imageUrl: 'https://images.unsplash.com/photo-1512058564366-18510be2db19?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'mnu-053', code: 'MNU-053', categoryId: 'cat-com-mi',
    name: 'Mì xào hải sản',
    description: 'Mì trứng dai xào cùng tôm sú, mực tươi và rau cải giòn ngọt.',
    basePrice: '145000', preparationMinutes: 14,
    imageUrl: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'mnu-054', code: 'MNU-054', categoryId: 'cat-com-mi',
    name: 'Mì xào bò',
    description: 'Mì xào mềm với thịt bò ướp tiêu đen và cải ngọt xanh mướt.',
    basePrice: '135000', preparationMinutes: 12,
    imageUrl: 'https://images.unsplash.com/photo-1585032226651-759b368d7246?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'mnu-055', code: 'MNU-055', categoryId: 'cat-com-mi',
    name: 'Miến xào cua',
    description: 'Miến dong xào tơi không dính cùng thịt cua biển tươi, nấm hương và giá hẹ.',
    basePrice: '185000', preparationMinutes: 15,
    imageUrl: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'mnu-056', code: 'MNU-056', categoryId: 'cat-com-mi',
    name: 'Bún bò Nam Bộ',
    description: 'Bún tươi trộn bò xào sả thơm, hành phi, đậu phộng và nước mắm chua ngọt.',
    basePrice: '105000', preparationMinutes: 10,
    imageUrl: 'https://images.unsplash.com/photo-1582878826629-29b7ad1cdc43?auto=format&fit=crop&w=600&q=80',
  },

  // 8. Lẩu (cat-lau-nuong) — 5 món mới (đã có MNU-004 Lẩu hải sản; Lẩu nấm chay để ở Món chay)
  {
    id: 'mnu-057', code: 'MNU-057', categoryId: 'cat-lau-nuong',
    name: 'Lẩu thái hải sản',
    description: 'Nước dùng Tomyum chua cay chuẩn vị cùng tôm, mực, nghêu và rau nấm tươi.',
    basePrice: '365000', preparationMinutes: 20, spiceLevel: 2, isFeatured: true,
    imageUrl: 'https://images.unsplash.com/photo-1555126634-323283e090fa?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'mnu-058', code: 'MNU-058', categoryId: 'cat-lau-nuong',
    name: 'Lẩu riêu cua bắp bò',
    description: 'Nồi riêu cua đồng béo thơm ăn kèm bắp bò hoa thái mỏng, đậu hũ và rau sống.',
    basePrice: '355000', preparationMinutes: 20,
    imageUrl: '/images/dishes/lau-cua-dong.jpg',
  },
  {
    id: 'mnu-059', code: 'MNU-059', categoryId: 'cat-lau-nuong',
    name: 'Lẩu gà lá é',
    description: 'Gà ta nấu măng tươi và lá é thơm cay nhẹ đặc trưng miền Trung.',
    basePrice: '295000', preparationMinutes: 20, spiceLevel: 1,
    imageUrl: 'https://images.unsplash.com/photo-1547928576-a4a33237cbc3?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'mnu-060', code: 'MNU-060', categoryId: 'cat-lau-nuong',
    name: 'Lẩu cá kèo lá giang',
    description: 'Cá kèo tươi sống nấu lá giang chua thanh, dùng kèm rau đắng và bún tươi.',
    basePrice: '315000', preparationMinutes: 20,
    imageUrl: 'https://images.unsplash.com/photo-1541832676-9b763b0239ab?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'mnu-061', code: 'MNU-061', categoryId: 'cat-lau-nuong',
    name: 'Lẩu cá thác lác khổ qua',
    description: 'Chả cá thác lác dai ngọt nấu khổ qua xanh thanh mát, bổ dưỡng.',
    basePrice: '325000', preparationMinutes: 20,
    imageUrl: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?auto=format&fit=crop&w=600&q=80',
  },

  // 9. Món chay (cat-mon-chay) — 8 món (bao gồm Lẩu nấm chay duy nhất)
  {
    id: 'mnu-062', code: 'MNU-062', categoryId: 'cat-mon-chay',
    name: 'Đậu hũ sốt nấm',
    description: 'Đậu hũ non áp chảo phủ sốt nấm đông cô và nấm kim châm thanh ngọt.',
    basePrice: '89000', preparationMinutes: 12, isVegetarian: true,
    imageUrl: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'mnu-063', code: 'MNU-063', categoryId: 'cat-mon-chay',
    name: 'Nấm đùi gà nướng',
    description: 'Nấm đùi gà thái lát ướp sốt tiêu đen chay nướng thơm lừng.',
    basePrice: '95000', preparationMinutes: 14, isVegetarian: true,
    imageUrl: 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'mnu-064', code: 'MNU-064', categoryId: 'cat-mon-chay',
    name: 'Rau củ kho quẹt chay',
    description: 'Bầu, đậu bắp, cà rốt luộc chấm tộ kho quẹt nấm hương đậm đà.',
    basePrice: '85000', preparationMinutes: 12, isVegetarian: true,
    imageUrl: '/images/dishes/rau-kho-quet.jpg',
  },
  {
    id: 'mnu-065', code: 'MNU-065', categoryId: 'cat-mon-chay',
    name: 'Cơm chiên rau củ',
    description: 'Cơm chiên tơi cùng hạt sen, đậu Hà Lan, cà rốt và nấm đông cô.',
    basePrice: '95000', preparationMinutes: 12, isVegetarian: true,
    imageUrl: 'https://images.unsplash.com/photo-1512058564366-18510be2db19?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'mnu-066', code: 'MNU-066', categoryId: 'cat-mon-chay',
    name: 'Mì xào rau nấm',
    description: 'Mì chay xào cải thìa, nấm bào ngư và cà rốt thanh đạm.',
    basePrice: '95000', preparationMinutes: 12, isVegetarian: true,
    imageUrl: 'https://images.unsplash.com/photo-1585032226651-759b368d7246?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'mnu-067', code: 'MNU-067', categoryId: 'cat-mon-chay',
    name: 'Gỏi ngó sen chay',
    description: 'Ngó sen giòn trộn đậu hũ chiên, nấm tuyết và nước mắm chay chua ngọt.',
    basePrice: '89000', preparationMinutes: 10, isVegetarian: true,
    imageUrl: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'mnu-068', code: 'MNU-068', categoryId: 'cat-mon-chay',
    name: 'Canh rong biển đậu hũ',
    description: 'Rong biển Hàn Quốc nấu đậu hũ non và nấm kim châm thanh mát.',
    basePrice: '69000', preparationMinutes: 10, isVegetarian: true,
    imageUrl: 'https://images.unsplash.com/photo-1547592166-23ac45744acd?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'mnu-069', code: 'MNU-069', categoryId: 'cat-mon-chay',
    name: 'Lẩu nấm chay',
    description: 'Nước dùng hầm rau củ thanh ngọt cùng 6 loại nấm tươi, đậu hũ và mì chay.',
    basePrice: '255000', preparationMinutes: 18, isVegetarian: true, isFeatured: true,
    imageUrl: 'https://images.unsplash.com/photo-1540189549336-e6e99c3679fe?auto=format&fit=crop&w=600&q=80',
  },

  // 10. Hải sản (cat-hai-san) — 7 món
  {
    id: 'mnu-070', code: 'MNU-070', categoryId: 'cat-hai-san',
    name: 'Tôm rang muối',
    description: 'Tôm sú chiên giòn xóc muối Hồng Kông thơm lừng sả ớt.',
    basePrice: '235000', preparationMinutes: 16, spiceLevel: 1,
    imageUrl: 'https://images.unsplash.com/photo-1565680018434-b513d5e5fd47?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'mnu-071', code: 'MNU-071', categoryId: 'cat-hai-san',
    name: 'Tôm sốt bơ tỏi',
    description: 'Tôm sú áp chảo phủ sốt bơ tỏi béo thơm, dùng kèm bánh mì giòn.',
    basePrice: '245000', preparationMinutes: 15, isFeatured: true,
    imageUrl: 'https://images.unsplash.com/photo-1559847844-5315695dadae?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'mnu-072', code: 'MNU-072', categoryId: 'cat-hai-san',
    name: 'Cua rang me',
    description: 'Cua biển Cà Mau chắc thịt sốt me chua ngọt đậm đà kèm bánh mì.',
    basePrice: '420000', preparationMinutes: 25, isFeatured: true,
    imageUrl: 'https://images.unsplash.com/photo-1559737558-2f5a35f4523b?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'mnu-073', code: 'MNU-073', categoryId: 'cat-hai-san',
    name: 'Ghẹ hấp bia',
    description: 'Ghẹ xanh tươi sống hấp bia sả giữ trọn vị ngọt thịt biển.',
    basePrice: '385000', preparationMinutes: 20,
    imageUrl: 'https://images.unsplash.com/photo-1615141982883-c7ad0e69fd62?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'mnu-074', code: 'MNU-074', categoryId: 'cat-hai-san',
    name: 'Nghêu xào bơ tỏi',
    description: 'Nghêu tươi xào bơ tỏi thơm ngậy kèm rau răm và bánh mì.',
    basePrice: '135000', preparationMinutes: 12,
    imageUrl: 'https://images.unsplash.com/photo-1534604973900-c43ab4c2e0ab?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'mnu-075', code: 'MNU-075', categoryId: 'cat-hai-san',
    name: 'Sò điệp nướng mỡ hành',
    description: 'Sò điệp tươi nướng than hoa phủ mỡ hành béo thơm và đậu phộng rang.',
    basePrice: '185000', preparationMinutes: 15,
    imageUrl: 'https://images.unsplash.com/photo-1519708227418-c8fd9a32b7a2?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'mnu-076', code: 'MNU-076', categoryId: 'cat-hai-san',
    name: 'Bạch tuộc nướng sa tế',
    description: 'Bạch tuộc giòn sần sật ướp sa tế ớt nướng than hoa, chấm muối ớt xanh.',
    basePrice: '195000', preparationMinutes: 16, spiceLevel: 2,
    imageUrl: 'https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?auto=format&fit=crop&w=600&q=80',
  },

  // 11. Tráng miệng (cat-trang-mieng) — 7 món mới (đã có MNU-009 Chè khúc bạch)
  {
    id: 'mnu-077', code: 'MNU-077', categoryId: 'cat-trang-mieng',
    name: 'Chè sen long nhãn',
    description: 'Hạt sen Huế hầm mềm bọc long nhãn giòn ngọt thanh mát.',
    basePrice: '49000', preparationMinutes: 5, isVegetarian: true,
    imageUrl: '/images/dishes/che-sen.jpg',
  },
  {
    id: 'mnu-078', code: 'MNU-078', categoryId: 'cat-trang-mieng',
    name: 'Rau câu dừa',
    description: 'Rau câu dừa xiêm hai lớp giòn mát, vị ngọt thanh tự nhiên.',
    basePrice: '39000', preparationMinutes: 3, isVegetarian: true,
    imageUrl: 'https://images.unsplash.com/photo-1563805042-7684c019e1cb?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'mnu-079', code: 'MNU-079', categoryId: 'cat-trang-mieng',
    name: 'Flan caramel',
    description: 'Bánh flan trứng sữa mềm mịn phủ sốt caramel đắng nhẹ thơm béo.',
    basePrice: '42000', preparationMinutes: 3, isVegetarian: true,
    imageUrl: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'mnu-080', code: 'MNU-080', categoryId: 'cat-trang-mieng',
    name: 'Sữa chua trái cây',
    description: 'Sữa chua nhà làm kết hợp xoài, dâu tây, kiwi và mật ong nguyên chất.',
    basePrice: '52000', preparationMinutes: 5, isVegetarian: true,
    imageUrl: 'https://images.unsplash.com/photo-1488477181946-6428a0291777?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'mnu-081', code: 'MNU-081', categoryId: 'cat-trang-mieng',
    name: 'Trái cây theo mùa',
    description: 'Đĩa trái cây tươi tuyển chọn theo mùa cắt sẵn mát lạnh.',
    basePrice: '65000', preparationMinutes: 5, isVegetarian: true,
    imageUrl: 'https://images.unsplash.com/photo-1519996529931-28324d5a630e?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'mnu-082', code: 'MNU-082', categoryId: 'cat-trang-mieng',
    name: 'Bánh chuối hấp',
    description: 'Bánh chuối hấp nước cốt dừa béo thơm rắc mè rang vàng.',
    basePrice: '45000', preparationMinutes: 5, isVegetarian: true,
    imageUrl: 'https://images.unsplash.com/photo-1565958011703-44f9829ba187?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'mnu-083', code: 'MNU-083', categoryId: 'cat-trang-mieng',
    name: 'Kem dừa',
    description: 'Kem dừa tươi béo mịn ăn kèm cơm dừa non, đậu phộng và bánh quế.',
    basePrice: '59000', preparationMinutes: 5, isVegetarian: true,
    imageUrl: 'https://images.unsplash.com/photo-1497034825429-c343d7c6a68f?auto=format&fit=crop&w=600&q=80',
  },

  // 12. Đồ uống (cat-do-uong) — 10 món mới (đã có MNU-010 Trà đào cam sả, MNU-011 Nước suối)
  {
    id: 'mnu-084', code: 'MNU-084', categoryId: 'cat-do-uong',
    name: 'Trà tắc mật ong',
    description: 'Trà xanh pha tắc tươi và mật ong rừng thanh mát giải nhiệt.',
    basePrice: '45000', preparationMinutes: 4, isVegetarian: true,
    imageUrl: '/images/dishes/tra-sen-vang.jpg',
  },
  {
    id: 'mnu-085', code: 'MNU-085', categoryId: 'cat-do-uong',
    name: 'Trà vải',
    description: 'Trà ô long ủ lạnh thanh dịu kết hợp trái vải ngọt giòn.',
    basePrice: '55000', preparationMinutes: 4, isVegetarian: true,
    imageUrl: 'https://images.unsplash.com/photo-1556679343-c7306c1976bc?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'mnu-086', code: 'MNU-086', categoryId: 'cat-do-uong',
    name: 'Nước ép cam',
    description: 'Cam tươi vắt nguyên chất 100%, không đường hóa học.',
    basePrice: '55000', preparationMinutes: 5, isVegetarian: true,
    imageUrl: 'https://images.unsplash.com/photo-1613478223719-2ab802602423?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'mnu-087', code: 'MNU-087', categoryId: 'cat-do-uong',
    name: 'Nước ép dưa hấu',
    description: 'Dưa hấu đỏ ép tươi mát lạnh, giải khát tự nhiên.',
    basePrice: '49000', preparationMinutes: 5, isVegetarian: true,
    imageUrl: 'https://images.unsplash.com/photo-1587049352846-4a222e784d38?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'mnu-088', code: 'MNU-088', categoryId: 'cat-do-uong',
    name: 'Nước ép ổi',
    description: 'Ổi hồng tươi ép nguyên chất giàu vitamin C, thơm dịu.',
    basePrice: '49000', preparationMinutes: 5, isVegetarian: true,
    imageUrl: 'https://images.unsplash.com/photo-1546173159-315724a31696?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'mnu-089', code: 'MNU-089', categoryId: 'cat-do-uong',
    name: 'Sinh tố bơ',
    description: 'Bơ sáp Đắk Lắk xay mịn cùng sữa tươi béo ngậy.',
    basePrice: '65000', preparationMinutes: 6, isVegetarian: true,
    imageUrl: 'https://images.unsplash.com/photo-1623065422902-30a2d299bbe4?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'mnu-090', code: 'MNU-090', categoryId: 'cat-do-uong',
    name: 'Sinh tố xoài',
    description: 'Xoài cát chín vàng xay sánh mịn, ngọt thơm tự nhiên.',
    basePrice: '59000', preparationMinutes: 6, isVegetarian: true,
    imageUrl: 'https://images.unsplash.com/photo-1553530666-ba11a7da3888?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'mnu-091', code: 'MNU-091', categoryId: 'cat-do-uong',
    name: 'Coca-Cola',
    description: 'Lon 320ml ướp lạnh, phục vụ kèm đá viên và lát chanh.',
    basePrice: '29000', preparationMinutes: 2, isVegetarian: true,
    imageUrl: 'https://images.unsplash.com/photo-1622483767028-3f66f32aef97?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'mnu-092', code: 'MNU-092', categoryId: 'cat-do-uong',
    name: 'Sprite',
    description: 'Lon 320ml vị chanh mát lạnh sảng khoái.',
    basePrice: '29000', preparationMinutes: 2, isVegetarian: true,
    imageUrl: 'https://images.unsplash.com/photo-1625772299848-391b6a87d7b3?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'mnu-093', code: 'MNU-093', categoryId: 'cat-do-uong',
    name: 'Soda chanh',
    description: 'Soda tươi pha nước cốt chanh và đường phèn mát lạnh.',
    basePrice: '39000', preparationMinutes: 4, isVegetarian: true,
    imageUrl: 'https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?auto=format&fit=crop&w=600&q=80',
  },
];

async function main() {
  const dbCheck: Array<{ current_database: string }> =
    await prisma.$queryRaw`SELECT current_database()`;
  const activeDb = dbCheck[0]?.current_database;
  if (activeDb !== 'restaurant_local_db') {
    throw new Error(`SAFETY ABORT: Expected restaurant_local_db, got ${activeDb}`);
  }
  console.log(`✅ DB Safety Verified: ${activeDb}`);

  const beforeCats = await prisma.menuCategory.count();
  const beforeItems = await prisma.menuItem.count();

  // Keep existing displayOrder cleanly ordered across 13 categories
  await prisma.menuCategory.updateMany({ where: { id: 'cat-khai-vi' }, data: { displayOrder: 1 } });
  await prisma.menuCategory.updateMany({ where: { id: 'cat-mon-chinh' }, data: { displayOrder: 6 } });
  await prisma.menuCategory.updateMany({ where: { id: 'cat-lau-nuong' }, data: { displayOrder: 9 } });
  await prisma.menuCategory.updateMany({ where: { id: 'cat-trang-mieng' }, data: { displayOrder: 12 } });
  await prisma.menuCategory.updateMany({ where: { id: 'cat-do-uong' }, data: { displayOrder: 13 } });

  for (const cat of NEW_CATEGORIES) {
    await prisma.menuCategory.upsert({
      where: { slug: cat.slug },
      update: { name: cat.name, displayOrder: cat.displayOrder, isActive: true },
      create: {
        id: cat.id,
        name: cat.name,
        slug: cat.slug,
        displayOrder: cat.displayOrder,
        isActive: true,
      },
    });
  }

  let added = 0;
  let updated = 0;
  for (const item of NEW_ITEMS) {
    const exists = await prisma.menuItem.findUnique({ where: { code: item.code }, select: { id: true } });
    await prisma.menuItem.upsert({
      where: { code: item.code },
      update: {
        categoryId: item.categoryId,
        name: item.name,
        description: item.description,
        imageUrl: item.imageUrl,
        basePrice: new Prisma.Decimal(item.basePrice),
        preparationMinutes: item.preparationMinutes,
        spiceLevel: item.spiceLevel ?? 0,
        isVegetarian: item.isVegetarian ?? false,
        isFeatured: item.isFeatured ?? false,
      },
      create: {
        id: item.id,
        categoryId: item.categoryId,
        code: item.code,
        name: item.name,
        description: item.description,
        imageUrl: item.imageUrl,
        basePrice: new Prisma.Decimal(item.basePrice),
        preparationMinutes: item.preparationMinutes,
        spiceLevel: item.spiceLevel ?? 0,
        isVegetarian: item.isVegetarian ?? false,
        isFeatured: item.isFeatured ?? false,
        status: 'AVAILABLE',
      },
    });
    if (exists) updated++;
    else added++;
  }

  const afterCats = await prisma.menuCategory.count();
  const afterItems = await prisma.menuItem.count();
  console.log(`✅ Categories: ${beforeCats} -> ${afterCats}`);
  console.log(`✅ MenuItems:  ${beforeItems} -> ${afterItems} (added=${added}, updated=${updated})`);
}

main()
  .catch((err) => {
    console.error('❌ Seed Error:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
