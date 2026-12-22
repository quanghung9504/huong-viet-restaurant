import { prisma, isPersistentDatabaseRequired } from '../../lib/prisma.js';
import { inMemoryDB } from '../../lib/mockData.js';
import { NotFoundError, BadRequestError, UnauthorizedError, ForbiddenError, ConflictError } from '../../lib/errors.js';
import { realtimeEvents } from '../../realtime/socket.js';
import { logger } from '../../lib/logger.js';
import { TokenPayload } from '../../lib/jwt.js';
import { invoiceService } from '../invoices/invoice.service.js';
import { assertStaffBranchAccess, resolveScopedBranchId } from '../../lib/branchScope.js';
import { isTableOccupiedInReservations } from '../reservations/reservation.service.js';

export class SessionService {
  /**
   * Lấy chi tiết phiên phục vụ tại bàn với cơ chế kiểm tra quyền sở hữu IDOR
   * - Nhân viên (WAITER, CASHIER, CHEF, RECEPTIONIST, MANAGER, SUPER_ADMIN): Được xem để phục vụ/chế biến
   * - Khách hàng (CUSTOMER): Chỉ được xem chi tiết bàn của chính mình
   * - Khách chưa đăng nhập: Không được xem chi tiết món ăn, đơn hàng, hóa đơn của bàn khác
   */
  async getSessionByTable(
    tableCode: string,
    user?: TokenPayload,
    sessionToken?: string,
    branchId?: string
  ) {
    const isStaff = user && ['WAITER', 'CASHIER', 'CHEF', 'RECEPTIONIST', 'MANAGER', 'SUPER_ADMIN'].includes(user.role);

    try {
      // Nếu khách quét QR mang theo sessionToken hợp lệ, ưu tiên tìm đúng phiên đang mở của token đó để tránh trùng mã bàn giữa các chi nhánh
      if (!isStaff && sessionToken) {
        const sessionByToken = await prisma.serviceSession.findFirst({
          where: {
            sessionToken,
            status: { in: ['OPEN', 'PAYMENT_PENDING'] },
            table: { code: { equals: tableCode, mode: 'insensitive' } },
          },
          include: {
            table: { include: { area: true, branch: { select: { id: true, name: true, code: true } } } },
            reservation: true,
            orders: {
              include: { orderItems: true },
              orderBy: { createdAt: 'desc' },
            },
            invoice: true,
          },
        });
        if (sessionByToken) {
          if (sessionByToken.table?.status === 'MAINTENANCE') {
            throw new BadRequestError(`Bàn ${tableCode} hiện đang trong quá trình bảo trì, không thể phục vụ`);
          }
          return sessionByToken;
        }
      }

      const scopedBranchId = isStaff ? resolveScopedBranchId(user) : branchId;
      const table = await prisma.restaurantTable.findFirst({
        where: {
          code: { equals: tableCode, mode: 'insensitive' },
          ...(scopedBranchId ? { branchId: scopedBranchId } : {}),
        },
      });
      if (!table) throw new NotFoundError(`Không tìm thấy bàn ${tableCode}`);

      if (isStaff) {
        assertStaffBranchAccess(user, table.branchId, `Bạn không có quyền truy cập bàn ${tableCode} của chi nhánh khác`);
      }

      if (table.status === 'MAINTENANCE') {
        throw new BadRequestError(`Bàn ${tableCode} hiện đang trong quá trình bảo trì, không thể phục vụ`);
      }

      let session = await prisma.serviceSession.findFirst({
        where: { tableId: table.id, status: { in: ['OPEN', 'PAYMENT_PENDING'] } },
        include: {
          table: true,
          reservation: true,
          orders: {
            include: { orderItems: true },
            orderBy: { createdAt: 'desc' },
          },
          invoice: true,
        },
      });

      // Nếu bàn chưa có phiên đang mở
      if (!session) {
        // Chỉ nhân viên mới được phép tự động mở phiên thử nghiệm nếu không có reservation
        if (isStaff) {
          session = await prisma.serviceSession.create({
            data: {
              branchId: table.branchId,
              tableId: table.id,
              openedById: user?.userId || (await prisma.user.findFirst({ where: { role: 'WAITER' } }))?.id || '',
              guestCount: 2,
              status: 'OPEN',
            },
            include: {
              table: true,
              reservation: true,
              orders: { include: { orderItems: true } },
              invoice: true,
            },
          });
          await prisma.restaurantTable.update({
            where: { id: table.id },
            data: { status: 'OCCUPIED' },
          });
          realtimeEvents.notifyTableStatusChanged({ id: table.id, code: table.code, status: 'OCCUPIED' });
          return session;
        }

        // Với khách hàng: Trả về null khi bàn chưa mở phiên
        return null;
      }

      // Kiểm tra bảo mật IDOR nếu người xem không phải nhân viên nội bộ
      if (!isStaff) {
        const hasValidQrToken = Boolean(sessionToken && session.sessionToken === sessionToken);
        if (!hasValidQrToken) {
          if (user && user.role === 'CUSTOMER') {
            const isOwner =
              session.openedById === user.userId ||
              (session.reservation && session.reservation.userId === user.userId);

            if (!isOwner) {
              throw new ForbiddenError(
                `Bàn ${tableCode} hiện đang phục vụ khách hàng khác. Quý khách chỉ có thể xem chi tiết bàn phục vụ của mình.`
              );
            }
          } else if (sessionToken) {
            throw new ForbiddenError('Mã QR của bàn không hợp lệ hoặc phiên phục vụ đã kết thúc.');
          } else {
            throw new UnauthorizedError('Vui lòng đăng nhập để xem chi tiết phiên phục vụ và gọi món tại bàn.');
          }
        }
      }

      return session;
    } catch (err: any) {
      if (err instanceof NotFoundError || err instanceof BadRequestError || err instanceof ForbiddenError || err instanceof UnauthorizedError) {
        throw err;
      }
      if (isPersistentDatabaseRequired()) {
        logger.error('Prisma getSessionByTable failed in persistent DB mode: ' + err.message);
        throw err;
      }
      logger.warn('Prisma get session by table fallback: ' + err.message);
    }

    // In-memory fallback
    const tbl = inMemoryDB.tables.find((t) => t.code.toUpperCase() === tableCode.toUpperCase());
    if (!tbl) throw new NotFoundError(`Không tìm thấy bàn ${tableCode}`);

    if (tbl.status === 'MAINTENANCE') {
      throw new BadRequestError(`Bàn ${tableCode} hiện đang trong quá trình bảo trì, không thể phục vụ`);
    }

    let session: any = inMemoryDB.sessions.find(
      (s) => s.tableId === tbl.id && (s.status === 'OPEN' || s.status === 'PAYMENT_PENDING')
    );

    if (!session) {
      if (isStaff) {
        session = {
          id: `ses-${Date.now()}`,
          branchId: tbl.branchId,
          tableId: tbl.id,
          reservationId: null,
          openedById: user?.userId || 'usr-wai',
          sessionToken: `token-${tbl.code}-${Date.now()}`,
          status: 'OPEN',
          guestCount: 2,
          openedAt: new Date().toISOString(),
          closedAt: null,
        };
        inMemoryDB.sessions.push(session);
        tbl.status = 'OCCUPIED';
        realtimeEvents.notifyTableStatusChanged({ id: tbl.id, code: tbl.code, status: 'OCCUPIED' });
      } else {
        return null;
      }
    }

    // Kiểm tra quyền sở hữu in-memory
    if (!isStaff) {
      const hasValidQrToken = Boolean(sessionToken && session.sessionToken === sessionToken);
      if (!hasValidQrToken) {
        if (user && user.role === 'CUSTOMER') {
          const isOwner = session.openedById === user.userId;
          if (!isOwner) {
            throw new ForbiddenError(
              `Bàn ${tableCode} hiện đang phục vụ khách hàng khác. Quý khách chỉ có thể xem chi tiết bàn phục vụ của mình.`
            );
          }
        } else if (sessionToken) {
          throw new ForbiddenError('Mã QR của bàn không hợp lệ hoặc phiên phục vụ đã kết thúc.');
        } else {
          throw new UnauthorizedError('Vui lòng đăng nhập để xem chi tiết phiên phục vụ và gọi món tại bàn.');
        }
      }
    }

    const orders = inMemoryDB.orders.filter((o) => o.sessionId === session!.id);
    return {
      ...session,
      table: tbl,
      orders,
    };
  }

