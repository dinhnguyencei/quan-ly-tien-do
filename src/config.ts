// 6.0 – Cấu hình theo môi trường build (vite build --mode production | staging | test)
//  production : bản chính – cấu hình Firebase cố định trong mã, KHÔNG cho ghi đè, KHÔNG chế độ "chỉ lưu trên trình duyệt"
//  staging    : /beta – dự án Firebase staging (nếu đã khai báo), cùng các ràng buộc như bản chính
//  test / development : cho phép máy chủ giả (?mock=1), chế độ máy đơn, ghi đè cấu hình – chỉ dùng khi phát triển, kiểm thử
// Cấu hình web Firebase là thông tin công khai theo thiết kế; bảo mật nằm ở firestore.rules + App Check.
export type FbConfig = { apiKey: string; authDomain: string; projectId: string; storageBucket?: string; messagingSenderId?: string; appId?: string; measurementId?: string };

const PROD: FbConfig = {
  apiKey: 'AIzaSyAbM7WqNybkhY6vPK-MaLnflWbKFK9c2D4',
  authDomain: 'tien-do-9-cau.firebaseapp.com',
  projectId: 'tien-do-9-cau',
  storageBucket: 'tien-do-9-cau.firebasestorage.app',
  messagingSenderId: '725025333693',
  appId: '1:725025333693:web:06c318da6f09c8eb42b2d4',
};
// Điền khi đã tạo dự án Firebase "tien-do-staging" (Firebase Console → Cài đặt dự án → Ứng dụng web → cấu hình)
const STAGING: FbConfig | null = null;

// Khóa Fraud Defense / reCAPTCHA Enterprise (site key, công khai) cho App Check; để trống = chưa bật App Check
// 6.17.2: bật ở beta và trang chính (12/12/2026)
const APP_CHECK_KEY: Record<string, string> = { production: '6LdIzkUuAAAAABF_ug-eD555Dfyg8QXcPDAgtXME', staging: '6LdIzkUuAAAAABF_ug-eD555Dfyg8QXcPDAgtXME' };

export const MODE: string = import.meta.env.MODE;
export const STRICT: boolean = MODE === 'production' || MODE === 'staging';
export const IS_BETA: boolean = MODE === 'staging';
/** Bản beta đang dùng chung máy chủ với bản chính (chưa có dự án staging) */
export const BETA_SHARES_PROD: boolean = IS_BETA && !STAGING;
export const FIREBASE: FbConfig | null = MODE === 'staging' ? (STAGING || PROD) : MODE === 'production' ? PROD : null;
export const APP_CHECK_SITE_KEY: string = APP_CHECK_KEY[MODE] || '';
/** Email quản trị gốc – chỉ để giao diện biết có nên thử tạo hồ sơ quản trị; quyền thật do firestore.rules quyết định theo UID */
export const ROOT_ADMIN_EMAILS: string[] = ['lasxd1229xl3qnhn@gmail.com'];
/** Tự đăng xuất khi lần đăng nhập gần nhất quá số ngày này (luật Firestore chặn cùng mốc) */
export const SESSION_DAYS = 30;
