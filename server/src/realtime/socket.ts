import { Server as HttpServer } from 'http';
import { Server as SocketIOServer, Socket } from 'socket.io';
import { logger } from '../lib/logger.js';

let io: SocketIOServer | null = null;

export function initSocketIO(server: HttpServer): SocketIOServer {
  io = new SocketIOServer(server, {
    cors: {
      origin: process.env.CLIENT_URL || 'http://localhost:5173',
      methods: ['GET', 'POST'],
      credentials: true,
    },
  });

  io.on('connection', (socket: Socket) => {
    logger.info(`🔌 Socket kết nối mới: ${socket.id}`);

    // Join specialized rooms
    socket.on('join:room', (roomName: string) => {
      socket.join(roomName);
      logger.info(`Socket ${socket.id} đã vào phòng: ${roomName}`);
    });

    socket.on('leave:room', (roomName: string) => {
      socket.leave(roomName);
      logger.info(`Socket ${socket.id} đã rời phòng: ${roomName}`);
    });

    // Customer at table actions
    socket.on('table:call_staff', (data: { tableCode: string; reason?: string }) => {
      logger.info(`🔔 Bàn ${data.tableCode} gọi nhân viên: ${data.reason || 'Cần hỗ trợ'}`);
      io?.to('room_waiter').emit('notification:call_staff', {
        tableCode: data.tableCode,
        reason: data.reason || 'Khách gọi nhân viên phục vụ',
        timestamp: new Date().toISOString(),
      });
    });

    socket.on('table:request_bill', (data: { tableCode: string }) => {
      logger.info(`💳 Bàn ${data.tableCode} yêu cầu thanh toán`);
      io?.to('room_cashier').emit('notification:request_bill', {
        tableCode: data.tableCode,
        timestamp: new Date().toISOString(),
      });
    });

    socket.on('disconnect', () => {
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
  notifyPaymentCompleted(invoiceData: any) {
    io?.to('room_cashier').emit('payment:completed', invoiceData);
    io?.emit('table:status_changed', { tableId: invoiceData.tableId, status: 'CLEANING' });
  },
};
