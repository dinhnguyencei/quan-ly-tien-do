# Nhật ký thay đổi – Quản lý tiến độ · LAS-XD 58.042 · Công ty CP TVXD Hoàng Long

## 6.17.2 – Bật App Check (Fraud Defense) (beta và trang chính 12/12/2026)

- **App Check**: Firebase đã khóa cách đăng ký reCAPTCHA v3 cổ điển (không nhận Secret key nữa), nên chuyển sang **Fraud Defense (reCAPTCHA Enterprise)**: chỉ cần site key công khai, không có khóa bí mật. Ứng dụng web `tien-do-cau` đã đăng ký trong Firebase App Check, thời hạn token 7 ngày. **Đã bật Enforce cho Cloud Firestore** (12/12/2026, 100% yêu cầu hợp lệ); Authentication chưa áp dụng.
- Mã: `ReCaptchaV3Provider` → `ReCaptchaEnterpriseProvider`; cùng một site key cho bản beta (`staging`) và trang chính (`production`).
- Miễn phí 10.000 lượt đánh giá / tháng; token 7 ngày nên mỗi máy chỉ tốn vài lượt / tuần.

## 6.17.1 – Sao lưu tự động hằng tuần chạy thật; khôi phục an toàn hơn (beta 12/12/2026)

- **Sao lưu tự động đã chạy**: workflow **Sao lưu Firestore** chuyển sang nhánh `main` (trước đây nằm ở nhánh phụ nên GitHub không bao giờ tự chạy). 2:00 sáng Chủ nhật hằng tuần; tệp mã hóa lưu vào Drive `SAO LUU QUAN LY TIEN DO` (Apps Script **QLTD – Sao lưu Firestore**), giữ 8 bản. Lần chạy thử 12/12: 1.677 tài liệu, khoảng 1 MB, khoảng 7 phút.
- Apps Script có thêm hàm `taoToken` để tự tạo chuỗi bí mật dùng chung với GitHub.
- **Khôi phục từ bản sao lưu tự động**: khôi phục **lần lượt từng tập**. Tập bị máy chủ từ chối được báo riêng, các tập khác vẫn chạy tiếp. Kết quả (xong / lỗi) hiện ngay trong hộp thoại và ghi vào nhật ký hệ thống. Tập số liệu hệ thống `ops` không được ghi đè (như nhật ký).
- Máy chủ giả (chế độ thử): ngày giờ trong bản khôi phục lưu đúng dạng ngày thay vì bị mất.

## 6.17.0 – Hạng mục F: kiểm thử giao diện tự động trong CI (beta và trang chính 12/12/2026)

- **Playwright trong CI** (`npm run e2e`, job `e2e` chạy mỗi lần đẩy mã, song song với kiểm thử luật) với máy chủ giả, trên **1440×900, 820×1180, 390×844, 360×800**:
  - mở mọi trang (việc của tôi, tổng quan, nhập tiến độ, nhập nhanh, thí nghiệm cọc, công việc, PTN, báo cáo, nhật ký, cài đặt) – không lỗi JavaScript, **không cuộn ngang**;
  - nhập nhanh → lưu máy chủ → có trong nhật ký;
  - quy trình duyệt mẫu: kiểm tra → duyệt – phát hành → trả lại (thiếu lý do bị chặn);
  - báo cáo tiến độ và báo cáo các dự án (cột Trạm);
  - mất mạng vẫn nhập được; mạng chậm (Slow 4G giả lập) trang đầu mở trong 30 giây.
  - 24 / 24 ca đạt; lỗi thì CI giữ ảnh chụp, video thao tác (trace) 7 ngày.
- **Sửa**: trang Cài đặt trên máy tính bảng (820 px) bị cuộn ngang vì bảng rộng đẩy cả trang (bảng nay cuộn trong khung của nó) – lỗi do chính kiểm thử mới phát hiện.

## 6.16.0 – Hạng mục E (khóa kỳ) + F (kiểm thử, vận hành, tài liệu) (beta và trang chính 12/12/2026)

- **Khóa kỳ** (Cài đặt → 🔒 Khóa kỳ số liệu phòng thí nghiệm, chỉ Quản trị): chọn dự án + tháng + lý do → khóa; danh sách tháng đã khóa, mở khóa phải ghi lý do; cả hai đều ghi nhật ký PTN. Mẫu (theo ngày lấy mẫu) và đợt thanh toán (theo ngày đề nghị) của tháng đã khóa hiện 🔒 "chỉ xem". Luật chặn đã có từ trước – nay có giao diện.
- **Vận hành** (Cài đặt → Hạn mức sử dụng Firestore):
  - Lượt đọc / ghi **cả hệ thống** hôm nay và hôm qua (các máy tự cộng dồn vào `ops/usage-{ngày}`, ≤ 1 lần / 2 giờ + khi ẩn trang), thanh mức so với 50.000 đọc / 20.000 ghi, **cảnh báo khi > 70%**.
  - **Lỗi trình duyệt** gộp theo ngày (`ops/errors-{ngày}/e/{mã}`, tối đa 5 lỗi khác nhau / phiên, bỏ lỗi mạng / quyền), có trang, phiên bản, số lần.
  - Luật mới: chỉ được **cộng** số đếm (≤ 20.000 / lần), mỗi lần ghi lỗi chỉ cộng 1, chỉ Quản trị đọc. 12 ca kiểm thử.
