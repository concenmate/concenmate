// 測試共用嘅小工具：開「學生」瀏覽器、登入、去溫習室等
const { expect } = require('@playwright/test');
const { useStagingAccess } = require('./access');

const STAGING_URL = process.env.STAGING_URL || 'https://staging.concenmate.com/';

function requireEnv(name) {
  const v = process.env[name];
  if (!v || v.includes('請填')) {
    throw new Error(`未設定 ${name}：請將 .env.example 複製做 .env，再填返測試帳戶資料`);
  }
  return v;
}

function testAccounts() {
  return {
    a: { id: requireEnv('TEST_A_ID'), password: requireEnv('TEST_A_PASSWORD') },
    b: { id: requireEnv('TEST_B_ID'), password: requireEnv('TEST_B_PASSWORD') },
  };
}

// 開一個獨立嘅「學生」：自己一套 cookie／登入狀態，就好似另一部電腦咁
async function newStudent(browser, label) {
  const context = await browser.newContext({
    baseURL: STAGING_URL,
    viewport: { width: 1400, height: 900 },
    locale: 'zh-HK',
    permissions: ['camera', 'microphone'],
    recordVideo: { dir: 'test-results/videos/' + label },
  });
  await useStagingAccess(context);
  const page = await context.newPage();
  page.on('pageerror', (err) => console.log(`[${label} 頁面錯誤] ${err.message}`));
  page.webrtcLog = [];
  page.on('console', (msg) => {
    const text = msg.text();
    if (text.startsWith('[WebRTC]')) {
      page.webrtcLog.push(`${new Date().toISOString().slice(11, 19)} ${text}`);
    } else if (msg.type() === 'error') {
      console.log(`[${label} console] ${text}`);
    } else if (/鏡頭|camera|getUserMedia|相機/i.test(text)) {
      console.log(`[${label} 鏡頭相關] ${text}`);
    }
  });
  page.label = label;
  return { context, page };
}

// 確認係 Staging（見到橙色測試環境橫額嗰個開關），然後登入
async function login(page, account) {
  await page.goto(STAGING_URL);
  await page.waitForFunction(() => typeof window.openModal === 'function' && typeof window.handleLoginSubmit === 'function', null, { timeout: 60000 });
  // v1.227.8：網站改用自製確認／輸入視窗（appConfirm／appPrompt），測試自動當作撳「確定」
  await page.evaluate(() => {
    window.appConfirm = async () => true;
    window.appPrompt = async (msg, def) => (def == null ? '' : String(def));
  });
  const version = await page.evaluate(() => window.APP_VERSION);
  console.log(`[${page.label}] Staging 版本：${version}`);
  const isProd = await page.evaluate(() => !!window.IS_PROD_SITE);
  if (isProd) throw new Error('呢個網址載入咗正式站設定，停止測試');

  await page.evaluate(() => window.openModal('modal-login'));
  await page.fill('#login-account-id', account.id);
  await page.fill('#login-password', account.password);
  await page.click('#login-submit-btn');
  await page.waitForFunction(() => window.currentUser && window.currentUser.uid, null, { timeout: 60000 });

  const verified = await page.evaluate(() => window.currentUser.emailVerified !== false);
  if (!verified) throw new Error(`測試帳戶 ${account.id} 未驗證電郵，請先完成驗證`);
  return page.evaluate(() => window.currentUser.uid);
}

async function gotoRoomTab(page) {
  await page.evaluate(() => window.switchTab('room', document.getElementById('nav-btn-room')));
  await expect(page.locator('#room-lobby')).toBeVisible();
}

async function createRoom(page, roomName) {
  await gotoRoomTab(page);
  await page.evaluate(() => window.openModal('modal-create-room'));
  await page.fill('#modal-room-name', roomName);
  await page.fill('#modal-room-password', '');
  await page.click('#btn-create-room-submit');
  await expect(page.locator('#room-active')).toBeVisible({ timeout: 90000 });
}

async function joinRoomFromLobby(page, roomName) {
  await gotoRoomTab(page);
  const card = page.locator('.room-item-card', { hasText: roomName });
  await expect(card, `大廳搵唔到房間「${roomName}」`).toBeVisible({ timeout: 60000 });
  await card.locator('button.btn-primary').click();
  await expect(page.locator('#room-active')).toBeVisible({ timeout: 90000 });
}

// 對方嗰格嘅連線狀態：connecting／connected／live
function connTag(page, remoteUid) {
  return page.locator(`#stream-status-${remoteUid}`);
}

async function expectConnected(page, remoteUid, who) {
  await expect(connTag(page, remoteUid), `${page.label} 同 ${who} 未能連線（一直卡喺「連線中...」）`)
    .toHaveAttribute('data-conn', /connected|live/, { timeout: 45000 });
}

