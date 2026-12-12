// luồng chính trên 4 khổ màn hình: mở mọi trang, nhập tiến độ (nhập nhanh), quy trình duyệt mẫu, báo cáo, nhật ký, mất mạng
import { test, expect } from '@playwright/test';
import { login, go, noHScroll, U } from './helpers.mjs';

test('mở mọi trang không lỗi, không cuộn ngang', async ({ page }) => {
  const errs = await login(page);
  for (const h of ['#/viec-cua-toi', '#/du-an/main/tong-quan', '#/du-an/main/tien-do/GR1', '#/du-an/main/nhap-nhanh/GR1', '#/du-an/main/thi-nghiem-coc/GR1', '#/du-an/main/cong-viec',
    '#/ptn/tong-quan', '#/ptn/nhan-su', '#/ptn/thiet-bi', '#/bao-cao', '#/quan-tri/nhat-ky', '#/quan-tri/cai-dat']) {
    await go(page, h, 1800);
    expect(await page.locator('.tab.on').innerText(), h).not.toBe('');
    expect(await noHScroll(page), 'cuộn ngang ở ' + h).toBe(true);
  }
  expect(errs).toEqual([]);
});

test('nhập nhanh: đánh dấu đã thi công, lưu máy chủ, có nhật ký', async ({ page }) => {
  const errs = await login(page);
  await go(page, '#/du-an/main/nhap-nhanh/GR1?ma=C15', 3000);
  await page.locator('[data-act=qkSave][data-k=done]').click();
  await page.waitForTimeout(2500);
  const done = await page.evaluate(() => JSON.parse(localStorage.getItem('cau-mockdb')).docs['progress/GR1']?.prog?.C15?.done);
  expect(done).toBe(true);
  await go(page, '#/quan-tri/nhat-ky', 3000);
  await expect(page.locator('#logTbl tbody tr').first()).toContainText('C15');
  expect(errs).toEqual([]);
});

test('quy trình duyệt mẫu: kiểm tra → duyệt → trả lại có lý do', async ({ page }) => {
  const errs = await login(page);
  await page.evaluate(() => {
    const db = JSON.parse(localStorage.getItem('cau-mockdb'));
    db.docs['testCatalog/1'] = { stt: 1, nhom: 'Bê tông', chiTieu: 'Cường độ chịu nén của bê tông', tieuChuan: 'TCVN 3118:2022', dvt: 'mẫu' };
    db.docs['samples/QNPLK-BT-2026-0001'] = { projectId: 'main', hangMuc: '', maCK: 'C15', viTri: '', loaiMau: 'Mẫu lập phương', chiTieu: [1], ngayLay: '2026-11-10', tuoi: [], ngayThu: '2026-11-17', tnv: '', thietBi: [], status: 'review', kq: { _: { giaTri: '32,5 MPa', dat: true } }, ketLuan: 'dat', kqBy: 'tnv@x.vn' };
    localStorage.setItem('cau-mockdb', JSON.stringify(db));
  });
  await page.reload(); await page.waitForTimeout(4000);
  await go(page, '#/quan-tri/cai-dat', 2500);
  await page.locator('[data-mflag=samples]').check(); await page.waitForTimeout(1000);   // bật mục Phép thử cho dự án
  await go(page, '#/ptn/phep-thu', 3000);
  const st = () => page.evaluate(() => JSON.parse(localStorage.getItem('cau-mockdb')).docs['samples/QNPLK-BT-2026-0001']);
  const open = async () => { await page.evaluate(() => document.querySelector('#dlgHelp')?.open && document.querySelector('#dlgHelp').close()); await page.locator('[data-act=smOpen]').first().click(); await page.waitForTimeout(800); };
  await open(); await page.locator('[data-flow=check]').click(); await page.waitForTimeout(1200);
  expect((await st()).status).toBe('checked');
  await open(); await page.locator('[data-flow=issue]').click(); await page.waitForTimeout(1200);
  expect((await st()).status).toBe('issued');
  await open(); await page.locator('[data-flow=back]').click(); await page.waitForTimeout(500);
  expect((await st()).status).toBe('issued');                                   // chưa ghi lý do → không trả lại
  await page.locator('#smRet').fill('Kết quả ghi sai đơn vị'); await page.locator('[data-flow=back]').click(); await page.waitForTimeout(1200);
  const s = await st(); expect(s.status).toBe('testing'); expect(s.traLai.lyDo).toBe('Kết quả ghi sai đơn vị');
  expect(errs).toEqual([]);
});

test('báo cáo: in tiến độ dự án và báo cáo các dự án', async ({ page }) => {
  const errs = await login(page);
  await page.evaluate(() => {   // thêm dự án thứ hai (báo cáo các dự án chỉ hiện khi có ≥ 2 dự án)
    const db = JSON.parse(localStorage.getItem('cau-mockdb')), r = (db.docs['meta/registry'] ||= {}); r.projects ||= {};
    r.projects.main ||= { name: 'Dự án đường bộ cao tốc Quy Nhơn – Pleiku – theo dõi tiến độ 9 cầu', order: 0 };
    r.projects.p2 = { name: 'Dự án thử nghiệm', order: 9, station: 'Gia Lai' }; localStorage.setItem('cau-mockdb', JSON.stringify(db));
  });
  await page.reload(); await page.waitForTimeout(3000);
  await go(page, '#/bao-cao', 3500);
  await expect(page.locator('#report .rp-head')).toBeVisible();
  await page.locator('[data-act=rpMulti]').click({ timeout: 30000 }); await page.waitForTimeout(6000);
  await expect(page.locator('#report table.rpt').first()).toContainText('Trạm');
  expect(errs).toEqual([]);
});

test('mất mạng: vẫn nhập được (ghi nhận trên máy)', async ({ page, context }) => {
  const errs = await login(page);
  await go(page, '#/du-an/main/nhap-nhanh/GR1?ma=C16', 3000);
  await context.setOffline(true); await page.evaluate(() => dispatchEvent(new Event('offline')));
  await page.locator('[data-act=qkSave][data-k=done]').click(); await page.waitForTimeout(1500);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('cau-mockdb')).docs['progress/GR1']?.prog?.C16?.done)).toBe(true);   // đã ghi nhận
  await context.setOffline(false); await page.evaluate(() => dispatchEvent(new Event('online')));
  expect(errs).toEqual([]);
});

test('mạng chậm (Slow 4G): trang đầu mở trong 30 giây', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium');
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 400, downloadThroughput: 400 * 1024 / 8, uploadThroughput: 400 * 1024 / 8 });
  const t0 = Date.now(); await page.goto(U); await page.locator('[data-auth=google]').waitFor({ timeout: 30000 });
  expect(Date.now() - t0).toBeLessThan(30000);
});
