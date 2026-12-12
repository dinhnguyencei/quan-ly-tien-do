# Vận hành: phát hành, quay lại, khôi phục, hạn mức

## 1. Quy trình phát hành
1. **Phát triển:** sửa mã, rồi chạy `npm run lint`, `npx tsc --noEmit -p .`, `npm test`, `npm run coverage`.
2. **Kiểm tra trên máy:** chạy kiểm thử giao diện với `?mock=1` ở hai khổ màn hình 1440×900 và 390×844.
3. **Đẩy mã lên nhánh `ma-nguon`:** CI tự chạy lint, kiểm tra kiểu, kiểm thử đơn vị, độ phủ, kiểm thử luật trên Emulator và build.
4. **Lên beta:** build bằng `npm run build:beta`, triển khai vào `/beta`, rồi kiểm tra trên dữ liệu thật.
5. **Luật Firestore mới (nếu có):** chỉ xuất bản sau khi CI đạt toàn bộ kiểm thử luật. Quản trị dán tệp `firebase/firestore.rules` vào Firebase Console → Firestore → Rules → **Publish** (Điểm dừng 4).
6. **Lên bản chính (Điểm dừng 3):** chỉ làm khi Quản trị đồng ý.
   - Trước khi triển khai, tạo nhánh `backup-<phiên bản đang chạy>` của kho triển khai.
   - Triển khai vẫn giữ các tệp mà 2 bản trước dùng, để tab đang mở bản cũ không bị lỗi.
   - Người dùng thấy dải "Có phiên bản mới – Tải lại".
7. **Ghi `CHANGELOG.md`:** ghi phiên bản, ngày lên beta và ngày lên bản chính, và lý do nếu có quyết định riêng.

## 2. Quay lại bản trước (1 thao tác)
Kho triển khai giữ các nhánh `backup-6.9.0`, `backup-6.11.0`, `backup-6.12.0` (và các bản sau), mỗi bản phát hành chính một nhánh. Muốn quay lại bản trước:
```bash
git checkout main && git checkout backup-6.12.0 -- . ':!beta' && git commit -m "Quay lại 6.12.0" && git push
```
Cloudflare Pages tự đăng lại trong khoảng 1 phút. Luật Firestore: Firebase Console → Rules → **lịch sử** → chọn bản cũ → Publish.

## 3. Khôi phục dữ liệu
- **Sao lưu tự động:** workflow **"Sao lưu Firestore"** (`.github/workflows/sao-luu.yml` trên nhánh `main` của kho triển khai; mã lấy từ nhánh `ma-nguon`) chạy **2:00 sáng Chủ nhật hằng tuần**, hoặc bấm tay ở Actions → Sao lưu Firestore → Run workflow. Tệp được mã hóa AES-GCM, lưu vào Drive `SAO LUU QUAN LY TIEN DO` (tài khoản lasxd1229xl3qnhn), giữ 8 bản mới nhất. Nhận tệp là Apps Script **QLTD – Sao lưu Firestore** (`apps-script/backup-drive.gs`).
  - Cần 4 GitHub Secrets: `FIREBASE_SERVICE_ACCOUNT` (khóa tài khoản dịch vụ Firebase, JSON), `BACKUP_PASSWORD` (mật khẩu giải mã, ≥ 12 ký tự, cất riêng — mất là không mở được bản sao lưu), `DRIVE_WEBAPP_URL` (địa chỉ Web app), `DRIVE_WEBAPP_TOKEN` (chuỗi tạo bằng hàm `taoToken` trong Apps Script).
  - Lịch chạy của GitHub chỉ đọc nhánh mặc định, nên tệp lịch phải nằm ở `main`. Kho không có hoạt động 60 ngày thì GitHub tự tắt lịch: vào Actions bật lại.
- **Khôi phục:** tải tệp từ Drive → mở ứng dụng → **Cài đặt → Dữ liệu → Khôi phục từ bản sao lưu tự động**. Ứng dụng xem trước số tài liệu, rồi mới ghi.
- **Sao lưu tay:** **Cài đặt → Dữ liệu → Tải bản sao lưu**, tải một tệp JSON cho từng dự án.
- **Nhật ký cũ hơn 12 tháng:** **Quản trị → Nhật ký thay đổi → Giữ nhật ký 12 tháng**. Phải tải tệp Excel sao lưu xong thì mới xóa được.