  /**
   * Lấy phiên phục vụ đang hoạt động của chính khách hàng đang đăng nhập
   */
  async getMyActiveSession(userId: string) {
    try {
      const session = await prisma.serviceSession.findFirst({
        where: {
          status: { in: ['OPEN', 'PAYMENT_PENDING'] },
          OR: [
            { openedById: userId },
            { reservation: { userId } },
          ],
        },
        include: {
          table: { include: { area: true } },
          reservation: true,
          orders: {
            include: { orderItems: true },
            orderBy: { createdAt: 'desc' },
          },
          invoice: true,
        },
      });

      return session || null;
    } catch (err: any) {
      if (isPersistentDatabaseRequired()) {
        logger.error('Prisma getMyActiveSession failed in persistent DB mode: ' + err.message);
        throw err;
      }
      logger.warn('Prisma get my active session fallback: ' + err.message);
    }

    // In-memory fallback
    const memSession = inMemoryDB.sessions.find(
      (s) => (s.status === 'OPEN' || s.status === 'PAYMENT_PENDING') && s.openedById === userId
    );
    if (!memSession) return null;

    const tbl = inMemoryDB.tables.find((t) => t.id === memSession.tableId);
    const orders = inMemoryDB.orders.filter((o) => o.sessionId === memSession.id);
    return {
      ...memSession,
      table: tbl ? { ...tbl, area: inMemoryDB.areas.find((a) => a.id === tbl.areaId) } : null,
      orders,
    };
  }

