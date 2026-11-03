import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { generateToken } from '../src/lib/jwt.js';

describe('Shift Scheduling Module (Phân ca làm việc nhân viên)', () => {
  const managerToken = generateToken({
    userId: 'usr-mgr',
    email: 'quanly@huongviet.com',
    role: 'MANAGER',
    fullName: 'Trần Thị Thu Trang',
    branchId: 'branch-001',
  });

  const waiterToken = generateToken({
    userId: 'usr-wai',
    email: 'phucvu@huongviet.com',
    role: 'WAITER',
    fullName: 'Lê Hoàng Nam',
    branchId: 'branch-001',
  });

  const customerToken = generateToken({
    userId: 'usr-cus-a',
    email: 'khachhang.a@gmail.com',
    role: 'CUSTOMER',
    fullName: 'Nguyễn Văn A',
    branchId: null,
  });

  it('Quản lý có thể lấy danh sách ca làm việc và hồ sơ nhân viên', async () => {
    const res = await request(app)
      .get('/api/v1/shifts')
      .set('Authorization', `Bearer ${managerToken}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(Array.isArray(res.body.employees)).toBe(true);
    expect(res.body.employees.length).toBeGreaterThan(0);
  });

  it('Từ chối phân ca nếu chưa đăng nhập hoặc không đủ quyền (Customer)', async () => {
    const unauthRes = await request(app)
      .post('/api/v1/shifts')
      .send({
        employeeProfileId: 'emp-03',
        shiftName: 'Ca Chiều',
        date: '2026-10-20',
        startTime: '13:00',
        endTime: '17:00',
      });
    expect(unauthRes.status).toBe(401);

    const forbiddenRes = await request(app)
      .post('/api/v1/shifts')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        employeeProfileId: 'emp-03',
        shiftName: 'Ca Chiều',
        date: '2026-10-20',
        startTime: '13:00',
        endTime: '17:00',
      });
    expect(forbiddenRes.status).toBe(403);
  });

  it('Quản lý có thể tạo ca làm việc mới thành công', async () => {
    const listRes = await request(app)
      .get('/api/v1/shifts')
      .set('Authorization', `Bearer ${managerToken}`);
    const validEmpId = listRes.body.employees?.[0]?.id || 'emp-03';

    // Sử dụng ngày ngẫu nhiên xa trong tương lai để không bị trùng với các ca đã tạo ở các lần chạy trước
    const randomDays = Math.floor(60 + Math.random() * 500);
    const uniqueDate = new Date(Date.now() + 86400000 * randomDays).toISOString().split('T')[0];
    const res = await request(app)
      .post('/api/v1/shifts')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        employeeProfileId: validEmpId,
        shiftName: 'Ca Tối Sảnh VIP',
        date: uniqueDate,
        startTime: '17:00',
        endTime: '22:00',
        notes: 'Phục vụ bàn tiệc công ty',
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.shiftName).toBe('Ca Tối Sảnh VIP');
    expect(res.body.data.employeeProfileId).toBe(validEmpId);

    // Chống trùng ca: Phân ca trùng thời gian cùng ngày cho cùng nhân viên sẽ bị lỗi 400
    const duplicateRes = await request(app)
      .post('/api/v1/shifts')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        employeeProfileId: validEmpId,
        shiftName: 'Ca Trùng Giờ',
        date: uniqueDate,
        startTime: '17:00',
        endTime: '22:00',
        notes: 'Thử phân ca trùng giờ',
      });

    expect(duplicateRes.status).toBe(400);
    expect(duplicateRes.body.message).toContain('trùng ca làm');

    // Chống giao thoa thời gian (Partial overlap): 19:00 - 23:00 giao thoa với ca 17:00 - 22:00
    const partialOverlapRes = await request(app)
      .post('/api/v1/shifts')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        employeeProfileId: validEmpId,
        shiftName: 'Ca Khác Tên Giao Thoa',
        date: uniqueDate,
        startTime: '19:00',
        endTime: '23:00',
        notes: 'Thử phân ca giao thoa giờ',
      });

    expect(partialOverlapRes.status).toBe(400);
    expect(partialOverlapRes.body.message).toContain('trùng ca làm');

    // Dọn dẹp ca vừa tạo để không làm đầy dữ liệu các lần test sau
    if (res.body?.data?.id) {
      await request(app)
        .delete(`/api/v1/shifts/${res.body.data.id}`)
        .set('Authorization', `Bearer ${managerToken}`);
    }
  });

  it('Quản lý có thể cập nhật trạng thái ca làm và hủy ca', async () => {
    const listRes = await request(app)
      .get('/api/v1/shifts')
      .set('Authorization', `Bearer ${managerToken}`);
    const validEmpId = listRes.body.employees?.[1]?.id || listRes.body.employees?.[0]?.id || 'emp-05';

    // 1. Tạo ca tạm
    const tempDate = '2026-12-01';
    const createRes = await request(app)
      .post('/api/v1/shifts')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        employeeProfileId: validEmpId,
        shiftName: 'Ca Thu Ngân Lễ',
        date: tempDate,
        startTime: '09:00',
        endTime: '15:00',
      });

    expect(createRes.status).toBe(201);
    const shiftId = createRes.body.data.id;

    // 2. Cập nhật trạng thái sang ACTIVE
    const patchRes = await request(app)
      .patch(`/api/v1/shifts/${shiftId}/status`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ status: 'ACTIVE' });

    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.status).toBe('ACTIVE');

    // 3. Hủy/Xóa ca làm
    const deleteRes = await request(app)
      .delete(`/api/v1/shifts/${shiftId}`)
      .set('Authorization', `Bearer ${managerToken}`);

    expect(deleteRes.status).toBe(200);
    expect(deleteRes.body.success).toBe(true);
  });

  it('Từ chối phân ca nếu thời gian bắt đầu và kết thúc trùng nhau hoặc định dạng sai', async () => {
    const res = await request(app)
      .post('/api/v1/shifts')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        employeeProfileId: 'emp-01',
        shiftName: 'Ca Lỗi Giờ',
        date: '2026-11-28',
        startTime: '08:00',
        endTime: '08:00',
      });

    expect(res.status).toBe(400);
    expect(res.body.message).toContain('không được trùng nhau');
  });
});
