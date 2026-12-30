import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Search,
  CalendarCheck,
  Sparkles,
  ChevronRight,
  Filter,
  UtensilsCrossed,
  AlertCircle,
  RefreshCw,
  Leaf,
  Flame,
  AlertTriangle,
} from 'lucide-react';
import { api } from '../services/api';

// Fallback image when remote image fails to load
const FALLBACK_DISH_IMG = 'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=500&q=80';

// 10 Danh mục món ăn Hương Việt
export const MENU_CATEGORIES = [
  { id: 'all', name: 'Tất cả thực đơn' },
  { id: 'mon-lau', name: 'Món lẩu' },
  { id: 'mon-lau-lon', name: 'Món lẩu lớn' },
  { id: 'rau-goi', name: 'Rau - Gỏi bốn mùa' },
  { id: 'dac-san', name: 'Món đặc sản' },
  { id: 'lai-rai', name: 'Món lai rai' },
  { id: 'thuy-hai-san', name: 'Món thủy hải sản' },
  { id: 'com-mi-hen', name: 'Món cơm - mì - hến' },
  { id: 'mon-chay', name: 'Món chay' },
  { id: 'thuc-uong', name: 'Thức uống và Tráng miệng' },
  { id: 'dat-truoc', name: 'Món đặt trước' },
];