- **Kiểm thử**: tách quy tắc **hạn siêu âm / PDA** và **% hoàn thành** ra `logic.js` (hàm thuần) + 20 ca kiểm thử; 8 ca ma trận quyền PTN; 3 ca khóa kỳ. Tổng 53 ca đơn vị. **Độ phủ phần tính toán 74% dòng / 68% câu lệnh** (ngưỡng 60%, CI chặn nếu thấp hơn – `npm run coverage`).
- **Tài liệu** (`docs/`): `README-phat-trien.md` (cấu trúc, lệnh, quy tắc mã), `so-do-du-lieu.md`, `ma-tran-quyen.md`, `van-hanh.md` (phát hành, quay lại 1 thao tác, khôi phục, hạn mức, **phương án tách PTN sang Firebase project thứ hai** khi sắp vượt hạn mức), `huong-dan-quan-tri.md`, `huong-dan-su-dung-1-trang.md` (6 vai trò). Trợ giúp trong ứng dụng cập nhật quy trình duyệt mẫu, khóa kỳ, nhật ký, báo cáo theo trạm.
- Sửa: thẻ Cài đặt mở rộng không hiện khi thiếu hàm ngày (môi trường Cài đặt thiếu `todayISO`).

## 6.15.0 – Hạng mục E (đợt 3): báo cáo theo trạm, chữ ký Lập / Kiểm tra / Duyệt (beta 12/12/2026, trang chính cùng 6.16.0)

- **Báo cáo các dự án** (Báo cáo → 🗂 Các dự án): thêm cột **Trạm**, ô chọn **Trạm** (lọc chỉ các dự án của trạm đó, tiêu đề "… – TRẠM …"), bảng **Tổng hợp theo trạm** (số dự án, % trung bình, tăng trong kỳ, cảnh báo). Xuất Excel theo đúng trạm đã chọn. **Ban giám đốc** nay cũng xem được báo cáo các dự án (trước chỉ Quản trị).
- **Báo cáo tháng phòng thí nghiệm**: chọn phạm vi **Toàn PTN · Theo trạm · Theo dự án**. Toàn PTN có thêm mục "0. Tổng hợp theo trạm" (mẫu nhận, chỉ tiêu, phiếu phát hành). Khung ký 3 ô: **Người lập** (tên người lập) · **Người kiểm tra** · **Duyệt – Trưởng phòng thí nghiệm**.
- Báo cáo tiến độ dự án: chưa khai người ký (Cài đặt → Dự án) thì tự dùng **Người lập / Người kiểm tra / Người duyệt**.
- Báo cáo tuần / tháng / tùy chọn, in PDF từ trình duyệt, xuất Excel, logo công ty đã có từ trước.
- Trạm của dự án lấy theo "Trạm phụ trách" trong thông tin dự án (trình tạo dự án); dự án cũ chưa gán trạm hiện "Chưa gán trạm".

## (Tạm dừng) Gửi tóm tắt việc cần làm qua Zalo

- Làm thử trên beta 12/12/2026 (nút chia sẻ qua Zalo, bật / tắt loại thông báo) rồi tạm dừng theo yêu cầu. Mã trở về 6.13.0; bản thử còn trong lịch sử nhánh `ma-nguon` để dùng lại khi cần.

## 6.13.0 – Hạng mục E (đợt 2): nhật ký lọc, xem trước / sau, giữ 12 tháng (beta và trang chính 12/12/2026)

- **Quản trị → Nhật ký thay đổi** (mô-đun riêng, chỉ tải khi mở):
  - **Nguồn**: Tiến độ dự án (chọn dự án bất kỳ mình xem được) hoặc **Phòng thí nghiệm & quản trị** (nhật ký PTN – chỉ Quản trị).
  - **Khoảng ngày**: Từ ngày / Đến ngày, nút nhanh 7 ngày · 30 ngày · Tháng này · Gần nhất. Mặc định vẫn là 200 thay đổi gần nhất của dự án đang mở, cập nhật trực tiếp; chọn khoảng ngày / dự án khác thì đọc 1 lần (tối đa 2.000 dòng), không nghe liên tục.
  - **Lọc theo cột**: người, hạng mục / chức năng, loại / thao tác (tạo mới, sửa, xóa); xuất Excel đúng bộ lọc.
  - **Trước / sau**: nhật ký PTN hiện danh sách trường thay đổi và nút xem từng trường trước → sau.
- **Giữ 12 tháng**: Quản trị bấm "Kiểm tra nhật ký cũ hơn 12 tháng" → **tải tệp sao lưu Excel** → mới bật được nút xóa khỏi máy chủ. Luật mới chỉ cho Quản trị xóa dòng nhật ký cũ hơn 365 ngày, không ai sửa được nhật ký.
- Kiểm thử: 4 ca so sánh trước / sau, 7 ca luật xóa nhật ký (tổng 217 ca luật đạt).

## 6.12.0 – Hạng mục E (đợt 1): quy trình duyệt kết quả thí nghiệm (beta và trang chính 12/12/2026)

