# Hướng dẫn đưa ứng dụng theo dõi tiến độ 9 cầu lên mạng (Firebase)

Sau khi làm xong: mọi người mở **một đường link** (ví dụ `https://tien-do-9-cau.web.app`) và đăng nhập để nhập số liệu. Bạn ở xa vẫn thấy tiến độ cập nhật ngay. Không cần thuê máy chủ, dùng gói **miễn phí (Spark)** của Firebase.

Cần: một tài khoản Google, máy tính có Chrome hoặc Edge, khoảng 20–30 phút cho lần đầu.

---

## Bước 1 – Tạo dự án Firebase
1. Vào https://console.firebase.google.com, đăng nhập bằng tài khoản Google, bấm **Tạo dự án** (Create a project).
2. Đặt tên, ví dụ `tien-do-9-cau`. Firebase tạo **mã dự án** (Project ID), ví dụ `tien-do-9-cau` hoặc `tien-do-9-cau-1a2b3`. Ghi mã này lại.
3. Google Analytics: có thể **tắt**, không cần. Bấm Tạo.

## Bước 2 – Bật đăng nhập bằng Email/Mật khẩu
1. Menu trái **Build → Authentication** → **Get started**.
2. Thẻ **Sign-in method** → chọn **Email/Password** → bật **Enable** (dòng đầu) → **Save**.
3. Nên làm thêm: thẻ **Templates**, chọn ngôn ngữ thư là **Tiếng Việt**, để thư "Quên mật khẩu" gửi bằng tiếng Việt.

## Bước 3 – Tạo cơ sở dữ liệu Firestore
1. Menu trái **Build → Firestore Database** → **Create database**.
2. Vị trí (Location): chọn **asia-southeast1 (Singapore)**, gần Việt Nam nhất. **Không đổi được sau khi tạo.**
3. Chọn **Start in production mode** → **Create**.

## Bước 4 – Dán quy tắc bảo mật (quan trọng)
1. Mở tệp `firestore.rules` (trong thư mục `firebase`) bằng Notepad.
2. Thay `EMAIL_QUAN_TRI@gmail.com` bằng **email bạn sẽ dùng làm quản trị**. Muốn có nhiều quản trị thì ghi dạng `['a@gmail.com', 'b@gmail.com']`.
3. Trong Firebase Console: **Firestore Database → thẻ Rules** → xóa hết nội dung cũ → dán toàn bộ nội dung tệp → **Publish**.

> Quy tắc này đảm bảo: người chưa đăng nhập hoặc chưa được duyệt **không xem được gì**; người nhập liệu chỉ sửa được **cầu được giao**; nhật ký **không ai sửa hay xóa được**.

## Bước 5 – Lấy đoạn cấu hình web
1. Bấm biểu tượng ⚙️ cạnh "Project Overview" → **Project settings** → thẻ **General**.
2. Kéo xuống mục **Your apps** → bấm biểu tượng **`</>`** (Web) → đặt tên `tien-do-cau` → **Register app**. **Không** cần tích ô "Firebase Hosting" ở bước này.
3. Firebase hiện đoạn mã có dòng `const firebaseConfig = { apiKey: "...", authDomain: "...", projectId: "...", ... };`. **Sao chép đoạn `firebaseConfig` này.**

> Đoạn cấu hình này **không phải mật khẩu**: ai cũng thấy được trong trang web. Dữ liệu được bảo vệ bằng đăng nhập và quy tắc ở Bước 4.

## Bước 6 – Kết nối ứng dụng và khởi tạo dữ liệu (làm trên máy của bạn)
1. Mở `index.html` bằng Chrome trên **máy bạn đang có số liệu**.
2. Tab **Cài đặt** → mục **🌐 Kết nối trực tuyến (Firebase)** → dán đoạn `firebaseConfig` → bấm **Kết nối máy chủ trên trình duyệt này**.
3. Màn hình đăng nhập hiện ra → bấm **Đăng ký** → dùng **đúng email quản trị** đã ghi ở Bước 4, đặt mật khẩu (từ 6 ký tự).
4. Ứng dụng hỏi **Khởi tạo dữ liệu trên máy chủ**:
   - **Đưa dữ liệu đang có trên máy này lên máy chủ**: dùng số liệu bạn đã nhập (khuyên dùng).
   - **Bắt đầu với 9 cầu theo bảng tổng hợp**: bắt đầu từ trống.
5. Vào **Cài đặt → Tải tệp cau-config.js**. Tệp này chứa cấu hình máy chủ, dùng ở Bước 7.

> ⚠ Hãy đăng ký tài khoản quản trị **ngay sau khi dán quy tắc**, trước khi phát link cho người khác.

## Bước 7 – Phát hành đường link cho mọi người (chọn 1 cách)

Thư mục `firebase/public` đã có sẵn **`index.html`** và một tệp **`cau-config.js`** để trống. **Thay tệp `cau-config.js` này bằng tệp vừa tải ở Bước 6.**

