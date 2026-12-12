# Hướng dẫn Quản trị – các bước thiết lập 6.0

Làm theo thứ tự. Mỗi bước ghi rõ nơi bấm. Không gửi khóa bí mật / mật khẩu qua chat; chỉ dán vào GitHub Secrets.

## 1. Kho mã riêng tư (GitHub)
1. github.com → **New repository** → tên `quan-ly-tien-do-src` → **Private** → Create.
2. Báo Claude để cấp quyền đẩy mã cho phiên làm việc.

## 2. Dự án Firebase staging (cho /beta)
1. console.firebase.google.com → **Add project** → `tien-do-staging` → tắt Google Analytics → gói **Spark** (miễn phí).
2. **Build → Firestore Database → Create database** → vị trí `asia-southeast1` → chế độ Production.
3. **Build → Authentication → Get started → Google → Enable**.
4. **Authentication → Settings → Authorized domains → Add**: `beta.quan-ly-tien-do.pages.dev`.
5. **Project settings → Your apps → Web (</>)** → đăng ký → chép khối `firebaseConfig` gửi Claude (thông tin công khai, không phải bí mật).

## 3. Khai báo quản trị gốc theo UID
1. Firebase Console (dự án chính) → **Authentication → Users** → tìm email quản trị → chép cột **User UID**.
2. Gửi UID cho Claude để điền vào `adminUids()` trong `firebase/firestore.rules`; sau đó bỏ email dự phòng.

## 4. App Check (Fraud Defense / reCAPTCHA Enterprise)
> **Đã làm 12/12/2026**: Firebase đã khóa cách đăng ký reCAPTCHA v3 cổ điển (ô Secret key bị vô hiệu), nên dùng **Fraud Defense**. Khóa "Quan ly tien do" (tên miền `quan-ly-tien-do.pages.dev`, dự án `tien-do-9-cau`) đã đăng ký cho ứng dụng web `tien-do-cau`, TTL 7 ngày, **chưa Enforce**. Site key nằm trong `src/config.ts` (`APP_CHECK_KEY`). Không có khóa bí mật nào.
1. console.cloud.google.com → Security → **Fraud Defense → Keys** → tạo khóa Website, kiểu score, tên miền `quan-ly-tien-do.pages.dev` (bao gồm cả `/beta`). Chép **ID khóa** (site key, công khai).
2. Firebase Console → **App Check → Applications → tien-do-cau → Fraud Defense** → dán site key → TTL **7 ngày** → Save.
3. 12/12/2026: đã bật **Enforce cho Cloud Firestore** (1,5 k / 1,5 k yêu cầu hợp lệ). Tắt lại: App Check → API → Cloud Firestore → ⋮ → Unenforce. Authentication (bản thử) chưa áp dụng. Nếu bật chức năng đính kèm ảnh (apps-script/attach-drive.gs) thì script phải gửi kèm token App Check (header X-Firebase-AppCheck) khi đọc Firestore, nếu không sẽ bị từ chối. Ghi chú cũ: Sau 1 tuần xem **App Check → API → Cloud Firestore**: nếu > 95% yêu cầu "Verified" và lượt đánh giá < 5.000/tháng thì mới bấm **Enforce** (Firestore, rồi Authentication).

## 5. Giới hạn khóa API theo tên miền
> **Đã làm 12/12/2026**: Browser key có giới hạn Websites (4 địa chỉ dưới) + 25 API. Đã kiểm tra trang chính đăng nhập, tải dữ liệu bình thường. Google từng ghi nhận khóa bị gọi tới dịch vụ geocoding (ứng dụng không dùng) – nay bị chặn.
1. console.cloud.google.com → chọn dự án `tien-do-9-cau` → **APIs & Services → Credentials**.
2. Mở khóa **Browser key (auto created by Firebase)** → **Application restrictions → Websites** → thêm:
   `https://quan-ly-tien-do.pages.dev/*`, `https://*.quan-ly-tien-do.pages.dev/*`, `https://tien-do-9-cau.firebaseapp.com/*`, `http://localhost:5173/*`.
3. Save. Mở ứng dụng kiểm tra đăng nhập vẫn chạy.

## 6. Sao lưu tự động
1. Firebase Console → **Project settings → Service accounts → Generate new private key** → tải tệp JSON (giữ kín).
2. drive.google.com → tạo thư mục `SAO LUU QUAN LY TIEN DO` → chép mã thư mục (phần sau `/folders/` trên thanh địa chỉ).
3. script.google.com → **New project** → dán `apps-script/backup-drive.gs` → **Project Settings → Script properties**: `FOLDER_ID` = mã thư mục; `TOKEN` = chuỗi ngẫu nhiên ≥ 32 ký tự.
4. **Deploy → New deployment → Web app** → Execute as **Me**, Who has access **Anyone** → Deploy → chép **Web app URL**.
5. Kho `quan-ly-tien-do-src` → **Settings → Secrets and variables → Actions → New repository secret**:
   `FIREBASE_SERVICE_ACCOUNT` (dán toàn bộ nội dung JSON), `BACKUP_PASSWORD` (≥ 12 ký tự, ghi giấy cất két), `DRIVE_WEBAPP_URL`, `DRIVE_WEBAPP_TOKEN`.
6. **Actions → Sao lưu Firestore → Run workflow** để chạy thử lần đầu.
7. Khôi phục: tải tệp từ Drive → ứng dụng → **Cài đặt → Dữ liệu → Khôi phục từ bản sao lưu tự động**.

## 7. Cloudflare triển khai từ CI
> **Không cần (12/12/2026)**: Cloudflare Pages đang tự lấy nhánh `main` của kho `quan-ly-tien-do` mỗi lần đẩy mã (beta nằm ở thư mục `/beta`). Chỉ cần làm mục này nếu sau này chuyển sang triển khai bằng `wrangler` từ CI.
1. dash.cloudflare.com → **My Profile → API Tokens → Create Token → Edit Cloudflare Workers** (hoặc Custom: *Account → Cloudflare Pages → Edit*).
2. Lưu vào Secrets của kho: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` (trang chủ tài khoản Cloudflare, cột phải).

## 8. Điểm dừng 4 – việc không đảo ngược được (Claude hỏi trước từng việc)
- Triển khai luật Firestore mới lên dự án chính (sau khi CI chạy đạt toàn bộ test luật). Quay lại: dán lại tệp luật cũ trong Firebase Console → Rules → lịch sử.
- Firebase → Authentication → Sign-in method → **Email/Password → Disable** (kiểm tra trước: tab Users, cột Providers không còn ai dùng biểu tượng phong bì).
- Tạo lại kho công khai `quan-ly-tien-do` chỉ còn trang chuyển hướng; xóa 9 nhánh backup.
