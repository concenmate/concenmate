// 好友及私訊：A 加 B 做好友 → B 接受 → A 傳訊息 → B 收到 →
// A 移除好友 → 之後唔可以再私訊。每次行完都會還原返「唔係好友」狀態。
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

test('好友及私訊：加好友、接受、傳訊息、移除好友', async ({ browser }) => {
  const accounts = h.testAccounts();
  const A = await h.newStudent(browser, '學生A');
  const B = await h.newStudent(browser, '學生B');
  // 「移除好友」會彈 confirm() 確認視窗，測試自動撳「確定」
  A.page.on('dialog', (d) => d.accept());
  B.page.on('dialog', (d) => d.accept());
  try {
    const uidA = await h.login(A.page, accounts.a);
    const uidB = await h.login(B.page, accounts.b);
    const pairId = [uidA, uidB].sort().join('_');
    const msgText = `自動測試訊息 ${Date.now()}`;

    await test.step('準備：如果上次測試中途失敗留低咗好友關係，先清走', async () => {
      await h.resetFriendship(A.page, B.page, uidA, uidB);
    });

    await test.step('未成為好友之前，A 唔可以私訊 B', async () => {
      const r = await A.page.evaluate(async ({ chatId, uidA, uidB }) => {
        try {
          await window.fs.addDoc(window.fs.collection(window.db, 'directChats', chatId, 'messages'),
            { fromUid: uidA, toUid: uidB, text: '未成為好友', createdAt: Date.now() });
          return 'SENT';
        } catch (e) { return 'DENIED:' + (e.code || e.message); }
      }, { chatId: pairId, uidA, uidB });
      expect(r, '未成為好友竟然可以私訊').toMatch(/^DENIED/);
    });

    await test.step('A 送出好友邀請', async () => {
      const b = await A.page.evaluate(async (uid) => {
        const s = await window.fs.getDoc(window.fs.doc(window.db, 'publicProfiles', uid));
        return s.exists() ? s.data() : {};
      }, uidB);
      await A.page.evaluate(({ uid, loginId, username }) => window.sendFriendRequest(uid, loginId, username),
        { uid: uidB, loginId: b.loginId || '', username: b.username || '' });
      await expect.poll(() => h.friendRequestStatus(A.page, pairId), { message: '好友邀請未寫入' }).toBe('pending');
    });

    await test.step('A（送出邀請嗰個）唔可以自己「接受」邀請', async () => {
      const r = await A.page.evaluate(async (id) => {
        try { await window.fs.updateDoc(window.fs.doc(window.db, 'friendRequests', id), { status: 'accepted' }); return 'OK'; }
        catch (e) { return 'DENIED:' + (e.code || e.message); }
      }, pairId);
      expect(r, 'A 竟然可以自己接受自己送出嘅邀請').toMatch(/^DENIED/);
    });

    await test.step('B 接受邀請，雙方成為好友', async () => {
      await B.page.evaluate((id) => window.respondFriendRequest(id, true), pairId);
      await expect.poll(() => h.friendRequestStatus(B.page, pairId)).toBe('accepted');
      await expect.poll(() => A.page.evaluate(async ({ a, b }) => {
        const s = await window.fs.getDoc(window.fs.doc(window.db, 'users', a, 'friends', b));
        return s.exists();
      }, { a: uidA, b: uidB }), { message: 'A 嘅好友名單未有 B' }).toBe(true);
    });

    await test.step('A 打開對話視窗，傳訊息畀 B', async () => {
      await A.page.evaluate(({ uid }) => window.openChatWindow(uid, 'B'), { uid: uidB });
      const input = A.page.locator(`#chat-input-${pairId}`);
      await expect(input, 'A 嘅對話視窗冇打開').toBeVisible();
      await input.fill(msgText);
      await input.press('Enter');
      await expect(A.page.locator(`#chat-body-${pairId} .chat-bubble.mine`, { hasText: msgText }),
        'A 自己個對話視窗見唔到啱啱傳出嘅訊息').toBeVisible();
    });

    await test.step('B 收到 A 嘅訊息', async () => {
      await B.page.evaluate(({ uid }) => window.openChatWindow(uid, 'A'), { uid: uidA });
      await expect(B.page.locator(`#chat-body-${pairId} .chat-bubble.theirs`, { hasText: msgText }),
        'B 收唔到 A 傳嘅訊息').toBeVisible({ timeout: 30000 });
    });

    await test.step('訊息一經送出唔可以修改', async () => {
      const r = await A.page.evaluate(async (chatId) => {
        const snap = await window.fs.getDocs(window.fs.query(
          window.fs.collection(window.db, 'directChats', chatId, 'messages'), window.fs.limit(1)));
        if (snap.empty) return 'NO_MSG';
        try { await window.fs.updateDoc(snap.docs[0].ref, { text: '改咗' }); return 'EDITED'; }
        catch (e) { return 'DENIED:' + (e.code || e.message); }
      }, pairId);
      expect(r, '訊息竟然可以被修改').toMatch(/^DENIED/);
    });

    await test.step('A 移除好友，之後 B 唔可以再私訊 A', async () => {
      await A.page.evaluate((uid) => window.removeFriendAction(uid), uidB);
      await expect.poll(() => h.friendRequestStatus(A.page, pairId)).toBe('removed');
      const r = await B.page.evaluate(async ({ chatId, uidA, uidB }) => {
        try {
          await window.fs.addDoc(window.fs.collection(window.db, 'directChats', chatId, 'messages'),
            { fromUid: uidB, toUid: uidA, text: '移除後', createdAt: Date.now() });
          return 'SENT';
        } catch (e) { return 'DENIED:' + (e.code || e.message); }
      }, { chatId: pairId, uidA, uidB });
      expect(r, '移除好友之後竟然仲可以私訊').toMatch(/^DENIED/);
    });
  } finally {
    await A.context.close();
    await B.context.close();
  }
});
