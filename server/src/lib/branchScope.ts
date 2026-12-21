import { ForbiddenError, UnauthorizedError } from './errors.js';
import { TokenPayload } from './jwt.js';

/**
 * Wave 2A (DEF-SEC-04): Kiểm tra phạm vi chi nhánh Fail-Closed cho nhân viên.
 * - Chỉ SUPER_ADMIN được phép truy cập xuyên chi nhánh.
 * - Mọi nhân viên khác (không phải SUPER_ADMIN / CUSTOMER) bắt buộc có branchId khớp chính xác.
 * - Không tin branchId từ request body/query/header.
 */
export function assertStaffBranchAccess(
  user: Pick<TokenPayload, 'role' | 'branchId'> | undefined | null,
  targetBranchId: string | null | undefined,
  message = 'Bạn không có quyền truy cập hoặc thao tác dữ liệu của chi nhánh khác'
): void {
  if (!user) {
    throw new UnauthorizedError('Vui lòng đăng nhập để thực hiện thao tác này');
  }
  if (user.role === 'SUPER_ADMIN') {
    return;
  }
  if (!user.branchId || !targetBranchId || user.branchId !== targetBranchId) {
    throw new ForbiddenError(message);
  }
}

/**
 * Xác định branchId lọc dữ liệu Fail-Closed cho các endpoint danh sách/báo cáo của nhân viên.
 * - SUPER_ADMIN: được chọn requestedBranchId (hoặc undefined để xem toàn chuỗi).
 * - Nhân viên khác: bắt buộc dùng user.branchId từ JWT; nếu null -> ném 403 ForbiddenError.
 */
export function resolveScopedBranchId(
  user: Pick<TokenPayload, 'role' | 'branchId'> | undefined | null,
  requestedBranchId?: string | null
): string | undefined {
  if (!user) {
    throw new UnauthorizedError('Vui lòng đăng nhập để thực hiện thao tác này');
  }
  if (user.role === 'SUPER_ADMIN') {
    return requestedBranchId || undefined;
  }
  if (!user.branchId) {
    throw new ForbiddenError('Tài khoản nhân viên chưa được gán chi nhánh hợp lệ');
  }
  return user.branchId;
}
