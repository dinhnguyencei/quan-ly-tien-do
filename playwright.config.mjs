// 6.17 – kiểm thử giao diện tự động (máy chủ giả ?mock=1) – chạy trong CI mỗi lần đẩy mã
import { defineConfig, devices } from '@playwright/test';
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 90_000,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : 1,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]] : 'list',
  use: { baseURL: 'http://127.0.0.1:8765/', trace: 'retain-on-failure', screenshot: 'only-on-failure', locale: 'vi-VN', timezoneId: 'Asia/Ho_Chi_Minh' },
  // máy chủ tĩnh trả 404 thật cho tệp thiếu (vite preview trả index.html → lỗi cú pháp giả với cau-config.js)
  webServer: { command: 'python3 -m http.server 8765 --bind 127.0.0.1 --directory dist', url: 'http://127.0.0.1:8765/index.html', reuseExistingServer: !process.env.CI, timeout: 60_000 },
  projects: [
    { name: 'pc-1440', use: { viewport: { width: 1440, height: 900 } } },
    { name: 'tablet-820', use: { viewport: { width: 820, height: 1180 }, hasTouch: true } },
    { name: 'phone-390', use: { ...devices['iPhone 13'], browserName: 'chromium', viewport: { width: 390, height: 844 } } },
    { name: 'phone-360', use: { viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true } },
  ],
});
