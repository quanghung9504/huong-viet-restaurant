import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { PrismaClient } from '@prisma/client';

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
  console.error(`❌ FATAL: Chỉ cho phép chạy trên restaurant_local_db, từ chối "${dbName}".`);
  process.exit(1);
}

const prisma = new PrismaClient({ datasources: { db: { url: localUrl } } });

const PUBLIC_DISHES_DIR = path.resolve(
  process.cwd(),
  fs.existsSync(path.resolve(process.cwd(), 'client/public/images/dishes'))
    ? 'client/public/images/dishes'
    : '../client/public/images/dishes'
);

const CURATED_LOCAL_MAP: Record<string, string> = {
  'MNU-001': '/images/dishes/goi-cuon.jpg',
  'MNU-002': '/images/dishes/bo-wagyu.jpg',
  'MNU-003': '/images/dishes/ca-kho-to.jpg',
  'MNU-007': '/images/dishes/cha-gio.jpg',
  'MNU-008': '/images/dishes/com-chien.jpg',
  'MNU-012': '/images/dishes/tom-hum-bong-pho-mai.jpg',
  'MNU-058': '/images/dishes/lau-cua-dong.jpg',
  'MNU-064': '/images/dishes/rau-kho-quet.jpg',
  'MNU-077': '/images/dishes/che-sen.jpg',
  'MNU-084': '/images/dishes/tra-sen-vang.jpg',
};

async function main() {
  const rows = await prisma.$queryRawUnsafe<Array<{ current_database: string }>>(
    'SELECT current_database()'
  );
  if (rows[0]?.current_database !== 'restaurant_local_db') {
    throw new Error(`Unexpected DB: ${rows[0]?.current_database}`);
  }

  const files = fs.readdirSync(PUBLIC_DISHES_DIR);
  const perCodeMap: Record<string, string> = { ...CURATED_LOCAL_MAP };
  for (const f of files) {
    const m = /^mnu-(\d{3})\.jpg$/i.exec(f);
    if (m) {
      const fullPath = path.join(PUBLIC_DISHES_DIR, f);
      if (fs.statSync(fullPath).size > 10_000) {
        perCodeMap[`MNU-${m[1]}`] = `/images/dishes/${f.toLowerCase()}`;
      }
    }
  }

  let updated = 0;
  for (const [code, imageUrl] of Object.entries(perCodeMap)) {
    const res = await prisma.menuItem.updateMany({
      where: { code },
      data: { imageUrl },
    });
    updated += res.count;
  }

  const allItems = await prisma.menuItem.findMany({
    select: { code: true, name: true, imageUrl: true },
    orderBy: { code: 'asc' },
  });

  const urlCount = new Map<string, string[]>();
  for (const it of allItems) {
    const key = it.imageUrl || 'MISSING';
    const arr = urlCount.get(key) || [];
    arr.push(`${it.code} (${it.name})`);
    urlCount.set(key, arr);
  }

  const duplicates = Array.from(urlCount.entries()).filter(([, arr]) => arr.length > 1);
  const localCount = allItems.filter((i) => i.imageUrl?.startsWith('/images/dishes/')).length;

  console.log(`✅ Đã cập nhật ${updated} món từ ảnh local trong restaurant_local_db`);
  console.log(`📊 Tổng món: ${allItems.length} | Số ảnh unique: ${urlCount.size} | Ảnh local: ${localCount}`);
  console.log(`🔁 Số nhóm ảnh trùng lặp: ${duplicates.length}`);
  if (duplicates.length > 0) {
    console.log(duplicates);
  }
}

main()
  .catch((err) => {
    console.error('❌ ERROR:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
