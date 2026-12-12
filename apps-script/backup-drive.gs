/**
 * 6.0 – Nhận tệp sao lưu (đã mã hóa) từ GitHub Actions, lưu vào thư mục Google Drive công ty, giữ 8 bản mới nhất.
 * Triển khai: script.google.com → Dự án mới → dán mã → Project Settings → Script properties:
 *   FOLDER_ID = mã thư mục Drive (phần cuối link thư mục)
 *   TOKEN     = chuỗi bí mật ngẫu nhiên ≥ 32 ký tự (trùng GitHub Secret DRIVE_WEBAPP_TOKEN)
 * Deploy → New deployment → Web app → Execute as: Me · Who has access: Anyone → chép URL vào GitHub Secret DRIVE_WEBAPP_URL.
 * Bảo mật: không có TOKEN đúng thì không ghi được; tệp đã mã hóa AES-GCM nên lộ tệp cũng không đọc được nội dung.
 */
function doPost(e) {
  var props = PropertiesService.getScriptProperties();
  var out = function (o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); };
  try {
    var req = JSON.parse(e.postData.contents);
    if (!req.token || req.token !== props.getProperty('TOKEN')) return out({ ok: false, error: 'token' });
    if (!/^sao-luu-firestore_[\w.-]+\.json$/.test(req.name || '')) return out({ ok: false, error: 'name' });
    var folder = DriveApp.getFolderById(props.getProperty('FOLDER_ID'));
    var f = folder.createFile(req.name, req.content, 'application/json');
    // giữ N bản mới nhất
    var keep = Math.max(3, Math.min(30, req.keep || 8)), list = [], it = folder.getFiles();
    while (it.hasNext()) { var x = it.next(); if (/^sao-luu-firestore_/.test(x.getName())) list.push(x); }
    list.sort(function (a, b) { return b.getDateCreated() - a.getDateCreated(); });
    for (var i = keep; i < list.length; i++) list[i].setTrashed(true);
    return out({ ok: true, id: f.getId(), kept: Math.min(keep, list.length), removed: Math.max(0, list.length - keep) });
  } catch (err) { return out({ ok: false, error: String(err).slice(0, 200) }); }
}

/**
 * 6.17 – Tạo TOKEN ngẫu nhiên (64 ký tự) và lưu vào Script properties.
 * Cách dùng: trong trình chỉnh sửa chọn hàm taoToken → Chạy → mở "Nhật ký thực thi", chép chuỗi vào GitHub Secret DRIVE_WEBAPP_TOKEN.
 * Đã có TOKEN thì không ghi đè (muốn đổi: xóa thuộc tính TOKEN rồi chạy lại, nhớ cập nhật GitHub Secret).
 */
function taoToken() {
  var props = PropertiesService.getScriptProperties();
  var cu = props.getProperty('TOKEN');
  if (cu) { Logger.log('Đã có TOKEN (dài ' + cu.length + ' ký tự). Không ghi đè.'); return; }
  var t = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
  props.setProperty('TOKEN', t);
  Logger.log('TOKEN mới (chép vào GitHub Secret DRIVE_WEBAPP_TOKEN): ' + t);
}
