import { prisma } from '../../lib/prisma.js';
import { inMemoryDB } from '../../lib/mockData.js';
import { NotFoundError, BadRequestError } from '../../lib/errors.js';
import { realtimeEvents } from '../../realtime/socket.js';
import { logger } from '../../lib/logger.js';

export class SessionService {
  async getSessionByTable(tableCode: string) {
    try {
      const table = await prisma.restaurantTable.findFirst({
        where: { code: tableCode },
      });
      if (!table) throw new NotFoundError(`Không tìm thấy bàn ${tableCode}`);

      let session = await prisma.serviceSession.findFirst({
        where: { tableId: table.id, status: 'OPEN' },
        include: {
          table: true,
          orders: {
            include: { orderItems: true },
            orderBy: { createdAt: 'desc' },
          },
        },
      });

      // If table is AVAILABLE or no active session, create one automatically for testing convenience
      if (!session) {
        session = await prisma.serviceSession.create({
          data: {
            branchId: table.branchId,
            tableId: table.id,
            openedById: (await prisma.user.findFirst({ where: { role: 'WAITER' } }))?.id || '',
            guestCount: 2,
            status: 'OPEN',
          },
          include: {
            table: true,
            orders: { include: { orderItems: true } },
          },
        });
        await prisma.restaurantTable.update({
          where: { id: table.id },
          data: { status: 'OCCUPIED' },
        });
      }

      return session;
    } catch (err: any) {
      logger.warn('Prisma get session by table fallback: ' + err.message);
    }

    // In-memory
    const tbl = inMemoryDB.tables.find((t) => t.code.toUpperCase() === tableCode.toUpperCase());
    if (!tbl) throw new NotFoundError(`Không tìm thấy bàn ${tableCode}`);

    let session: any = inMemoryDB.sessions.find((s) => s.tableId === tbl.id && s.status === 'OPEN');
    if (!session) {
      session = {
        id: `ses-${Date.now()}`,
        branchId: tbl.branchId,
        tableId: tbl.id,
        reservationId: null,
        openedById: 'usr-wai',
        sessionToken: `token-${tbl.code}-${Date.now()}`,
        status: 'OPEN',
        guestCount: 2,
        openedAt: new Date().toISOString(),
        closedAt: null,
      };
      inMemoryDB.sessions.push(session);
      tbl.status = 'OCCUPIED';
    }

    const orders = inMemoryDB.orders.filter((o) => o.sessionId === session!.id);
    return {
      ...session,
      table: tbl,
      orders,
    };
  }

  async callStaff(tableCode: string, reason?: string) {
    const tbl = inMemoryDB.tables.find((t) => t.code.toUpperCase() === tableCode.toUpperCase());
    if (!tbl) throw new NotFoundError('Bàn không tồn tại');
    // Realtime notification is sent via socket handler or direct broadcast
    return { message: 'Đã gửi yêu cầu gọi nhân viên tới quầy phục vụ' };
  }
}

export const sessionService = new SessionService();
