# Ma trận quyền

Quyền thật nằm ở luật Firestore (`firebase/firestore.rules`). Giao diện chỉ ẩn hoặc hiện nút cho khớp với luật. Mọi dòng trong bảng đều có ca kiểm thử luật trong `tests/rules/` (cả ca được phép lẫn ca bị chặn).

## Vai trò hệ thống (`users.role`)
| Việc | Chờ duyệt | Chỉ xem | Nhập liệu | Ban giám đốc | Quản trị |
|---|---|---|---|---|---|
| Xem dự án | – | Dự án được giao (`projects`) hoặc tất cả | như Chỉ xem | Tất cả | Tất cả |
| Nhập tiến độ | – | – | Công trình được giao (`bridges`) | – | Tất cả |
| Sửa thông tin dự án, công trình, mời thành viên | – | – | – | – | ✓ |
| Báo cáo các dự án, theo trạm | – | – | – | ✓ | ✓ |
| Người dùng, cài đặt hệ thống, khóa kỳ, hạn mức | – | – | – | – | ✓ |
| Đọc nhật ký PTN, xóa nhật ký cũ hơn 12 tháng (sau khi tải tệp sao lưu) | – | – | – | – | ✓ |

## Vai trò theo dự án (`projects/{p}/members`)
| Việc | Phụ trách dự án (pda) | Nhập liệu (nhap) | Xem |
|---|---|---|---|
| Xem dự án | ✓ | ✓ | ✓ |
| Nhập tiến độ | Mọi công trình | Công trình trong `sc` | – |
| Sửa thông tin dự án, cấu hình công trình | ✓ | – | – |
| Mời / thu hồi thành viên Nhập liệu, Xem | ✓ | – | – |
| Ảnh cấu kiện: thêm | ✓ | ✓ | – |
| Ảnh cấu kiện: gỡ ảnh người khác | ✓ | – | – |

Dự án đã lưu trữ thì mọi người chỉ đọc được, kể cả quản trị.

## Vai trò phòng thí nghiệm (`users.ptn`)
| Việc | Trưởng PTN | Thí nghiệm viên | Kế toán | Chỉ xem PTN | Ban giám đốc |
|---|---|---|---|---|---|
| Nhân sự: xem | ✓ | ✓ | – | ✓ | ✓ |
| Nhân sự: sửa, điều động | ✓ | – | – | – | – |
| Nhân sự: thông tin riêng (năm sinh, số chứng chỉ), bản chụp chứng chỉ | ✓ | – | – | – | – |
| Thiết bị, hiệu chuẩn: xem | ✓ | ✓ | – | ✓ | ✓ |
| Thiết bị, hiệu chuẩn: sửa | ✓ | – | – | – | – |
| Mẫu: nhận mẫu, nhập kết quả, gửi kiểm tra | ✓ | ✓ | – | – | – |
| Mẫu: **kiểm tra** (phải khác người nhập kết quả) | ✓ | ✓ | – | – | – |
| Mẫu: **duyệt – phát hành** (phải khác người nhập kết quả) | ✓ | – | – | – | – |
| Mẫu: trả lại (bắt buộc lý do) | ✓ | ✓ (chưa phát hành) | – | – | – |
| Mẫu: xem | ✓ | ✓ | ✓ | ✓ | ✓ |
| Thanh toán, đơn giá: xem | ✓ | – | ✓ | – | ✓ |
| Thanh toán, đơn giá: lập / sửa | – | – | ✓ | – | – |
| Giấy hiệu chuẩn, ảnh mẫu: thêm | ✓ | ✓ | – | – | – |
| Giấy hiệu chuẩn, ảnh mẫu: xem | ✓ | ✓ | ✓ | ✓ | – |

Tháng đã khóa (`locks`): không ai sửa được mẫu và thanh toán của tháng đó. Chỉ quản trị mở khóa, phải ghi lý do, và có nhật ký.
