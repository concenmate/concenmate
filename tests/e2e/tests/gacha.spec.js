// 扭蛋機：v1.201.0 起扣分同抽貼紙全部喺伺服器做。
// - 夠分：單抽一次，確認扣啱分數、貼紙總數 +1、結果彈窗出現
// - 唔夠分：確認伺服器拒絕，分數同貼紙都冇變
// - 任何情況：學生都唔可以自己寫貼紙／分數
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

test('扭蛋機：伺服器扣分及抽貼紙', async ({ browser }) => {
  const accounts = h.testAccounts();
  const A = await h.newStudent(browser, '學生A');
  try {
    await h.login(A.page, accounts.a);

    await test.step('學生唔可以自己加貼紙或者加分', async () => {
      const r1 = await h.tryUpdateMyUserDoc(A.page, { 'ownedStickers.1': 999 });
      expect(r1, '學生竟然可以自己寫 ownedStickers').toMatch(/^DENIED/);
      const r2 = await h.tryUpdateMyUserDoc(A.page, { points: 99999 });
      expect(r2, '學生竟然可以自己改分數').toMatch(/^DENIED/);
    });

    const cost = await A.page.evaluate(async () => {
      const s = await window.fs.getDoc(window.fs.doc(window.db, 'admin_config', 'gacha'));
      const c = s.exists() ? s.data().costNormal : null;
      return typeof c === 'number' && c > 0 ? c : 30;
    });
    const before = await h.readMyUserDoc(A.page);
    const stickersBefore = h.countStickers(before.ownedStickers);
    console.log(`[學生A] 扭蛋前：${before.points} PTS，貼紙 ${stickersBefore} 張，單抽收費 ${cost} PTS`);

    if ((before.points || 0) < cost) {
      await test.step('分數不足：伺服器拒絕，分數同貼紙都冇變', async () => {
        const r = await A.page.evaluate(async () => {
          try { await window.callCloudFunction('spendGachaPoints', { type: 'normal' }); return 'OK'; }
          catch (e) { return 'ERR:' + (e.code || '') + ':' + (e.message || ''); }
        });
        expect(r, '分數不足竟然扭到蛋').toMatch(/failed-precondition/);
        const after = await h.readMyUserDoc(A.page);
        expect(after.points).toBe(before.points);
        expect(h.countStickers(after.ownedStickers)).toBe(stickersBefore);
      });
      console.log(`⚠️ 學生A 得 ${before.points} PTS，未夠 ${cost} PTS，今次只測試咗「分數不足會被拒絕」。` +
        `想測試完整抽獎流程，請喺 Staging 管理後台「用戶管理」幫 ${accounts.a.id} 加 300 PTS 左右。`);
      return;
    }

    await test.step('單抽一次：扣分、彈出結果、貼圖 +1 或碎片增加', async () => {
      await A.page.evaluate(() => window.switchTab('store', document.getElementById('nav-btn-store')));
      await A.page.evaluate(() => window.doGacha('normal'));
      await expect(A.page.locator('#gacha-result-box'), '扭蛋結果彈窗冇出現').toBeVisible({ timeout: 30000 });
      await expect(A.page.locator('#gacha-result-name')).not.toHaveText('');
      const after = await h.readMyUserDoc(A.page);
      expect(after.points, '扣分唔啱').toBe(before.points - cost);
      // v1.217.0 起：抽到已擁有的貼圖會自動轉為碎片，所以「新貼圖 +1」或「碎片增加」都算正確
      const gotNew = h.countStickers(after.ownedStickers) === stickersBefore + 1;
      const gotFragments = (after.stickerFragments || 0) > (before.stickerFragments || 0);
      expect(gotNew || gotFragments, '扭蛋後貼圖冇 +1，碎片亦冇增加').toBe(true);
    });
  } finally {
    await A.context.close();
  }
});
