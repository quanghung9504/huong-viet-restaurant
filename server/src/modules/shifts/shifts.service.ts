import { prisma, isDatabaseOnline, isPersistentDatabaseRequired } from '../../lib/prisma.js';
import { inMemoryDB } from '../../lib/mockData.js';
import { NotFoundError, BadRequestError, ForbiddenError } from '../../lib/errors.js';
import { recordAuditLog } from '../../lib/audit.js';
import { logger } from '../../lib/logger.js';
import { assertStaffBranchAccess } from '../../lib/branchScope.js';
import { TokenPayload } from '../../lib/jwt.js';

export function parseTimeToMinutes(timeStr: string): number {
  const [h, m] = timeStr.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function isShiftTimeConflicting(
  start1Str: string,
  end1Str: string,
  start2Str: string,
  end2Str: string
): boolean {
  let s1 = parseTimeToMinutes(start1Str);
  let e1 = parseTimeToMinutes(end1Str);
  let s2 = parseTimeToMinutes(start2Str);
  let e2 = parseTimeToMinutes(end2Str);

  if (e1 <= s1) e1 += 1440;
  if (e2 <= s2) e2 += 1440;

  return Math.max(s1, s2) < Math.min(e1, e2);
}

export class ShiftsService {
  async getEmployees(branchId?: string) {
    if (await isDatabaseOnline()) {
      try {
        const emps = await prisma.employeeProfile.findMany({
          where: branchId ? { branchId } : {},
          include: {
            user: { select: { id: true, fullName: true, email: true, phone: true, role: true } },
            branch: { select: { id: true, name: true, code: true } },
          },
        });
        if (isPersistentDatabaseRequired() || emps.length > 0) {
          return emps.map((e) => ({
            id: e.id,
            userId: e.userId,
            fullName: e.user.fullName,
            employeeCode: e.employeeCode,
            position: e.position,
            branchId: e.branchId,
            branchName: e.branch.name,
            role: e.user.role,
          }));
        }
      } catch (err: any) {
        if (isPersistentDatabaseRequired()) {
          logger.error('Prisma getEmployees failed in persistent DB mode: ' + err.message);
          throw err;
        }
        logger.warn('Prisma getEmployees fallback: ' + err.message);
      }
    } else if (isPersistentDatabaseRequired()) {
      throw new Error('Cơ sở dữ liệu PostgreSQL không khả dụng trong chế độ Persistent DB (getEmployees).');
    }

    const profiles = (inMemoryDB as any).employeeProfiles || [];
    return profiles.map((p: any) => {
      const u = inMemoryDB.users.find((user) => user.id === p.userId);
      const b = inMemoryDB.branches.find((br) => br.id === p.branchId);
      return {
        id: p.id,
        userId: p.userId,
        fullName: u?.fullName || 'Nhân viên',
        employeeCode: p.employeeCode,
        position: p.position,
        branchId: p.branchId,
        branchName: b?.name || 'Chi nhánh Quận 1',
        role: u?.role || 'STAFF',
      };
    });
  }

  async getShifts(query: {
    startDate?: string;
    endDate?: string;
    branchId?: string;
    employeeProfileId?: string;
  }) {
    const { startDate, endDate, branchId, employeeProfileId } = query;
    const parsedStart = startDate ? new Date(startDate) : undefined;
    const parsedEnd = endDate ? new Date(endDate) : undefined;
    if (parsedStart && Number.isNaN(parsedStart.getTime())) {
      throw new BadRequestError('Ngày bắt đầu lọc ca làm việc không hợp lệ');
    }
    if (parsedEnd && Number.isNaN(parsedEnd.getTime())) {
      throw new BadRequestError('Ngày kết thúc lọc ca làm việc không hợp lệ');
    }
    if (parsedStart && parsedEnd && parsedStart > parsedEnd) {
      throw new BadRequestError('Ngày bắt đầu phải trước hoặc bằng ngày kết thúc');
    }

    if (await isDatabaseOnline()) {
      try {
        const shifts = await prisma.shift.findMany({
          where: {
            ...(branchId && { employee: { branchId } }),
            ...(employeeProfileId && { employeeProfileId }),
            ...((parsedStart || parsedEnd) && {
              date: {
                ...(parsedStart ? { gte: parsedStart } : {}),
                ...(parsedEnd ? { lte: parsedEnd } : {}),
              },
            }),
          },
          include: {
            employee: {
              include: {
                user: { select: { fullName: true, email: true, phone: true } },
                branch: { select: { name: true, code: true } },
              },
            },
          },
          orderBy: [{ date: 'asc' }, { startTime: 'asc' }],
        });

        return shifts.map((s) => ({
          id: s.id,
          employeeProfileId: s.employeeProfileId,
          employeeName: s.employee.user.fullName,
          employeeCode: s.employee.employeeCode,
          position: s.employee.position,
          branchName: s.employee.branch?.name || '',
          branchId: s.employee.branchId,
          shiftName: s.shiftName,
          date: s.date.toISOString().split('T')[0],
          startTime: s.startTime,
          endTime: s.endTime,
          status: s.status,
          notes: s.notes,
          createdAt: s.createdAt,
        }));
      } catch (err: any) {
        if (isPersistentDatabaseRequired()) {
          logger.error('Prisma getShifts failed in persistent DB mode: ' + err.message);
          throw err;
        }
        logger.warn('Prisma getShifts fallback: ' + err.message);
      }
    } else if (isPersistentDatabaseRequired()) {
      throw new Error('Cơ sở dữ liệu PostgreSQL không khả dụng trong chế độ Persistent DB (getShifts).');
    }

    // In-memory fallback
    const memShifts: any[] = (inMemoryDB as any).shifts || [];
    let list = [...memShifts];

    if (query.employeeProfileId) {
      list = list.filter((s) => s.employeeProfileId === query.employeeProfileId);
    }

    if (query.startDate && query.endDate) {
      list = list.filter((s) => s.date >= query.startDate! && s.date <= query.endDate!);
    }

    return list.map((s) => {
      const emp = ((inMemoryDB as any).employeeProfiles || []).find((e: any) => e.id === s.employeeProfileId);
      const usr = inMemoryDB.users.find((u) => u.id === emp?.userId);
      const br = inMemoryDB.branches.find((b) => b.id === emp?.branchId);
      return {
        id: s.id,
        employeeProfileId: s.employeeProfileId,
        employeeName: usr?.fullName || 'Nhân viên',
        employeeCode: emp?.employeeCode || 'EMP-XXX',
        position: emp?.position || 'Nhân viên phục vụ',
        branchName: br?.name || 'Hương Việt Chi nhánh 1',
        branchId: emp?.branchId || 'branch-001',
        shiftName: s.shiftName,
        date: s.date,
        startTime: s.startTime,
        endTime: s.endTime,
        status: s.status,
        notes: s.notes,
        createdAt: s.createdAt,
      };
    });
  }

  async createShift(
    data: {
      employeeProfileId: string;
      shiftName: string;
      date: string;
      startTime: string;
      endTime: string;
      notes?: string;
    },
    callerUserId?: string,
    callerEmail?: string,
    callerUser?: TokenPayload
  ) {
    const { employeeProfileId, shiftName, date, startTime, endTime, notes } = data;

    if (!employeeProfileId || !date || !shiftName || !startTime || !endTime) {
      throw new BadRequestError('Vui lòng điền đầy đủ thông tin phân ca làm việc');
    }

    const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;
    if (!timeRegex.test(startTime) || !timeRegex.test(endTime)) {
      throw new BadRequestError('Định dạng thời gian không hợp lệ (yêu cầu định dạng HH:mm, ví dụ 08:00)');
    }

    if (startTime === endTime) {
      throw new BadRequestError('Thời gian bắt đầu và kết thúc ca làm không được trùng nhau');
    }

    const formattedDate = date.split('T')[0];

    if (callerUser && (await isDatabaseOnline())) {
      const empProfile = await prisma.employeeProfile.findUnique({
        where: { id: employeeProfileId },
        select: { id: true, branchId: true },
      });
      if (!empProfile) {
        throw new NotFoundError('Không tìm thấy hồ sơ nhân viên');
      }
      assertStaffBranchAccess(
        callerUser,
        empProfile.branchId,
        'Bạn không có quyền phân ca cho nhân viên chi nhánh khác'
      );
    }

    // Chống phân ca trùng hoặc giao thoa thời gian cho cùng 1 nhân viên
    const existingShifts = await this.getShifts({
      employeeProfileId,
      startDate: formattedDate,
      endDate: formattedDate,
    });

    const hasConflict = existingShifts.some(
      (s) =>
        s.status !== 'ABSENT' &&
        s.status !== 'CANCELLED' &&
        (s.shiftName.trim().toLowerCase() === shiftName.trim().toLowerCase() ||
          isShiftTimeConflicting(s.startTime, s.endTime, startTime, endTime))
    );

    if (hasConflict) {
      throw new BadRequestError(
        `Nhân viên này đã bị trùng ca làm (${shiftName} ${startTime}-${endTime}) vào ngày ${formattedDate}!`
      );
    }

    if (await isDatabaseOnline()) {
      try {
        const shift = await prisma.shift.create({
          data: {
            employeeProfileId,
            shiftName,
            date: new Date(formattedDate),
            startTime,
            endTime,
            notes: notes || null,
            status: 'SCHEDULED',
          },
          include: {
            employee: {
              include: {
                user: { select: { fullName: true } },
              },
            },
          },
        });

        await recordAuditLog({
          userId: callerUserId,
          userEmail: callerEmail,
          action: 'CREATE_EMPLOYEE_SHIFT',
          entity: 'Shift',
          entityId: shift.id,
          newValues: { employeeProfileId, shiftName, date: formattedDate, startTime, endTime },
        });

        return {
          id: shift.id,
          employeeProfileId: shift.employeeProfileId,
          employeeName: shift.employee.user.fullName,
          shiftName: shift.shiftName,
          date: shift.date.toISOString().split('T')[0],
          startTime: shift.startTime,
          endTime: shift.endTime,
          status: shift.status,
          notes: shift.notes,
        };
      } catch (err: any) {
        if (isPersistentDatabaseRequired()) {
          logger.error('Prisma createShift failed in persistent DB mode: ' + err.message);
          throw err;
        }
        logger.warn('Prisma createShift fallback: ' + err.message);
      }
    } else if (isPersistentDatabaseRequired()) {
      throw new Error('Cơ sở dữ liệu PostgreSQL không khả dụng trong chế độ Persistent DB (createShift).');
    }

    // In-memory fallback
    const newShift = {
      id: `shf-${Date.now()}`,
      employeeProfileId,
      shiftName,
      date: formattedDate,
      startTime,
      endTime,
      notes: notes || null,
      status: 'SCHEDULED',
      createdAt: new Date().toISOString(),
    };

    if (!(inMemoryDB as any).shifts) {
      (inMemoryDB as any).shifts = [];
    }
    (inMemoryDB as any).shifts.push(newShift);

    const emp = ((inMemoryDB as any).employeeProfiles || []).find((e: any) => e.id === employeeProfileId);
    const usr = inMemoryDB.users.find((u) => u.id === emp?.userId);

    await recordAuditLog({
      userId: callerUserId,
      userEmail: callerEmail,
      action: 'CREATE_EMPLOYEE_SHIFT',
      entity: 'Shift',
      entityId: newShift.id,
      newValues: { employeeProfileId, shiftName, date: formattedDate, startTime, endTime },
    });

    return {
      ...newShift,
      employeeName: usr?.fullName || 'Nhân viên',
    };
  }

  async updateShiftStatus(
    id: string,
    status: string,
    notes?: string,
    callerUserId?: string,
    callerEmail?: string,
    callerUser?: TokenPayload
  ) {
    const validStatuses = ['SCHEDULED', 'ACTIVE', 'COMPLETED', 'ABSENT'];
    if (!validStatuses.includes(status)) {
      throw new BadRequestError(`Trạng thái ca không hợp lệ: ${status}`);
    }

    if (await isDatabaseOnline()) {
      try {
        if (callerUser) {
          const existing = await prisma.shift.findUnique({
            where: { id },
            include: { employee: { select: { branchId: true } } },
          });
          if (!existing) throw new NotFoundError('Không tìm thấy ca làm việc');
          assertStaffBranchAccess(
            callerUser,
            existing.employee.branchId,
            'Bạn không có quyền cập nhật ca làm việc của chi nhánh khác'
          );
        }

        const updated = await prisma.shift.update({
          where: { id },
          data: {
            status,
            ...(notes !== undefined && { notes }),
          },
        });

        await recordAuditLog({
          userId: callerUserId,
          userEmail: callerEmail,
          action: 'UPDATE_SHIFT_STATUS',
          entity: 'Shift',
          entityId: id,
          newValues: { status, notes },
        });

        return updated;
      } catch (err: any) {
        if (err instanceof ForbiddenError || err instanceof NotFoundError || err instanceof BadRequestError) {
          throw err;
        }
        if (isPersistentDatabaseRequired()) {
          if (err?.code === 'P2025') throw new NotFoundError('Không tìm thấy ca làm việc');
          logger.error('Prisma updateShiftStatus failed in persistent DB mode: ' + err.message);
          throw err;
        }
        logger.warn('Prisma updateShiftStatus fallback: ' + err.message);
      }
    } else if (isPersistentDatabaseRequired()) {
      throw new Error('Cơ sở dữ liệu PostgreSQL không khả dụng trong chế độ Persistent DB (updateShiftStatus).');
    }

    const memShifts: any[] = (inMemoryDB as any).shifts || [];
    const item = memShifts.find((s) => s.id === id);
    if (!item) throw new NotFoundError('Không tìm thấy ca làm việc');

    item.status = status;
    if (notes !== undefined) item.notes = notes;

    await recordAuditLog({
      userId: callerUserId,
      userEmail: callerEmail,
      action: 'UPDATE_SHIFT_STATUS',
      entity: 'Shift',
      entityId: id,
      newValues: { status, notes },
    });

    return item;
  }

  async deleteShift(id: string, callerUserId?: string, callerEmail?: string, callerUser?: TokenPayload) {
    if (await isDatabaseOnline()) {
      try {
        if (callerUser) {
          const existing = await prisma.shift.findUnique({
            where: { id },
            include: { employee: { select: { branchId: true } } },
          });
          if (!existing) throw new NotFoundError('Không tìm thấy ca làm việc');
          assertStaffBranchAccess(
            callerUser,
            existing.employee.branchId,
            'Bạn không có quyền xóa ca làm việc của chi nhánh khác'
          );
        }

        await prisma.shift.delete({
          where: { id },
        });

        await recordAuditLog({
          userId: callerUserId,
          userEmail: callerEmail,
          action: 'DELETE_EMPLOYEE_SHIFT',
          entity: 'Shift',
          entityId: id,
        });

        return { success: true };
      } catch (err: any) {
        if (err instanceof ForbiddenError || err instanceof NotFoundError || err instanceof BadRequestError) {
          throw err;
        }
        if (isPersistentDatabaseRequired()) {
          if (err?.code === 'P2025') throw new NotFoundError('Không tìm thấy ca làm việc');
          logger.error('Prisma deleteShift failed in persistent DB mode: ' + err.message);
          throw err;
        }
        logger.warn('Prisma deleteShift fallback: ' + err.message);
      }
    } else if (isPersistentDatabaseRequired()) {
      throw new Error('Cơ sở dữ liệu PostgreSQL không khả dụng trong chế độ Persistent DB (deleteShift).');
    }

    const memShifts: any[] = (inMemoryDB as any).shifts || [];
    const idx = memShifts.findIndex((s) => s.id === id);
    if (idx !== -1) {
      memShifts.splice(idx, 1);
    }

    await recordAuditLog({
      userId: callerUserId,
      userEmail: callerEmail,
      action: 'DELETE_EMPLOYEE_SHIFT',
      entity: 'Shift',
      entityId: id,
    });

    return { success: true };
  }
}

export const shiftsService = new ShiftsService();
