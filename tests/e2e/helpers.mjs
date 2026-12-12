// đăng nhập máy chủ giả, tạo dữ liệu mẫu, gom lỗi JavaScript
export const U = 'index.html?mock=1';
export async function login(page, { email = 'admin@gmail.com' } = {}) {
  const errs = [];
  page.on('pageerror', e => errs.push(String(e)));
  page.on('dialog', d => (d.type() === 'prompt' ? d.accept(email) : d.accept()));
  await page.addInitScript(() => { try { localStorage.setItem('cau-tour-v1', 'test'); } catch (e) { } });
  await page.goto(U);
  await page.locator('[data-auth=google]').click();
  await page.waitForTimeout(3000);
  if (await page.locator('[data-init=empty]').count()) { await page.locator('[data-init=empty]').click(); await page.waitForTimeout(7000); }
  return errs;
}
export const go = async (page, hash, ms = 2500) => { await page.goto(U + hash); await page.waitForTimeout(ms); };
export const noHScroll = page => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
