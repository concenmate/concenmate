// 導師功能（v1.259.0 新增）：
// 1. 學生：頁面結構完整（防止好似 v1.257.3 咁誤刪讀書日記卡／導師頁）、
//    教材中心撳導師會顯示導師資料、溫習日記正常、各種計數只可以加 1、
//    學生唔可以申請廣告或者睇廣告收費記錄
// 2. 導師（可選）：.env 有填 TEST_TUTOR_ID／TEST_TUTOR_PASSWORD 先會行——
//    管理教材切換科目唔會閃出上一科嘅課題、導師唔可以自己加瀏覽次數
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

async function tryWrite(page, fn, arg) {
  return page.evaluate(async ({ src, a }) => {
    try { await (new Function('a', 'return (async () => {' + src + '})()'))(a); return 'OK'; }
    catch (e) { return 'DENIED:' + (e.code || e.message); }
  }, { src: fn, a: arg });
}

test('導師功能：學生視角', async ({ browser }) => {
  const accounts = h.testAccounts();
  const A = await h.newStudent(browser, '學生A');
  try {
    await h.login(A.page, accounts.a);

    await test.step('頁面結構完整（讀書日記卡、導師頁、管理教材都喺度）', async () => {
      const missing = await A.page.evaluate(() => [
        'tab-diary', 'diary-username', 'diary-avatar',
        'tab-tutor-view', 'tutorview-name', 'tutorview-avatar', 'tutorview-subjects', 'tutorview-meta', 'tutorview-notes-wrap',
        'tab-tutor-materials', 'tutor-subject-tabs', 'tutor-topic-tabs', 'tutor-notes-grid',
      ].filter((id) => !document.getElementById(id)));
      expect(missing, `頁面少咗以下部分：${missing.join(', ')}`).toEqual([]);
    });

    await test.step('溫習日記可以正常打開', async () => {
      await A.page.evaluate(() => window.switchTab('diary', document.getElementById('nav-btn-diary')));
      await expect(A.page.locator('#tab-diary')).toBeVisible();
      await expect(A.page.locator('#diary-username')).toBeVisible();
    });

    let tutorUid = null;
    await test.step('教材中心：撳導師會顯示導師資料', async () => {
      await A.page.evaluate(() => window.switchTab('vip', document.getElementById('nav-btn-vip')));
      const list = A.page.locator('#tutor-directory-list');
      await expect(list).toBeVisible();
      await expect.poll(() => list.innerText(), { message: '導師名錄一直載入中', timeout: 30000 }).not.toMatch(/載入導師名錄中/);
      const cards = list.locator('.card[onclick*="tutor-view"]');
      if ((await cards.count()) === 0) {
        console.log('ℹ️ Staging 暫時未有已上架導師，略過導師頁檢查');
        return;
      }
      const onclick = await cards.first().getAttribute('onclick');
      tutorUid = (onclick.match(/'([A-Za-z0-9]+)'\)/) || [])[1] || null;
      await cards.first().click();
      await expect(A.page.locator('#tab-tutor-view')).toBeVisible();
      await expect.poll(() => A.page.locator('#tutorview-name').innerText(), { message: '導師頁名稱一直顯示「載入中」或空白', timeout: 30000 })
        .not.toMatch(/^(載入中…|)$/);
      await expect.poll(() => A.page.locator('#tutorview-notes-wrap').innerText(), { message: '導師頁教材一直載入中', timeout: 30000 })
        .not.toMatch(/^載入中…$/);
    });

    await test.step('導師頁瀏覽次數：學生唔可以一次加多過 1，亦唔可以改導師資料', async () => {
      if (!tutorUid) return;
      const cur = await A.page.evaluate(async (uid) => {
        const s = await window.fs.getDoc(window.fs.doc(window.db, 'tutors', uid));
        return Number((s.data() || {}).profileViews || 0);
      }, tutorUid);
      const r1 = await tryWrite(A.page, "await window.fs.updateDoc(window.fs.doc(window.db, 'tutors', a.uid), { profileViews: a.v });", { uid: tutorUid, v: cur + 5 });
      expect(r1, '學生竟然可以將瀏覽次數一次加 5').toMatch(/^DENIED/);
      const r2 = await tryWrite(A.page, "await window.fs.updateDoc(window.fs.doc(window.db, 'tutors', a.uid), { displayName: 'hack' });", { uid: tutorUid });
      expect(r2, '學生竟然可以改導師名稱').toMatch(/^DENIED/);
    });

    await test.step('學生唔可以申請廣告，亦睇唔到廣告收費記錄', async () => {
      const uid = await A.page.evaluate(() => window.currentUser.uid);
      const r1 = await tryWrite(A.page, `await window.fs.addDoc(window.fs.collection(window.db, 'tutorAdRequests'), {
        tutorUid: a.uid, tutorName: 'x', title: 'x', body: '', contact: 'x', linkUrl: '', districts: [], months: 1, status: 'pending', createdAt: Date.now() });`, { uid });
      expect(r1, '學生竟然可以提交導師廣告申請').toMatch(/^DENIED/);
      const r2 = await tryWrite(A.page, "await window.fs.getDocs(window.fs.query(window.fs.collection(window.db, 'tutorAdBilling'), window.fs.limit(1)));", {});
      expect(r2, '學生竟然讀到廣告收費記錄').toMatch(/^DENIED/);
    });
  } finally {
    await A.context.close();
  }
});

