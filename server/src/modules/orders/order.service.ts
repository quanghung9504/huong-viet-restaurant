import { prisma } from '../../lib/prisma.js';
import { inMemoryDB } from '../../lib/mockData.js';
import { BadRequestError, NotFoundError } from '../../lib/errors.js';
import { realtimeEvents } from '../../realtime/socket.js';
import { logger } from '../../lib/logger.js';

export class OrderService {
  async createOrder(data: {
    sessionId: string;
    createdById?: string;
    notes?: string;
    items: Array<{
      menuItemId: string;
      quantity: number;
      notes?: string;
      variantName?: string;
    }>;
  }) {
    if (!data.items || data.items.length === 0) {
      throw new BadRequestError('Đơn hàng phải có ít nhất 1 món ăn');
    }

    try {
      const session = await prisma.serviceSession.findUnique({
        where: { id: data.sessionId },
        include: { table: true },
      });
      if (!session || session.status !== 'OPEN') {
        throw new BadRequestError('Phiên phục vụ không tồn tại hoặc đã kết thúc');
      }

      // Lookup menu items for snapshot
      const itemIds = data.items.map((i) => i.menuItemId);
      const menuItems = await prisma.menuItem.findMany({
        where: { id: { in: itemIds } },
      });

      let totalEst = 0;
      const orderItemsData = data.items.map((item) => {
        const found = menuItems.find((m) => m.id === item.menuItemId);
        if (!found) throw new NotFoundError(`Không tìm thấy món với mã ${item.menuItemId}`);
        const price = Number(found.basePrice);
        totalEst += price * item.quantity;
        return {
          menuItemId: item.menuItemId,
          itemName: found.name,
          itemPrice: price,
          quantity: item.quantity,
          variantName: item.variantName || null,
          notes: item.notes || null,
          status: 'PENDING' as const,
        };
      });

      const orderNumber = `ORD-${Date.now().toString().slice(-6)}`;
      const order = await prisma.order.create({
        data: {
          sessionId: data.sessionId,
          orderNumber,
          createdById: data.createdById || null,
          notes: data.notes || null,
          totalEstimatedAmount: totalEst,
          orderItems: {
            create: orderItemsData,
          },
        },
        include: {
          orderItems: true,
          session: { include: { table: true } },
        },
      });

      realtimeEvents.notifyKitchenNewItems({
        orderId: order.id,
        orderNumber: order.orderNumber,
        tableCode: session.table.code,
        items: order.orderItems,
      });

      return order;
    } catch (err: any) {
      if (err instanceof BadRequestError || err instanceof NotFoundError) throw err;
      logger.warn('Prisma create order fallback: ' + err.message);
    }

    // In-memory fallback
    const memSession = inMemoryDB.sessions.find((s) => s.id === data.sessionId);
    if (!memSession || memSession.status !== 'OPEN') {
      throw new BadRequestError('Phiên phục vụ không tồn tại hoặc đã đóng');
    }

    const tbl = inMemoryDB.tables.find((t) => t.id === memSession.tableId);
    let totalEst = 0;
    const items = data.items.map((item, idx) => {
      const found = inMemoryDB.menuItems.find((m) => m.id === item.menuItemId);
      if (!found) throw new NotFoundError('Món không tồn tại');
      totalEst += found.basePrice * item.quantity;
      return {
        id: `ord-item-${Date.now()}-${idx}`,
        orderId: `ord-${Date.now()}`,
        menuItemId: item.menuItemId,
        itemName: found.name,
        itemPrice: found.basePrice,
        quantity: item.quantity,
        variantName: item.variantName || null,
        notes: item.notes || null,
        status: 'PENDING' as const,
        cookingStartedAt: null,
        readyAt: null,
        servedAt: null,
      };
    });

    const newOrder = {
      id: `ord-${Date.now()}`,
      sessionId: data.sessionId,
      orderNumber: `ORD-${Date.now().toString().slice(-6)}`,
      status: 'IN_PROGRESS' as const,
      createdById: data.createdById || null,
      totalEstimatedAmount: totalEst,
      createdAt: new Date().toISOString(),
      items,
      tableCode: tbl?.code || 'B01',
    };

    inMemoryDB.orders.unshift(newOrder as any);

    realtimeEvents.notifyKitchenNewItems({
      orderId: newOrder.id,
      orderNumber: newOrder.orderNumber,
      tableCode: tbl?.code || 'B01',
      items: newOrder.items,
    });

    return newOrder;
  }

  async getSessionOrders(sessionId: string) {
    try {
      const orders = await prisma.order.findMany({
        where: { sessionId },
        include: { orderItems: true },
        orderBy: { createdAt: 'desc' },
      });
      if (orders.length > 0) return orders;
    } catch (err: any) {
      logger.warn('Prisma get session orders fallback: ' + err.message);
    }

    return inMemoryDB.orders.filter((o) => o.sessionId === sessionId);
  }

  async updateOrderItemStatus(itemId: string, status: 'COOKING' | 'READY' | 'SERVED' | 'CANCELLED') {
    try {
      const now = new Date();
      const updated = await prisma.orderItem.update({
        where: { id: itemId },
        data: {
          status,
          ...(status === 'COOKING' && { cookingStartedAt: now }),
          ...(status === 'READY' && { readyAt: now }),
          ...(status === 'SERVED' && { servedAt: now }),
        },
        include: {
          order: {
            include: { session: { include: { table: true } } },
          },
        },
      });

      realtimeEvents.notifyKitchenItemUpdated(updated);
      return updated;
    } catch (err: any) {
      logger.warn('Prisma update order item fallback: ' + err.message);
    }

    // In-memory update
    for (const ord of inMemoryDB.orders) {
      const itm: any = ord.items?.find((i: any) => i.id === itemId);
      if (itm) {
        itm.status = status;
        if (status === 'COOKING') itm.cookingStartedAt = new Date().toISOString();
        if (status === 'READY') itm.readyAt = new Date().toISOString();
        if (status === 'SERVED') itm.servedAt = new Date().toISOString();
        realtimeEvents.notifyKitchenItemUpdated({ ...itm, orderId: ord.id });
        return itm;
      }
    }
    throw new NotFoundError('Không tìm thấy món ăn trong đơn');
  }

  async getKitchenActiveItems() {
    try {
      const items = await prisma.orderItem.findMany({
        where: { status: { in: ['PENDING', 'COOKING', 'READY'] } },
        include: {
          order: {
            include: { session: { include: { table: true } } },
          },
          menuItem: true,
        },
        orderBy: { createdAt: 'asc' },
      });
      if (items.length > 0) return items;
    } catch (err: any) {
      logger.warn('Prisma get kitchen items fallback: ' + err.message);
    }

    // In-memory
    const activeItems: any[] = [];
    for (const ord of inMemoryDB.orders) {
      for (const itm of ord.items || []) {
        if (['PENDING', 'COOKING', 'READY'].includes(itm.status)) {
          activeItems.push({
            ...itm,
            order: {
              orderNumber: ord.orderNumber,
              table: { code: (ord as any).tableCode || 'B02' },
            },
          });
        }
      }
    }
    return activeItems;
  }
}

export const orderService = new OrderService();
