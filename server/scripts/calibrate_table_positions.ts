import { prisma } from '../src/lib/prisma.js';

const CALIBRATED_COORDS: Record<string, { x: number; y: number }> = {
  'SV-01': { x: 448, y: 160 },
  'SV-02': { x: 585, y: 160 },
  'SV-03': { x: 655, y: 250 },
  'VIP-01': { x: 128, y: 460 },
  'VIP-02': { x: 295, y: 475 },
  'B01': { x: 410, y: 400 },
  'B02': { x: 498, y: 395 },
  'B03': { x: 580, y: 395 },
  'B04': { x: 410, y: 530 },
  'B05': { x: 498, y: 580 },
};

async function main() {
  try {
    for (const [code, coord] of Object.entries(CALIBRATED_COORDS)) {
      await prisma.restaurantTable.updateMany({
        where: { code, branchId: 'branch-001' },
        data: { positionX: coord.x, positionY: coord.y },
      });
      console.log(`Updated table ${code} -> (${coord.x}, ${coord.y})`);
    }
    console.log('All table coordinates successfully calibrated in PostgreSQL.');
  } catch (err: any) {
    console.error('Calibration error:', err.message);
  } finally {
    await prisma.$disconnect();
  }
}

main();
