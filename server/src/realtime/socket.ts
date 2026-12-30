import { Server as HttpServer } from 'http';
import { Server as SocketIOServer, Socket } from 'socket.io';
import { verifyToken, isTokenRevoked, TokenPayload } from '../lib/jwt.js';
import { verifyUserIsActive } from '../middleware/authMiddleware.js';
import { prisma } from '../lib/prisma.js';
import { logger } from '../lib/logger.js';

let io: SocketIOServer | null = null;

const ROOM_ROLE_RESTRICTIONS: Record<string, string[]> = {
  room_kitchen: ['CHEF', 'MANAGER', 'SUPER_ADMIN'],
  room_waiter: ['WAITER', 'MANAGER', 'SUPER_ADMIN'],
  room_cashier: ['CASHIER', 'MANAGER', 'SUPER_ADMIN'],
  room_reception: ['RECEPTIONIST', 'MANAGER', 'SUPER_ADMIN'],
  room_inventory: ['INVENTORY_MANAGER', 'MANAGER', 'SUPER_ADMIN'],
  room_admin: ['MANAGER', 'SUPER_ADMIN'],
};

// Rate limiting cache per socket to prevent alert fatigue and notification flooding (DoS)
const socketRateLimitMap = new Map<string, { lastCallStaff?: number; lastBillRequest?: number }>();