// Đúng 5 món cho mỗi danh mục (10 danh mục x 5 món = 50 món chuẩn vị)
export const CULINARY_50_DISHES = [
  // 1. Món lẩu (mon-lau) - 5 món
  {
    id: 'lau-rieu-cua',
    code: 'LAU-02',
    name: 'Lẩu riêu cua hải sản',
    description: 'Nước dùng riêu cua béo ngọt thanh mát kèm tôm sú tươi, mực lá, nghêu và rau ghém.',
    price: 355000,
    unit: 'nồi',
    category: 'mon-lau',
    imageUrl: 'https://images.unsplash.com/photo-1547928576-a4a33237cbc3?auto=format&fit=crop&w=500&q=80',
    status: 'AVAILABLE',
  },
  {
    id: 'lau-ga-la-e',
    code: 'LAU-03',
    name: 'Lẩu gà lá é Tao Ngộ',
    description: 'Thịt gà ta thả vườn dai ngọt nấu cùng nấm bào ngư, măng le và lá é thơm cay nồng nàn.',
    price: 285000,
    unit: 'nồi',
    category: 'mon-lau',
    imageUrl: 'https://images.unsplash.com/photo-1582878826629-29b7ad1cdc43?auto=format&fit=crop&w=500&q=80',
    status: 'AVAILABLE',
  },
  {
    id: 'lau-nam-chim-cau',
    code: 'LAU-04',
    name: 'Lẩu nấm chim câu dưỡng sinh',
    description: 'Nước hầm sâm quy táo đỏ thơm thanh tao kết hợp bồ câu non và 8 loại nấm quý.',
    price: 365000,
    unit: 'nồi',
    category: 'mon-lau',
    imageUrl: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?auto=format&fit=crop&w=500&q=80',
    status: 'AVAILABLE',
  },
  {
    id: 'lau-mam-mientay',
    code: 'LAU-05',
    name: 'Lẩu mắm miền Tây sắc màu',
    description: 'Đậm đà mắm cá linh cá sặc trứ danh ăn kèm cá hú, thịt ba chỉ, cà tím và 12 loại rau đồng.',
    price: 345000,
    unit: 'nồi',
    category: 'mon-lau',
    imageUrl: 'https://images.unsplash.com/photo-1541832676-9b763b0239ab?auto=format&fit=crop&w=500&q=80',
    status: 'AVAILABLE',
  },
  {
    id: 'lau-thai-tom-cang',
    code: 'LAU-06',
    name: 'Lẩu Thái chua cay tôm càng xanh',
    description: 'Nước dùng tomyum cốt dừa béo cay thơm ngậy lá chanh kaffir cùng tôm càng tươi rói.',
    price: 380000,
    unit: 'nồi',
    category: 'mon-lau',
    imageUrl: 'https://images.unsplash.com/photo-1555126634-323283e090fa?auto=format&fit=crop&w=500&q=80',
    status: 'AVAILABLE',
  },

  // 2. Món lẩu lớn (mon-lau-lon) - 5 món
  {
    id: 'lau-cua-dong-lon',
    code: 'LAU-01',
    name: 'Lẩu Cua Đồng Bắp Bò Hoa (Nồi Lớn)',
    description: 'Nồi lẩu lớn cho bàn 6-8 người ngập riêu cua giã tay, bắp bò Úc và mớ rau quê.',
    price: 495000,
    unit: 'nồi lớn',
    category: 'mon-lau-lon',
    imageUrl: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?auto=format&fit=crop&w=500&q=80',
    status: 'AVAILABLE',
  },
  {
    id: 'laul-hai-san-thuyen-chai',
    code: 'LAUL-02',
    name: 'Lẩu Hải Sản Thuyền Chài Khổng Lồ',
    description: 'Tôm hùm baby, cua biển Cà Mau, mực trứng, cá bớp và nghêu hoa trong nồi nước dùng hải châu.',
    price: 685000,
    unit: 'nồi lớn',
    category: 'mon-lau-lon',
    imageUrl: 'https://images.unsplash.com/photo-1559847844-5315695dadae?auto=format&fit=crop&w=500&q=80',
    status: 'AVAILABLE',
  },
  {
    id: 'laul-bo-wagyu-hoang-gia',
    code: 'LAUL-03',
    name: 'Lẩu Bò Wagyu Hoàng Gia Thượng Hạng',
    description: 'Bò Wagyu thái mỏng vân mỡ cẩm thạch nhúng nước dùng thanh ngọt xương ống hầm 18 tiếng.',
    price: 750000,
    unit: 'nồi lớn',
    category: 'mon-lau-lon',
    imageUrl: 'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=500&q=80',
    status: 'AVAILABLE',
  },
  {
    id: 'laul-vit-om-sau',
    code: 'LAUL-04',
    name: 'Lẩu Vịt Om Sấu Nồi Đại',
    description: 'Vịt cỏ om trái sấu tươi Hà Nội chua dịu, khoai sọ bở dẻo và rau muống giòn ngọt.',
    price: 520000,
    unit: 'nồi lớn',
    category: 'mon-lau-lon',
    imageUrl: 'https://images.unsplash.com/photo-1512058564366-18510be2db19?auto=format&fit=crop&w=500&q=80',
    status: 'AVAILABLE',
  },
  {
    id: 'laul-ca-tam-sapa',
    code: 'LAUL-05',
    name: 'Lẩu Cá Tầm Sapa Măng Chua Nồi Lớn',
    description: 'Cá tầm Sapa tươi sống giòn sụn nấu măng củ chua giòn, thì là thơm ngát cho đoàn tiệc.',
    price: 590000,
    unit: 'nồi lớn',
    category: 'mon-lau-lon',
    imageUrl: 'https://images.unsplash.com/photo-1589302168068-964664d93dc0?auto=format&fit=crop&w=500&q=80',
    status: 'AVAILABLE',
  },

  // 3. Rau - Gỏi bốn mùa (rau-goi) - 5 món
  {
    id: 'goi-cuon-tom-thit',
    code: 'KV-01',
    name: 'Gỏi Cuốn Tôm Thịt Cung Đình',
    description: 'Tôm sông kết hợp thịt ba chỉ cuộn rau sống hữu cơ, chấm tương đậu bùi béo.',
    price: 85000,
    unit: 'phần 4 cuốn',
    category: 'rau-goi',
    imageUrl: 'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=500&q=80',
    status: 'AVAILABLE',
  },
  {
    id: 'goi-ngo-sen-tai-heo',
    code: 'RG-02',
    name: 'Gỏi Ngó Sen Tai Heo Tôm Thịt',
    description: 'Ngó sen Đồng Tháp giòn ngọt trộn tai heo sần sật, tôm sú bóc nõn và nước mắm chua ngọt.',
    price: 125000,
    unit: 'đĩa',
    category: 'rau-goi',
    imageUrl: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=500&q=80',
    status: 'AVAILABLE',
  },
  {
    id: 'nom-bo-bop-thau',
    code: 'RG-03',
    name: 'Nộm Bò Bóp Thấu Rau Càng Cua',
    description: 'Bắp bò tái chanh chua ngọt trộn cùng rau càng cua thanh mát và hành phi giòn rụm.',
    price: 135000,
    unit: 'đĩa',
    category: 'rau-goi',
    imageUrl: 'https://images.unsplash.com/photo-1505253716362-afaea1d3d1af?auto=format&fit=crop&w=500&q=80',
    status: 'AVAILABLE',
  },
  {
    id: 'rau-rung-kho-quet',
    code: 'RG-04',
    name: 'Rau Rừng Gia Lai Luộc Chấm Kho Quẹt',
    description: 'Đọt mầm, đọt khổ qua rừng và bầu non giòn mát chấm tộ kho quẹt tóp mỡ tôm khô.',
    price: 95000,
    unit: 'đĩa',
    category: 'rau-goi',
    imageUrl: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=500&q=80',
    status: 'AVAILABLE',
  },
  {
    id: 'goi-cu-hu-dua',
    code: 'RG-05',
    name: 'Gỏi Củ Hũ Dừa Tôm Sú Bến Tre',
    description: 'Đọt dừa non ngọt giòn trắng nõn phối hợp tôm sú, thịt ba chỉ và đậu phộng rang vàng.',
    price: 145000,
    unit: 'đĩa',
    category: 'rau-goi',
    imageUrl: 'https://images.unsplash.com/photo-1540189549336-e6e99c3679fe?auto=format&fit=crop&w=500&q=80',
    status: 'AVAILABLE',
  },

  // 4. Món đặc sản (dac-san) - 5 món
  {
    id: 'bo-wagyu-ong-tre',
    code: 'MC-02',
    name: 'Bò Wagyu Nướng Ống Tre',
    description: 'Bò vân mỡ mềm tan thơm hương khói tre tự nhiên ăn kèm muối kiến vàng Phú Yên.',
    price: 320000,
    unit: 'phần',
    category: 'dac-san',
    imageUrl: 'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=500&q=80',
    status: 'AVAILABLE',
  },
  {
    id: 'ca-bong-kho-to',
    code: 'MC-01',
    name: 'Cá Bống Kho Tộ Niêu Đất',
    description: 'Kho liu riu bằng nồi đất nung theo công thức miền Tây óng ả màu đường thốt nốt.',
    price: 165000,
    unit: 'niêu',
    category: 'dac-san',
    imageUrl: 'https://images.unsplash.com/photo-1589302168068-964664d93dc0?auto=format&fit=crop&w=500&q=80',
    status: 'AVAILABLE',
  },
  {
    id: 'cha-gio-huong-viet',
    code: 'KV-02',
    name: 'Chả Giò Hương Việt Hải Sản',
    description: 'Vỏ giòn rụm với nhân tôm cua tươi, miến dong và nấm hương thượng hạng.',
    price: 110000,
    unit: 'phần',
    category: 'dac-san',
    imageUrl: 'https://images.unsplash.com/photo-1563245372-f21724e3856d?auto=format&fit=crop&w=500&q=80',
    status: 'AVAILABLE',
  },
  {
    id: 'ga-doi-nuong-mac-mat',
    code: 'DS-04',
    name: 'Gà Đồi Nướng Muối Ớt Mắc Mật',
    description: 'Gà thả đồi da vàng óng tẩm hạt mắc khén lá mắc mật nướng than hoa thơm lừng.',
    price: 295000,
    unit: 'con',
    category: 'dac-san',
    imageUrl: 'https://images.unsplash.com/photo-1598515214211-89d3c73ae83b?auto=format&fit=crop&w=500&q=80',
    status: 'AVAILABLE',
  },
  {
    id: 'cha-ca-la-vong',
    code: 'DS-05',
    name: 'Chả Cá Lã Vọng Hà Thành',
    description: 'Cá lăng phi lê ướp củ nghệ vàng óng xào thì là hành hoa ăn cùng bún tươi mắm tôm.',
    price: 210000,
    unit: 'phần',
    category: 'dac-san',
    imageUrl: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=500&q=80',
    status: 'AVAILABLE',
  },

  // 5. Món lai rai (lai-rai) - 5 món
  {
    id: 'set-kho-lai-rai',
    code: 'LR-01',
    name: 'Set khô lai rai',
    description: 'Khô bò một nắng, khô mực xé sợi, đậu phộng rang tỏi ớt nhắm rượu vang tuyệt hảo.',
    price: 225000,
    unit: 'phần',
    category: 'lai-rai',
    imageUrl: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=500&q=80',
    status: 'AVAILABLE',
  },
  {
    id: 'sun-ga-lac-muoi',
    code: 'LR-02',
    name: 'Sụn gà lắc muối',
    description: 'Sụn gà tươi chiên giòn rụm bọc lớp muối tuyết thảo mộc giòn sần sật thơm nức.',
    price: 89000,
    unit: 'đĩa',
    category: 'lai-rai',
    imageUrl: 'https://images.unsplash.com/photo-1562967914-608f82629710?auto=format&fit=crop&w=500&q=80',
    status: 'AVAILABLE',
  },
  {
    id: 'bap-bo-ngam-mam-nhi',
    code: 'LR-03',
    name: 'Bắp Bò Ngâm Mắm Nhĩ Chua Ngọt',
    description: 'Bắp hoa bò giòn sần sật ngâm nước mắm nhĩ ủ tỏi ớt hiểm cay nồng đậm vị.',
    price: 155000,
    unit: 'đĩa',
    category: 'lai-rai',
    imageUrl: 'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=500&q=80',
    status: 'AVAILABLE',
  },
  {
    id: 'chan-ga-sot-thai',
    code: 'LR-04',
    name: 'Chân Gà Rút Xương Sốt Thái Cay',
    description: 'Chân gà giòn sần sật quyện sốt me Thái chua cay, sả cây và tắc thơm mát.',
    price: 98000,
    unit: 'đĩa',
    category: 'lai-rai',
    imageUrl: 'https://images.unsplash.com/photo-1527477321005-4d01d75ba89f?auto=format&fit=crop&w=500&q=80',
    status: 'AVAILABLE',
  },
  {
    id: 'dau-hu-luot-van',
    code: 'LR-05',
    name: 'Đậu Hũ Lướt Ván Cháy Tỏi Ớt',
    description: 'Đậu hũ non bên trong mềm mướt béo ngậy, bên ngoài vỏ giòn xóc tỏi ớt cay tê.',
    price: 65000,
    unit: 'đĩa',
    category: 'lai-rai',
    imageUrl: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=500&q=80',
    status: 'AVAILABLE',
  },

  // 6. Món thủy hải sản (thuy-hai-san) - 5 món
  {
    id: 'tom-long-chay-toi',
    code: 'HS-01',
    name: 'Tôm lóng thiên nhiên cháy tỏi',
    description: 'Tôm lóng biển tự nhiên tươi rói xóc bơ tỏi thơm lừng, thịt dai giòn đậm vị biển.',
    price: 55000,
    unit: '100 gr',
    category: 'thuy-hai-san',
    imageUrl: 'https://images.unsplash.com/photo-1565680018434-b513d5e5fd47?auto=format&fit=crop&w=500&q=80',
    status: 'AVAILABLE',
  },
  {
    id: 'oc-huong-ngoc-sa',
    code: 'HS-02',
    name: 'Ốc hương ngọc sa',
    description: 'Ốc hương Côn Đảo tươi sốt trứng muối ngọc sa béo ngậy kèm bánh mì nướng bơ.',
    price: 79000,
    unit: '100gr',
    category: 'thuy-hai-san',
    imageUrl: 'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=500&q=80',
    status: 'AVAILABLE',
  },
  {
    id: 'muc-trung-sa-te',
    code: 'HS-03',
    name: 'Mực Trứng Nướng Sa Tế Cốt Dừa',
    description: 'Mực trứng ôm đầy trứng tươi nướng xém cạnh thơm phức vị sa tế và cốt dừa.',
    price: 185000,
    unit: 'đĩa',
    category: 'thuy-hai-san',
    imageUrl: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=500&q=80',
    status: 'AVAILABLE',
  },
  {
    id: 'cua-ca-mau-sot-me',
    code: 'HS-04',
    name: 'Cua Cà Mau Sốt Me Chua Ngọt',
    description: 'Cua gạch đẫy thịt rang cùng sốt me chín chua dịu, chấm bánh mì hoa cúc giòn rụm.',
    price: 280000,
    unit: 'con',
    category: 'thuy-hai-san',
    imageUrl: 'https://images.unsplash.com/photo-1559847844-5315695dadae?auto=format&fit=crop&w=500&q=80',
    status: 'AVAILABLE',
  },
  {
    id: 'ca-bop-nuong-muoi-ot',
    code: 'HS-05',
    name: 'Cá Bớp Nướng Muối Ớt Xanh',
    description: 'Cá bớp biển lát dày chắc thịt ướp ớt xiêm xanh Phú Quốc nướng than hồng.',
    price: 195000,
    unit: 'phần',
    category: 'thuy-hai-san',
    imageUrl: 'https://images.unsplash.com/photo-1589302168068-964664d93dc0?auto=format&fit=crop&w=500&q=80',
    status: 'AVAILABLE',
  },

  // 7. Món cơm - mì - hến (com-mi-hen) - 5 món
  {
    id: 'com-chien-hai-san',
    code: 'CM-01',
    name: 'Cơm Chiên Hải Sản Trái Thơm',
    description: 'Cơm hạt ngọc dẻo thơm hạt vàng tơi chiên cùng tôm sú, mực tươi và hạt điều.',
    price: 145000,
    unit: 'trái',
    category: 'com-mi-hen',
    imageUrl: 'https://images.unsplash.com/photo-1603133872878-684f208fb84b?auto=format&fit=crop&w=500&q=80',
    status: 'AVAILABLE',
  },
  {
    id: 'com-hen-co-do',
    code: 'CM-02',
    name: 'Cơm Hến Cố Đô Chuẩn Vị Huế',
    description: 'Cơm dẻo ăn kèm thịt hến xào đậm đà, tóp mỡ giòn rụm, môn ngọt và chén nước luộc hến nóng.',
    price: 75000,
    unit: 'tô',
    category: 'com-mi-hen',
    imageUrl: 'https://images.unsplash.com/photo-1512058564366-18510be2db19?auto=format&fit=crop&w=500&q=80',
    status: 'AVAILABLE',
  },
  {
    id: 'mi-xao-gion-hai-san',
    code: 'CM-03',
    name: 'Mì Xào Giòn Hải Sản Hương Việt',
    description: 'Vắt mì trứng chiên giòn rụm phủ sốt tôm, mực, cải thìa ngọt lịm đậm đà.',
    price: 135000,
    unit: 'đĩa',
    category: 'com-mi-hen',
    imageUrl: 'https://images.unsplash.com/photo-1585032226651-759b368d7246?auto=format&fit=crop&w=500&q=80',
    status: 'AVAILABLE',
  },
  {
    id: 'com-nieu-chay-gion',
    code: 'CM-04',
    name: 'Cơm Niêu Cháy Giòn Kho Quẹt',
    description: 'Cơm nấu niêu đất có lớp cháy giòn rụm vàng ươm chấm tộ kho quẹt sánh quyện.',
    price: 85000,
    unit: 'niêu',
    category: 'com-mi-hen',
    imageUrl: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=500&q=80',
    status: 'AVAILABLE',
  },
  {
    id: 'mien-xao-cua-be',
    code: 'CM-05',
    name: 'Miến Xào Cua Bể Tay Cầm',
    description: 'Sợi miến dong dai trong không nát xào ngập thịt cua tươi xé sợi và nấm hương.',
    price: 165000,
    unit: 'đĩa',
    category: 'com-mi-hen',
    imageUrl: 'https://images.unsplash.com/photo-1555126634-323283e090fa?auto=format&fit=crop&w=500&q=80',
    status: 'AVAILABLE',
  },

  // 8. Món chay (mon-chay) - 5 món
  {
    id: 'dau-hu-nam-dong-co',
    code: 'CHAY-01',
    name: 'Đậu Hũ Non Sốt Nấm Đông Cô',
    description: 'Đậu hũ làm thủ công mềm mịn kết hợp nấm đông cô tươi và dầu hào chay thanh khiết.',
    price: 75000,
    unit: 'đĩa',
    category: 'mon-chay',
    imageUrl: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=500&q=80',
    status: 'AVAILABLE',
  },
  {
    id: 'cha-gio-nam-hat-sen',
    code: 'CHAY-02',
    name: 'Chả Giò Nấm Hạt Sen Chay',
    description: 'Cuộn nhân nấm rơm, hạt sen, khoai môn và mộc nhĩ chiên vàng giòn rụm.',
    price: 85000,
    unit: 'đĩa',
    category: 'mon-chay',
    imageUrl: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=500&q=80',
    status: 'AVAILABLE',
  },
  {
    id: 'com-chien-la-cam-chay',
    code: 'CHAY-03',
    name: 'Cơm Chiên Lá Cẩm Hạt Sen Chay',
    description: 'Hạt cơm sắc tím tự nhiên từ lá cẩm chiên tơi hạt sen, cà rốt và đậu ngự bùi ngọt.',
    price: 95000,
    unit: 'đĩa',
    category: 'mon-chay',
    imageUrl: 'https://images.unsplash.com/photo-1512058564366-18510be2db19?auto=format&fit=crop&w=500&q=80',
    status: 'AVAILABLE',
  },
  {
    id: 'canh-nam-rong-bien',
    code: 'CHAY-04',
    name: 'Canh Nấm Thập Cẩm Rong Biển',
    description: 'Nước dùng thanh ngọt nấu từ nấm hương, nấm kim châm, rong biển và kỷ tử.',
    price: 79000,
    unit: 'tô',
    category: 'mon-chay',
    imageUrl: 'https://images.unsplash.com/photo-1547928576-a4a33237cbc3?auto=format&fit=crop&w=500&q=80',
    status: 'AVAILABLE',
  },
  {
    id: 'nam-bao-ngu-lac-pho-mai',
    code: 'CHAY-05',
    name: 'Nấm Bào Ngư Chiên Giòn Lắc Phô Mai Chay',
    description: 'Tai nấm bào ngư xé sợi tẩm bột bắp chiên phồng giòn rụm xóc bột phô mai chay.',
    price: 68000,
    unit: 'đĩa',
    category: 'mon-chay',
    imageUrl: 'https://images.unsplash.com/photo-1562967914-608f82629710?auto=format&fit=crop&w=500&q=80',
    status: 'AVAILABLE',
  },

  // 9. Thức uống và Tráng miệng (thuc-uong) - 5 món
  {
    id: 'tra-sen-vang',
    code: 'TU-01',
    name: 'Trà Sen Vàng Long Nhãn',
    description: 'Trà ô long ướp hoa sen thanh mát phối hợp hạt sen bùi ngọt và long nhãn giòn thơm.',
    price: 55000,
    unit: 'ly',
    category: 'thuc-uong',
    imageUrl: 'https://images.unsplash.com/photo-1556679343-c7306c1976bc?auto=format&fit=crop&w=500&q=80',
    status: 'AVAILABLE',
  },
  {
    id: 'tra-lai-dua-luoi',
    code: 'TU-02',
    name: 'Trà Lài Dưa Lưới Nha Đam',
    description: 'Trà hoa lài thanh nhã phối hợp thạch nha đam tươi giòn và sốt dưa lưới ngọt mát.',
    price: 45000,
    unit: 'ly',
    category: 'thuc-uong',
    imageUrl: 'https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?auto=format&fit=crop&w=500&q=80',
    status: 'AVAILABLE',
  },
  {
    id: 'nuoc-ep-thom-oi-hong',
    code: 'TU-03',
    name: 'Nước Ép Thơm Ổi Hồng Tươi',
    description: 'Ép nguyên chất từ thơm mật và ổi hồng ruột đào giàu vitamin C tươi mới.',
    price: 48000,
    unit: 'ly',
    category: 'thuc-uong',
    imageUrl: 'https://images.unsplash.com/photo-1621506289937-a8e4df240d0b?auto=format&fit=crop&w=500&q=80',
    status: 'AVAILABLE',
  },
  {
    id: 'che-khuc-bach-hanh-nhan',
    code: 'TM-01',
    name: 'Chè Khúc Bạch Hạnh Nhân Sữa Dừa',
    description: 'Từng viên khúc bạch phô mai mềm mát tan trong miệng cùng hạnh nhân lát và nhãn lồng.',
    price: 45000,
    unit: 'chén',
    category: 'thuc-uong',
    imageUrl: 'https://images.unsplash.com/photo-1563805042-7684c019e1cb?auto=format&fit=crop&w=500&q=80',
    status: 'AVAILABLE',
  },
  {
    id: 'kem-trai-dua-sau-rieng',
    code: 'TM-02',
    name: 'Kem Trái Dừa Xiêm Sầu Riêng Ri6',
    description: 'Kem dừa béo mịn thơm lừng cơm dừa non và múi sầu riêng Ri6 vàng ươm đậm vị.',
    price: 65000,
    unit: 'trái',
    category: 'thuc-uong',
    imageUrl: 'https://images.unsplash.com/photo-1505394033641-40c6ad1178d7?auto=format&fit=crop&w=500&q=80',
    status: 'AVAILABLE',
  },

  // 10. Món đặt trước (dat-truoc) - 5 món
  {
    id: 'heo-quay-da-gion',
    code: 'DT-01',
    name: 'Heo Quay Da Giòn Nguyên Con (Đặt Trước 24h)',
    description: 'Heo sữa quay da giòn rụm nguyên con cho tiệc gia đình, đối tác sang trọng.',
    price: 1850000,
    unit: 'con',
    category: 'dat-truoc',
    imageUrl: 'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=500&q=80',
    status: 'AVAILABLE',
  },
  {
    id: 'vit-quay-bac-kinh',
    code: 'DT-02',
    name: 'Vịt Quay Bắc Kinh 3 Món (Đặt Trước 6h)',
    description: 'Da cuốn bánh tráng mè, thịt xào mì giòn và xương nấu canh cải chua thanh ngọt.',
    price: 850000,
    unit: 'con',
    category: 'dat-truoc',
    imageUrl: 'https://images.unsplash.com/photo-1512058564366-18510be2db19?auto=format&fit=crop&w=500&q=80',
    status: 'AVAILABLE',
  },
  {
    id: 'ca-hoi-nuong-cam',
    code: 'DT-03',
    name: 'Cá Hồi Na Uy Nướng Sốt Cam Tây (Đặt Trước 12h)',
    description: 'Phi lê cá hồi tươi nguyên tảng nướng bơ tỏi sốt cam vàng thanh mát.',
    price: 920000,
    unit: 'phần',
    category: 'dat-truoc',
    imageUrl: 'https://images.unsplash.com/photo-1519708227418-c8fd9a32b7a2?auto=format&fit=crop&w=500&q=80',
    status: 'AVAILABLE',
  },
  {
    id: 'ga-dong-tao-ham-thuoc-bac',
    code: 'DT-04',
    name: 'Gà Đông Tảo Hầm Thuốc Bắc Hạt Sen (Đặt Trước 12h)',
    description: 'Gà chân to bổ dưỡng hầm chậm 4 tiếng cùng bài thuốc quý bổ khí huyết.',
    price: 780000,
    unit: 'con',
    category: 'dat-truoc',
    imageUrl: 'https://images.unsplash.com/photo-1598515214211-89d3c73ae83b?auto=format&fit=crop&w=500&q=80',
    status: 'AVAILABLE',
  },
  {
    id: 'cua-hoang-de-king-crab',
    code: 'DT-05',
    name: 'Cua Hoàng Đế King Crab Hấp Rượu Vang (Đặt Trước 24h)',
    description: 'Nhập sống từ biển sâu, hấp rượu vang trắng giữ trọn thớ thịt ngọt lịm.',
    price: 2450000,
    unit: 'kg',
    category: 'dat-truoc',
    imageUrl: 'https://images.unsplash.com/photo-1559847844-5315695dadae?auto=format&fit=crop&w=500&q=80',
    status: 'AVAILABLE',
  },
];

