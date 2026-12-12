# Sơ đồ dữ liệu Firestore (dự án `tien-do-9-cau`)

Ký hiệu trong tài liệu này:
- `{…}`: mã tài liệu.
- `_ts`: giờ máy chủ, dùng để đồng bộ theo phần thay đổi.
- Xóa mềm: đặt `deleted = true`, không xóa hẳn tài liệu.

## Người dùng, dự án
| Đường dẫn | Nội dung | Ai đọc / ghi |
|---|---|---|
| `users/{uid}` | `email, name, role` (pending · viewer · editor · bgd · admin), `bridges[]` (công trình nhập liệu), `projects[]` (dự án được xem; null = tất cả), `ptn` (truong · tnv · ketoan · xem), `station, tabs[], active, phone, lastSeen…` | Chính chủ đọc; quản trị sửa vai trò; chính chủ chỉ sửa tên, điện thoại |
| `invites/{email}` | Lời mời: vai trò, công trình, dự án, PTN | Quản trị |
| `meta/registry` | `projects.{pid}`: tên, mã, chủ đầu tư, gói thầu, **trạm phụ trách**, trạng thái (`archived`), loại, thứ tự | Mọi người đã đăng nhập đọc; quản trị ghi |
| `meta/attach` | `url` của Apps Script nhận ảnh | Người đã duyệt đọc; quản trị ghi |
| `project/main`, `bridges/{b}`, `progress/{b}`, `logs/{id}` | Dự án gốc (QN–PLK), giữ đường dẫn cũ | như `projects/{p}/…` |
| `projects/{p}` | Thông tin dự án: tên, loại (cầu / hầm / đường / hỗn hợp), danh sách công trình, quy tắc hạn (`rules.saDays`, `rules.pdaDays`), người ký báo cáo, mục ẩn / hiện | Xem được dự án thì đọc; phụ trách dự án sửa |
| `projects/{p}/bridges/{b}` | `config`: cấu hình công trình (mố, trụ, cọc, dầm, nhịp, đốt hầm, lý trình) | Phụ trách dự án |
| `projects/{p}/progress/{b}` | Tiến độ theo loại việc: `prog, cast, sa, pda, km, wp, ctb, btmd, exc, shot, hco, k90, k95, k98, cpdd, btn, tests`; mỗi mục `{ mã cấu kiện: { done, date } }` | Nhập liệu được giao công trình |
| `projects/{p}/logs/{id}` | Nhật ký tiến độ: `bridge, kind, code, before, after, uid, email, name, t` | Chỉ thêm; quản trị xóa dòng cũ hơn 365 ngày |
| `projects/{p}/members/{email}` | Thành viên dự án: `role` (pda · nhap · xem), `sc[]` (công trình) | Phụ trách dự án, quản trị |
| `projects/{p}/attachments/{id}` | Liên kết ảnh / tệp cấu kiện trên Drive: `key, kind, ref, name, fileId, url, thumb, mime, size, takenAt, by, at` | Chỉ thêm; xóa mềm |
| `dashboards/company` | Tóm tắt % từng dự án (1 lượt đọc cho Tổng quan PTN, Việc của tôi) | Người nhập liệu dự án ghi phần của dự án đó |

## Phòng thí nghiệm
| Đường dẫn | Nội dung |
|---|---|
| `ptnInfo/main` | Thông tin LAS-XD, quyết định công nhận, các trạm |
| `staff/{maNV}`, `staff/{maNV}/private/*` | Nhân sự, chứng chỉ (`certs[]`); phần riêng tư (năm sinh, số chứng chỉ) chỉ Trưởng PTN đọc |
| `assignments/{id}` | Điều động nhân sự |
| `equipment/{id}`, `calibrations/{id}`, `equipmentTransfers/{id}` | Thiết bị, hiệu chuẩn, phiếu điều chuyển |
| `testCatalog/{id}` | Danh mục phép thử (chỉ tiêu, tiêu chuẩn, nhóm) |
| `samples/{id}` | Mẫu thí nghiệm:<br>– `projectId, hangMuc, maCK, chiTieu[], ngayLay, tuoi[], kq{}, ketLuan`;<br>– `status`: received → testing → review → checked → issued;<br>– người thực hiện: `kqBy, checkBy, duyetBy`;<br>– trả lại: `traLai{lyDo, by, at}` |
| `payments/{id}`, `prices/{pid}` | Đợt nghiệm thu – thanh toán, đơn giá theo dự án |
| `tasks/{id}` | Giao việc |
| `ptnAttachments/{id}`, `staffAttachments/{id}` | Liên kết giấy hiệu chuẩn, ảnh mẫu; bản chụp chứng chỉ (chỉ Trưởng PTN) |
| `locks/{projectId}_{yyyy-mm}` | Khóa kỳ: số liệu mẫu và thanh toán của tháng đó không sửa được |
| `auditLogs/{id}` | Nhật ký PTN và quản trị: `col, docId, before, after, reason, uid, email, name, t` |

## Vận hành
| Đường dẫn | Nội dung |
|---|---|
| `ops/usage-{yyyy-mm-dd}` | `r, w`: tổng lượt đọc / ghi cả hệ thống trong ngày, do các máy tự cộng dồn |
| `ops/errors-{yyyy-mm-dd}/e/{mã}` | Lỗi trình duyệt gộp theo ngày: `msg, src, page, ver, n` |

## Ngoài Firestore
- **Google Drive công ty**: ảnh và tệp đính kèm (qua `apps-script/attach-drive.gs`), bản sao lưu tự động (`backup-drive.gs`).
- **Trên máy người dùng**:
  - IndexedDB: bộ đệm đồng bộ, hàng đợi ảnh khi mất mạng;
  - localStorage: giao diện, màu cảnh báo, dự án gần đây.