### Cách 1 – Firebase Hosting (khuyên dùng; link dạng `https://<mã-dự-án>.web.app`)
Cần cài Node.js (https://nodejs.org, bản LTS) một lần. Mở **Command Prompt** trong thư mục `firebase` (thư mục chứa `firebase.json`; đặt thư mục `public` vào đây):
```
npm install -g firebase-tools
firebase login
firebase use --add            (chọn đúng dự án ở Bước 1)
firebase deploy
```
Xong, màn hình hiện **Hosting URL**: `https://<mã-dự-án>.web.app`. Lệnh `firebase deploy` cũng tải luôn tệp quy tắc `firestore.rules`.
Muốn cập nhật phiên bản mới: chép `index.html` mới vào `public` rồi chạy lại `firebase deploy`.

### Cách 2 – Netlify Drop (không cần cài gì)
Vào https://app.netlify.com/drop → kéo thả thư mục `public` vào trang → nhận được link `https://…netlify.app`. Nên tạo tài khoản Netlify miễn phí để link không bị xóa.
Sau đó vào Firebase **Authentication → Settings → Authorized domains** → **Add domain** → nhập tên miền netlify vừa nhận.

### Cách 3 – Gửi thư mục cho từng người (chỉ dùng trên máy tính)
Nén thư mục `public` gửi qua Zalo hoặc email. Người nhận giải nén, mở `index.html` bằng Chrome. Cách này không phù hợp với điện thoại.

## Bước 8 – Thêm người dùng
1. Người dùng mở link → **Đăng ký** (họ tên, email, mật khẩu) → thấy màn hình "Đang chờ phê duyệt".
2. Bạn (quản trị) vào **Cài đặt → 👥 Người dùng** → chọn **Vai trò**:
   - **Nhập liệu**: tích các cầu được giao (số 1–9 là STT cầu trong bảng tổng hợp). Chỉ được sửa số liệu các cầu này, các cầu khác chỉ xem.
   - **Chỉ xem**: xem tất cả, không sửa (dành cho lãnh đạo, chủ đầu tư).
   - **Quản trị**: toàn quyền, gồm sửa cấu hình cầu và duyệt người dùng.
3. Màn hình của người dùng **tự mở** ngay khi được duyệt.
4. Muốn khóa một người: đổi vai trò về **Chờ duyệt**. Muốn xóa hẳn tài khoản: Firebase **Authentication → Users** → xóa.

## Sử dụng hằng ngày
- **Đồng bộ tức thì:** số liệu một người nhập hiện ngay trên máy những người đang mở ứng dụng. Góc trên bên phải có trạng thái **● Đã đồng bộ**, **● Đang gửi…** hoặc **● Mất mạng**.
- **Mất mạng ở công trường:** vẫn nhập bình thường. Có mạng lại thì ứng dụng tự gửi. Không đóng trình duyệt hay xóa dữ liệu duyệt web trước khi gửi xong.
- **Tab 🕘 Nhật ký:** 200 thay đổi gần nhất – ai nhập, lúc nào, cấu kiện nào, trước và sau.
- **Sao lưu:** quản trị nên bấm **Sao lưu JSON** hằng tuần. Gói miễn phí không có sao lưu tự động.

## Chi phí và giới hạn
- Gói **Spark (miễn phí)** có hạn mức đọc, ghi và dung lượng mỗi ngày, rộng rãi so với nhu cầu 9 cầu. Mỗi lần mở ứng dụng chỉ đọc khoảng 20 tài liệu, cộng thêm phần nhật ký khi mở tab Nhật ký. Xem hạn mức hiện hành tại https://firebase.google.com/pricing.
- Nếu vượt hạn mức trong ngày, Firebase tạm ngừng đến hôm sau, **không tự tính tiền** khi bạn vẫn ở gói Spark.

## Xử lý sự cố
| Hiện tượng | Cách xử lý |
|---|---|
| "Chưa bật đăng nhập Email/Mật khẩu…" | Làm lại Bước 2 |
| Đăng ký quản trị xong vẫn "Chờ phê duyệt" | Email trong `firestore.rules` chưa đúng hoặc chưa bấm **Publish**. Sửa quy tắc, **xóa** tài khoản trong Authentication → Users và trong Firestore → `users`, rồi đăng ký lại |
| "Không đủ quyền thực hiện thao tác này" | Người dùng chưa được giao cầu đó, hoặc đang là "Chỉ xem" |
| Mở link bị trắng / không có màn hình đăng nhập | Kiểm tra `cau-config.js` nằm cùng thư mục với `index.html` |
| Muốn quay về dùng một mình, không cần mạng | Cài đặt → **Ngắt kết nối trên trình duyệt này** (chỉ có khi cấu hình được dán ở Bước 6, không phải từ tệp `cau-config.js`) |

## Thử trước khi có Firebase
Mở `index.html?mock=1`. Ứng dụng chạy với **máy chủ giả** ngay trên trình duyệt để xem thử các màn hình đăng nhập, phân quyền, nhật ký. Email bắt đầu bằng `admin` là quản trị. Mở thêm một thẻ khác để giả làm người thứ hai. Dữ liệu máy chủ giả chỉ nằm trên trình duyệt đó, **không dùng cho công việc thật**.
