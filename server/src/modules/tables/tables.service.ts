import { prisma } from '../../lib/prisma.js';
import { inMemoryDB } from '../../lib/mockData.js';
import { realtimeEvents } from '../../realtime/socket.js';
import { NotFoundError } from '../../lib/errors.js';
import { logger } from '../../lib/logger.js';

export class TablesService {
  async getTables(branchId?: string) {
    try {
      const tables = await prisma.restaurantTable.findMany({
        where: branchId ? { branchId, isActive: true } : { isActive: true },
        include: { area: true },
        orderBy: { code: 'asc' },
      });
      if (tables.length > 0) return tables;
    } catch (err: any) {
      logger.warn('Prisma get tables fallback: ' + err.message);
    }

    return inMemoryDB.tables.map((t) => ({
      ...t,
      area: inMemoryDB.areas.find((a) => a.id === t.areaId),
    }));
  }

  async updateTableStatus(tableId: string, status: any) {
    try {
      const updated = await prisma.restaurantTable.update({
        where: { id: tableId },
        data: { status },
        include: { area: true },
      });
      realtimeEvents.notifyTableStatusChanged(updated);
      return updated;
    } catch (err: any) {
      logger.warn('Prisma update table status fallback: ' + err.message);
    }

    const t = inMemoryDB.tables.find((tbl) => tbl.id === tableId);
    if (!t) throw new NotFoundError('Không tìm thấy bàn yêu cầu');
    t.status = status;
    const tableWithArea = {
      ...t,
      area: inMemoryDB.areas.find((a) => a.id === t.areaId),
    };
    realtimeEvents.notifyTableStatusChanged(tableWithArea);
    return tableWithArea;
  }
}

export const tablesService = new TablesService();
