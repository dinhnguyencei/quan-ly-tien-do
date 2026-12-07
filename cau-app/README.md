# Theo dõi tiến độ thi công 9 cầu – Dự án cao tốc Quy Nhơn – Pleiku (phiên bản 4.0 – trực tuyến)

Toàn bộ ứng dụng nằm trong **một tệp `index.html`**, đã kèm sẵn thư viện 3D Three.js và thư viện Firebase. Ở chế độ máy đơn, ứng dụng không cần máy chủ và không gửi dữ liệu ra ngoài. Ở chế độ trực tuyến (bản 4.0), dữ liệu lưu trên Firebase. Tệp `cau-config.js` đặt cạnh `index.html` chứa cấu hình máy chủ; để trống thì ứng dụng chạy chế độ máy đơn.

## 1. Chạy ứng dụng
- Nhấp đúp `index.html` để mở bằng Chrome hoặc Edge.
- **Cập nhật từ bản cũ:** chép tệp mới đè lên tệp cũ, **đúng thư mục cũ**, rồi mở lại. Dữ liệu của bản 1 và bản 2 (một cầu) được tự chuyển sang **Cầu Sông Ba**: tên cọc đổi từ `M1-C01…` sang `C1…`, mã dầm từ `N01-D1` sang `N1-D1`.
- **Mạng nội bộ:** chạy `npx http-server . -p 8080` (hoặc `python -m http.server 8080`) trong thư mục chứa tệp. Các máy khác mở `http://<IP-máy>:8080`. Có thể đưa lên hosting tĩnh (GitHub Pages, Netlify…).
- **Lưu ý:** mỗi máy, mỗi trình duyệt lưu dữ liệu riêng, các máy không tự đồng bộ với nhau. Dùng **Sao lưu JSON** và **Khôi phục từ JSON** để chuyển dữ liệu giữa các máy.
- **Sửa mã nguồn:** cần Node.js 18 trở lên. Chạy `npm install && npm run build`, tệp kết quả là `dist/index.html`.

## 2. Các tab
| Tab | Nội dung |
|---|---|
| Tổng hợp 9 cầu | Bảng tổng hợp tiến độ 9 cầu: cọc, bệ, thân trụ (đốt), xà mũ, dầm đã đúc, đã lắp, đang ở bãi, bản mặt cầu, PDA, khoan mùn, % hoàn thành. Tổng cộng toàn dự án. Chạm vào dòng để mở cầu đó. |
| Tổng quan cầu | Chỉ số của cầu đang chọn, bảng theo mố/trụ và theo nhịp, biểu đồ lũy kế, danh sách thi công gần đây. |
| Mô hình 3D | Mô hình của cầu đang chọn. Kéo để xoay; nút ✋ Di chuyển để rê mô hình; nút ＋ / － để phóng to, thu nhỏ; nhấp đúp để đưa điểm về giữa. Chạm vào cấu kiện để ghi nhận thi công. |
| Nhập tiến độ | Chia theo hạng mục: **Cọc khoan nhồi · Bệ · Thân trụ (đốt) · Xà mũ · Dầm · Bản mặt cầu**. Mỗi dòng có ô chọn Đã thi công / Chưa thi công và ô ngày thi công. Ghi nhận hàng loạt: tích ô ☐ các dòng, chọn ngày, bấm nút. |
| Bãi đúc dầm | Số dầm đã đúc, đang ở bãi (kèm tuổi dầm), đã lắp; sơ đồ dầm theo nhịp. |
| Thí nghiệm cọc | Cọc thử PDA theo bảng tổng hợp (riêng Cầu Sông Ba đã có chỉ tiêu); bảng tổng hợp siêu âm / PDA / khoan mùn từng cầu. |
| Báo cáo | Báo cáo theo kỳ cho cầu đang chọn, kèm bảng tổng hợp 9 cầu; in khổ A4 ngang hoặc lưu PDF. |
| Cài đặt | Màu sắc, trọng số, kích thước từng cầu, sao lưu / khôi phục / xuất Excel. |

## 0. Bản 4.0 – nhiều người nhập trực tuyến, theo dõi từ xa
- **Hai chế độ:**
  - **Máy đơn:** như trước, dữ liệu nằm trên trình duyệt.
  - **Trực tuyến:** dữ liệu nằm trên Firebase (Google). Phải đăng nhập mới dùng được.
- **Vai trò:**
  - **Quản trị:** toàn quyền, duyệt người dùng.
  - **Nhập liệu:** chỉ sửa số liệu các cầu được giao.
  - **Chỉ xem:** xem tất cả, không sửa.
- **Đồng bộ:** số liệu đồng bộ tức thì giữa mọi người đang mở ứng dụng. Mất mạng vẫn nhập được, có mạng lại thì tự gửi.
- **Nhật ký** (tab 🕘): ghi ai nhập, lúc nào, thay đổi gì.
- **Cài đặt:**
  - Tất cả các tài khoản đều thấy mục **🌐 Kết nối trực tuyến**.
  - Quản trị có thêm mục **👥 Người dùng**.