- **Phép thử (sổ nhận mẫu)** có quy trình 4 bước hiện ngay trong hồ sơ mẫu: **Nháp** (đã nhận mẫu / đang thí nghiệm) → **Đã gửi** → **Đã kiểm tra** → **Đã duyệt – phát hành**.
  - Nút: 📤 Gửi kiểm tra · ✔ Đã kiểm tra (thí nghiệm viên / Trưởng PTN) · ✔ Duyệt – phát hành (Trưởng PTN) · ↩ Trả lại (bắt buộc lý do ≥ 5 ký tự).
  - **Người kiểm tra và người duyệt phải khác người nhập kết quả** (ứng dụng tự ghi người nhập kết quả mỗi lần kết quả thay đổi).
  - Sửa kết quả của mẫu đã kiểm tra / đã phát hành → tự chuyển về "Đã gửi" để kiểm tra, duyệt lại.
  - Mẫu bị trả lại hiện lý do, người trả lại, ngày trong hồ sơ và trong Công việc cần xử lý (30 ngày); "chờ kiểm tra", "chờ duyệt" cũng hiện ở đó.
  - Phiếu kết quả in tên người kiểm tra.
- **Luật Firestore** kiểm toàn bộ quy trình (cả khi gọi thẳng máy chủ): đúng thứ tự bước, đúng người ghi tên, người duyệt ≠ người nhập kết quả, trả lại phải có lý do, không tạo mẫu ở trạng thái đã kiểm tra / đã phát hành. 14 ca kiểm thử mới (tổng 210 ca đạt).
- Thanh toán PTN giữ nguyên các bước Đang lập → Đã trình → Đã duyệt → Đã thanh toán: đây là các mốc với chủ đầu tư do Kế toán ghi nhận, không phải duyệt nội bộ.
- Khóa kỳ (đã có từ trước): sau khi khóa tháng, số liệu mẫu và thanh toán của tháng đó bị khóa trong luật; chỉ quản trị mở, bắt buộc lý do, có nhật ký.

## (Đã gỡ) Bảng điều khiển công ty

- Làm thử trên beta 12/12/2026 rồi gỡ theo yêu cầu: nội dung trùng với Tổng quan phòng thí nghiệm. Luật của bản thử không xuất bản. Mã còn trong lịch sử nhánh `ma-nguon` (commit fcbf08c).

## 6.11.0 – Hạng mục D (đợt 2): ảnh / tệp đính kèm lưu Google Drive công ty (beta 11/12/2026, trang chính 12/12/2026)

- **📎 Ảnh / tệp đính kèm** ở: Nhập nhanh (cấu kiện), lý lịch thiết bị (giấy hiệu chuẩn), hồ sơ mẫu (ảnh mẫu, biên bản lấy mẫu), hồ sơ nhân sự (bằng cấp, chứng chỉ – chỉ Trưởng PTN).
  - Nén trên máy: cạnh dài ≤ 1600 px, ≤ 300 KB (ảnh 12 MP 9 MB → 258 KB); giữ ngày giờ chụp (EXIF). Nhận ảnh JPEG/PNG/WebP và PDF ≤ 8 MB.
  - **Mất sóng vẫn chụp được**: tệp chờ trong IndexedDB (hiện ⏳), tự tải lên khi có mạng / lần mở ứng dụng sau.
  - Lưu bằng **Apps Script của công ty** (miễn phí) vào Drive: `Dự án / Loại / Công trình / Mã`. Apps Script kiểm mã xác thực Firebase của người tải (không có mật khẩu / khóa bí mật trong mã).
  - Firestore chỉ lưu liên kết (1 lượt ghi / tệp). Luật mới `projects/{p}/attachments`, `ptnAttachments`, `staffAttachments`: chỉ thêm mới, đúng người, liên kết bắt buộc là Google Drive, gỡ = xóa mềm (tệp vẫn còn trên Drive), không ai xóa hẳn.
  - Quản trị bật ở **Cài đặt → 📎 Ảnh / tệp đính kèm** (dán địa chỉ Web App, nút Kiểm tra kết nối). Hướng dẫn: `docs/anh-dinh-kem.md`, mã: `apps-script/attach-drive.gs`.
- CSP (`_headers`) thêm `script.google.com`, `script.googleusercontent.com` (kết nối) và `drive.google.com` (ảnh) – **chưa áp dụng trên trang chính** (cần duyệt).

## 6.10.0 – Hạng mục D (đợt 1): nhẹ lần tải đầu, Nhập nhanh quét QR, giao diện điện thoại (beta 11/12/2026, trang chính 12/12/2026 cùng 6.11.0)

- **Hiệu năng**
  - Three.js và mô-đun 3D (≈ 170 KB gzip) **không tải lúc mở ứng dụng**: chỉ tải khi mở trang có mô hình (Mô hình 3D, Nhập tiến độ cầu, 3D hầm / tuyến). Service worker không tải sẵn các tệp này (lưu lại sau lần dùng đầu để dùng khi mất mạng).
  - Thư viện mã QR tải khi cần; trang Việc của tôi lấy % dự án từ tóm tắt công ty, không tải mô-đun Báo cáo.
  - **Lần tải đầu 334 KB gzip** kể cả phần Phòng thí nghiệm (mục tiêu ≤ 350 KB; trước ≈ 520 KB).
  - Lighthouse (máy chủ thử có nén, điện thoại giả lập): Hiệu năng 84–85, Trợ năng 96, Thực hành tốt 96 (lỗi duy nhất: tệp cấu hình riêng của máy chủ thật không có trên máy chủ thử).
  - 3D: máy yếu (≤ 4 nhân / ≤ 4 GB RAM) tự giảm tỉ lệ điểm ảnh; không vẽ khi tab ẩn.
  - Dải **"Có phiên bản mới – Tải lại"** khi service worker cập nhật (thay thông báo nhỏ dễ lỡ).
  - Triển khai giữ đúng các tệp mà 2 bản trước tham chiếu (đọc từ tệp mã chính), kể cả tệp 3D không tải sẵn.
