# Hướng dẫn Quản trị (từ bản 6.16)

Tài liệu này dành cho tài khoản Quản trị. Phần thiết lập ban đầu (Firebase staging, App Check, sao lưu, Cloudflare) nằm trong `docs/quan-tri-6.0.md`.

## Mời người dùng
1. Vào **Quản trị → Người dùng và phân quyền** và nhập email Gmail.
2. Chọn vai trò:
   - **Nhập liệu**: tích các cầu, ống hầm hoặc đoạn đường người đó được nhập;
   - **Chỉ xem**;
   - **Ban giám đốc**;
   - **Quản trị**.
3. Nếu người đó làm ở phòng thí nghiệm, chọn thêm **vai trò PTN**: Trưởng PTN, Thí nghiệm viên, Kế toán hoặc Chỉ xem PTN.
4. Bấm **✔ Mời**, rồi **✉️ Gửi email mời** nếu muốn. Người được mời đăng nhập bằng Google đúng email đó là có quyền ngay.
5. **Phụ trách dự án** tự mời người vào dự án của mình tại **Cài đặt → Thành viên dự án**.

## Tạo và lưu trữ dự án
- **Tạo dự án:** **Cài đặt → Tạo dự án mới…**, mở trình tạo dự án 4 bước.
  - Chọn loại công trình: cầu, hầm, đường hoặc hỗn hợp.
  - Nhập thông tin chung: tên, mã, chủ đầu tư, gói thầu, **trạm phụ trách** (dùng cho báo cáo theo trạm).
  - Khai công trình: lấy từ mẫu, nhân bản dự án có sẵn, hoặc nhập từ tệp Excel.
- **Lưu trữ dự án:** dự án đã xong thì đặt trạng thái **Lưu trữ**. Dự án lưu trữ chỉ đọc được, kể cả với Quản trị, và mở lại được bất cứ lúc nào.

## Khóa kỳ sau nghiệm thu thanh toán
1. Vào **Cài đặt → 🔒 Khóa kỳ số liệu phòng thí nghiệm**.
2. Chọn dự án và tháng, ghi lý do (ví dụ "Đã nghiệm thu thanh toán đợt 5"), rồi bấm **Khóa tháng**.
3. Từ lúc khóa, mẫu thí nghiệm có ngày lấy mẫu trong tháng đó và đợt thanh toán có ngày đề nghị trong tháng đó chỉ xem được. Máy chủ chặn mọi thay đổi.
4. **Mở khóa:** ghi lý do mở khóa trên dòng tương ứng, rồi bấm **Mở khóa**. Cả việc khóa lẫn mở khóa đều được ghi vào nhật ký phòng thí nghiệm.

## Mục ẩn / hiện, quy trình duyệt mẫu
- **Cài đặt → Mục ẩn / hiện trên menu**: bật **Phép thử (sổ nhận mẫu)** cho từng dự án muốn dùng.
- Quy trình duyệt mẫu gồm Gửi kiểm tra → Kiểm tra → Duyệt – phát hành.
  - Người kiểm tra và người duyệt phải khác người nhập kết quả.
  - Trả lại phải ghi lý do.
  - Phân quyền chi tiết xem `docs/ma-tran-quyen.md`.

## Ảnh và tệp đính kèm
Ảnh được lưu vào Drive của tài khoản công ty, qua Apps Script "QLTD – Đính kèm".
- **Bật / tắt:** **Cài đặt → 📎 Ảnh / tệp đính kèm**. Xóa địa chỉ trong ô rồi lưu là tắt chức năng.
- **Triển khai lại khi sửa mã script:** **Deploy → Manage deployments → ✎ → New version**. Cách này giữ nguyên địa chỉ Web app.

## Nhật ký và hạn mức
- **Quản trị → Nhật ký thay đổi:**
  - lọc theo khoảng ngày, dự án, hoặc nguồn "Phòng thí nghiệm & quản trị";
  - xem từng trường trước / sau;
  - **Giữ nhật ký 12 tháng**: tải tệp sao lưu Excel trước, rồi mới xóa được dòng cũ hơn 12 tháng.
- **Cài đặt → Hạn mức sử dụng Firestore:**
  - lượt đọc / ghi cả hệ thống hôm nay và hôm qua;
  - cảnh báo khi vượt 70% hạn mức;
  - lỗi trình duyệt hôm nay.

  Cách xử lý khi sắp vượt hạn mức: xem `docs/van-hanh.md`.

## Luật Firestore mới
Khi Claude báo phiên bản có luật mới:
1. CI phải đạt toàn bộ kiểm thử luật.
2. Vào Firebase Console → Firestore Database → **Rules**, thay toàn bộ nội dung bằng tệp luật được gửi, rồi bấm **Publish**.
3. Muốn quay lại: trên cùng trang, mở **lịch sử**, chọn bản cũ, rồi Publish.