- **Cài đặt từng bước:** xem **`firebase/HUONG-DAN-FIREBASE.md`**.
- **Tệp đi kèm:** `firebase/firestore.rules` là quy tắc bảo mật, cần thay email quản trị trước khi dùng. `firebase/firebase.json` dùng để đưa ứng dụng lên Firebase Hosting.
- **Chạy thử không cần Firebase:** mở `index.html?mock=1` (máy chủ giả). Email bắt đầu bằng `admin` là quản trị; mở thêm thẻ khác để giả làm người thứ hai.

## 2a. Bản 3.5
- **Tiêu đề và báo cáo in** có logo Công ty CP TVXD Hoàng Long và dòng "LAS-XD 58.042". Logo đã nhúng sẵn trong `index.html`; tệp gốc nằm ở `src/logo-full.png`.
- **Nút ⛶ Toàn màn hình** trên khung mô hình 3D. Bấm lại nút hoặc nhấn Esc để thoát. Trên điện thoại không hỗ trợ toàn màn hình thật thì khung mô hình được phóng to phủ kín màn hình.

## 2b. Kiểm tra cọc và cảnh báo (bản 3.2)
- **Nhập tiến độ → Cọc khoan nhồi:** mỗi cọc có thêm các cột **Siêu âm cọc**, **PDA cọc**, **Khoan mùn**, mỗi cột kèm ngày. Có thể ghi nhận hàng loạt bằng các nút 🔊 Đã siêu âm / PDA / Khoan mùn.
  - Bộ lọc "Đã thi công – chưa siêu âm" để tìm cọc cần siêu âm.
  - Bộ lọc "Cọc tại mố/trụ có PDA" để tìm cọc ở vị trí thử PDA (có nhãn PDA).
- **Cảnh báo siêu âm:** khi mố/trụ đã thi công xong toàn bộ cọc mà còn cọc chưa siêu âm.
  - Hạn = ngày hoàn thiện cọc cuối cùng + 6 ngày.
  - Trước hạn hiện "sắp đến hạn"; từ ngày thứ 6 trở đi hiện "quá hạn".
- **Cảnh báo PDA:** áp dụng cho mố/trụ có cọc thử PDA theo bảng tổng hợp, khi chưa có PDA.
  - Hạn = ngày cọc đầu tiên hoàn thiện + 21 ngày.
  - Hiện "sắp đến hạn" từ 7 ngày trước hạn; quá hạn thì hiện "quá hạn".
  - PDA tính là đã làm khi có cọc của mố/trụ đó được đánh dấu "Đã PDA", hoặc tab Thí nghiệm cọc có ngày thí nghiệm cho vị trí đó.
- **Nơi hiển thị cảnh báo:**
  - Tab Tổng quan cầu: mục Cảnh báo, và ô viền đỏ / viền vàng trên bản đồ tiến độ.
  - Tab Tổng hợp 9 cầu: cột Cảnh báo và danh sách cảnh báo toàn dự án.
- **Cọc đã thí nghiệm (bản 3.4):** cọc đã thi công và đã có ít nhất một thí nghiệm (siêu âm, PDA hoặc khoan mùn) đổi cả thân cọc sang **màu xanh lá** (đổi được ở Cài đặt → "Cọc đã thí nghiệm"); cọc đã thi công nhưng chưa thí nghiệm vẫn màu đỏ.
- **Đánh dấu trên mô hình 3D (bản 3.3):** cọc đã kiểm tra có vòng màu ngay dưới đầu cọc (dưới đáy bệ): xanh dương = siêu âm, tím = PDA, xanh ngọc = khoan mùn. Có thể tắt/bật ở ☰ Lớp → "Đánh dấu siêu âm / PDA / khoan mùn". Ô mã cọc ở bảng bên mô hình cũng có vạch màu tương ứng.
- **Bố cục mới:**
  - Tổng hợp 9 cầu: bảng chia 3 nhóm (Kết cấu phần dưới / phần trên / Kiểm tra cọc), mỗi ô là thanh tiến độ.
  - Tổng quan cầu: thanh tiến độ theo hạng mục, bản đồ tiến độ dạng ma trận (mố/trụ × hạng mục, nhịp × hạng mục).

## 3. Quy ước cấu kiện (theo bảng tổng hợp)
- Mỗi mố/trụ gồm **1 bệ**, **thân 3 đốt** và **xà mũ 2 phần**. Mã cấu kiện: `T1-T-BE` (bệ), `T1-T-TD1` đến `TD3` (đốt thân, đánh số từ dưới lên), `T1-T-XM1` và `XM2` (xà mũ). Hậu tố `-T` / `-P` là đơn nguyên trái / phải.
- **Tên cọc** giữ đúng như bảng: `C1…C234`, hoặc `CM1-1…`, `CM2-1…`.
- **Dầm:** mã `N1-T-D1` (nhịp 1, đơn nguyên trái, dầm 1) cho cầu chia đơn nguyên; `N1-D1` cho cầu không chia.
  - Mỗi dầm có 2 bước: đúc tại bãi và lắp dầm.
  - Dầm đúc rồi nhưng chưa lắp nằm ở bãi đúc (màu cam) và chưa hiện trên cầu.
  - Dầm đã lắp hiện trên nhịp; tại bãi chỉ còn **bóng mờ** kèm nhãn "✓ đã lắp".
