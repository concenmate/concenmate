// 登入後版面檢查：用學生 A 登入，喺 7 種尺寸（Android／iPhone／iPad／電腦）
// 逐個主要分頁打開，自動檢查常見排版問題，並且每頁截一張圖放喺
// test-results/layout-app/。只係「睇」，唔會改動任何資料。
const { test, expect, webkit } = require('@playwright/test');
const { useStagingAccess } = require('./access');
const h = require('./helpers');

const DEVICES = [
  { name: 'Android細手機', width: 360, height: 780, mobile: true, engine: 'chromium' },
  { name: 'iPhoneSE', width: 375, height: 667, mobile: true, engine: 'webkit' },
  { name: 'iPhone15', width: 393, height: 852, mobile: true, engine: 'webkit' },
  { name: 'Android-Pixel', width: 412, height: 915, mobile: true, engine: 'chromium' },
  { name: 'iPad', width: 820, height: 1180, mobile: true, engine: 'webkit' },
  { name: '電腦-Chrome', width: 1400, height: 900, mobile: false, engine: 'chromium' },
  { name: '電腦-Safari', width: 1400, height: 900, mobile: false, engine: 'webkit' },
];

// 學生會用到嘅主要分頁（tab id → 中文名）
const TABS = [
  ['home', '主頁'], ['room', '溫習室大廳'], ['qa', '疑難解答區'], ['vip', '會員'],
  ['store', '扭蛋機'], ['leaderboard', '排行榜'], ['social', '書伴廣場'],
  ['diary', '溫習日記'], ['profile', '我的帳戶'], ['verification', '學生身份驗證'],
];

function checkPage() {
  const problems = [];
  const vw = window.innerWidth;
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return false;
    const cs = getComputedStyle(el);
    return cs.visibility !== 'hidden' && cs.display !== 'none' && parseFloat(cs.opacity) > 0.05;
  };
  const describe = (el) => {
    const id = el.id ? '#' + el.id : '';
    const cls = (typeof el.className === 'string' && el.className.trim()) ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : '';
    const txt = (el.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 15);
    return `${el.tagName.toLowerCase()}${id}${cls}${txt ? '「' + txt + '」' : ''}`;
  };
  const scope = Array.from(document.querySelectorAll('header, .tab-content.active'));

  // 1. 成頁唔應該可以左右捲動
  const sw = document.documentElement.scrollWidth;
  if (sw > vw + 1) problems.push(`頁面闊過畫面 ${sw - vw}px，可以左右捲動`);

  // 2. 空白按鈕（冇字、冇圖示、冇說明）
  scope.forEach((root) => root.querySelectorAll('button').forEach((b) => {
    if (!visible(b)) return;
    const hasText = (b.innerText || '').trim().length > 0;
    const hasIcon = b.querySelector('img, svg, canvas, i, video') !== null ||
      getComputedStyle(b).backgroundImage !== 'none';
    const hasLabel = b.getAttribute('aria-label') || b.getAttribute('title');
    if (!hasText && !hasIcon && !hasLabel) problems.push(`空白按鈕：${describe(b)}`);
  }));

  // 3. 有嘢一半伸出畫面右邊（被切走）
  const clipped = [];
  const insideScroller = (el) => {
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const ox = getComputedStyle(p).overflowX;
      if (ox === 'auto' || ox === 'scroll' || ox === 'hidden' || ox === 'clip') return true;
    }
    return false;
  };
  scope.forEach((root) => root.querySelectorAll('button, input, select, textarea, img, h1, h2, h3, p, a, label, .card').forEach((el) => {
    if (clipped.length >= 5 || !visible(el)) return;
    const r = el.getBoundingClientRect();
    if (r.right > vw + 2 && r.left < vw - 2 && !insideScroller(el)) clipped.push(describe(el));
  }));
  clipped.forEach((c) => problems.push(`伸出畫面右邊被切走：${c}`));
  return problems;
}

for (const d of DEVICES) {
  test(`登入後版面檢查：${d.name}`, async ({ browser }) => {
    test.setTimeout(4 * 60 * 1000);
    let ownBrowser = null;
    if (d.engine === 'webkit') {
      try { ownBrowser = await webkit.launch(); }
      catch (e) { throw new Error('未安裝 Safari 引擎（WebKit）。請喺 tests/e2e 資料夾打一次：npx playwright install webkit'); }
    }
    const context = await (ownBrowser || browser).newContext({
      viewport: { width: d.width, height: d.height },
      deviceScaleFactor: 2, isMobile: d.mobile, hasTouch: d.mobile, locale: 'zh-HK',
    });
    await useStagingAccess(context);
    await context.addInitScript(() => { try { localStorage.setItem('concenmate_lang', 'zh-Hant'); } catch (e) {} });
    const page = await context.newPage();
    page.label = `學生A-${d.name}`;
    const allProblems = [];
    try {
      await h.login(page, h.testAccounts().a);
      await page.waitForTimeout(1500);
      for (const [tab, tabName] of TABS) {
        await test.step(`${tabName}`, async () => {
          await page.evaluate((t) => {
            if (typeof window.closeModal === 'function') {
              document.querySelectorAll('.modal').forEach((m) => { if (m.id && m.style.display === 'flex') window.closeModal(m.id); });
            }
            window.switchTab(t, document.getElementById('nav-btn-' + t));
          }, tab);
          await page.waitForTimeout(1500); // 等資料載入
          const problems = await page.evaluate(checkPage);
          problems.forEach((p) => allProblems.push(`【${tabName}】${p}`));
          await page.screenshot({ path: `test-results/layout-app/${d.name}-${tabName}.png` });
        });
      }
      expect(allProblems, `${d.name} 登入後發現排版問題：\n- ${allProblems.join('\n- ')}`).toEqual([]);
    } finally {
      await context.close();
      if (ownBrowser) await ownBrowser.close();
    }
  });
}