  /**
   * Khách đến trực tiếp, chưa đặt trước -> nhận bàn trống để bắt đầu gọi món
   * Kiểm tra an toàn:
   * 1. Số lượng khách phải là số nguyên dương và không vượt quá sức chứa của bàn.
   * 2. Khách không được mở nhiều phiên phục vụ cùng lúc tại các bàn khác nhau.
   * 3. Cơ chế Idempotency: nếu cùng khách gửi lại yêu cầu cho cùng bàn thì trả về phiên hiện tại.
   * 4. Kiểm tra bàn không có đặt chỗ hợp lệ trùng thời gian (trong khung ±90 phút).
   * 5. Dùng Transaction nguyên tử (Atomic Update) chống Race Condition khi nhiều khách cùng nhận 1 bàn.
   * 6. Chỉ phát sự kiện Socket.IO SAU KHI Transaction commit thành công.
   */
  async requestWalkInSession(params: { branchId?: string; tableCode: string; guestCount: number; userId: string }) {
    const { tableCode, guestCount, userId } = params;

    // 1. Kiểm tra tính hợp lệ của số lượng khách
    if (typeof guestCount !== 'number' || !Number.isInteger(guestCount) || guestCount <= 0) {
      throw new BadRequestError('Số lượng khách phải là số nguyên dương lớn hơn 0');
    }

    try {
      // DEF-OPS-02: Lọc chính xác theo branchId nếu được truyền để tránh nhầm bàn trùng code giữa Q1 và Q3
      const table = await prisma.restaurantTable.findFirst({
        where: {
          code: tableCode,
          ...(params.branchId ? { branchId: params.branchId } : {}),
        },
        include: { area: true },
      });
      if (!table) throw new NotFoundError(`Không tìm thấy bàn ${tableCode}`);

      // Kiểm tra sức chứa bàn
      if (guestCount > table.capacity) {
        throw new BadRequestError(
          `Số lượng khách (${guestCount} người) vượt quá sức chứa tối đa của bàn ${tableCode} (${table.capacity} chỗ)`
        );
      }

      // 2. Kiểm tra khách hàng đã có phiên phục vụ đang hoạt động chưa (Single Active Session & Idempotency)
      const existingSession = await prisma.serviceSession.findFirst({
        where: {
          openedById: userId,
          status: { in: ['OPEN', 'PAYMENT_PENDING'] },
        },
        include: {
          table: true,
          orders: { include: { orderItems: true } },
        },
      });

      if (existingSession) {
        // Idempotency: nếu cùng 1 khách gửi lại yêu cầu check-in cho chính bàn đó (ví dụ click đúp hoặc retry mạng)
        if (existingSession.table?.code.toUpperCase() === tableCode.toUpperCase()) {
          return existingSession;
        }
        throw new BadRequestError(
          `Quý khách hiện đang có một phiên phục vụ tại Bàn ${existingSession.table?.code}. Vui lòng tiếp tục gọi món tại bàn của mình hoặc hoàn tất thanh toán trước khi mở bàn mới.`
        );
      }

      // 3. Kiểm tra trạng thái bàn khả dụng
      if (table.status !== 'AVAILABLE') {
        const statusDesc =
          table.status === 'OCCUPIED'
            ? 'có khách ngồi'
            : table.status === 'CLEANING'
            ? 'đang dọn dẹp'
            : table.status === 'RESERVED'
            ? 'đã được đặt trước'
            : 'không sẵn sàng';
        throw new BadRequestError(`Bàn ${tableCode} hiện đang ${statusDesc}. Vui lòng chọn bàn trống khác.`);
      }

      // 3. Kiểm tra đặt trước trùng giờ (DEF-OPS-02: đối sánh chính xác ID thay vì substring contains + buffer 15 phút)
      const now = new Date();
      const bufferMs = 15 * 60 * 1000;
      const walkInStartMs = now.getTime();
      const walkInEndMs = walkInStartMs + 90 * 60 * 1000;

      const resCandidates = await prisma.reservation.findMany({
        where: {
          branchId: table.branchId,
          status: { in: ['CONFIRMED', 'PENDING'] },
          reservationTime: {
            gte: new Date(walkInStartMs - 4 * 3600 * 1000),
            lte: new Date(walkInEndMs + bufferMs),
          },
        },
        select: {
          id: true,
          tableId: true,
          mergedTableIds: true,
          reservationTime: true,
          durationMinutes: true,
        },
      });

      const overlappingCandidates = resCandidates.filter((r) => {
        const rStart = new Date(r.reservationTime).getTime();
        const rEnd = rStart + (r.durationMinutes || 90) * 60 * 1000;
        return walkInStartMs < rEnd + bufferMs && walkInEndMs + bufferMs > rStart;
      });

      const overlappingRes = isTableOccupiedInReservations(table.id, overlappingCandidates);

      if (overlappingRes) {
        throw new BadRequestError(
          `Bàn ${tableCode} đã có lịch đặt trước (được giữ chỗ) trong khung giờ này. Vui lòng chọn bàn khác hoặc liên hệ lễ tân để được hỗ trợ.`
        );
      }

      // 4. Transaction nguyên tử chống tranh chấp đồng thời (Race Condition Protection)
      const newSession = await prisma.$transaction(async (tx) => {
        // Cập nhật trạng thái bàn nguyên tử có điều kiện
        const updateResult = await tx.restaurantTable.updateMany({
          where: {
            id: table.id,
            status: 'AVAILABLE',
          },
          data: {
            status: 'OCCUPIED',
          },
        });

        if (updateResult.count === 0) {
          throw new BadRequestError(
            `Bàn ${tableCode} vừa được khách khác nhận hoặc không còn ở trạng thái sẵn sàng. Vui lòng chọn bàn khác.`
          );
        }

        // Đảm bảo không có session nào đang hoạt động trên bàn này
        const tableActiveSession = await tx.serviceSession.findFirst({
          where: {
            tableId: table.id,
            status: { in: ['OPEN', 'PAYMENT_PENDING'] },
          },
        });

        if (tableActiveSession) {
          throw new BadRequestError(`Bàn ${tableCode} hiện đang có phiên phục vụ đang hoạt động.`);
        }

        return await tx.serviceSession.create({
          data: {
            branchId: table.branchId,
            tableId: table.id,
            openedById: userId,
            guestCount,
            status: 'OPEN',
          },
          include: {
            table: true,
            orders: { include: { orderItems: true } },
          },
        });
      });

      // 5. Phát Realtime Events SAU KHI Transaction đã commit thành công 100%
      realtimeEvents.notifyTableStatusChanged({
        id: table.id,
        code: table.code,
        status: 'OCCUPIED',
      });

      let guestName = 'Khách tại bàn';
      try {
        const u = await prisma.user.findUnique({
          where: { id: userId },
          select: { fullName: true },
        });
        if (u?.fullName) guestName = u.fullName;
      } catch {}

      realtimeEvents.notifyWalkInCheckin({
        tableCode: table.code,
        branchId: table.branchId,
        guestCount,
        guestName,
        sessionId: newSession.id,
      });

      return newSession;
    } catch (err: any) {
      if (
        err instanceof BadRequestError ||
        err instanceof NotFoundError ||
        err instanceof ConflictError ||
        err instanceof ForbiddenError
      ) {
        throw err;
      }
      if (isPersistentDatabaseRequired()) {
        logger.error('Prisma requestWalkInSession failed in persistent DB mode: ' + err.message);
        throw err;
      }
      logger.warn('Prisma request walk in session fallback: ' + err.message);
    }

    // In-memory fallback
    const tbl = inMemoryDB.tables.find((t) => t.code.toUpperCase() === tableCode.toUpperCase());
    if (!tbl) throw new NotFoundError(`Không tìm thấy bàn ${tableCode}`);

    if (guestCount > tbl.capacity) {
      throw new BadRequestError(`Số lượng khách (${guestCount} người) vượt quá sức chứa của bàn (${tbl.capacity} chỗ)`);
    }

    if (tbl.status !== 'AVAILABLE') {
      throw new BadRequestError(`Bàn ${tableCode} không ở trạng thái sẵn sàng`);
    }

    const memActiveSession = inMemoryDB.sessions.find(
      (s) => s.openedById === userId && (s.status === 'OPEN' || s.status === 'PAYMENT_PENDING')
    );
    if (memActiveSession) {
      if (memActiveSession.tableId === tbl.id) return { ...memActiveSession, table: tbl, orders: [] };
      throw new BadRequestError('Quý khách hiện đang có phiên phục vụ tại bàn khác');
    }

    const memSession = {
      id: `ses-${Date.now()}`,
      branchId: tbl.branchId,
      tableId: tbl.id,
      reservationId: null,
      openedById: userId,
      sessionToken: `token-${tbl.code}-${Date.now()}`,
      status: 'OPEN' as const,
      guestCount,
      openedAt: new Date().toISOString(),
      closedAt: null,
    };
    inMemoryDB.sessions.push(memSession);
    tbl.status = 'OCCUPIED';

    realtimeEvents.notifyTableStatusChanged({ id: tbl.id, code: tbl.code, status: 'OCCUPIED' });
    realtimeEvents.notifyWalkInCheckin({
      tableCode: tbl.code,
      branchId: tbl.branchId,
      guestCount,
      guestName: 'Khách hàng',
      sessionId: memSession.id,
    });
    return { ...memSession, table: tbl, orders: [] };
  }

