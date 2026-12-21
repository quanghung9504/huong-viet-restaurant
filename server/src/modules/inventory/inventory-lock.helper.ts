import { Prisma } from '@prisma/client';
import crypto from 'crypto';
import { BadRequestError, ConflictError } from '../../lib/errors.js';
import { logger } from '../../lib/logger.js';

/**
 * Sinh mã khóa 64-bit BigInt ổn định từ branchId cho PostgreSQL Advisory Lock
 * Sử dụng MD5 hash và lấy 16 ký tự hexa đầu (64 bit) chuyển thành số nguyên 64-bit có dấu
 */
export function get64BitBranchLockKey(branchId: string): bigint {
  const hash = crypto.createHash('md5').update(`branch_inventory:${branchId}`).digest('hex');
  const hex = hash.substring(0, 16);
  let val = BigInt('0x' + hex);
  // Chuyển sang signed 64-bit integer tương thích PostgreSQL bigint
  if (val >= 0x8000000000000000n) {
    val = val - 0x10000000000000000n;
  }
  return val;
}

/**
 * Thu giữ Transaction-level Advisory Lock cho một chi nhánh
 * Phải được gọi bên trong Prisma.$transaction với READ COMMITTED
 */
export async function acquireBranchAdvisoryLock(
  tx: Prisma.TransactionClient,
  branchId: string
): Promise<void> {
  const lockKey = get64BitBranchLockKey(branchId);
  try {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${lockKey});`;
  } catch (err: any) {
    // DEF-INV-05: Fail-fast tuyệt đối — không bao giờ nuốt lỗi advisory lock và tiếp tục ghi kho không có khóa
    logger.error(`❌ [DEF-INV-05] Advisory lock failed for branch ${branchId}: ${err.message}`);
    throw err;
  }
}

/**
 * Thu giữ Advisory Lock cho nhiều chi nhánh theo THỨ TỰ SẮP XẾP TĂNG DẦN
 * Quy tắc bắt buộc: Loại trừ 100% nguy cơ Deadlock khi chuyển kho liên chi nhánh
 */
export async function acquireMultiBranchAdvisoryLocks(
  tx: Prisma.TransactionClient,
  branchIds: string[]
): Promise<void> {
  const uniqueSorted = [...new Set(branchIds)].sort();
  for (const bId of uniqueSorted) {
    await acquireBranchAdvisoryLock(tx, bId);
  }
}

/**
 * Khóa các dòng BranchInventory theo THỨ TỰ SẮP XẾP TĂNG DẦN của ingredientId
 * Thực hiện SELECT ... FOR UPDATE trên PostgreSQL
 */
export async function lockBranchInventoryRows(
  tx: Prisma.TransactionClient,
  branchId: string,
  ingredientIds: string[]
): Promise<any[]> {
  if (ingredientIds.length === 0) return [];

  const uniqueSortedIngredientIds = [...new Set(ingredientIds)].sort();

  try {
    // Truy vấn có khóa hàng cấp độc quyền sắp xếp theo ingredientId
    const rows: any[] = await tx.$queryRaw`
      SELECT id, "branchId", "ingredientId", "currentStock", "minStockAlert", "averageCost", "lastPurchasePrice"
      FROM "BranchInventory"
      WHERE "branchId" = ${branchId} AND "ingredientId" IN (${Prisma.join(uniqueSortedIngredientIds)})
      ORDER BY "ingredientId" ASC
      FOR UPDATE;
    `;
    return rows;
  } catch (err: any) {
    // DEF-INV-05: Fail-fast tuyệt đối — không bao giờ hạ cấp xuống findMany không khóa
    logger.error(`❌ [DEF-INV-05] lockBranchInventoryRows FOR UPDATE failed for branch ${branchId}: ${err.message}`);
    throw err;
  }
}

/**
 * Kiểm tra trạng thái Operational Freeze của chi nhánh
 * Nếu chi nhánh đang có phiên kiểm kê ở trạng thái COUNTING, SUBMITTED hoặc APPROVED:
 * Từ chối mọi thao tác ghi kho (trừ luồng POST của chính phiên kiểm kê)
 */
export async function assertBranchNotFrozen(
  tx: Prisma.TransactionClient,
  branchId: string,
  excludeStocktakeId?: string
): Promise<void> {
  const where: Prisma.StocktakeSessionWhereInput = {
    branchId,
    status: { in: ['COUNTING', 'SUBMITTED', 'APPROVED'] },
  };

  if (excludeStocktakeId) {
    where.id = { not: excludeStocktakeId };
  }

  const activeFreezeSession = await tx.stocktakeSession.findFirst({
    where,
    select: { id: true, sessionNumber: true, status: true },
  });

  if (activeFreezeSession) {
    throw new BadRequestError(
      `Chi nhánh đang trong giai đoạn đóng băng kho vận hành để kiểm kê (Phiên: ${activeFreezeSession.sessionNumber} - Trạng thái: ${activeFreezeSession.status}). Thao tác biến động kho tạm thời bị từ chối.`
    );
  }
}