export const MenuPage: React.FC = () => {
  const navigate = useNavigate();

  // State
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [onlyVegetarian, setOnlyVegetarian] = useState(false);
  const [spiceFilter, setSpiceFilter] = useState<'all' | 'mild' | 'spicy'>('all');

  // Fetch real menu categories & items from PostgreSQL API (and filter out synthetic test fixtures)
  const [apiCategories, setApiCategories] = useState<Array<{ id: string; name: string }>>([]);
  const [apiDishes, setApiDishes] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchDishes = useCallback(() => {
    setLoading(true);
    setErrorMsg(null);
    Promise.all([api.getMenuCategories().catch(() => []), api.getMenuItems()])
      .then(([cats, items]: [any[], any[]]) => {
        if (Array.isArray(cats) && cats.length > 0) {
          setApiCategories([
            { id: 'all', name: 'Tất cả thực đơn' },
            ...cats.map((c) => ({ id: c.slug || c.id, name: c.name })),
          ]);
        } else {
          setApiCategories([{ id: 'all', name: 'Tất cả thực đơn' }]);
        }
        if (Array.isArray(items)) {
          // Strictly filter out synthetic fixture test items (ITEM-RACE-* and ITEM-ROLLBACK-*)
          const realItems = items.filter((item) => !item.code.startsWith('ITEM-'));
          setApiDishes(realItems);
        } else {
          setApiDishes([]);
        }
      })
      .catch((err) => {
        console.error('Lỗi khi tải thực đơn từ API:', err);
        setErrorMsg('Không thể kết nối đến máy chủ thực đơn. Vui lòng kiểm tra kết nối mạng và thử lại.');
        setApiDishes([]);
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    fetchDishes();
  }, [fetchDishes]);

  const displayCategories = useMemo(() => {
    if (apiCategories.length > 1) return apiCategories;
    return MENU_CATEGORIES;
  }, [apiCategories]);

  // Display dishes loaded directly from PostgreSQL database via API
  const allDishes = useMemo(() => {
    if (apiDishes && apiDishes.length > 0) {
      return apiDishes.map((item) => ({
        id: item.id || item.code,
        code: item.code,
        name: item.name,
        price: Number(item.basePrice || item.price || 0),
        description: item.description || '',
        category: item.category?.slug || item.category || 'mon-chinh',
        imageUrl: item.imageUrl || '/images/dishes/goi-cuon.jpg',
        status: item.status || 'AVAILABLE',
        unit: item.unit || 'phần',
        isVegetarian: Boolean(item.isVegetarian),
        spiceLevel: Number(item.spiceLevel || 0),
        allergens: item.allergens || '',
      }));
    }

    // Never return fake mock dishes when API fails or is empty
    return [];
  }, [apiDishes]);

  // Filtered dishes
  const filteredDishes = useMemo(() => {
    return allDishes.filter((dish) => {
      if (dish.code && dish.code.startsWith('ITEM-')) return false;
      if (dish.status === 'DISCONTINUED') return false;

      if (selectedCategory !== 'all') {
        if (dish.category !== selectedCategory) {
          return false;
        }
      }

      if (onlyVegetarian && !dish.isVegetarian) return false;
      if (spiceFilter === 'mild' && dish.spiceLevel > 0) return false;
      if (spiceFilter === 'spicy' && dish.spiceLevel <= 0) return false;

      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const matchName = dish.name.toLowerCase().includes(q);
        const matchCode = dish.code.toLowerCase().includes(q);
        const matchDesc = (dish.description || '').toLowerCase().includes(q);
        const matchAllergen = (dish.allergens || '').toLowerCase().includes(q);
        if (!matchName && !matchCode && !matchDesc && !matchAllergen) return false;
      }

      return true;
    });
  }, [allDishes, selectedCategory, search, onlyVegetarian, spiceFilter]);

  return (
    <div className="min-h-screen bg-[#faf8f5] py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto">
        {/* Top Header & Search Bar & Online Booking Link */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8 bg-white p-6 rounded-3xl border border-stone-200/90 shadow-xs">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100 text-amber-900 text-xs font-bold uppercase tracking-wider mb-2">
              <Sparkles className="w-3.5 h-3.5 text-amber-600" />
              Thực Đơn Tinh Hoa • Chuẩn Vị Việt
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold font-sans text-stone-900">
              Thực Đơn Nhà Hàng Hương Việt
            </h1>
            <p className="text-xs sm:text-sm text-stone-500 font-light mt-1">
              Khám phá tinh hoa ẩm thực 3 miền. Đặt bàn trực tuyến để được phục vụ chu đáo nhất.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Search Box */}
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-stone-400 absolute left-3 top-3 pointer-events-none" />
              <input
                type="text"
                placeholder="Tìm kiếm món ăn..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full h-10 pl-9 pr-4 rounded-xl bg-stone-50 border border-stone-200 text-xs text-stone-800 focus:outline-none focus:ring-2 focus:ring-red-500"
              />
            </div>

            {/* Direct Link to Reservation */}
            <Link
              to="/reservation"
              className="px-4 py-2 rounded bg-[#8F2635] hover:bg-[#70202D] text-white font-medium text-xs shadow-none transition-colors flex items-center gap-1.5 whitespace-nowrap"
            >
              <CalendarCheck className="w-3.5 h-3.5" />
              <span>Đặt bàn trực tuyến</span>
            </Link>
          </div>
        </div>

        {/* 2-COLUMN MAIN LAYOUT: CATEGORIES ON LEFT/TOP-SCROLL ON MOBILE, DISHES ON RIGHT */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-8 items-start">
          {/* ======================================================== */}
          {/* KHU VỰC A: DANH MỤC MÓN ĂN (CUỘN NGANG TRÊN MOBILE)      */}
          {/* ======================================================== */}
          <div className="lg:col-span-3 bg-white rounded p-3 sm:p-4 border border-[#E5E5E5] lg:sticky lg:top-20 shadow-none">
            <div className="flex items-center gap-2 pb-2 lg:pb-3 mb-2 border-b border-[#E5E5E5] text-xs font-semibold uppercase tracking-wider text-[#777777]">
              <Filter className="w-3.5 h-3.5 text-[#8F2635]" />
              <span>Danh Mục Món Ăn</span>
            </div>

            <nav className="flex lg:flex-col gap-1.5 lg:gap-1 overflow-x-auto lg:overflow-visible pb-1 lg:pb-0 scrollbar-none">
              {displayCategories.map((cat) => {
                const isActive = selectedCategory === cat.id;
                const count = cat.id === 'all'
                  ? allDishes.length
                  : allDishes.filter((d) => d.category === cat.id).length;

                return (
                  <button
                    key={cat.id}
                    onClick={() => setSelectedCategory(cat.id)}
                    className={`shrink-0 lg:w-full text-left px-3 py-2 rounded text-xs font-medium transition-colors flex items-center justify-between gap-2 group ${
                      isActive
                        ? 'bg-[#8F2635]/10 text-[#8F2635] font-semibold border border-[#8F2635]/30 lg:border-0 lg:border-l-2 lg:border-[#8F2635] lg:pl-2.5'
                        : 'text-[#292929] bg-[#F5F5F5] lg:bg-transparent hover:bg-[#F5F5F5]'
                    }`}
                  >
                    <span className="truncate">{cat.name}</span>
                    <span className={`text-[10px] font-mono px-1.5 py-0.2 rounded ${
                      isActive ? 'bg-[#8F2635] text-white' : 'bg-[#FFFFFF] lg:bg-[#F5F5F5] text-[#777777] border border-[#E5E5E5]'
                    }`}>
                      {count}
                    </span>
                  </button>
                );
              })}
            </nav>
          </div>

          {/* ======================================================== */}
          {/* KHU VỰC B: THỰC ĐƠN ĐA DẠNG (CỘT CHÍNH RỘNG RÃI)         */}
          {/* ======================================================== */}
          <div className="lg:col-span-9 bg-white rounded p-3.5 sm:p-5 border border-[#E5E5E5] shadow-none">
            <div className="pb-3 mb-4 border-b border-[#E5E5E5] flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="text-xs font-medium text-[#8F2635] uppercase tracking-wider block mb-0.5">
                  {selectedCategory === 'all' ? 'Toàn Bộ Thực Đơn' : displayCategories.find(c => c.id === selectedCategory)?.name}
                </span>
                <h2 className="text-base font-semibold text-[#292929]">
                  Thực đơn Hương Việt đa dạng
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setOnlyVegetarian((v) => !v)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium border transition-colors ${
                    onlyVegetarian
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-[#F5F5F5] text-[#292929] border-[#E5E5E5] hover:border-emerald-500'
                  }`}
                >
                  <Leaf className="w-3.5 h-3.5" />
                  <span>Món chay</span>
                </button>
                <select
                  value={spiceFilter}
                  onChange={(e) => setSpiceFilter(e.target.value as any)}
                  aria-label="Lọc theo độ cay"
                  className="h-7 px-2.5 rounded text-xs font-medium bg-[#F5F5F5] text-[#292929] border border-[#E5E5E5] focus:outline-none focus:border-[#8F2635]"
                >
                  <option value="all">Mọi độ cay</option>
                  <option value="mild">Không cay</option>
                  <option value="spicy">Có vị cay</option>
                </select>
                <span className="text-xs text-[#777777] bg-[#F5F5F5] border border-[#E5E5E5] px-2.5 py-0.5 rounded font-mono">
                  Hiển thị {filteredDishes.length} món
                </span>
              </div>
            </div>

            {loading ? (
              <div className="py-12 text-center text-[#777777] flex flex-col items-center justify-center gap-2">
                <RefreshCw className="w-5 h-5 text-[#8F2635] animate-spin" />
                <p className="text-xs">Đang tải danh sách món ăn từ hệ thống...</p>
              </div>
            ) : errorMsg ? (
              <div className="py-12 text-center text-[#777777] flex flex-col items-center justify-center">
                <AlertCircle className="w-8 h-8 text-[#B91C1C] mb-2" />
                <p className="text-xs text-[#B91C1C] font-medium mb-3">{errorMsg}</p>
                <button
                  type="button"
                  onClick={fetchDishes}
                  className="px-3.5 py-1.5 rounded bg-[#8F2635] text-white text-xs font-medium hover:bg-[#70202D] transition-colors inline-flex items-center gap-1.5 cursor-pointer shadow-none"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Thử lại</span>
                </button>
              </div>
            ) : filteredDishes.length === 0 ? (
              <div className="py-12 text-center text-[#777777]">
                <UtensilsCrossed className="w-8 h-8 mx-auto text-[#D4D4D4] mb-2" />
                <p className="text-xs">Không tìm thấy món ăn nào trong danh mục này.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {filteredDishes.map((dish) => (
                  <div
                    key={dish.code || dish.id}
                    className="flex items-start gap-3 p-3 rounded border border-[#E5E5E5] hover:bg-[#F5F5F5]/60 transition-colors group shadow-none"
                  >
                    {/* Ảnh vuông bên trái (76px mobile, 96px desktop) */}
                    <div className="w-20 h-20 sm:w-24 sm:h-24 rounded overflow-hidden shrink-0 bg-[#F5F5F5] border border-[#E5E5E5]">
                      <img
                        src={dish.imageUrl || FALLBACK_DISH_IMG}
                        alt={dish.name}
                        onError={(e) => {
                          e.currentTarget.src = FALLBACK_DISH_IMG;
                        }}
                        className="w-full h-full object-cover"
                      />
                    </div>

                    {/* Thông tin món */}
                    <div className="flex-1 min-w-0 flex flex-col justify-between h-full">
                      <div>
                        <div className="flex items-start justify-between gap-1">
                          <h3 className="text-xs sm:text-sm font-semibold text-[#292929] leading-snug line-clamp-1">
                            {dish.name}
                          </h3>
                        </div>
                        {dish.description && (
                          <p className="text-[11px] text-[#777777] line-clamp-2 mt-0.5 leading-relaxed">
                            {dish.description}
                          </p>
                        )}
                        {(dish.isVegetarian || dish.spiceLevel > 0 || dish.allergens || dish.status === 'OUT_OF_STOCK') && (
                          <div className="flex flex-wrap items-center gap-1 mt-1.5">
                            {dish.isVegetarian && (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                                <Leaf className="w-2.5 h-2.5" /> Chay
                              </span>
                            )}
                            {dish.spiceLevel > 0 && (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-medium bg-orange-50 text-orange-700 border border-orange-200">
                                <Flame className="w-2.5 h-2.5" /> Cay mức {dish.spiceLevel}
                              </span>
                            )}
                            {dish.allergens && (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-medium bg-amber-50 text-amber-800 border border-amber-200">
                                <AlertTriangle className="w-2.5 h-2.5" /> Dị ứng: {dish.allergens}
                              </span>
                            )}
                            {dish.status === 'OUT_OF_STOCK' && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                                Tạm hết món
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center justify-between mt-2 pt-2 border-t border-[#E5E5E5]">
                        <div className="text-xs sm:text-sm font-semibold font-mono text-[#8F2635]">
                          {dish.price.toLocaleString('vi-VN')} đ
                          {dish.unit && dish.unit !== 'phần' && (
                            <span className="text-[10px] font-normal text-[#777777] ml-1">
                              / {dish.unit}
                            </span>
                          )}
                        </div>

                        {/* Nút Đặt bàn thưởng thức món này */}
                        <button
                          type="button"
                          onClick={() => navigate(`/reservation?dishCode=${encodeURIComponent(dish.code)}&dishName=${encodeURIComponent(dish.name)}`)}
                          className="px-2.5 py-1 rounded bg-[#FFFFFF] border border-[#E5E5E5] hover:border-[#8F2635] text-[#292929] hover:text-[#8F2635] font-medium text-xs transition-colors flex items-center gap-1 shadow-none"
                          title="Đặt bàn và chọn trước món này"
                        >
                          <CalendarCheck className="w-3 h-3" />
                          <span>Đặt bàn</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
