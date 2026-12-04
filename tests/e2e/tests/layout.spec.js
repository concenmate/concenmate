// 版面自動檢查：用唔同尺寸（細手機、普通手機、iPad、電腦）同唔同語言打開
// 未登入主頁（Landing page），自動檢查常見嘅排版問題，並且每個尺寸都截一張
// 圖放喺 test-results/layout/，方便你自己用眼再睇一次。
// 唔使登入，唔會改動任何資料。
const { test, expect, webkit } = require('@playwright/test');
const { useStagingAccess } = require('./access');

const STAGING_URL = process.env.STAGING_URL || 'https://staging.concenmate.com/';

const DEVICES = [
  // engine：'webkit' = Safari 引擎（iPhone／iPad 真係用緊嘅），'chromium' = Chrome 引擎（Android／電腦）
  { name: '細手機-Android-Samsung', width: 360, height: 780, mobile: true, engine: 'chromium' },
  { name: '細手機-iPhoneSE', width: 375, height: 667, mobile: true, engine: 'webkit' },
  { name: '手機-iPhone15', width: 393, height: 852, mobile: true, engine: 'webkit' },
  { name: '手機-Android-Pixel', width: 412, height: 915, mobile: true, engine: 'chromium' },
  { name: '平板-iPad', width: 820, height: 1180, mobile: true, engine: 'webkit' },
  { name: '電腦-Chrome', width: 1400, height: 900, mobile: false, engine: 'chromium' },
  { name: '電腦-Safari', width: 1400, height: 900, mobile: false, engine: 'webkit' },
];
const LANGS = [
  { code: 'zh-Hant', name: '繁中' },
  { code: 'en', name: '英文' },
];

for (const d of DEVICES) {
  for (const lang of LANGS) {
    test(`版面檢查：${d.name}（${lang.name}）`, async ({ browser }) => {
      let ownBrowser = null;
      if (d.engine === 'webkit') {
        try {
          ownBrowser = await webkit.launch();
        } catch (e) {
          throw new Error('未安裝 Safari 引擎（WebKit）。請喺 tests/e2e 資料夾打一次：npx playwright install webkit');
        }
      }
      const useBrowser = ownBrowser || browser;
      const context = await useBrowser.newContext({
        viewport: { width: d.width, height: d.height },
        deviceScaleFactor: 2,
        isMobile: d.mobile,
        hasTouch: d.mobile,
        locale: 'zh-HK',
      });
      await useStagingAccess(context);
      // 一開網站就用指定語言
      await context.addInitScript((code) => {
        try { localStorage.setItem('concenmate_lang', code); } catch (e) {}
      }, lang.code);
      const page = await context.newPage();
      try {
        await page.goto(STAGING_URL);
        const isProd = await page.evaluate(() => !!window.IS_PROD_SITE);
        if (isProd) throw new Error('呢個網址載入咗正式站設定，停止測試');
        await expect(page.locator('#landing-page'), '未登入主頁冇顯示').toBeVisible({ timeout: 60000 });
        await page.waitForTimeout(1200); // 等字型同圖片載入

        const report = await page.evaluate(() => {
          const problems = [];
          const vw = window.innerWidth;
          const rect = (el) => el.getBoundingClientRect();

          // 1. 唔應該可以左右捲動（有嘢闊過個畫面）
          const sw = document.documentElement.scrollWidth;
          if (sw > vw + 1) problems.push(`頁面闊過畫面 ${sw - vw}px，可以左右捲動`);

          // 2. 頂部按鈕：唔可以係空白、唔可以太細、唔可以超出畫面
          document.querySelectorAll('.landing-nav-actions button').forEach((b, i) => {
            const r = rect(b);
            const label = (b.innerText || '').trim();
            const icon = Array.from(b.querySelectorAll('svg, img')).some((el) => el.getBoundingClientRect().width > 4);
            if (!label && !icon) problems.push(`頂部第 ${i + 1} 粒按鈕係空白（冇字亦冇圖示）`);
            if (r.width < 32 || r.height < 28) problems.push(`頂部第 ${i + 1} 粒按鈕太細（${Math.round(r.width)}×${Math.round(r.height)}）`);
            if (r.right > vw + 1 || r.left < -1) problems.push(`頂部第 ${i + 1} 粒按鈕超出畫面`);
          });

          // 3. 主標題、說明文字：文字唔可以伸出自己個框（會被遮住）
          document.querySelectorAll('.landing-hero-h1 span, .landing-hero-sub, .landing-hero-h1').forEach((el) => {
            if (el.scrollWidth > el.clientWidth + 2) problems.push(`文字超出範圍被遮住：「${(el.innerText || '').slice(0, 20)}…」`);
            const r = rect(el);
            if (r.right > vw + 1) problems.push(`文字伸出畫面右邊：「${(el.innerText || '').slice(0, 20)}…」`);
          });

          // 4. 主標題唔可以同右邊水獺圖重疊（電腦版）
          const h1 = document.querySelector('.landing-hero-h1');
          const art = document.querySelector('.landing-hero-art-visual');
          const text = document.querySelector('.landing-hero-text');
          if (h1 && art) {
            const a = rect(h1), b = rect(art);
            const overlap = a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
            if (overlap) problems.push('主標題同水獺圖重疊');
          }

          // 5. 手機版：水獺圖同下面文字之間唔應該有一大片空白
          if (art && text && vw <= 860) {
            const artBox = rect(document.querySelector('.landing-hero-art'));
            const gap = rect(text).top - artBox.bottom;
            if (gap > 80) problems.push(`水獺圖下面空白太多（${Math.round(gap)}px）`);
          }

          // 6. 主標題有冇單獨一個字跌落新一行（中文）
          document.querySelectorAll('.landing-hero-h1 span').forEach((el) => {
            const range = document.createRange();
            range.selectNodeContents(el);
            const lines = Array.from(range.getClientRects()).map((r) => Math.round(r.top));
            const uniq = [...new Set(lines)];
            if (uniq.length > 1 && /[一-鿿]/.test(el.innerText)) {
              const lastLineChars = Array.from(range.getClientRects()).filter((r) => Math.round(r.top) === uniq[uniq.length - 1]);
              const w = lastLineChars.reduce((s, r) => s + r.width, 0);
              const fontSize = parseFloat(getComputedStyle(el).fontSize);
              if (w < fontSize * 1.5) problems.push(`主標題最後一行得一個字：「${el.innerText}」`);
            }
          });
          return problems;
        });

        await page.screenshot({ path: `test-results/layout/${d.name}-${lang.name}.png`, fullPage: false });
        await page.screenshot({ path: `test-results/layout/${d.name}-${lang.name}-整頁.png`, fullPage: true });
        expect(report, `${d.name}（${lang.name}）發現排版問題：\n- ${report.join('\n- ')}`).toEqual([]);
      } finally {
        await context.close();
        if (ownBrowser) await ownBrowser.close();
      }
    });
  }
}
