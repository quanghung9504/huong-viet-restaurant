// Script test các API chỉ đọc (GET) qua HTTP thực tế trên http://localhost:5000
// Hoàn toàn KHÔNG tạo, sửa, xóa dữ liệu trên database

async function testAPIs() {
  const baseUrl = 'http://localhost:5000/api/v1';

  console.log('=== BẮT ĐẦU KIỂM TRA CÁC API CHỈ ĐỌC TRÊN HTTP SERVER ===\n');

  // 1. Health check
  const healthRes = await fetch(`${baseUrl}/health`).then((r) => r.json());
  console.log('1. Health check:', healthRes);

  // 2. Login Quản lý
  const loginManagerRes = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'quanly@huongviet.com', password: 'Admin@123456' }),
  });
  const managerData = await loginManagerRes.json();
  const managerToken = managerData.data?.token;
  console.log('2. Đăng nhập Quản lý:', {
    status: loginManagerRes.status,
    role: managerData.data?.user?.role,
    email: managerData.data?.user?.email,
    tokenReceived: !!managerToken,
  });

  // 3. Login Bồi bàn
  const loginWaiterRes = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'phucvu@huongviet.com', password: 'Admin@123456' }),
  });
  const waiterData = await loginWaiterRes.json();
  const waiterToken = waiterData.data?.token;
  console.log('3. Đăng nhập Bồi bàn:', {
    status: loginWaiterRes.status,
    role: waiterData.data?.user?.role,
    email: waiterData.data?.user?.email,
    tokenReceived: !!waiterToken,
  });

  // 4. Kiểm tra phân quyền RBAC: Bồi bàn gọi API báo cáo quản lý (/reports/summary) -> Kỳ vọng 403 Forbidden
  const forbiddenCheck = await fetch(`${baseUrl}/reports/summary`, {
    headers: { Authorization: `Bearer ${waiterToken}` },
  });
  const forbiddenBody = await forbiddenCheck.json();
  console.log('4. RBAC check (Waiter truy cập Reports Summary):', {
    status: forbiddenCheck.status,
    message: forbiddenBody.message,
    isForbidden: forbiddenCheck.status === 403,
  });

  // 5. Quản lý gọi API báo cáo tổng quan (/reports/summary) -> Kỳ vọng 200 OK
  const reportRes = await fetch(`${baseUrl}/reports/summary`, {
    headers: { Authorization: `Bearer ${managerToken}` },
  });
  const reportBody = await reportRes.json();
  const repData = reportBody.data || reportBody;
  console.log('5. Báo cáo tổng quan Dashboard Quản lý (/reports/summary):', {
    status: reportRes.status,
    todayRevenue: repData.todayRevenue,
    todayOrders: repData.todayOrders,
    totalSessions: repData.totalSessions,
    occupiedTables: repData.occupiedTables,
  });

  // 6. Quản lý gọi API dự báo doanh thu Holt-Winters (/forecasts/revenue) -> Kỳ vọng 200 OK
  const forecastRes = await fetch(`${baseUrl}/forecasts/revenue`, {
    headers: { Authorization: `Bearer ${managerToken}` },
  });
  const forecastBody = await forecastRes.json();
  const fcData = forecastBody.data || forecastBody;
  console.log('6. API Dự báo doanh thu Holt-Winters (/forecasts/revenue):', {
    status: forecastRes.status,
    totalPredictedRevenue: fcData.totalPredictedRevenue,
    forecastPointsCount: fcData.forecastPoints?.length,
    metrics: fcData.metrics,
    firstPoint: fcData.forecastPoints?.[0],
  });

  // 7. API thực đơn công khai (/menu/items) -> Kỳ vọng 200 OK
  const menuRes = await fetch(`${baseUrl}/menu/items`);
  const menuBody = await menuRes.json();
  const menuItems = menuBody.data || menuBody;
  console.log('7. Thực đơn công khai (/menu/items):', {
    status: menuRes.status,
    totalItems: Array.isArray(menuItems) ? menuItems.length : 0,
    sampleRealItems: Array.isArray(menuItems)
      ? menuItems
          .filter((m: any) => !m.code.startsWith('ITEM-'))
          .map((m: any) => `${m.code}: ${m.name} (${m.basePrice}đ)`)
      : [],
    testItemsCount: Array.isArray(menuItems)
      ? menuItems.filter((m: any) => m.code.startsWith('ITEM-')).length
      : 0,
  });

  // 8. API kho nguyên liệu (/inventory/ingredients) với quyền Quản lý
  const invRes = await fetch(`${baseUrl}/inventory/ingredients`, {
    headers: { Authorization: `Bearer ${managerToken}` },
  });
  const invBody = await invRes.json();
  const invData = invBody.data || invBody;
  console.log('8. Danh mục kho nguyên liệu (/inventory/ingredients):', {
    status: invRes.status,
    totalIngredients: Array.isArray(invData) ? invData.length : 0,
    sample: Array.isArray(invData) ? invData.slice(0, 3).map((i: any) => `${i.code}: ${i.name} (${i.currentStock} ${i.unit})`) : [],
  });

  // 9. API thẻ kho (/inventory/movements) với quyền Quản lý
  const movRes = await fetch(`${baseUrl}/inventory/movements`, {
    headers: { Authorization: `Bearer ${managerToken}` },
  });
  const movBody = await movRes.json();
  const movData = movBody.data || movBody;
  console.log('9. Lịch sử biến động kho (/inventory/movements):', {
    status: movRes.status,
    totalMovements: Array.isArray(movData) ? movData.length : 0,
    types: Array.isArray(movData) ? [...new Set(movData.map((m: any) => m.type))] : [],
  });

  console.log('\n=== HOÀN TẤT KIỂM TRA CÁC API CHỈ ĐỌC THÀNH CÔNG ===');
}

testAPIs().catch((e) => {
  console.error('Lỗi kiểm tra:', e);
  process.exit(1);
});
