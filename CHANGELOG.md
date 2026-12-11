# Nhật ký thay đổi – Quản lý tiến độ · LAS-XD 58.042 · Công ty CP TVXD Hoàng Long

## 6.0.0 – Hạng mục A: Bảo mật và nền tảng (beta 11/12/2026)

### Đã làm
- **Luật Firestore viết lại theo nguyên tắc từ chối mặc định** (`firebase/firestore.rules`):
  - chỉ phiên đăng nhập Google, email đã xác minh, đăng nhập trong 30 ngày;
  - `users/{uid}.active = false` chặn ngay mọi đọc/ghi;
  - người dùng không tự sửa vai trò / cầu được giao / vai trò PTN / trạng thái;
  - danh sách trường cho phép + kiểu + độ dài cho hồ sơ, lời mời, nhật ký, tiến độ, khóa kỳ; tài liệu PTN giới hạn số trường;
  - nhật ký: chỉ thêm, đúng người ghi, thời gian lấy từ máy chủ;
  - khóa kỳ `locks/{dự án}_{yyyy-mm}` (bắt buộc lý do): mẫu thí nghiệm và đợt thanh toán của kỳ đã khóa chỉ Quản trị sửa;
  - quản trị gốc theo UID (`adminUids`), email chỉ là dự phòng tới khi điền UID.
- **Bộ test luật** `tests/rules/firestore.rules.test.mjs` (Firebase Emulator): phiên đăng nhập, tự nâng quyền, ghi sang dự án/cầu không được giao, sửa nhật ký, đọc/ghi thanh toán khi không phải kế toán, sửa số liệu kỳ đã khóa, ma trận vai trò PTN × tập dữ liệu.
- **Đăng nhập chỉ Google**: gỡ đăng nhập/đăng ký email + mật khẩu; bỏ cơ chế trình duyệt tự thử ghi `role: 'admin'`; người có lời mời nhận đúng quyền (kể cả dự án được xem, vai trò PTN); tự đăng xuất khi lần đăng nhập gần nhất quá 30 ngày; màn hình "Tài khoản đã bị vô hiệu hóa".
- **Quản trị người dùng**: nút Vô hiệu hóa / Bật lại (bắt buộc lý do); **mời hàng loạt từ Excel** (tải mẫu, xem trước, báo lỗi từng dòng).
- **Một điểm ghi HTML duy nhất** `src/ui/html.ts`: thẻ `html\`\`` tự thoát ký tự cho mã mới, `setHTML()` lọc bằng DOMPurify cho mã cũ; thay toàn bộ 114 chỗ `innerHTML =` và 6 chỗ `insertAdjacentHTML`; ESLint chặn ghi HTML trực tiếp, `document.write`, `eval`.
- **Cấu hình theo môi trường build** (`src/config.ts`): bản chính / beta dùng cấu hình Firebase cố định, không còn máy chủ giả, chế độ "chỉ lưu trên trình duyệt" hay ô ghi đè cấu hình; bản beta có dải nhận biết.
- **App Check (reCAPTCHA v3)**: mã sẵn sàng, bật khi khai báo site key; CSP chỉ mở đúng đường dẫn `/recaptcha/` của Google.
- **Sao lưu tự động hằng tuần** (`scripts/backup.mjs`, `.github/workflows/backup.yml`, `apps-script/backup-drive.gs`): xuất toàn bộ Firestore, mã hóa AES-GCM cùng định dạng với ứng dụng, lưu Google Drive, giữ 8 bản; **Cài đặt → Khôi phục từ bản sao lưu tự động** (chỉ Quản trị, chọn tập, gõ KHÔI PHỤC, không ghi đè nhật ký).
- **CI / triển khai**: `.github/workflows/ci.yml` (lint, typecheck, test luật, build), `deploy.yml` (beta tự động, bản chính chạy tay sau khi duyệt).

### Sửa lỗi phát hiện khi rà mã
- Nút "Sửa thông tin phòng thí nghiệm" không hoạt động từ 5.40 (gọi hàm không tồn tại) – đã khôi phục.

### Quyết định và lý do
- Giữ đường dẫn dữ liệu cũ (`project/main`, `progress/*`…) trong 6.0; chuyển cấu trúc ở 6.1 kèm script migrate.
- Chưa chuyển hết template sang `html\`\``: dễ lỗi thoát ký tự hai lần; dùng DOMPurify làm lớp chặn và chuyển dần ở hạng mục C. Chi phí lọc đo được: +45 ms ở trang Nhập tiến độ (1.010 ô).
- Tự đăng xuất 30 ngày tính từ lần đăng nhập gần nhất (luật kiểm tra `auth_time`) – chặt hơn "30 ngày không dùng" nhưng luật mới kiểm tra được.
- Mục Thanh toán nhà thầu ẩn khỏi menu (tạm dừng theo yêu cầu 10/12/2026), mã giữ trong `src/ctpay*.js`.
- Cửa sổ in (phiếu, đợt thanh toán, báo cáo PTN) còn dùng `w.document.write` với dữ liệu đã `esc()` – chuyển ở hạng mục C.

### Chưa làm được trong 6.0 (cần bạn thao tác)
- Chạy bộ test luật: môi trường làm việc của Claude bị chặn tải Firestore Emulator (`storage.googleapis.com`); chạy trong GitHub Actions khi có kho riêng tư.
- Firebase staging, App Check, giới hạn khóa API, service account, Apps Script Drive, Cloudflare token – xem `docs/quan-tri-6.0.md`.
- Luật mới CHƯA triển khai lên máy chủ thật (Điểm dừng 4).