- **Trợ năng**: màu chữ phụ #5a6b7c (tương phản ≥ 4,5), màu "sắp đến hạn" #c2410c, tên đọc cho nút chuông kèm số cảnh báo, tên cho hộp thoại hướng dẫn.
- **Nhập nhanh tại hiện trường** (`src/quick.js`, menu Dự án → Nhập nhanh, `#/du-an/{dự án}/nhap-nhanh`):
  - Quét tem QR bằng Camera điện thoại → mở thẳng cấu kiện → **1 chạm "Đã thi công"** (ngày mặc định hôm nay, sửa được, ghi chú). Trong ứng dụng có nút "Quét QR" (Chrome Android).
  - Hoặc gõ mã (C15, T1-BE, N1-D3 – không phân biệt hoa thường) → Enter chọn cấu kiện khớp nhất; mã có ở nhiều cầu thì chọn cầu.
  - Dầm: "Đã đúc dầm" / "Đã lắp dầm"; "Chưa thi công" để bỏ. Ghi bằng đúng đường của bảng Nhập tiến độ → Hoàn tác, Nhật ký, đồng bộ và hàng đợi khi mất mạng như cũ. Danh sách "Vừa nhập trên máy này".
  - **In tem QR A4** (3 × 8 tem / trang) theo cầu và loại cấu kiện.
- **Điện thoại (≤ 600 px)**: thanh dưới 5 mục **Trang chủ · Nhập nhanh · Cảnh báo · Tìm · Tôi** (menu đầy đủ ở ☰); vùng bấm ≥ 44 px, chữ 15 px; bảng chung hiện thành thẻ (mỗi ô kèm nhãn, sắp xếp bằng nút tròn); không trang nào cuộn ngang (đã kiểm 13 trang ở 390 px).
- Chỉ báo đồng bộ: "N thay đổi chưa đồng bộ", "Mất mạng · N thay đổi chưa đồng bộ", "Đã đồng bộ lúc HH:MM".
- Kiểm thử: 21/21 unit (thêm test địa chỉ tem QR); kịch bản điện thoại (link tem → 1 chạm lưu, gõ mã, Enter, đổi ngày, Hoàn tác, in 63 tem, không cuộn ngang, menu Tôi); kiểm tải: Three.js chỉ tải khi mở 3D; hồi quy mọi kịch bản trước.

## 6.9.0 – Hạng mục C (hoàn tất): bảng chung cho Thiết bị, Nhân sự; trợ giúp theo vai trò; tour lần đầu; thuật ngữ (beta + bản chính 11/12/2026)

> **11/12/2026 21:16**: 6.9.0 (gồm 6.6 → 6.9) lên trang chính; 6.5.1 giữ ở nhánh `backup-6.5.1`. Đã mở mọi trang trên dữ liệu thật – không lỗi. Không đổi luật Firestore.

- **Thiết bị**, **Nhân sự** dùng bảng chung: giữ nguyên bộ lọc, ô tìm, chế độ Thẻ / Bảng phân công, ô tích chọn – thêm sắp xếp theo cột, chọn cột (Model, Số serial, Hãng ẩn mặc định), phân trang 100 dòng, xuất Excel phần đang lọc. Thiết bị: ô "chọn tất cả" chọn **mọi dòng đang lọc** (mọi trang) để điều chuyển / in QR hàng loạt.
- Bảng chung thêm: tiêu đề cột tùy biến, cột không sắp xếp / không xuất Excel, ẩn dòng lọc khi trang đã có bộ lọc riêng.
- **Trợ giúp** (menu tài khoản → Trợ giúp) viết lại theo vai trò người dùng: Nhập tiến độ · Phụ trách dự án · Phòng thí nghiệm · Ban giám đốc · Quản trị (chỉ hiện phần của mình), phần dùng chung (Việc của tôi, Ctrl+K, gửi link, xem ngày cũ, bảng dữ liệu) và **21 thuật ngữ** (siêu âm, mặt cắt, PDA, khoan mùn, xà mũ, block, K95/K98, CPĐD, hiệu chuẩn / kiểm định…). Bỏ nội dung cũ đã sai ("dữ liệu chỉ lưu trên trình duyệt").
- **Tour lần đầu** (7 bước, khoét sáng đúng vị trí: Việc của tôi → menu nhóm → chọn dự án → Nhập tiến độ → Tìm nhanh → Cảnh báo → Tài khoản); ← → Enter Esc; tự bỏ bước không có trên màn hình (điện thoại, không có quyền); chỉ hiện 1 lần trên mỗi máy, xem lại ở Trợ giúp.
- **Chú thích thuật ngữ**: tiêu đề cột / ô số trùng thuật ngữ có gạch chấm, rê chuột hiện giải thích.
- Kiểm thử: 20/20 unit; kịch bản 350 thiết bị (trang, sắp xếp hạn hiệu chuẩn, tìm, chọn tất cả 88 đang lọc, mở hồ sơ), 25 nhân sự; tour 7 bước, Esc, không hiện lại sau khi xong; trợ giúp theo vai trò; hồi quy mọi tab và các kịch bản trước.

## 6.8.0 – Hạng mục C (đợt 2b): hệ thống thiết kế, biểu tượng SVG, bảng dữ liệu dùng chung (beta 11/12/2026)