export function initSocketIO(server: HttpServer): SocketIOServer {
  const rawClientUrls = process.env.CLIENT_URL || 'http://localhost:5173';
  const allowedOrigins = rawClientUrls
    .split(',')
    .map((u) => u.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  io = new SocketIOServer(server, {
    cors: {
      origin: allowedOrigins.length === 1 ? allowedOrigins[0] : allowedOrigins,
      methods: ['GET', 'POST'],
      credentials: true,
    },
  });

  // Socket authentication middleware (DEF-SEC-09: reject expired/invalid/inactive accounts)
  io.use(async (socket: Socket, next) => {
    const token =
      socket.handshake.auth?.token ||
      (socket.handshake.headers?.authorization?.startsWith('Bearer ')
        ? socket.handshake.headers.authorization.split(' ')[1]
        : undefined) ||
      (socket.handshake.query?.token as string | undefined);

    if (token) {
      try {
        const decoded = verifyToken(token);
        if (isTokenRevoked(decoded.jti)) {
          return next(new Error('Phiên đăng nhập đã được đăng xuất'));
        }
        const isActive = await verifyUserIsActive(decoded.userId);
        if (!isActive) {
          logger.warn(`🚫 Socket auth rejected: tài khoản bị vô hiệu hóa (${decoded.email})`);
          return next(new Error('Tài khoản của bạn đã bị vô hiệu hóa'));
        }
        socket.data.user = decoded;
      } catch (err: any) {
        logger.warn(`Socket auth token invalid for socket: ${socket.id}`);
        if (err?.name === 'TokenExpiredError') {
          return next(new Error('Phiên đăng nhập đã hết hạn'));
        }
        return next(new Error('Token xác thực Socket không hợp lệ'));
      }
    }
    next();
  });

  io.on('connection', (socket: Socket) => {
    const authUser: TokenPayload | undefined = socket.data.user;
    logger.info(`🔌 Socket kết nối: ${socket.id} (User: ${authUser?.email || 'Khách vãng lai'}, Role: ${authUser?.role || 'ANONYMOUS'})`);

    if (authUser?.userId) {
      socket.join(`room_user_${authUser.userId}`);
    }

    // Secure join room with Branch Scope & Table QR Authorization
    socket.on('join:room', async (rawPayload: string | { room: string; sessionToken?: string; branchId?: string }) => {
      const roomName = typeof rawPayload === 'string' ? rawPayload : rawPayload?.room;
      if (!roomName || typeof roomName !== 'string') return;
      const providedQrToken =
        (typeof rawPayload === 'object' ? rawPayload?.sessionToken : undefined) ||
        (socket.handshake.auth?.sessionToken as string | undefined) ||
        (socket.handshake.query?.sessionToken as string | undefined);
      const providedBranchId =
        typeof rawPayload === 'object' ? rawPayload?.branchId : undefined;

      // Check base room role restrictions (e.g. room_kitchen, room_kitchen_branch-001)
      let baseRoom = roomName;
      let roomBranchId: string | null = null;

      for (const prefix of ['room_kitchen_', 'room_waiter_', 'room_cashier_', 'room_reception_', 'room_inventory_', 'room_admin_']) {
        if (roomName.startsWith(prefix)) {
          baseRoom = prefix.slice(0, -1); // e.g. room_kitchen
          roomBranchId = roomName.slice(prefix.length); // e.g. branch-001
          break;
        }
      }

      const requiredRoles = ROOM_ROLE_RESTRICTIONS[baseRoom];
      if (requiredRoles) {
        if (!authUser || !requiredRoles.includes(authUser.role)) {
          logger.warn(`🚫 Socket ${socket.id} (Role: ${authUser?.role || 'NONE'}) bị chặn vào phòng bảo mật: ${roomName}`);
          socket.emit('error:unauthorized_room', {
            room: roomName,
            message: `Bạn không có quyền tham gia phòng ${roomName}`,
          });
          return;
        }

        // DEF-SEC-07: Chặn non-SUPER_ADMIN tham gia phòng toàn cục không có hậu tố chi nhánh (chống rò rỉ xuyên chi nhánh)
        if (!roomBranchId && authUser.role !== 'SUPER_ADMIN') {
          logger.warn(`🚫 Socket ${socket.id} (Role: ${authUser.role}) bị chặn vào phòng toàn cục: ${roomName}`);
          socket.emit('error:unauthorized_room', {
            room: roomName,
            message: 'Nhân viên chi nhánh bắt buộc tham gia phòng gắn mã chi nhánh của mình',
          });
          return;
        }

        // Branch Isolation (Fail-Closed): Nhân viên chi nhánh này không được vào phòng chi nhánh khác hoặc khi thiếu branchId
        if (roomBranchId && authUser.role !== 'SUPER_ADMIN' && (!authUser.branchId || authUser.branchId !== roomBranchId)) {
          logger.warn(`🚫 Socket ${socket.id} (Branch: ${authUser.branchId || 'NONE'}) bị chặn vào phòng chi nhánh khác: ${roomName}`);
          socket.emit('error:unauthorized_room', {
            room: roomName,
            message: 'Bạn không có quyền truy cập kênh dữ liệu của chi nhánh khác',
          });
          return;
        }
      }

      // Check table room authorization (chống nghe lén đơn hàng/bill của bàn khác qua Socket.IO)
      if (roomName.startsWith('room_table_')) {
        const tableCode = roomName.replace('room_table_', '').trim();
        const isStaffRole =
          authUser &&
          ['SUPER_ADMIN', 'MANAGER', 'RECEPTIONIST', 'WAITER', 'CHEF', 'CASHIER'].includes(authUser.role);
        try {
          if (isStaffRole) {
            if (authUser.role !== 'SUPER_ADMIN') {
              const tableMatch = await prisma.restaurantTable.findFirst({
                where: {
                  code: { equals: tableCode, mode: 'insensitive' },
                  branchId: authUser.branchId || '__NONE__',
                },
                select: { id: true },
              });
              if (!tableMatch) {
                socket.emit('error:unauthorized_room', {
                  room: roomName,
                  message: 'Không có quyền theo dõi bàn thuộc chi nhánh khác',
                });
                return;
              }
            }
          } else {
            const activeSession = await prisma.serviceSession.findFirst({
              where: {
                status: { in: ['OPEN', 'PAYMENT_PENDING'] },
                table: {
                  code: { equals: tableCode, mode: 'insensitive' },
                  ...(providedBranchId ? { branchId: providedBranchId } : {}),
                },
                ...(providedQrToken
                  ? { sessionToken: providedQrToken }
                  : authUser
                    ? {
                        OR: [
                          { openedById: authUser.userId },
                          { reservation: { userId: authUser.userId } },
                        ],
                      }
                    : { id: '__DENY_ANONYMOUS__' }),
              },
              select: { id: true },
            });
            if (!activeSession) {
              logger.warn(`🚫 Socket ${socket.id} bị chặn nghe lén phòng bàn ${tableCode}`);
              socket.emit('error:unauthorized_room', {
                room: roomName,
                message: 'Cần mã QR phiên phục vụ hợp lệ hoặc quyền sở hữu bàn để theo dõi trạng thái bàn',
              });
              return;
            }
          }
        } catch {
          socket.emit('error:unauthorized_room', {
            room: roomName,
            message: 'Không thể xác thực quyền truy cập phòng bàn ăn',
          });
          return;
        }
      }

      // Check private user notification room (room_user_xxx)
      if (roomName.startsWith('room_user_')) {
        const targetUserId = roomName.replace('room_user_', '');
        if (!authUser || authUser.userId !== targetUserId) {
          socket.emit('error:unauthorized_room', {
            room: roomName,
            message: 'Không có quyền truy cập kênh thông báo cá nhân của người khác',
          });
          return;
        }
      }

      // Check customer private room (room_customer_xxx)
      if (roomName.startsWith('room_customer_')) {
        const targetUserId = roomName.replace('room_customer_', '');
        if (!authUser || (authUser.userId !== targetUserId && authUser.role !== 'SUPER_ADMIN')) {
          socket.emit('error:unauthorized_room', {
            room: roomName,
            message: 'Không có quyền truy cập dữ liệu khách hàng khác',
          });
          return;
        }
      }

      socket.join(roomName);
      logger.info(`✅ Socket ${socket.id} (${authUser?.role || 'Guest'}) đã vào phòng: ${roomName}`);
    });

    socket.on('leave:room', (roomName: string) => {
      socket.leave(roomName);
      logger.info(`Socket ${socket.id} đã rời phòng: ${roomName}`);
    });

    // Customer at table actions with input validation and rate limiting cooldown
    const handleCallStaffEvent = (data: { tableCode: string; reason?: string; branchId?: string }) => {
      if (!data || typeof data.tableCode !== 'string' || !data.tableCode.trim()) {
        return socket.emit('error:bad_request', { message: 'Mã bàn không hợp lệ' });
      }

      const now = Date.now();
      const limits = socketRateLimitMap.get(socket.id) || {};
      if (limits.lastCallStaff && now - limits.lastCallStaff < 4000) {
        return socket.emit('error:rate_limited', {
          message: 'Vui lòng chờ giây lát trước khi gửi yêu cầu hỗ trợ tiếp theo.',
        });
      }
      limits.lastCallStaff = now;
      socketRateLimitMap.set(socket.id, limits);

      const targetBranchId = data.branchId || authUser?.branchId || undefined;
      const payload = {
        tableCode: data.tableCode.trim(),
        branchId: targetBranchId || null,
        reason: typeof data.reason === 'string' ? data.reason.slice(0, 200) : 'Khách gọi nhân viên phục vụ',
        timestamp: new Date().toISOString(),
      };

      logger.info(`🔔 Bàn ${data.tableCode} gọi nhân viên: ${data.reason || 'Cần hỗ trợ'}`);
      if (targetBranchId) {
        io?.to(`room_waiter_${targetBranchId}`).emit('notification:call_staff', payload);
      }
      io?.to('room_waiter').emit('notification:call_staff', payload);
    };

    socket.on('table:call_staff', handleCallStaffEvent);
    socket.on('call:staff', handleCallStaffEvent);

    socket.on('table:request_bill', async (data: { tableCode: string; sessionId?: string; branchId?: string; sessionToken?: string }) => {
      if (!data || typeof data.tableCode !== 'string' || !data.tableCode.trim()) {
        return socket.emit('error:bad_request', { message: 'Mã bàn không hợp lệ' });
      }

      const tCode = data.tableCode.trim();
      const providedToken = data.sessionToken || (socket.handshake.auth?.sessionToken as string | undefined);
      const isStaff =
        authUser &&
        ['SUPER_ADMIN', 'MANAGER', 'RECEPTIONIST', 'WAITER', 'CASHIER'].includes(authUser.role);
      if (!isStaff) {
        try {
          const validSes = await prisma.serviceSession.findFirst({
            where: {
              status: { in: ['OPEN', 'PAYMENT_PENDING'] },
              table: { code: { equals: tCode, mode: 'insensitive' } },
              ...(providedToken
                ? { sessionToken: providedToken }
                : authUser
                  ? { OR: [{ openedById: authUser.userId }, { reservation: { userId: authUser.userId } }] }
                  : { id: '__DENY__' }),
            },
            select: { id: true, branchId: true },
          });
          if (!validSes) {
            return socket.emit('error:unauthorized_room', {
              message: 'Phiên bàn không hợp lệ để gửi yêu cầu thanh toán',
            });
          }
        } catch {
          return;
        }
      }

      const now = Date.now();
      const limits = socketRateLimitMap.get(socket.id) || {};
      if (limits.lastBillRequest && now - limits.lastBillRequest < 4000) {
        return socket.emit('error:rate_limited', {
          message: 'Yêu cầu thanh toán đang được xử lý, vui lòng không gửi lặp lại liên tục.',
        });
      }
      limits.lastBillRequest = now;
      socketRateLimitMap.set(socket.id, limits);

      const targetBranchId = data.branchId || authUser?.branchId || undefined;
      const payload = {
        tableCode: tCode,
        sessionId: data.sessionId,
        branchId: targetBranchId || null,
        timestamp: new Date().toISOString(),
      };
      logger.info(`💳 Bàn ${tCode} gửi yêu cầu thanh toán tới thu ngân`);
      if (targetBranchId) {
        io?.to(`room_cashier_${targetBranchId}`).emit('notification:request_bill', payload);
      }
      io?.to('room_cashier').emit('notification:request_bill', payload);
      io?.to(`room_table_${tCode}`).emit('table:payment_requested', {
        tableCode: tCode,
        timestamp: new Date().toISOString(),
      });
    });

    socket.on('disconnect', () => {
      socketRateLimitMap.delete(socket.id);
      logger.info(`🔌 Socket ngắt kết nối: ${socket.id}`);
    });
  });

  return io;
}

export function getIO(): SocketIOServer {
  if (!io) {
    throw new Error('Socket.IO chưa được khởi tạo!');
  }
  return io;
}

// Helper broadcast functions
export const realtimeEvents = {
  notifyKitchenNewItems(orderData: any, branchId?: string) {
    if (branchId) {
      io?.to(`room_kitchen_${branchId}`).emit('kitchen:new_item', orderData);
      io?.to(`room_waiter_${branchId}`).emit('kitchen:new_item', orderData);
    }
    if (orderData?.tableCode) {
      io?.to(`room_table_${orderData.tableCode}`).emit('table:order_updated', orderData);
    }
    io?.to('room_kitchen').emit('kitchen:new_item', orderData);
  },
  notifyKitchenItemUpdated(itemData: any, branchId?: string) {
    if (branchId) {
      io?.to(`room_kitchen_${branchId}`).emit('kitchen:item_updated', itemData);
      io?.to(`room_waiter_${branchId}`).emit('waiter:item_updated', itemData);
    }
    const tableCode = itemData?.order?.session?.table?.code || itemData?.tableCode;
    if (tableCode) {
      io?.to(`room_table_${tableCode}`).emit('table:order_updated', itemData);
    }
    io?.to('room_kitchen').emit('kitchen:item_updated', itemData);
    io?.to('room_waiter').emit('waiter:item_updated', itemData);
  },
  notifyInventoryUpdated(branchId: string, inventoryData: any) {
    io?.to(`room_inventory_${branchId}`).emit('inventory:updated', inventoryData);
    io?.to('room_inventory').emit('inventory:updated', inventoryData);
  },
  notifyReservationCreated(reservationData: any) {
    if (reservationData?.branchId) {
      io?.to(`room_reception_${reservationData.branchId}`).emit('reservation:created', reservationData);
    }
    io?.to('room_reception').emit('reservation:created', reservationData);
  },
  notifyReservationUpdated(reservationData: any) {
    if (reservationData?.branchId) {
      io?.to(`room_reception_${reservationData.branchId}`).emit('reservation:updated', reservationData);
      io?.to(`room_admin_${reservationData.branchId}`).emit('reservation:updated', reservationData);
    }
    io?.to('room_reception').emit('reservation:updated', reservationData);
    if (reservationData?.userId) {
      io?.to(`room_customer_${reservationData.userId}`).emit('reservation:updated', reservationData);
    }
  },
  notifyTableStatusChanged(tableData: any) {
    if (tableData?.branchId) {
      io?.to(`room_reception_${tableData.branchId}`).emit('table:status_changed', tableData);
      io?.to(`room_waiter_${tableData.branchId}`).emit('table:status_changed', tableData);
      io?.to(`room_cashier_${tableData.branchId}`).emit('table:status_changed', tableData);
      io?.to(`room_admin_${tableData.branchId}`).emit('table:status_changed', tableData);
    }
    io?.emit('table:status_changed', tableData);
  },
  notifySessionTransferred(data: {
    sessionId: string;
    branchId: string;
    fromTableId: string;
    fromTableCode: string;
    toTableId: string;
    toTableCode: string;
    transferredAt: string;
  }) {
    io?.to(`room_reception_${data.branchId}`).emit('session:table_transferred', data);
    io?.to(`room_waiter_${data.branchId}`).emit('session:table_transferred', data);
    io?.to(`room_cashier_${data.branchId}`).emit('session:table_transferred', data);
    io?.to(`room_admin_${data.branchId}`).emit('session:table_transferred', data);
    io?.to(`room_table_${data.fromTableCode}`).emit('session:table_transferred', data);
    io?.to(`room_table_${data.toTableCode}`).emit('session:table_transferred', data);
  },
  notifyTableLayoutUpdated(tablesData: any) {
    io?.emit('table:layout_updated', tablesData);
  },
  notifyPaymentRequested(data: {
    sessionId: string;
    tableCode: string;
    branchId?: string | null;
    subtotal: number;
    finalAmount: number;
    guestCount?: number;
    requestedAt?: string;
  }) {
    if (data.branchId) {
      io?.to(`room_cashier_${data.branchId}`).emit('notification:request_bill', data);
    }
    io?.to('room_cashier').emit('notification:request_bill', data);
    io?.to(`room_table_${data.tableCode}`).emit('table:payment_requested', data);
  },
  notifyPaymentCompleted(data: {
    invoice: any;
    tableId: string;
    tableCode: string;
    branchId?: string | null;
    userId?: string | null;
  }) {
    // D-3: Chỉ gửi dữ liệu hóa đơn đã làm sạch (không chứa gatewayResponse/secret) và khóa phạm vi phòng theo chi nhánh
    const safeInvoice = {
      id: data.invoice?.id,
      invoiceNumber: data.invoice?.invoiceNumber,
      sessionId: data.invoice?.sessionId,
      branchId: data.branchId || null,
      tableId: data.tableId,
      tableCode: data.tableCode,
      finalAmount: data.invoice?.finalAmount !== undefined ? Number(data.invoice.finalAmount) : undefined,
      status: data.invoice?.status || 'PAID',
      paymentMethod: data.invoice?.paymentMethod,
      paidAt: data.invoice?.paidAt || new Date().toISOString(),
    };

    const tableStatusPayload = {
      tableId: data.tableId,
      code: data.tableCode,
      branchId: data.branchId || null,
      status: 'CLEANING',
    };

    if (data.branchId) {
      io?.to(`room_cashier_${data.branchId}`).emit('payment:completed', safeInvoice);
      io?.to(`room_admin_${data.branchId}`).emit('payment:completed', safeInvoice);
      io?.to(`room_cashier_${data.branchId}`).emit('table:status_changed', tableStatusPayload);
      io?.to(`room_waiter_${data.branchId}`).emit('table:status_changed', tableStatusPayload);
      io?.to(`room_reception_${data.branchId}`).emit('table:status_changed', tableStatusPayload);
      io?.to(`room_admin_${data.branchId}`).emit('table:status_changed', tableStatusPayload);
    } else {
      io?.to('room_cashier').emit('payment:completed', safeInvoice);
      io?.emit('table:status_changed', tableStatusPayload);
    }

    io?.to(`room_table_${data.tableCode}`).emit('payment:confirmed', safeInvoice);
    if (data.userId) {
      io?.to(`room_customer_${data.userId}`).emit('payment:confirmed', safeInvoice);
    }
  },
  notifyWalkInCheckin(data: {
    tableCode: string;
    branchId?: string | null;
    guestCount: number;
    guestName?: string;
    sessionId?: string;
  }) {
    const payload = {
      type: 'WALK_IN_CHECKIN',
      title: `Bàn ${data.tableCode} có khách check-in`,
      message: `Bàn ${data.tableCode} vừa có khách check-in (${data.guestCount} khách)${
        data.guestName ? ` - ${data.guestName}` : ''
      }. Vui lòng ra bàn tiếp đón và hỗ trợ gọi món!`,
      tableCode: data.tableCode,
      branchId: data.branchId || null,
      guestCount: data.guestCount,
      guestName: data.guestName || 'Khách tại bàn',
      timestamp: new Date().toISOString(),
    };
    if (data.branchId) {
      io?.to(`room_waiter_${data.branchId}`).emit('notification:walkin_checkin', payload);
      io?.to(`room_reception_${data.branchId}`).emit('notification:walkin_checkin', payload);
    }
    io?.to('room_waiter').emit('notification:walkin_checkin', payload);
    io?.to('room_reception').emit('notification:walkin_checkin', payload);
  },
  notifyCallStaff(data: { tableCode: string; branchId?: string | null; reason?: string }) {
    const payload = {
      type: 'CALL_STAFF',
      tableCode: data.tableCode.trim(),
      branchId: data.branchId || null,
      reason: data.reason || 'Khách gọi nhân viên phục vụ tại bàn',
      timestamp: new Date().toISOString(),
    };
    if (data.branchId) {
      io?.to(`room_waiter_${data.branchId}`).emit('notification:call_staff', payload);
    }
    io?.to('room_waiter').emit('notification:call_staff', payload);
  },
  notifyUserNotification(userId: string, notification: any) {
    io?.to(`room_user_${userId}`).emit('notification:new', notification);
  },
};
