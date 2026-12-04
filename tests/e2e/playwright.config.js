// ConcenMate 自動化測試設定
// - 只會打開 Staging 網址（.env 入面嘅 STAGING_URL），唔會掂到正式站
// - 用 Chrome 內建嘅「假鏡頭／假咪」，唔使真人坐喺部機前面
// - 出錯時自動截圖、錄影、記低每一步（trace），方便睇係邊一步出事
require('dotenv').config();
const { defineConfig } = require('@playwright/test');

const stagingUrl = process.env.STAGING_URL || 'https://staging.concenmate.com/';
// 只擋正式網站（concenmate.com／www.concenmate.com），staging.concenmate.com 可以
if (/^https?:\/\/(www\.)?concenmate\.com(\/|$)/i.test(stagingUrl)) {
  throw new Error('STAGING_URL 指向咗正式站 concenmate.com！測試只可以喺 Staging 行。');
}

module.exports = defineConfig({
  testDir: './tests',
  timeout: 4 * 60 * 1000,          // 每個測試最長 4 分鐘（包括 Cloud Function 冷啟動）
  expect: { timeout: 30 * 1000 },  // 每個檢查最多等 30 秒
  fullyParallel: false,
  workers: 1,                       // 一次只行一個測試，避免幾個測試搶同一對帳戶
  retries: 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: stagingUrl,
    browserName: 'chromium',
    headless: true,
    viewport: { width: 1400, height: 900 },
    locale: 'zh-HK',
    permissions: ['camera', 'microphone'],
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    trace: 'retain-on-failure',
    launchOptions: {
      args: [
        '--use-fake-ui-for-media-stream',      // 自動批准鏡頭／咪權限
        '--use-fake-device-for-media-stream',  // 用假鏡頭畫面同假聲音
        '--autoplay-policy=no-user-gesture-required',
      ],
    },
  },
});