// 確認對方嗰格真係有畫面喺度播（唔係黑畫面）
async function expectRemoteVideoPlaying(page, remoteUid, who) {
  await expect(connTag(page, remoteUid), `${page.label} 見唔到 ${who} 嘅鏡頭畫面`)
    .toHaveAttribute('data-conn', 'live', { timeout: 45000 });
  await expect.poll(async () => page.evaluate((uid) => {
    const tag = document.getElementById('stream-status-' + uid);
    const card = tag && tag.closest('.video-card-single');
    const video = card && card.querySelector('video');
    return !!(video && video.videoWidth > 0 && !video.paused && video.readyState >= 2);
  }, remoteUid), { message: `${page.label} 收到 ${who} 嘅串流但係黑畫面（冇真正影像）`, timeout: 30000 }).toBe(true);
}

// 開鏡頭：撳掣之後確認個掣真係變咗「關閉鏡頭」（即係鏡頭成功啟動）
async function turnOnCamera(page) {
  await page.click('#btn-camera');
  await expect.poll(() => page.evaluate(() => {
    const b = document.getElementById('btn-camera');
    return b ? b.className + ' | ' + b.innerText : '';
  }), { message: `${page.label} 撳咗「開啟鏡頭」但鏡頭冇成功啟動`, timeout: 30000 }).toContain('btn-red');
}

// 測試失敗時印出兩邊嘅 WebRTC 連線記錄，方便分析
function dumpWebrtcLogs(...pages) {
  for (const p of pages) {
    console.log(`\n===== ${p.label} 嘅 WebRTC 記錄（最後 60 行）=====`);
    console.log((p.webrtcLog || []).slice(-60).join('\n') || '（冇記錄）');
  }
}

async function leaveRoom(page) {
  if (!(await page.locator('#room-active').isVisible())) return;
  await page.evaluate(async () => {
    // 房主而房入面仲有其他人時會彈「點處理房間」視窗，測試直接揀「保留房間」
    await window.leaveRoom();
    const modal = document.getElementById('modal-host-leave');
    if (modal && modal.style.display !== 'none' && typeof window.hostLeaveKeepRoom === 'function') {
      await window.hostLeaveKeepRoom();
    }
  });
  await expect(page.locator('#room-lobby')).toBeVisible({ timeout: 30000 });
}

module.exports = {
  testAccounts, newStudent, login, gotoRoomTab, createRoom, joinRoomFromLobby,
  connTag, expectConnected, expectRemoteVideoPlaying, leaveRoom,
  turnOnCamera, dumpWebrtcLogs,
};

// ---------- v1.201.x 新增：讀寫自己 users 文件、好友狀態 ----------

// 由伺服器重新讀一次自己嘅 users 文件（唔用畫面上嘅舊數字）
async function readMyUserDoc(page) {
  return page.evaluate(async () => {
    const snap = await window.fs.getDoc(window.fs.doc(window.db, 'users', window.currentUser.uid));
    return snap.exists() ? snap.data() : null;
  });
}

// 試吓直接改自己嘅 users 文件：成功回傳 'OK'，被 rules 擋住回傳 'DENIED:...'
async function tryUpdateMyUserDoc(page, data) {
  return page.evaluate(async (d) => {
    try {
      await window.fs.updateDoc(window.fs.doc(window.db, 'users', window.currentUser.uid), d);
      return 'OK';
    } catch (e) { return 'DENIED:' + (e.code || e.message); }
  }, data);
}

function countStickers(owned) {
  return Object.values(owned || {}).reduce((sum, n) => sum + (Number(n) || 0), 0);
}

async function friendRequestStatus(page, pairId) {
  return page.evaluate(async (id) => {
    try {
      const s = await window.fs.getDoc(window.fs.doc(window.db, 'friendRequests', id));
      return s.exists() ? s.data().status : 'none';
    } catch (e) { return 'ERR:' + (e.code || e.message); }
  }, pairId);
}

// 測試開始前將 A、B 還原做「唔係好友、冇待處理邀請」
async function resetFriendship(pageA, pageB, uidA, uidB) {
  const pairId = [uidA, uidB].sort().join('_');
  const status = await friendRequestStatus(pageA, pairId);
  const isFriend = await pageA.evaluate(async ({ a, b }) => {
    const s = await window.fs.getDoc(window.fs.doc(window.db, 'users', a, 'friends', b));
    return s.exists();
  }, { a: uidA, b: uidB });
  if (isFriend || status === 'accepted') {
    await pageA.evaluate((uid) => window.removeFriendAction(uid), uidB);
  } else if (status === 'pending') {
    // 上次留低咗未處理嘅邀請：由收到邀請嗰邊拒絕，等狀態變返可以重新送
    const toUid = await pageA.evaluate(async (id) => {
      const s = await window.fs.getDoc(window.fs.doc(window.db, 'friendRequests', id));
      return s.data().toUid;
    }, pairId);
    const receiver = toUid === uidA ? pageA : pageB;
    await receiver.evaluate((id) => window.respondFriendRequest(id, false), pairId);
  }
}

module.exports.readMyUserDoc = readMyUserDoc;
module.exports.tryUpdateMyUserDoc = tryUpdateMyUserDoc;
module.exports.countStickers = countStickers;
module.exports.friendRequestStatus = friendRequestStatus;
module.exports.resetFriendship = resetFriendship;
