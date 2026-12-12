# Quản lý tiến độ – hướng dẫn phát triển

Web app quản lý tiến độ thi công và phòng thí nghiệm của LAS-XD 58.042, Công ty CP TVXD Hoàng Long.
- Bản chính: https://quan-ly-tien-do.pages.dev/
- Bản thử (beta): https://quan-ly-tien-do.pages.dev/beta/
- Dữ liệu dùng Firebase dự án `tien-do-9-cau`, gói Spark miễn phí.

## Cấu trúc
| Thư mục / tệp | Nội dung |
|---|---|
| `src/main.js` | Khởi động, trạng thái dự án, điều hướng, đồng bộ tiến độ, các trang theo dự án |
| `src/shell.ts` | Khung giao diện: menu trái, thanh dưới điện thoại, chuông |
| `src/router.js` | Địa chỉ trang `#/du-an/{dự án}/{trang}/{hạng mục}`, `#/ptn/…`, `#/quan-tri/…`, `#/bao-cao` |
| `src/logic.js` | Hàm tính thuần: ngày, trạng thái cấu kiện, **hạn siêu âm / PDA**, % hoàn thành (có kiểm thử) |
| `src/perms.ts` | Ma trận quyền phòng thí nghiệm phía giao diện |
| `src/cloud-firebase.js`, `src/cloud.js` | Kết nối Firestore thật và máy chủ giả (`?mock=1`) có cùng giao diện hàm |
| `src/data/sync.ts` | Đồng bộ theo phần thay đổi (`_ts`) và bộ đệm IndexedDB |
| Mô-đun tải khi cần | `home.js`, `quick.js` (Nhập nhanh), `wizard.js` (tạo dự án), `tab-report.js` (báo cáo), `tab-settings.js`, `logs.js` (nhật ký), `attach.js` (ảnh), `ptn.js` + `staff.js` / `equipment.js` / `samples.js` / `payments.js` / `ptnhome.js` / `ptnreport.js`, 3D (`model3d.js`, `tunnel3d.js`, `road3d.js`) |
| `src/ui/` | `html.ts` (chỉ nơi này được gán innerHTML, có lọc), `table.js` (bảng dùng chung), `icons.ts`, `qr.js`, `attach-panel.js` |
| `firebase/firestore.rules` | Luật bảo mật. Mọi quyền thật đều nằm ở đây |
| `tests/unit` | Vitest: tính toán, quyền, địa chỉ trang, bảng, đồng bộ, nhật ký |
| `tests/rules` | Kiểm thử luật trên Firestore Emulator (chạy trong CI) |
| `apps-script/` | `attach-drive.gs` (ảnh vào Drive), `backup-drive.gs` (sao lưu) |
| `.github/workflows/` | `ci.yml`, `deploy.yml`, `backup.yml` |

## Lệnh
```bash
npm ci --legacy-peer-deps
npm run dev            # http://localhost:5173 – thêm ?mock=1 để dùng máy chủ giả
npm test               # kiểm thử đơn vị
npm run coverage       # độ phủ phần tính toán (ngưỡng 60%)
npm run e2e            # kiểm thử giao diện 4 khổ màn hình (Playwright, máy chủ giả)
npm run test:rules     # cần Java + Firebase CLI (CI tự chạy)
npm run build          # bản chính → dist/
npm run build:beta     # bản beta (--mode staging, base /beta/)
npx tsc --noEmit -p . && npm run lint
```

## Quy tắc mã
- Không gán `innerHTML` hay `insertAdjacentHTML` trực tiếp; dùng `setHTML` hoặc `insertHTML` trong `src/ui/html.ts`. ESLint chặn các cách khác.
- CSP chỉ cho `script-src 'self'`, nên không dùng `onclick="…"` trong HTML; gán bằng `addEventListener` hoặc `.onclick`.
- Mỗi tính năng ghi dữ liệu mới phải có luật Firestore và ca kiểm thử luật đi kèm, gồm cả các ca "tấn công".
- Chỉ dùng thư viện giấy phép MIT, ISC, Apache hoặc BSD. Chi phí vận hành phải là 0 đồng.
- Mỗi lần đọc / ghi Firestore phải nghĩ đến hạn mức: 50.000 đọc và 20.000 ghi mỗi ngày cho cả hệ thống. Xem `docs/van-hanh.md`.

## Kiểm thử giao diện
`npm run e2e` build bản `--mode test`, rồi chạy `tests/e2e/*.spec.mjs` bằng Playwright với máy chủ giả. CI cũng tự chạy lệnh này ở job `e2e`.
- Khổ màn hình: 1440×900, 820×1180, 390×844, 360×800.
- Luồng kiểm tra:
  - mở mọi trang;
  - nhập nhanh;
  - quy trình duyệt mẫu;
  - báo cáo;
  - mất mạng;
  - mạng chậm.
- Trên máy phát triển cần trình duyệt Chromium. Dùng `npx playwright install chromium`, hoặc đặt `PLAYWRIGHT_BROWSERS_PATH` trỏ tới thư mục Chromium có sẵn.