test('導師功能：導師視角（管理教材）', async ({ browser }) => {
  const id = process.env.TEST_TUTOR_ID, pw = process.env.TEST_TUTOR_PASSWORD;
  test.skip(!id || !pw || pw.includes('請填'), '.env 未填 TEST_TUTOR_ID／TEST_TUTOR_PASSWORD，略過導師測試');
  const T = await h.newStudent(browser, '導師');
  try {
    const uid = await h.login(T.page, { id, password: pw });
    const role = await T.page.evaluate(() => window.currentUser.role);
    expect(role, '測試導師帳戶未批核（role 唔係 tutor）').toBe('tutor');

    await test.step('打開管理教材，見到頁首數據同科目', async () => {
      await T.page.evaluate(() => window.switchTab('tutor-materials', document.getElementById('nav-btn-tutor-materials')));
      await expect(T.page.locator('#tutor-materials-approved-panel')).toBeVisible();
      await expect.poll(() => T.page.locator('#tutor-mat-stats .tm-stat').count(), { message: '頁首數據冇顯示', timeout: 30000 }).toBe(4);
    });

    await test.step('切換科目唔會閃出上一科嘅課題', async () => {
      const tabs = T.page.locator('#tutor-subject-tabs .tm-subject-tab');
      await expect.poll(() => tabs.count(), { timeout: 30000 }).toBeGreaterThan(0);
      if ((await tabs.count()) < 2) { console.log('ℹ️ 測試導師少過 2 個科目，略過切換檢查'); return; }
      await tabs.nth(0).click();
      await T.page.waitForTimeout(2000);
      const firstTopics = await T.page.locator('#tutor-topic-tabs .tm-topic-item').allInnerTexts();
      // 撳第二科之後即刻（唔等網絡）睇課題欄：唔應該仲見到第一科嘅課題
      const seenRightAfter = await T.page.evaluate(() => {
        document.querySelectorAll('#tutor-subject-tabs .tm-subject-tab')[1].click();
        return Array.from(document.querySelectorAll('#tutor-topic-tabs .tm-topic-item')).map((b) => b.innerText);
      });
      const leaked = seenRightAfter.filter((t) => firstTopics.includes(t));
      expect(leaked, `切換科目後即刻見到上一科嘅課題：${leaked.join('、')}`).toEqual([]);
    });

    await test.step('導師唔可以自己加瀏覽次數，亦唔可以自行批准廣告申請', async () => {
      const r1 = await tryWrite(T.page, "const s = await window.fs.getDoc(window.fs.doc(window.db, 'tutors', a.uid)); await window.fs.updateDoc(window.fs.doc(window.db, 'tutors', a.uid), { profileViews: Number((s.data() || {}).profileViews || 0) + 1 });", { uid });
      expect(r1, '導師竟然可以自己加瀏覽次數').toMatch(/^DENIED/);
      const r2 = await tryWrite(T.page, `await window.fs.addDoc(window.fs.collection(window.db, 'tutorAdRequests'), {
        tutorUid: a.uid, tutorName: 'x', title: 'x', body: '', contact: 'x', linkUrl: '', districts: [], months: 1, status: 'approved', createdAt: Date.now() });`, { uid });
      expect(r2, '導師竟然可以提交「已批准」嘅廣告申請').toMatch(/^DENIED/);
    });
  } finally {
    await T.context.close();
  }
});
