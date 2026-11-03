import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function run() {
  console.log('Cập nhật trạng thái vận hành bàn thực tế tiêu chuẩn cho Nhà hàng Hương Việt:');

  const statusMap: Record<string, 'AVAILABLE' | 'OCCUPIED' | 'RESERVED' | 'CLEANING' | 'MAINTENANCE'> = {
    'B01': 'AVAILABLE',
    'B02': 'AVAILABLE',
    'B03': 'OCCUPIED',
    'B04': 'RESERVED',
    'B05': 'OCCUPIED',
    'SV-01': 'AVAILABLE',
    'SV-02': 'AVAILABLE',
    'SV-03': 'OCCUPIED',
    'VIP-01': 'CLEANING',
    'VIP-02': 'OCCUPIED',
  };

  for (const [code, status] of Object.entries(statusMap)) {
    await prisma.restaurantTable.updateMany({
      where: { code, branchId: 'branch-001' },
      data: { status },
    });
    console.log(` - Bàn ${code.padEnd(8)} -> ${status}`);
  }

  console.log('Hoàn tất cập nhật trạng thái bàn.');
  await prisma.$disconnect();
}

run().catch(async (e) => {
  console.error(e);
  await prisma.$disconnect();
  process.exit(1);
});