  /**
   * Khách hàng gửi yêu cầu thanh toán tới thu ngân (hỗ trợ đăng nhập hoặc sessionToken QR hợp lệ)
   */
  async requestPayment(sessionId: string, user?: TokenPayload, sessionToken?: string) {
    if (!user && !sessionToken) {
      throw new UnauthorizedError('Token xác thực không được cung cấp');
    }

    try {
      const session = await prisma.serviceSession.findUnique({
        where: { id: sessionId },
        include: { table: true, reservation: true },
      });
      if (!session) throw new NotFoundError('Không tìm thấy phiên phục vụ');

      const hasValidQrToken = Boolean(sessionToken && session.sessionToken === sessionToken);

      if (user && user.role !== 'CUSTOMER') {
        assertStaffBranchAccess(
          user,
          session.branchId,
          'Bạn không có quyền yêu cầu thanh toán cho phiên phục vụ của chi nhánh khác'
        );
      } else if (!hasValidQrToken) {
        if (user && user.role === 'CUSTOMER') {
          const isOwner =
            session.openedById === user.userId ||
            (session.reservation && session.reservation.userId === user.userId);
          if (!isOwner) {
            throw new ForbiddenError('Bạn không có quyền yêu cầu thanh toán cho phiên phục vụ này');
          }
        } else {
          throw new ForbiddenError('Mã QR của bàn không hợp lệ hoặc phiên phục vụ đã kết thúc');
        }
      }

      if (session.status === 'CLOSED') {
        throw new BadRequestError('Phiên phục vụ tại bàn này đã thanh toán và đóng');
      }

      // Kiểm tra phiên phải có ít nhất 1 món hợp lệ chưa hủy mới được yêu cầu thanh toán
      const activeItemsCount = await prisma.orderItem.count({
        where: {
          order: { sessionId },
          status: { not: 'CANCELLED' },
        },
      });
      if (activeItemsCount === 0) {
        throw new BadRequestError('Không thể yêu cầu thanh toán cho phiên bàn chưa gọi món nào');
      }

      // Cập nhật trạng thái session sang PAYMENT_PENDING
      const updated = await prisma.serviceSession.update({
        where: { id: sessionId },
        data: { status: 'PAYMENT_PENDING' },
        include: { table: true },
      });

      const bill = await invoiceService.calculateBill(sessionId);

      // Phát realtime thông báo tới thu ngân và bàn
      realtimeEvents.notifyPaymentRequested({
        sessionId,
        tableCode: session.table.code,
        branchId: session.branchId,
        subtotal: bill.subtotal,
        finalAmount: bill.finalAmount,
        guestCount: session.guestCount,
        requestedAt: new Date().toISOString(),
      });

      return {
        success: true,
        message: 'Đã gửi yêu cầu thanh toán tới quầy thu ngân thành công. Vui lòng chờ thu ngân xử lý.',
        session: updated,
        bill,
      };
    } catch (err: any) {
      if (err instanceof NotFoundError || err instanceof BadRequestError || err instanceof ForbiddenError) throw err;
      if (isPersistentDatabaseRequired()) {
        logger.error('Prisma requestPayment failed in persistent DB mode: ' + err.message);
        throw err;
      }
      logger.warn('Prisma request payment fallback: ' + err.message);
    }

    // In-memory fallback
    const memSession: any = inMemoryDB.sessions.find((s) => s.id === sessionId);
    if (!memSession) throw new NotFoundError('Không tìm thấy phiên phục vụ');
    memSession.status = 'PAYMENT_PENDING';
    const tbl = inMemoryDB.tables.find((t) => t.id === memSession.tableId);
    const bill = await invoiceService.calculateBill(sessionId);

    realtimeEvents.notifyPaymentRequested({
      sessionId,
      tableCode: tbl?.code || 'B01',
      branchId: memSession.branchId || tbl?.branchId || null,
      subtotal: bill.subtotal,
      finalAmount: bill.finalAmount,
      guestCount: memSession.guestCount,
      requestedAt: new Date().toISOString(),
    });

    return {
      success: true,
      message: 'Đã gửi yêu cầu thanh toán tới quầy thu ngân thành công',
      session: memSession,
      bill,
    };
  }

