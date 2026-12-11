/**
 * 6.11 – NHẬN ẢNH / TỆP ĐÍNH KÈM TỪ ỨNG DỤNG "Quản lý tiến độ" → LƯU VÀO GOOGLE DRIVE CÔNG TY
 * (không dùng Firebase Storage – gói Spark miễn phí). Firestore chỉ lưu liên kết, tên tệp, người tải, ngày.
 *
 * Bảo mật:
 *  1. Ứng dụng gửi Firebase ID token của người đang đăng nhập. Script hỏi Google Identity Toolkit
 *     (accounts:lookup) – token giả / hết hạn → từ chối. Không có mật khẩu hay khóa bí mật nào trong mã.
 *  2. Đọc hồ sơ users/{uid} trên Firestore BẰNG CHÍNH TOKEN ĐÓ (luật Firestore áp dụng) → chỉ người đã duyệt,
 *     đang hoạt động, không phải Ban giám đốc mới tải lên được. Quyền theo dự án / PTN do luật Firestore kiểm
 *     khi ứng dụng ghi bản ghi liên kết (không ghi được → tệp không hiện trong ứng dụng).
 *  3. Chỉ nhận ảnh JPEG / PNG / WebP và PDF, tối đa 8 MB; tên thư mục / tệp được làm sạch.
 *
 * Triển khai: xem docs/anh-dinh-kem.md. Script properties cần đặt:
 *   ROOT_FOLDER_ID  = mã thư mục Drive gốc (phần cuối link thư mục), VD "Ảnh hiện trường – Quản lý tiến độ"
 *   FIREBASE_API_KEY = apiKey trong cấu hình Firebase của ứng dụng (khóa công khai, đã giới hạn tên miền)
 *   PROJECT_ID      = tien-do-9-cau
 *   SHARE           = "link" (mọi người có link xem được – mặc định) | "private" (chỉ người được chia sẻ thư mục)
 */
var MAX_BYTES = 8 * 1024 * 1024;
var MIME_OK = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf' };
var KIND_DIR = { comp: 'Cấu kiện', sample: 'Phép thử', equip: 'Thiết bị', staff: 'Nhân sự', bbnt: 'Biên bản nghiệm thu' };

function doPost(e) {
  var out = function (o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); };
  try {
    var P = PropertiesService.getScriptProperties();
    var req = JSON.parse(e.postData.contents || '{}');
    // 1) xác minh người dùng
    var u = lookupUser_(req.idToken, P.getProperty('FIREBASE_API_KEY'));
    if (!u) return out({ ok: false, error: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn – đăng nhập lại.' });
    var prof = readUser_(u.localId, req.idToken, P.getProperty('PROJECT_ID'));
    if (!prof) return out({ ok: false, error: 'Không đọc được hồ sơ người dùng.' });
    var role = prof.role, active = prof.active !== false;
    // quyền chi tiết (dự án, công trình, PTN) do luật Firestore kiểm khi ghi bản ghi liên kết; ở đây chặn người chưa duyệt / BGĐ
    var canUp = active && (role === 'admin' || role === 'editor' || role === 'viewer');
    if (!canUp) return out({ ok: false, error: 'Tài khoản chưa được phép tải tệp lên.' });
    // 2) kiểm tra tệp
    var mime = String(req.mime || ''), ext = MIME_OK[mime];
    if (!ext) return out({ ok: false, error: 'Chỉ nhận ảnh JPEG / PNG / WebP hoặc PDF.' });
    var bytes = Utilities.base64Decode(String(req.data || ''));
    if (!bytes.length || bytes.length > MAX_BYTES) return out({ ok: false, error: 'Tệp rỗng hoặc lớn hơn 8 MB.' });
    // 3) thư mục: Gốc / Dự án / Loại / Công trình / Mã
    var root = DriveApp.getFolderById(P.getProperty('ROOT_FOLDER_ID'));
    var path = [clean_(req.projectName || req.pid || 'Khac'), KIND_DIR[req.kind] || 'Khac'];
    if (req.item) path.push(clean_(req.item));
    if (req.ref) path.push(clean_(req.ref));
    var dir = root;
    for (var i = 0; i < path.length; i++) dir = sub_(dir, path[i]);
    var stamp = Utilities.formatDate(new Date(req.takenAt || Date.now()), 'Asia/Ho_Chi_Minh', 'yyyyMMdd_HHmmss');
    var name = clean_(req.ref || 'tep') + '_' + stamp + '_' + clean_((u.email || '').split('@')[0]) + '.' + ext;
    var file = dir.createFile(Utilities.newBlob(bytes, mime, name));
    file.setDescription('Tải lên từ ứng dụng Quản lý tiến độ bởi ' + u.email + (req.note ? ' – ' + String(req.note).slice(0, 300) : ''));
    if ((P.getProperty('SHARE') || 'link') === 'link') file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    return out({ ok: true, fileId: file.getId(), name: name, size: bytes.length, url: 'https://drive.google.com/file/d/' + file.getId() + '/view',
      thumb: mime.indexOf('image/') === 0 ? 'https://drive.google.com/thumbnail?id=' + file.getId() + '&sz=w400' : '' });
  } catch (err) { return out({ ok: false, error: String(err).slice(0, 200) }); }
}
// GET để kiểm tra script đang chạy (không trả dữ liệu)
function doGet() { return ContentService.createTextOutput(JSON.stringify({ ok: true, service: 'qltd-attach', v: '6.11' })).setMimeType(ContentService.MimeType.JSON); }

function lookupUser_(idToken, apiKey) {
  if (!idToken || !apiKey) return null;
  var r = UrlFetchApp.fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + encodeURIComponent(apiKey), {
    method: 'post', contentType: 'application/json', payload: JSON.stringify({ idToken: idToken }), muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) return null;
  var u = (JSON.parse(r.getContentText()).users || [])[0];
  return u && u.emailVerified ? u : null;
}
function readUser_(uid, idToken, projectId) {
  var r = UrlFetchApp.fetch('https://firestore.googleapis.com/v1/projects/' + projectId + '/databases/(default)/documents/users/' + encodeURIComponent(uid), {
    headers: { Authorization: 'Bearer ' + idToken }, muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) return null;
  var f = JSON.parse(r.getContentText()).fields || {}, v = function (k) { var x = f[k]; return x ? (x.stringValue !== undefined ? x.stringValue : x.booleanValue) : undefined; };
  return { role: v('role'), active: v('active') };
}
function sub_(dir, name) { var it = dir.getFoldersByName(name); return it.hasNext() ? it.next() : dir.createFolder(name); }
function clean_(s) { return String(s).replace(/[\\/:*?"<>|#%\u0000-\u001f]/g, '-').replace(/\s+/g, ' ').trim().slice(0, 80) || 'khac'; }
