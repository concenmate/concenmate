// 視訊溫習室：兩個學生入房、連線、開鏡頭、離開、重新入房
// 對應 2026-10-07 Alvis 實測發現嘅兩個問題：
//   (1) 兩人入房後一直卡喺「連線中...」
//   (2) 離開再入房之後，見唔到房主已經開咗嘅鏡頭
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

test('視訊溫習室：入房、連線、開鏡頭、離開、重新入房', async ({ browser }) => {
  const accounts = h.testAccounts();
  const A = await h.newStudent(browser, '學生A（房主）');
  const B = await h.newStudent(browser, '學生B');
  const roomName = `E2E測試房 ${new Date().toISOString().slice(5, 16).replace('T', ' ')}`;

  try {
    let uidA, uidB;

    await test.step('兩個學生登入', async () => {
      uidA = await h.login(A.page, accounts.a);
      uidB = await h.login(B.page, accounts.b);
    });

    await test.step('A 開新房，B 喺大廳搵到並加入', async () => {
      await h.createRoom(A.page, roomName);
      await h.joinRoomFromLobby(B.page, roomName);
    });

    await test.step('雙方都見到對方，而且真正連線（唔可以卡喺「連線中...」）', async () => {
      await expect(h.connTag(A.page, uidB)).toBeVisible();
      await expect(h.connTag(B.page, uidA)).toBeVisible();
      await h.expectConnected(A.page, uidB, '學生B');
      await h.expectConnected(B.page, uidA, '學生A');
    });

    await test.step('A 開鏡頭，B 見到 A 真正嘅畫面', async () => {
      await h.turnOnCamera(A.page);
      await h.expectRemoteVideoPlaying(B.page, uidA, '學生A');
    });

    await test.step('B 離開房間，A 嗰邊嗰格會清返做空位', async () => {
      await h.leaveRoom(B.page);
      await expect(h.connTag(A.page, uidB), 'B 離開咗，但 A 畫面仲保留住 B 嗰格').toHaveCount(0, { timeout: 20000 });
    });

    await test.step('B 重新加入，即刻見到 A 已經開咗嘅鏡頭', async () => {
      await h.joinRoomFromLobby(B.page, roomName);
      await h.expectRemoteVideoPlaying(B.page, uidA, '學生A');
      await h.expectConnected(A.page, uidB, '學生B');
    });

    await test.step('B 開鏡頭，A 都見到 B 嘅畫面', async () => {
      await h.turnOnCamera(B.page);
      await h.expectRemoteVideoPlaying(A.page, uidB, '學生B');
    });

    await test.step('畫面上每人只見到 1 個對方嘅格，冇重複或者殘留格', async () => {
      await expect(A.page.locator('#room-active [id^="stream-status-"]')).toHaveCount(1);
      await expect(B.page.locator('#room-active [id^="stream-status-"]')).toHaveCount(1);
    });
  } catch (err) {
    h.dumpWebrtcLogs(A.page, B.page);
    throw err;
  } finally {
    // 測試完一定執返乾淨：先 B 離開，再由 A（房主）離開兼刪房
    await h.leaveRoom(B.page).catch(() => {});
    await h.leaveRoom(A.page).catch(() => {});
    await A.context.close();
    await B.context.close();
  }
});
