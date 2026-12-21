# CHECKPOINT 5.2C — PHASE 5: BROWSER, MULTI-TAB & REAL WEBSOCKET VERIFICATION
## HỆ THỐNG QUẢN LÝ NHÀ HÀNG & ĐẶT BÀN TRỰC TUYẾN HƯƠNG VIỆT RMS

**Dự án:** Hương Việt RMS  
**Checkpoint:** 5.2C — Phase 5  
**Thời điểm kiểm toán:** 2026-12-01 20:40 ICT  
**Môi trường kiểm chứng:**
- Frontend: `http://localhost:5173` (Vite v5.4.21)
- Login: `http://localhost:5173/login`
- Backend: `http://localhost:5000` (`NODE_ENV=test`, `REQUIRE_PERSISTENT_DB=true`, `PHYSICAL_DB_GUARD === restaurant_test_db`)
- API Health: `http://localhost:5000/api/v1/health`

---

## 1. QUẢN LÝ TRÌNH DUYỆT CHROME AN TOÀN

- **Hiện trạng Chrome người dùng:** Phát hiện `14` tiến trình `chrome.exe` đang hoạt động. **Tuyệt đối không đóng Chrome cá nhân, không xóa và không chỉnh sửa profile người dùng.**
- **Phương pháp kiểm chứng cô lập:** Sử dụng `playwright-core` khởi chạy tiến trình `C:\Program Files\Google\Chrome\Application\chrome.exe` ở chế độ `headless` với `BrowserContext` tạm độc lập hoàn toàn, tự hủy sau khi kiểm tra xong.
- **Hướng dẫn bật Chrome Remote Debugging an toàn (khi cần gắn DevTools thủ công với profile riêng):**
  ```powershell
  & "C:\Program Files\Google\Chrome\Application\chrome.exe" --remote-debugging-port=9222 --user-data-dir="$env:TEMP\chrome-uat-debug-profile" "http://localhost:5173/login"
  ```
  *(Dùng thư mục `--user-data-dir` riêng trong `%TEMP%` để không ảnh hưởng profile Chrome chính.)*

---

## 2. KẾT QUẢ KIỂM TRA LOGIN UI (AUTOMATED BROWSER PASS)

| Hạng mục kiểm tra | Kết quả thực tế | Trạng thái |
| :--- | :--- | :---: |
| Truy cập `http://localhost:5173/login` | Tải trang thành công (`Đăng nhập \| Restaurant System`), hiển thị đủ ô `email` và `password` | **PASS** |
| Lỗi JavaScript / PageError / Asset (`>= 400`) | `0` lỗi JS runtime, `0` lỗi tải asset (`failedNetwork: []`) | **PASS** |
| Form Validation (mật khẩu sai) | Hiển thị cảnh báo lỗi xác thực hợp lệ trên giao diện (`invalidLoginShowsError: true`); phản hồi `401 Unauthorized` đúng chuẩn | **PASS** |
| Đăng nhập tài khoản Test (`admin@huongviet.com`) | Đăng nhập thành công và chuyển hướng đúng về `http://localhost:5173/super-admin` | **PASS** |
| Lưu trữ JWT Token | `sessionStorage.getItem('token')`: **Có** (`sessionUserRole: SUPER_ADMIN`) | **PASS** |
| Không lưu token vào `localStorage` | `localStorage.getItem('token')`: `false`, `localStorage.getItem('user')`: `false` | **PASS** |
| Không rò rỉ token trong URL | `tokenLeakedInUrl: false` | **PASS** |

---

## 3. KẾT QUẢ KIỂM TRA MULTI-TAB AUTHENTICATION (AUTOMATED BROWSER PASS)

Mở **2 tab song song (`Tab A` và `Tab B`) trong CÙNG MỘT `BrowserContext`** (chia sẻ cùng gốc origin và `localStorage`) để chứng minh tính cô lập thực sự của `sessionStorage`:

