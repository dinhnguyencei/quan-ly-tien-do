# Ảnh / tệp đính kèm – hướng dẫn triển khai (6.11)

Ảnh hiện trường, giấy chứng nhận hiệu chuẩn, bản chụp chứng chỉ, ảnh mẫu… được lưu vào **Google Drive của công ty**. Firestore chỉ lưu liên kết, tên tệp, người tải và ngày chụp. Cách này không tốn tiền: không dùng Firebase Storage (gói Spark không có), và mỗi tệp chỉ tốn 1 lượt ghi Firestore.

## Cách hoạt động

1. Trên điện thoại, người dùng bấm **📷 Chụp / chọn ảnh, PDF**. Ứng dụng nén ảnh ngay trên máy: cạnh dài tối đa 1600 px, dung lượng ≤ 300 KB. Ngày giờ chụp được lấy từ ảnh (EXIF).
2. Tệp đã nén được cất vào hàng đợi trên máy (IndexedDB). Khi mất sóng, tệp nằm chờ ở đó và hiện "⏳ chờ tải lên". Khi có mạng lại, hoặc lần mở ứng dụng sau, tệp tự được tải lên.
3. Ứng dụng gửi tệp cùng **mã xác thực ngắn hạn** (Firebase ID token, hết hạn sau 1 giờ) của chính người đang đăng nhập tới Apps Script của công ty.
4. Apps Script kiểm tra mã với Google. Mã giả hoặc đã hết hạn thì bị từ chối. Script đọc hồ sơ người dùng (đã duyệt, đang hoạt động, không phải Ban giám đốc), rồi lưu tệp vào Drive theo cây thư mục:
   `Thư mục gốc / Dự án / Cấu kiện | Thiết bị | Nhân sự | Phép thử / Công trình / Mã`
5. Ứng dụng ghi bản ghi liên kết vào Firestore. Luật Firestore kiểm tra từng quyền:
   - **Cấu kiện:** người nhập liệu được giao dự án / công trình.
   - **Thiết bị, mẫu:** Trưởng PTN và thí nghiệm viên.
   - **Chứng chỉ nhân sự:** chỉ Trưởng PTN được xem và thêm.

   Bản ghi chỉ được thêm mới, không sửa được. **Gỡ** là xóa mềm: tệp vẫn còn trên Drive. Chỉ người tải lên hoặc người quản lý mới gỡ được.

Trong mã nguồn không có mật khẩu hay khóa bí mật nào. Apps Script chạy bằng tài khoản Google công ty, và chỉ tài khoản này ghi được vào thư mục.

## Các bước triển khai (khoảng 10 phút, làm 1 lần)

1. **Tạo thư mục gốc.** Đăng nhập Google Drive bằng **tài khoản công ty**. Tạo thư mục, ví dụ `Ảnh hiện trường – Quản lý tiến độ`, rồi mở nó. Chép **mã thư mục**, tức phần cuối của địa chỉ sau `/folders/`.
2. **Tạo Apps Script.** Vào https://script.google.com → **Dự án mới**. Đặt tên `QLTD – Đính kèm`. Xóa mã mẫu, dán toàn bộ nội dung tệp `apps-script/attach-drive.gs`, rồi bấm **Lưu**.
3. **Đặt Script properties.** Vào **Project Settings** (bánh răng) → mục **Script properties** → **Add script property**, thêm:
   | Thuộc tính | Giá trị |
   |---|---|
   | `ROOT_FOLDER_ID` | mã thư mục ở bước 1 |
   | `FIREBASE_API_KEY` | `apiKey` trong cấu hình Firebase của ứng dụng (Firebase Console → Project settings → Your apps). Đây là khóa công khai, đã có trong trang web. |
   | `PROJECT_ID` | `tien-do-9-cau` |
   | `SHARE` | `link` (mặc định) hoặc `private` – xem phần **Chia sẻ** bên dưới |
4. **Triển khai (Deploy).** Bấm **Deploy → New deployment** → chọn loại **Web app**.
   - **Execute as:** *Me* (tài khoản công ty)
   - **Who has access:** *Anyone*. Ai cũng gọi được địa chỉ này, nhưng không có mã xác thực hợp lệ của người đã duyệt thì không ghi được gì.

   Bấm **Deploy**, rồi **Authorize access** để cho phép script dùng Drive và gọi Google. Sau đó chép **Web app URL**, có dạng `https://script.google.com/macros/s/…/exec`.
5. **Bật trong ứng dụng.** Đăng nhập ứng dụng bằng tài khoản quản trị hệ thống → **Cài đặt** → thẻ **📎 Ảnh / tệp đính kèm** → dán địa chỉ → **Kiểm tra kết nối** → thấy "✔ Kết nối được" → **Lưu**.

Khi sửa mã script về sau: **Deploy → Manage deployments → ✎ → Version: New version**. Cách này giữ nguyên địa chỉ, không phải dán lại.

## Chia sẻ

- `SHARE = link` (mặc định): ai có liên kết thì xem được tệp. Ảnh thu nhỏ hiện ngay trong ứng dụng cho mọi người được phép xem hồ sơ. Liên kết rất dài, không đoán được, và chỉ người xem được hồ sơ trong ứng dụng mới thấy.
- `SHARE = private`: chỉ những người được chia sẻ thư mục gốc trên Drive mới mở được tệp. Ảnh thu nhỏ sẽ không hiện với người khác. Nên dùng cách này nếu muốn giữ kín bản chụp chứng chỉ nhân sự. Có thể đặt thư mục con `Nhân sự` thành riêng tư trên Drive.

## Giới hạn miễn phí

- **Apps Script (tài khoản Google thường):** khoảng 20.000 lượt gọi mỗi ngày, tổng thời gian chạy 90 phút mỗi ngày. Mỗi lần tải lên mất khoảng 1–2 giây, tức dư cho hàng nghìn ảnh mỗi ngày.
- **Drive:** dùng dung lượng của tài khoản công ty. Mỗi ảnh khoảng 250 KB, nên 15 GB chứa được khoảng 60.000 ảnh.
- **Firestore:** mỗi tệp tốn 1 lượt ghi. Mỗi lần mở khung đính kèm tốn 1 lượt đọc, và danh sách được giữ 1 phút trên máy.

## Chính sách bảo mật trang (CSP)

Trang web phải cho phép kết nối tới `https://script.google.com` và `https://script.googleusercontent.com`, và cho phép hiện ảnh từ `https://drive.google.com`. Việc này nằm trong tệp `_headers` ở thư mục gốc, áp dụng cho cả trang chính lẫn bản beta. Nếu chưa đổi, nút **Kiểm tra kết nối** sẽ báo lỗi.

## Gỡ bỏ / tắt

- Xóa địa chỉ ở **Cài đặt → 📎 Ảnh / tệp đính kèm** rồi bấm **Lưu**: chức năng tắt ngay, các tệp đã tải vẫn còn trên Drive.
- Muốn chặn hoàn toàn: vào Apps Script → **Deploy → Manage deployments → Archive**.
