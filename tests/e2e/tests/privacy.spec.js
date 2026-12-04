// 私隱：其他用戶唔可以讀到你嘅私人資料（真實電郵、出生年月），
// 但可以睇到公開資料卡（用戶名、頭像等）。對應 v1.200.0 私隱修補。
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

test('私隱：其他用戶讀唔到私人資料，但睇到公開資料卡', async ({ browser }) => {
  const accounts = h.testAccounts();
  const A = await h.newStudent(browser, '學生A');
  const B = await h.newStudent(browser, '學生B');
  try {
    const uidA = await h.login(A.page, accounts.a);
    await h.login(B.page, accounts.b);

    await test.step('B 直接讀 A 嘅 users 文件 → 一定要被拒絕', async () => {
      const result = await B.page.evaluate(async (uid) => {
        try {
          const snap = await window.fs.getDoc(window.fs.doc(window.db, 'users', uid));
          return snap.exists() ? 'READ_OK:' + Object.keys(snap.data()).join(',') : 'NOT_FOUND';
        } catch (e) { return 'DENIED:' + (e.code || e.message); }
      }, uidA);
      expect(result, `B 竟然讀到 A 嘅私人資料：${result}`).toMatch(/^DENIED/);
    });

    await test.step('B 讀 A 嘅公開資料卡 → 讀到，而且冇私人欄位', async () => {
      const data = await B.page.evaluate(async (uid) => {
        const snap = await window.fs.getDoc(window.fs.doc(window.db, 'publicProfiles', uid));
        return snap.exists() ? snap.data() : null;
      }, uidA);
      expect(data, 'A 未有公開資料卡（請先喺管理後台撳「同步公開資料」）').not.toBeNull();
      expect(data.username).toBeTruthy();
      for (const secret of ['contactEmail', 'email', 'birthYear', 'birthMonth', 'emailVerifyToken']) {
        expect(data[secret], `公開資料卡入面唔應該有 ${secret}`).toBeUndefined();
      }
    });

    await test.step('A 讀自己嘅 users 文件 → 照常讀到', async () => {
      const ok = await A.page.evaluate(async (uid) => {
        const snap = await window.fs.getDoc(window.fs.doc(window.db, 'users', uid));
        return snap.exists();
      }, uidA);
      expect(ok).toBe(true);
    });
  } finally {
    await A.context.close();
    await B.context.close();
  }
});