| Kịch bản kiểm tra | Kết quả thực tế | Trạng thái |
| :--- | :--- | :---: |
| Tab A đăng nhập `quanly@huongviet.com` (`MANAGER`) | Chuyển hướng `/admin`; `sessionStorage` = `MANAGER`; `GET /api/v1/auth/me` trả về `MANAGER`; `localStorage` trống | **PASS** |
| Tab B đăng nhập `bep@huongviet.com` (`CHEF`) | Chuyển hướng `/kitchen`; `sessionStorage` = `CHEF`; `GET /api/v1/auth/me` trả về `CHEF`; `localStorage` trống | **PASS** |
| Chống ghi đè chéo giữa 2 tab | Sau khi Tab B đăng nhập, Tab A vẫn giữ nguyên token & phiên `MANAGER` (`sameContextIsolation: true`) | **PASS** |
| Cô lập đăng xuất (Logout Tab A + Reload cả 2 tab) | Tab A bị xóa `sessionStorage` và chuyển về `/login`; **Tab B vẫn giữ phiên `CHEF` trên `/kitchen` (`logoutIsolationPassed: true`)** | **PASS** |
| Lỗi JS / Console khi chạy Multi-Tab | `0` lỗi (`consoleErrors: []`) | **PASS** |

*(Không thay đổi cơ chế `sessionStorage`; không dùng `localStorage` hay global shared token.)*

---

## 4. KẾT QUẢ KIỂM TRA WEBSOCKET SOCKET.IO THỰC TẾ (REAL WEBSOCKET PASS)

Kiểm chứng bằng `socket.io-client` thật kết nối trực tiếp `http://localhost:5000` với 3 tài khoản JWT thật (`bep@huongviet.com` HV-Q1, `quanly.q3@huongviet.com` HV-Q3, `phucvu@huongviet.com` HV-Q1):

| Hạng mục WebSocket | Bằng chứng thực tế | Trạng thái |
| :--- | :--- | :---: |
| Handshake & **Upgrade `polling -> websocket`** | Cả 3 client đều nâng cấp thực sự lên giao thức **`websocket`** (`upgradedTransports: { chefQ1: "websocket", mgrQ3: "websocket", waiterQ1: "websocket" }`) | **PASS** |
| Xác thực JWT trên kết nối Socket | Backend giải mã JWT từ `handshake.auth.token` và gắn `socket.data.user` hợp lệ cho cả 3 client | **PASS** |
| Join Room hợp lệ | `chefQ1` vào `room_kitchen_branch-001`, `mgrQ3` vào `room_kitchen_branch-002`, `waiterQ1` vào `room_waiter` không phát sinh lỗi | **PASS** |
| **Cô lập Chi nhánh (Branch Isolation)** | `chefQ1` (Q1) bị chặn vào `room_kitchen_branch-002` (Q3); `mgrQ3` (Q3) bị chặn vào `room_kitchen_branch-001` (Q1) — cả hai nhận `error:unauthorized_room` (`branchIsolationBlocked: true`) | **PASS** |
| **Phân quyền Room (RBAC)** | `chefQ1` bị chặn vào `room_cashier_branch-001` (`roleIsolationBlocked: true`) | **PASS** |
| **Nhận Event & Không rò rỉ sang phòng khác** | Bắn `table:call_staff` (`B04`) $\rightarrow$ `waiterQ1` (trong `room_waiter`) nhận đúng `notification:call_staff` (`eventReceivedByTargetRoom: true`); `mgrQ3` không nhận sự kiện này (`eventNotLeakedToOtherRoom: true`) | **PASS** |
| **Reconnect sau khi ngắt kết nối** | Ngắt kết nối `chefQ1` (`X2QysLSutpV3J2D6AAAF`) $\rightarrow$ kết nối lại tự động nhận ID mới (`g_oBSred9oMEAfbXAAAI`) và nâng cấp lại lên **`websocket`** | **PASS** |

---

**Phase 5 hoàn tất 100% (Automated Browser + Real WebSocket PASS).**
*(Lưu ý: Đây là kết quả xác minh tự động kỹ thuật, không thay thế cho Manual Business UAT của chủ dự án.)*
