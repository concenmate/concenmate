// 帳戶安全：v1.201.0 驗證電郵改由伺服器處理之後，學生唔可以自己
// 標記「已驗證」或者寫入驗證碼；已驗證帳戶重寄驗證信會直接回覆
// 「已經驗證過」（唔會真係寄信，唔會用到 EmailJS 額度）。
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

test('帳戶安全：電郵驗證及身份欄位鎖死', async ({ browser }) => {
  const accounts = h.testAccounts();
  const A = await h.newStudent(browser, '學生A');
  try {
    await h.login(A.page, accounts.a);

    await test.step('唔可以自己寫入電郵驗證碼', async () => {
      const r = await h.tryUpdateMyUserDoc(A.page, { emailVerifyToken: 'abc123' });
      expect(r, '學生竟然可以自己寫驗證碼').toMatch(/^DENIED/);
    });

    await test.step('唔可以改帳號 ID、身份、停權狀態、學校、電郵', async () => {
      for (const [field, value] of [
        ['loginId', 'admin_main'], ['role', 'tutor'], ['suspended', false],
        ['school', '測試改學校'], ['contactEmail', 'hacker@example.com'], ['exp', 99999],
      ]) {
        const r = await h.tryUpdateMyUserDoc(A.page, { [field]: value });
        expect(r, `學生竟然可以自己改 ${field}`).toMatch(/^DENIED/);
      }
    });

    await test.step('可以正常改自己嘅顯示名稱（改完即刻改返原本）', async () => {
      const original = (await h.readMyUserDoc(A.page)).username;
      const r1 = await h.tryUpdateMyUserDoc(A.page, { username: original + '_t' });
      expect(r1, '學生改唔到自己嘅顯示名稱（正常功能壞咗）').toBe('OK');
      const r2 = await h.tryUpdateMyUserDoc(A.page, { username: original });
      expect(r2).toBe('OK');
    });

    await test.step('已驗證帳戶重寄驗證信：伺服器回覆「已經驗證過」', async () => {
      const r = await A.page.evaluate(async () => {
        try { return await window.callCloudFunction('sendVerificationEmail', {}); }
        catch (e) { return { error: (e.code || '') + ':' + (e.message || '') }; }
      });
      if (r && r.error && /resource-exhausted/.test(r.error)) {
        console.log('ℹ️ 一小時內行咗太多次，重寄驗證信嘅速率限制生效（屬正常），呢一步今次略過');
        return;
      }
      expect(r && r.alreadyVerified, `sendVerificationEmail 回覆唔正常：${JSON.stringify(r)}`).toBe(true);
    });

    await test.step('唔可以讀取伺服器專用資料（重設密碼 token、速率限制）', async () => {
      const r = await A.page.evaluate(async () => {
        const out = [];
        for (const col of ['passwordResets', 'rateLimits']) {
          try { await window.fs.getDocs(window.fs.query(window.fs.collection(window.db, col), window.fs.limit(1))); out.push(col + ':READ'); }
          catch (e) { out.push(col + ':DENIED'); }
        }
        return out.join(',');
      });
      expect(r).toBe('passwordResets:DENIED,rateLimits:DENIED');
    });
  } finally {
    await A.context.close();
  }
});