- **Bản mặt cầu:** mỗi nhịp một tấm (cầu chia đơn nguyên thì mỗi đơn nguyên một tấm). Chỉ hiện trên mô hình khi đã thi công.
- **Màu:** đỏ là đã thi công, xám là chưa thi công, cam là dầm đang ở bãi.

| Cầu | Lý trình | Mố/trụ | Cọc | Dầm |
|---|---|---|---|---|
| Cửa Tây 1 | Km42+652,00 | 4 (M1-T, M2-T, M1-P, M2-P) | 25 | 1 nhịp: trái 7 + phải 5 = 12 |
| Gròi 1 | Km43+834,54 | 18 | 124 | 9 nhịp × 10 = 90 |
| An Phong 1 | Km48+936,50 | 8 | 64 | 4 nhịp × 10 = 40 |
| Vượt An Hòa | Km52+357 | 2 | 32 | 24 |
| Vượt An Quý | Km53+915 | 2 | 28 | 24 |
| Sông Ba | Km55+004,00 | 18 | 234 | 17 nhịp × 10 = 170 |
| Tầu Dầu | Km57+781 | 7 | 92 | 6 nhịp × 10 = 60 |
| An Phong 2 | Km50+322,90 | 2 | 12 | 1 dầm hộp bản rỗng dài 46,6 m |
| ĐT.667 | Km4+422 – ĐT.667 | 2 | 12 | 1×15 m – **số phiến dầm chưa có trong bảng, đang để 1, cần cập nhật** |

## 4. Phần mô hình là MINH HỌA – cần bổ sung kích thước chính thức
- **Chiều dài nhịp:** chưa có cho Cửa Tây 1, Gròi 1, An Phong 1, An Hòa, An Quý, Tầu Dầu, và Sông Ba từ nhịp N4 trở đi. Đã có: Sông Ba N1–N3 (đọc từ bản vẽ), An Phong 2 là 46,6 m, ĐT.667 là 15 m.
- **Chiều dài và đường kính cọc:** chỉ Sông Ba có số liệu; các cầu khác đang để D1,2 m, L = 10 m.
- **Chiều cao thân mố/trụ, bề rộng cầu/đơn nguyên, cao độ:** chưa có cho tất cả các cầu.
- **Hình học:** hình dạng dầm (I, hộp, bản), tường cánh mố, bố trí cọc trong bệ, vị trí bãi đúc là sơ đồ.
- **Số liệu PDA:** chỉ tiêu PDA của các cầu ngoài Sông Ba chưa có.

Các mục trên được đánh dấu "Minh họa – cần cập nhật" trong Cài đặt. Mô hình không thay thế bản vẽ thiết kế hay BIM.

## 5. Sao lưu và xuất dữ liệu
- **Sao lưu JSON:** sao lưu toàn bộ 9 cầu. Khôi phục bằng **Cài đặt → Khôi phục từ JSON**.
- **Xuất Excel:** gồm 1 trang Tổng hợp (có thêm siêu âm, PDA, khoan mùn, số cảnh báo), 9 trang mỗi cầu (có thêm ngày siêu âm / PDA / khoan mùn của cọc) và 1 trang Thí nghiệm cọc.
- **Xuất CSV:** xuất cầu đang chọn, theo bộ lọc của bảng nhập.

## 6. Đã chạy thử
Đã chạy thử tự động bằng trình duyệt Chromium (Playwright):
- **Số liệu 9 cầu:** số cọc, tên cọc đầu và cuối, số dầm của cả 9 cầu khớp bảng tổng hợp.
- **Bãi đúc:** ở Cầu Gròi 1, 5 dầm trái đã lắp hiện trên nhịp N1 và để lại 5 bóng mờ ở bãi; 5 dầm phải còn ở bãi.
- **Nhập tiến độ:** nhập "đã thi công" cho đốt thân T2-T-TD1 và cọc C30 của Sông Ba thì đúng cấu kiện đó đổi trạng thái.
- **Chuyển cầu:** chuyển giữa các cầu không còn hiện tượng mờ sai.
- **Xuất Excel:** 11 trang, mở lại được.
- **Tải lại trang:** dữ liệu còn nguyên.
- **Dữ liệu cũ:** khôi phục được tệp sao lưu của bản 1.
- **Lỗi:** không có lỗi JavaScript.

Chưa thử trên điện thoại thật và trình duyệt Safari.
