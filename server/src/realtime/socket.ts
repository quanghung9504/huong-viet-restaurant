import { Server as HttpServer } from 'http';
import { Server as SocketIOServer, Socket } from 'socket.io';
import { verifyToken, TokenPayload } from '../lib/jwt.js';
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
  const allowedOrigins = rawClientUrls.split(',').map((u) => u.trim());

  io = new SocketIOServer(server, {
    cors: {
      origin: allowedOrigins.length === 1 ? allowedOrigins[0] : allowedOrigins,
      methods: ['GET', 'POST'],
      credentials: true,
    },
  });

  // Socket authentication middleware
  io.use((socket: Socket, next) => {
    const token =
      socket.handshake.auth?.token ||
      (socket.handshake.headers?.authorization?.startsWith('Bearer ')
        ? socket.handshake.headers.authorization.split(' ')[1]
        : undefined) ||
      (socket.handshake.query?.token as string | undefined);

    if (token) {
      try {
        const decoded = verifyToken(token);
        socket.data.user = decoded;
      } catch (err) {
        logger.warn(`Socket auth token invalid for socket: ${socket.id}`);
      }
    }
    next();
  });

  io.on('connection', (socket: Socket) => {
    const authUser: TokenPayload | undefined = socket.data.user;
    logger.info(`🔌 Socket kết nối: ${socket.id} (User: ${authUser?.email || 'Khách vãng lai'}, Role: ${authUser?.role || 'ANONYMOUS'})`);

    // Secure join room
    socket.on('join:room', (roomName: string) => {
      // Check restricted staff rooms
      const requiredRoles = ROOM_ROLE_RESTRICTIONS[roomName];
      if (requiredRoles) {
        if (!authUser || !requiredRoles.includes(authUser.role)) {
          logger.warn(`🚫 Socket ${socket.id} (Role: ${authUser?.role || 'NONE'}) bị chặn vào phòng bảo mật: ${roomName}`);
          socket.emit('error:unauthorized_room', {
            room: roomName,
            message: `Bạn không có quyền tham gia phòng ${roomName}`,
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
    const handleCallStaffEvent = (data: { tableCode: string; reason?: string }) => {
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

      logger.info(`🔔 Bàn ${data.tableCode} gọi nhân viên: ${data.reason || 'Cần hỗ trợ'}`);
      io?.to('room_waiter').emit('notification:call_staff', {
        tableCode: data.tableCode.trim(),
        reason: typeof data.reason === 'string' ? data.reason.slice(0, 200) : 'Khách gọi nhân viên phục vụ',
        timestamp: new Date().toISOString(),
      });
    };

    socket.on('table:call_staff', handleCallStaffEvent);
    socket.on('call:staff', handleCallStaffEvent);

    socket.on('table:request_bill', (data: { tableCode: string; sessionId?: string }) => {
      if (!data || typeof data.tableCode !== 'string' || !data.tableCode.trim()) {
        return socket.emit('error:bad_request', { message: 'Mã bàn không hợp lệ' });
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

      const tCode = data.tableCode.trim();
      logger.info(`💳 Bàn ${tCode} gửi yêu cầu thanh toán tới thu ngân`);
      io?.to('room_cashier').emit('notification:request_bill', {
        tableCode: tCode,
        sessionId: data.sessionId,
        timestamp: new Date().toISOString(),
      });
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
  notifyKitchenNewItems(orderData: any) {
    io?.to('room_kitchen').emit('kitchen:new_item', orderData);
  },
  notifyKitchenItemUpdated(itemData: any) {
    io?.to('room_kitchen').emit('kitchen:item_updated', itemData);
    io?.to('room_waiter').emit('waiter:item_updated', itemData);
  },
  notifyReservationCreated(reservationData: any) {
    io?.to('room_reception').emit('reservation:created', reservationData);
  },
  notifyTableStatusChanged(tableData: any) {
    io?.emit('table:status_changed', tableData);
  },
  notifyTableLayoutUpdated(tablesData: any) {
    io?.emit('table:layout_updated', tablesData);
  },
  notifyPaymentRequested(data: {
    sessionId: string;
    tableCode: string;
    subtotal: number;
    finalAmount: number;
    guestCount?: number;
    requestedAt?: string;
  }) {
    io?.to('room_cashier').emit('notification:request_bill', data);
    io?.to(`room_table_${data.tableCode}`).emit('table:payment_requested', data);
  },
  notifyPaymentCompleted(data: {
    invoice: any;
    tableId: string;
    tableCode: string;
    userId?: string | null;
  }) {
    io?.to('room_cashier').emit('payment:completed', data.invoice);
    io?.to(`room_table_${data.tableCode}`).emit('payment:confirmed', data.invoice);
    if (data.userId) {
      io?.to(`room_customer_${data.userId}`).emit('payment:confirmed', data.invoice);
    }
    io?.emit('table:status_changed', { tableId: data.tableId, code: data.tableCode, status: 'CLEANING' });
  },
  notifyWalkInCheckin(data: {
    tableCode: string;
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
      guestCount: data.guestCount,
      guestName: data.guestName || 'Khách tại bàn',
      timestamp: new Date().toISOString(),
    };
    io?.to('room_waiter').emit('notification:walkin_checkin', payload);
    io?.to('room_waiter').emit('notification:call_staff', payload);
    io?.to('room_reception').emit('notification:walkin_checkin', payload);
  },
  notifyCallStaff(data: { tableCode: string; reason?: string }) {
    const payload = {
      type: 'CALL_STAFF',
      tableCode: data.tableCode.trim(),
      reason: data.reason || 'Khách gọi nhân viên phục vụ tại bàn',
      timestamp: new Date().toISOString(),
    };
    io?.to('room_waiter').emit('notification:call_staff', payload);
  },
};