## 4. Hạn mức Firestore (gói Spark miễn phí)
- **Giới hạn cả hệ thống mỗi ngày:**
  - 50.000 lượt đọc;
  - 20.000 lượt ghi;
  - 20.000 lượt xóa;
  - 1 GiB lưu trữ.
- **Mục tiêu:** 150 người hoạt động mỗi ngày dùng dưới 25.000 lượt đọc, tức khoảng 160 lượt mỗi người.
- **Theo dõi:** quản trị vào **Cài đặt → Hạn mức sử dụng Firestore** để xem:
  - số của phiên đang mở;
  - **số cả hệ thống hôm nay và hôm qua**: các máy tự cộng dồn vào `ops/usage-{ngày}`, mỗi máy tối đa 1 lần mỗi 2 giờ và khi ẩn trang;
  - **lỗi trình duyệt hôm nay**: gộp theo loại lỗi, mỗi máy ghi tối đa 5 lỗi khác nhau trong một phiên.

  Khi số dùng vượt 70% hạn mức, thẻ hiện cảnh báo đỏ.
- **Số chính xác:** Firebase Console → Firestore → tab **Usage**.

### Sắp vượt hạn mức: các bước xử lý
1. **Tìm nguồn đọc nhiều:** xem bảng "Tập dữ liệu" trong thẻ hạn mức. Thường là trang mở nhiều dự án (Báo cáo các dự án) hoặc có máy xóa bộ đệm liên tục.
2. **Giảm ngay:**
   - nhắc người dùng không bấm "Tải lại toàn bộ dữ liệu PTN";
   - tạm ẩn mục ít dùng (**Cài đặt → Mục ẩn / hiện**);
   - Báo cáo các dự án chỉ dành cho Quản trị và Ban giám đốc.
3. **Tách phòng thí nghiệm sang Firebase project miễn phí thứ hai**, khi số đọc thường xuyên trên 35.000 mỗi ngày:
   1. Tạo dự án Spark mới `tien-do-ptn`. Bật Firestore (asia-southeast1) và Google sign-in, thêm tên miền `quan-ly-tien-do.pages.dev`.
   2. Xuất bản luật phần phòng thí nghiệm cho dự án mới, gồm `staff`, `equipment`, `calibrations`, `equipmentTransfers`, `testCatalog`, `samples`, `payments`, `prices`, `tasks`, `assignments`, `ptnInfo`, `ptnAttachments`, `staffAttachments`, `auditLogs`, `locks`. Hàm `me()` phải đọc `users/{uid}` của chính dự án mới.
   3. Ứng dụng khởi tạo Firebase app thứ hai (`initializeApp(cfgPTN, 'ptn')`), đăng nhập cùng tài khoản Google. Mô-đun PTN (`ptn.js` và các tệp con) nhận `CLOUD_PTN` thay cho `CLOUD`, phần tiến độ giữ nguyên.
   4. Chuyển dữ liệu bằng công cụ sao lưu và khôi phục, theo từng tập. Đối soát số tài liệu trước và sau (Điểm dừng 2), rồi khóa ghi ở dự án cũ.
   5. Mỗi dự án có hạn mức riêng, nên tổng hạn mức tăng gấp đôi mà vẫn 0 đồng.

## 5. Lỗi thường gặp
| Hiện tượng | Xử lý |
|---|---|
| "Có phiên bản mới – Tải lại" không biến mất | Bấm Tải lại. Nếu vẫn còn, xóa dữ liệu trang (Cài đặt trình duyệt → Quyền riêng tư → Dữ liệu trang). |
| "Missing or insufficient permissions" | Tài khoản chưa được cấp quyền đúng vai trò, hoặc luật mới chưa xuất bản. Xem `docs/ma-tran-quyen.md`. |
| Ảnh không tải lên | Kiểm tra **Cài đặt → 📎 Ảnh / tệp đính kèm → Kiểm tra kết nối**. Xem `docs/anh-dinh-kem.md`. |
| Trang trắng sau khi phát hành | Quay lại bản trước (mục 2), rồi xem lỗi trình duyệt trong thẻ Hạn mức. |