- **Biến thiết kế** `src/tokens.css`: màu theo logo (#2E3192, #ED1C24, #0b3b66), màu trạng thái (`--c-done` đỏ = đã thi công; `--c-late` tím = quá hạn; `--c-soon` cam = sắp đến hạn; `--c-ok`, `--c-info`), cỡ chữ, khoảng cách, bo góc, bóng; bản tối riêng.
- **4 mốc màn hình** (≤ 600 · ≤ 900 · ≤ 1200 · > 1200) thay 17 mốc cũ (640, 700, 720, 760, 800, 820, 1000, 1100, 1250, 1280, 1300, 1400, 1500…). Kiểm bằng ảnh chụp 14 trang × 5 độ rộng (390/768/1024/1366/1440) trước–sau, so từng điểm ảnh: chỉ 3/70 ảnh đổi, đều có chủ ý (Tổng quan cầu 3 cột ở 1366; vòng % hiện ở Tổng quan dự án 1366/1440). Thanh đầu gọn ở mọi độ rộng (trước: ≤ 1500 px). Container query cho trang Việc của tôi.
- **Biểu tượng SVG** (bộ Lucide, giấy phép ISC – `src/ui/icons.ts`) cho menu bên và thanh dưới điện thoại, thay ký tự / emoji.
- **Màu cảnh báo đổi được**: Cài đặt → Giao diện → Màu quá hạn / Màu sắp đến hạn (lưu trên máy, có nút Màu mặc định). Trang Việc của tôi, Công việc và cảnh báo, dải ngày cũ dùng các màu này; đỏ chỉ còn cho "đã thi công".
- **Bảng dữ liệu dùng chung** `src/ui/table.js`: sắp xếp (bấm tiêu đề), lọc từng cột (gõ không dấu / chọn), chọn cột hiện (lưu trên máy), phân trang 50/100/200/Tất cả, cuộn ảo khi Tất cả > 300 dòng, cột đầu và tiêu đề cố định, xuất Excel đúng phần đang lọc và các cột đang hiện. Áp dụng trước cho **Nhật ký thay đổi**.
- Lỗi bắt được nhờ test: dòng bảng `<tr>` làm sạch rời (ngoài `<table>`) bị bỏ → cuộn ảo dựng trong bảng tạm rồi chuyển dòng. Đã rà toàn bộ mã: không chỗ nào khác gắn dòng bảng rời.
- Kiểm thử: 20/20 unit (thêm 7 test bảng, môi trường jsdom), kịch bản 500 dòng nhật ký (lọc, sắp xếp, trang, cột, Excel 75 dòng đang lọc), hồi quy mọi tab, Ctrl+K, địa chỉ trang, vai trò, trình tạo dự án.

## 6.7.0 – Hạng mục C (đợt 2a): "Việc của tôi hôm nay", menu 5 nhóm thu gọn được (beta 11/12/2026)

- **Trang chủ "Việc của tôi hôm nay"** (`src/home.js`, `#/viec-cua-toi`, mặc định khi mở lần đầu, logo trên thanh đầu cũng về đây):
  - Ô số: quá hạn, sắp đến hạn (≤ 7 ngày), cọc cần siêu âm / PDA / khoan mùn (dự án đang mở), phép thử cần nhập / duyệt, thiết bị cần hiệu chuẩn / sửa, chứng chỉ sắp hết hạn – chỉ hiện nguồn người dùng được xem theo quyền.
  - "Cần làm": gom và xếp theo mức độ (việc được giao cho tôi trước, rồi quá hạn, rồi sắp đến hạn); bấm là mở đúng trang (Thí nghiệm cọc của cầu đó, hồ sơ mẫu, thiết bị, nhân sự). "Tôi là" = chọn hồ sơ nhân sự 1 lần (lưu trên máy) để thấy cảnh báo được giao cho mình.
  - Tiến độ các dự án (tóm tắt công ty, 1 lượt đọc), lối tắt theo quyền.
  - Không đọc thêm dữ liệu riêng: dùng dữ liệu các trang đã nạp.
  - Cảnh báo dùng màu riêng (tím = quá hạn, cam = sắp đến hạn) kèm chữ; đỏ vẫn chỉ dùng cho "đã thi công".
- **Menu 5 nhóm theo prompt**: Bảng điều khiển · Dự án (kèm tên ngắn dự án đang mở) · Phòng thí nghiệm · Báo cáo · Quản trị; trong nhóm Dự án xếp theo luồng việc (Tổng quan dự án → Tổng quan cầu/hầm → Nhập tiến độ → 3D → Thí nghiệm cọc → Bãi đúc dầm → Thí nghiệm hằng ngày → Công việc và cảnh báo). Bấm tên nhóm để thu gọn / mở (lưu trên máy); nhóm chứa trang đang mở luôn mở.
- Thanh dưới trên điện thoại: "Việc của tôi" thay "Cảnh báo" (chuông trên thanh đầu vẫn mở Cảnh báo).
- Tên ngắn dự án dùng **mã dự án** nếu đã nhập (trình tạo dự án).
- 6.7.1: Việc của tôi tính cả thiết bị **chưa nhập ngày hiệu chuẩn** (mức "cần bổ sung hồ sơ") – khớp với ô "quá hạn" ở Tổng quan phòng thí nghiệm.
- Kiểm thử: 13/13 unit, kịch bản Việc của tôi (có cảnh báo cọc quá hạn → bấm → đúng trang), thu gọn nhóm, hồi quy mọi tab, Ctrl+K, địa chỉ trang.

## 6.6.0 – Hạng mục C (đợt 1): địa chỉ trang, tìm nhanh Ctrl+K, dự án yêu thích, dải ngày cũ (beta 11/12/2026)

- **Mỗi trang có địa chỉ riêng** (`src/router.js`): `#/du-an/{dự án}/{trang}/{hạng mục}`, `#/ptn/{trang}`, `#/quan-tri/{trang}`, `#/bao-cao`; thêm `?ngay=YYYY-MM-DD` khi đang xem ngày cũ. Gửi link là người nhận mở đúng dự án, trang, cầu/hầm và ngày xem; nút Quay lại / Tiến tới của trình duyệt dùng được. Link sai hoặc dự án không được xem → báo và mở dự án gần nhất.
- **Tìm nhanh Ctrl+K** (hoặc nút kính lúp trên thanh đầu): trang, dự án, hạng mục, cấu kiện, block hầm, mẫu, thiết bị, phép thử, nhân sự; gõ không dấu vẫn tìm được; ↑ ↓ Enter để chọn, Esc để đóng.
- **Ô chọn dự án**: dự án ★ yêu thích (đánh dấu ở Cài đặt → danh sách dự án, lưu trên máy này) lên đầu; từ 5 dự án trở lên tách nhóm Yêu thích / Gần đây / Tất cả.
- **Dải báo đang xem ngày cũ** ở đầu trang, có nút "Về hôm nay".
- Kiểm thử: 7 test đơn vị cho địa chỉ trang (13/13 unit), kịch bản link sâu, Quay lại, ngày cũ, Ctrl+K trên máy tính và điện thoại, hồi quy mọi tab.

## 6.5.1 – sửa lỗi triển khai (beta + bản chính 11/12/2026)

> **11/12/2026 20:00**: luật Firestore 6.5 đã xuất bản lên tien-do-9-cau (khớp mã băm bản 172/172 test); 6.5.1 lên trang chính (bản 6.2 giữ ở nhánh `backup-6.2`). Đã kiểm tra: mọi trang của trang chính có nội dung, `dashboards/company` được ghi trên máy chủ thật.

- Lỗi: tab đang mở bản cũ không tải được phần tải sau (Cài đặt, Báo cáo, 3D…) vì bản mới đã xóa tệp mã cũ trên máy chủ → trang trống, báo "Không tải được phần này".
- Sửa: (1) triển khai giữ tệp mã của 2 bản gần nhất (`scripts/deploy.py`), (2) ứng dụng bắt sự kiện `vite:preloadError` → tự tải lại trang 1 lần để nhận bản mới (tối đa 1 lần / 2 phút).

## 6.5.0 – Hạng mục B (phần 5): tóm tắt công ty 1 lượt đọc (beta 11/12/2026)

- `dashboards/company`: mỗi dự án một mục (tên, loại, % hoàn thành, số hạng mục, số cảnh báo quá hạn, người cập nhật, giờ máy chủ).
  - Người nhập được dự án (quản trị, nhập liệu có công trình trong dự án, phụ trách / nhập liệu hiện trường) tự ghi mục của dự án đang mở: 15 giây sau lần lưu tiến độ (gộp nhiều lần lưu), và 45 giây sau khi mở dự án. Không đổi thì không ghi.
  - Tổng quan phòng thí nghiệm: 1 lượt đọc thay cho đọc toàn bộ dữ liệu mọi dự án (trước đây hàng trăm lượt mỗi phiên). Dự án đang mở tính ngay trong máy; dự án chưa có mục tóm tắt vẫn đọc đầy đủ như cũ (chỉ tới khi có người lưu). Dự án lưu trữ không hiện.
  - Luật: mỗi lần ghi chỉ đổi mục của MỘT dự án (`last`), người ghi phải nhập được dự án đó, `by` = email người ghi, giờ = giờ máy chủ, không ghi dự án lưu trữ.
- Kiểm thử: 172/172 ca luật (thêm 14 ca tóm tắt), hồi quy mọi tab.
- **Luật 6.5 chưa xuất bản** (gồm cả 6.4 lưu trữ): trước khi xuất bản, ghi/đọc tóm tắt bị từ chối và ứng dụng tự dùng cách đọc đầy đủ như 6.3.

## 6.4.0 – Hạng mục B (phần 4): trình tạo dự án, lưu trữ dự án (beta 11/12/2026)

- **Trình tạo dự án** 5 bước (Loại & cách tạo → Thông tin chung → Hạng mục → Phụ trách dự án → Xem lại & tạo), mô-đun `src/wizard.js` tải khi cần.
  - Loại: cầu · hầm · hỗn hợp (cầu + hầm + đường).
  - Từ mẫu: cầu dầm Super T / dầm I / dầm bản (số nhịp, chiều dài nhịp, dầm/nhịp, cọc/mố, cọc/trụ, D, L cọc); ống hầm (lý trình, dài block, vỏ dày); đoạn đường (lý trình, bề rộng; tự trừ phần cầu, hầm trên đoạn).
  - Dữ liệu từ mẫu được dựng đúng định dạng file mẫu Excel rồi chạy qua bộ đọc sẵn có (`parseTemplate`, `parseTunnelWorkbook`) → cùng bộ kiểm tra lỗi với đường nhập Excel.
  - Nhân bản dự án có sẵn: chép cấu hình hạng mục, không chép số liệu thi công/thí nghiệm.
  - Từ file Excel: giữ đường cũ (tải mẫu cầu/hầm, chọn file).
  - Thông tin dự án lưu ở `meta/registry`: mã, chủ đầu tư, gói thầu, trạm phụ trách, trạng thái, loại. Mời Phụ trách dự án ngay khi tạo.
- **Trạng thái dự án**: Đang thi công · Tạm dừng · Hoàn thành · **Lưu trữ (chỉ đọc)**. Dự án lưu trữ ẩn khỏi ô chọn dự án (quản trị vẫn thấy, có dấu 🗄), không ai nhập được kể cả quản trị; luật Firestore chặn ghi tiến độ, cấu hình công trình, thông tin dự án (đọc `meta/registry` chỉ khi ghi).
- Mô hình 3D tuyến đường chỉ dựng cho bình đồ QN–PLK; đoạn đường của dự án khác hiện thông báo thay vì vẽ nhầm tuyến.
- Thước lý trình dải "Đoạn đã thi công": bước vạch theo khoảng trống, tuyến ngắn không chồng nhãn.
- Kiểm thử: 158/158 ca luật (thêm 9 ca lưu trữ), tạo thử 4 kiểu dự án trên máy chủ giả, hồi quy mọi tab 1440/390.
- **Luật 6.4 chưa xuất bản**: trước khi xuất bản, trạng thái Lưu trữ chỉ khóa trên giao diện.

## 6.3.0 – Hạng mục B (phần 3): vai trò theo dự án, Ban giám đốc (beta 11/12/2026)

> **Luật 6.3 đã xuất bản lên tien-do-9-cau ngày 11/12/2026** (bản trong Console khớp mã băm với bản đã qua 149 test). Trang chính 6.2 và beta 6.3 đọc dữ liệu bình thường. Luật 6.0 còn trong lịch sử Console để quay lại.

Không chuyển dữ liệu, không đổi đường dẫn cũ. Người dùng cũ giữ nguyên quyền và không tốn thêm lượt đọc.

- **Thành viên dự án** `projects/{pid}/members/{email}` (dự án gốc dùng `projects/main/members`):
  - *Phụ trách dự án* (`pda`): nhập mọi công trình, sửa thông tin dự án và cấu hình công trình, mời thành viên. Không xóa dự án hoặc công trình, không sao lưu/khôi phục, không tạo dự án.
  - *Nhập liệu hiện trường / TVGS* (`nhap`): chỉ nhập các công trình được tích (`sc`).
  - *Chỉ xem* (`xem`); `role: ''` = đã thu hồi (giữ lịch sử, không xóa cứng).
  - Phụ trách dự án chỉ gán Nhập liệu / Chỉ xem, không sửa phụ trách khác, không tự sửa mình (luật chặn).
- **Ban giám đốc** (`users.role = 'bgd'`): xem mọi dự án và dữ liệu PTN (kể cả thanh toán), trừ thông tin cá nhân nhân sự; không ghi gì.
- Người chỉ được phụ trách dự án mời (chưa có lời mời của quản trị): lần đầu đăng nhập tự nhận tài khoản *Chỉ xem*, `projects: []`, `via: pid`; chỉ thấy dự án mình là thành viên.
- Cài đặt → thẻ **Thành viên dự án** (Quản trị và Phụ trách dự án). Hạn mức, sao lưu/khôi phục máy chủ, nhập dự án, mục ẩn/hiện menu chỉ Quản trị.
- Chi phí đọc: thành viên đọc thẻ của mình 1 lượt/dự án khi mở ứng dụng; quản trị không đọc. Luật chỉ đọc thẻ thành viên khi các điều kiện cũ không đủ.
- Luật 6.3: `updatedAt` **giai đoạn chuyển tiếp** (`STRICT_TS() = false`): thiếu hoặc giữ nguyên thì cho phép (bản 6.1), ghi giá trị khác giờ máy chủ thì từ chối. Khi mọi máy đã lên ≥ 6.2 → đổi `STRICT_TS()` thành `true`.
- Kiểm thử: 149/149 ca trên Emulator (thêm 49 ca vai trò mới và tấn công), 6/6 unit, hồi quy mọi tab 1440/390, kịch bản 3 vai trò trên máy chủ giả.

## 6.2.0 – Hạng mục B (phần 2): giảm lượt đọc trang tiến độ (beta + bản chính 11/12/2026)

> Luật Firestore chặt hơn (bắt buộc `updatedAt == request.time` khi lưu tiến độ/cấu hình) **chưa bật**: máy còn mở tab 6.1 sẽ bị từ chối lưu. Bật sau khi các máy đã tải lại sang 6.2 (khoảng 2–3 ngày). Bản luật đã nằm trong `firebase/firestore.rules` và qua 98/98 test.

### Đã làm
- Cấu hình + tiến độ công trình (bridges, progress; dự án gốc và projects/{p}/…) đồng bộ theo phần thay đổi: mọi lần ghi tự gắn `updatedAt` = giờ máy chủ; bộ đệm trên máy, tải lại đầy đủ mỗi 12 giờ.
- Danh sách người dùng / lời mời chỉ tải khi Quản trị mở trang Người dùng hoặc Cài đặt lần đầu trong phiên.
- Luật chuẩn bị (CHƯA triển khai – chờ duyệt): ghi tiến độ / cấu hình công trình bắt buộc `updatedAt == giờ máy chủ` → máy còn chạy bản cũ bị từ chối ghi và phải tải lại trang.

### Đo trên dữ liệu thật (beta, dự án Quy Nhơn – Pleiku, 12 công trình)
| | Lượt đọc cấu hình + tiến độ / phiên |
| --- | --- |
| 6.1 (mỗi phiên) | 24–26 |
| 6.2 lần đầu / mỗi 12 giờ | 26 |
| 6.2 các phiên khác | 2 |

### Quyết định
- **Không tách tiến độ thành nhiều tài liệu theo nhóm cấu kiện**: đo thực tế tiến độ lớn nhất 5 KB / công trình, cấu hình 12 KB; ước tính cầu đầy đủ ~60 KB – xa giới hạn 1 MB. Tách nhóm chỉ thêm rủi ro chuyển đổi mà không giảm lượt đọc.

### Kiểm thử
- Vitest 6/6; Emulator 98/98 (thêm: ghi không kèm giờ máy chủ / giờ tự đặt bị từ chối, đồng bộ progress theo updatedAt); Playwright mọi tab không lỗi.

## 6.1.0 – Hạng mục B (phần 1): giảm lượt đọc trang Phòng thí nghiệm (beta 11/12/2026)

### Đã làm
- **Đồng bộ theo phần thay đổi** (`src/data/sync.ts`, `src/data/fsync.js`) cho 10 tập PTN: thiết bị, hiệu chuẩn, điều chuyển, danh mục phép thử, nhân sự, phân công, công việc, mẫu, thanh toán, đơn giá.
  - Bộ đệm IndexedDB theo (dự án Firebase, người dùng, tập); tải đầy đủ khi chưa có hoặc quá 7 ngày; sau đó chỉ nghe tài liệu có `_ts` mới hơn.
  - Mọi lần ghi PTN tự gắn `_ts` = **giờ máy chủ** (không phụ thuộc giờ điện thoại); lùi 5 phút an toàn.
  - Thông tin riêng nhân sự lưu bộ đệm, chỉ đọc lại người vừa được sửa.
  - Đăng xuất xóa bộ đệm (máy dùng chung ở trạm).
- **Xóa phân công nhân sự = xóa mềm** (máy khác đồng bộ được).
- **Cài đặt → Hạn mức sử dụng Firestore** (Quản trị): lượt đọc / ghi của phiên theo từng tập, số tài liệu trong bộ đệm, nút "Tải lại toàn bộ dữ liệu PTN trên máy này".
- Sửa: ghi dữ liệu có kiểu ngày (Date / Timestamp) qua hàm `conv` không còn bị biến thành đối tượng rỗng.

### Đo trên dữ liệu thật (bản beta, tài khoản quản trị, mở 7 trang PTN)
| Lần mở | Lượt đọc |
| --- | --- |
| Lần đầu (tải đầy đủ) | 697 |
| Các lần sau | 61 (giảm 91%; PTN ≈ 1 lượt / tập; còn lại là cấu hình + tiến độ dự án) |

### Kiểm thử
- Vitest 6/6 (logic đồng bộ, máy chủ giả trong bộ nhớ); Emulator 94/94 (90 luật + 4 đồng bộ: `_ts` giờ máy chủ, truy vấn `_ts ≥ mốc`, nghe thời gian thực, quyền giữ nguyên); Playwright mọi tab không lỗi.

### Lưu ý triển khai
- Bản 6.0 không gắn `_ts`: thay đổi do máy còn chạy 6.0 chỉ được máy 6.1 thấy sau lần tải đầy đủ (≤ 7 ngày). Khi lên bản chính, nhắc mọi người tải lại trang.

## 6.0.0 – Hạng mục A: Bảo mật và nền tảng (bản chính + luật Firestore 11/12/2026)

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

### Kiểm thử
- CI GitHub Actions: lint (0 lỗi), typecheck, **86/86 ca test luật đạt trên Firebase Emulator**, build bản chính + beta.
- Lần chạy đầu phát hiện luật vượt giới hạn 1.000 biểu thức / yêu cầu của Firestore (chặn nhầm thí nghiệm viên sửa mẫu tháng chưa khóa) → viết lại: quyền tính một lần trong `me()` bằng biến `let`.
- Playwright: mọi tab ở 1440×900 và 390×844 không lỗi JS; số phần tử bằng hoặc nhiều hơn bản 5.45; mời hàng loạt, vô hiệu hóa, khôi phục bản sao lưu mã hóa, hộp mật khẩu.
- Bộ lọc HTML xóa mất `formnovalidate` (nút Hủy hộp mật khẩu) → đã thêm vào danh sách cho phép; rà toàn bộ thuộc tính dùng trong mã.

### Triển khai 11/12/2026 (Quản trị đồng ý "thực hiện luôn")
- Kiểm tra trước: 8 tài khoản Firebase đều đăng nhập Google, không ai dùng email/mật khẩu.
- Quản trị gốc theo UID `RbdysFeLNvYegr9ofR9XHCnkbD63` (lasxd1229xl3qnhn@gmail.com); bỏ email dự phòng.
- Luật kiểm tra trường lạ chỉ trên các trường đang ghi → dữ liệu cũ có trường lạ vẫn sửa được (thêm 4 ca test, tổng 90/90 đạt).
- Bản chính 6.0.0 (nhánh dự phòng `backup-5.45`), luật xuất bản qua Firebase Console (lịch sử luật giữ bản 5.45 để quay lại).
- Kiểm tra sau triển khai: quản trị mở 9 trang, đọc dữ liệu bình thường, không lỗi quyền.

### Chưa làm được trong 6.0 (cần bạn thao tác)
- Firebase staging, App Check, giới hạn khóa API, service account, Apps Script Drive, Cloudflare token – xem `docs/quan-tri-6.0.md`.