  async callStaff(tableCode: string, reason?: string, branchId?: string) {
    if (!tableCode || typeof tableCode !== 'string') {
      throw new BadRequestError('Mã bàn không hợp lệ');
    }

    let tblCode = '';
    let tblBranchId: string | null = null;
    const dbTbl = await prisma.restaurantTable.findFirst({
      where: {
        code: { equals: tableCode, mode: 'insensitive' },
        ...(branchId ? { branchId } : {}),
      },
    });

    if (dbTbl) {
      tblCode = dbTbl.code;
      tblBranchId = dbTbl.branchId;
    } else {
      if (isPersistentDatabaseRequired()) {
        throw new NotFoundError('Bàn không tồn tại');
      }
      const memTbl = inMemoryDB.tables.find(
        (t) =>
          t.code.toUpperCase() === tableCode.toUpperCase() &&
          (!branchId || t.branchId === branchId)
      );
      if (!memTbl) throw new NotFoundError('Bàn không tồn tại');
      tblCode = memTbl.code;
      tblBranchId = memTbl.branchId || null;
    }

    const cleanReason = reason && typeof reason === 'string'
      ? reason.trim().slice(0, 200)
      : 'Khách gọi nhân viên phục vụ tại bàn';

    realtimeEvents.notifyCallStaff({
      tableCode: tblCode,
      branchId: tblBranchId,
      reason: cleanReason,
    });

    return {
      success: true,
      message: `Đã gửi yêu cầu gọi nhân viên tới quầy phục vụ cho bàn ${tblCode}`,
    };
  }
}

export const sessionService = new SessionService();
