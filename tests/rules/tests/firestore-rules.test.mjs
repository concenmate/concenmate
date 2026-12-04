// ConcenMate · Firestore rules 自動測試
// ------------------------------------------------------------
// 喺本機 Firestore 模擬器（emulator）入面行，完全唔會掂到 Staging 或者
// 正式網站嘅資料。每次改完 concenmate/firestore.rules，喺 rules-tests
// 資料夾打 `npm test` 就會自動檢查以下每一條「應該得／唔應該得」。
//
// 測試角色：
//   alice  —— 普通學生（主要測試對象）
//   bob    —— 另一位學生
//   admin1 —— 管理員（loginId 喺 admin_config/adminIds 入面）
//   carol  —— 啱啱註冊、未有 users 文件嘅新用戶

import { test, before, after, beforeEach, describe } from 'node:test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import {
  initializeTestEnvironment,
  assertSucceeds,
  assertFails,
} from '@firebase/rules-unit-testing';
import {
  doc, getDoc, setDoc, updateDoc, deleteDoc, getDocs, collection, addDoc,
} from 'firebase/firestore';

const here = path.dirname(fileURLToPath(import.meta.url));
const rulesPath = path.resolve(here, '../../../firestore.rules');

let env;
const now = Date.now();

function student(uid, loginId, extra = {}) {
  return {
    uid, email: `${loginId}@concenmate.local`, loginId,
    contactEmail: `${loginId}@example.com`, emailVerified: false, emailVerifyToken: null,
    username: loginId, school: '測試中學', district: '沙田', grade: 'S4',
    favSubjects: '數學', dislikeSubjects: '無',
    birthYear: 2010, birthMonth: 1, isSecondaryStudent: true,
    accountType: 'student', role: 'student',
    hours: '1.0', points: 50, exp: 100, createdAt: new Date(now).toISOString(),
    ownedStickers: { 1: 1 },
    ...extra,
  };
}

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-concenmate',
    firestore: { rules: readFileSync(rulesPath, 'utf8') },
  });
});

after(async () => { await env.cleanup(); });

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'admin_config/adminIds'), { ids: ['admin_main'] });
    await setDoc(doc(db, 'admin_config/gacha'), { costNormal: 30, costLucky: 270 });
    await setDoc(doc(db, 'admin_config/landingContent'), { texts: {} });
    await setDoc(doc(db, 'users/alice'), student('alice', 'alice01'));
    await setDoc(doc(db, 'users/bob'), student('bob', 'bob01'));
    await setDoc(doc(db, 'users/admin1'), student('admin1', 'admin_main', { isSecondaryStudent: false }));
    await setDoc(doc(db, 'usernames/alice01'), { uid: 'alice', authEmail: 'alice01@concenmate.local' });
    await setDoc(doc(db, 'usernames/admin_main'), { uid: 'admin1', authEmail: 'admin_main@concenmate.local' });
    await setDoc(doc(db, 'publicProfiles/bob'), { username: 'bob01', exp: 100 });
    await setDoc(doc(db, 'passwordResets/tok123'), { uid: 'alice', used: false });
    await setDoc(doc(db, 'rateLimits/k1'), { count: 1 });
    await setDoc(doc(db, 'rooms/r1'), {
      hostUid: 'alice', name: '測試房', participantCount: 1, lastActiveAt: now, createdAt: now,
    });
    await setDoc(doc(db, 'friendRequests/alice_bob'), { fromUid: 'bob', toUid: 'alice', status: 'pending' });
  });
});

// v1.266.0：管理員要用雙重驗證登入；測試預設所有用戶都帶住雙重驗證標記，另有 asNoMfa 測試未驗證的情況
const MFA_TOKEN = { firebase: { sign_in_provider: 'password', identities: {}, sign_in_second_factor: 'totp' } };
const as = (uid) => env.authenticatedContext(uid, MFA_TOKEN).firestore();
const asNoMfa = (uid) => env.authenticatedContext(uid).firestore();
const anon = () => env.unauthenticatedContext().firestore();

// ===================== 私隱：讀取 =====================
describe('私隱：讀取用戶資料', () => {
  test('學生可以讀自己的 users 文件', async () => {
    await assertSucceeds(getDoc(doc(as('alice'), 'users/alice')));
  });
  test('學生不可以讀別人的 users 文件（電郵、出生年月）', async () => {
    await assertFails(getDoc(doc(as('alice'), 'users/bob')));
  });
  test('學生不可以列出全部用戶', async () => {
    await assertFails(getDocs(collection(as('alice'), 'users')));
  });
  test('管理員可以讀任何用戶', async () => {
    await assertSucceeds(getDoc(doc(as('admin1'), 'users/bob')));
  });
  test('登入學生可以讀別人的公開資料', async () => {
    await assertSucceeds(getDoc(doc(as('alice'), 'publicProfiles/bob')));
  });
  test('未登入不可以讀公開資料', async () => {
    await assertFails(getDoc(doc(anon(), 'publicProfiles/bob')));
  });
  test('學生不可以改公開資料（只可以由伺服器同步）', async () => {
    await assertFails(setDoc(doc(as('bob'), 'publicProfiles/bob'), { username: 'hacked', exp: 99999 }));
  });
});

// ===================== 作弊：自己改自己 =====================
describe('防作弊：學生修改自己的資料', () => {
  test('可以改自己的顯示名稱', async () => {
    await assertSucceeds(updateDoc(doc(as('alice'), 'users/alice'), { username: '新名字' }));
  });
  test('可以開／關「容許被合照」', async () => {
    await assertSucceeds(updateDoc(doc(as('alice'), 'users/alice'), { allowGroupPhoto: true }));
    await assertSucceeds(updateDoc(doc(as('alice'), 'users/alice'), { allowGroupPhoto: false }));
  });
  test('「容許被合照」只可以係 true／false', async () => {
    await assertFails(updateDoc(doc(as('alice'), 'users/alice'), { allowGroupPhoto: 'yes' }));
  });
  test('不可以幫別人開「容許被合照」', async () => {
    await assertFails(updateDoc(doc(as('alice'), 'users/bob'), { allowGroupPhoto: true }));
  });
  test('顯示名稱不可以超過 30 字', async () => {
    await assertFails(updateDoc(doc(as('alice'), 'users/alice'), { username: 'x'.repeat(31) }));
  });
  test('不可以自己加分（points）', async () => {
    await assertFails(updateDoc(doc(as('alice'), 'users/alice'), { points: 99999 }));
  });
  test('不可以自己加經驗值（exp）', async () => {
    await assertFails(updateDoc(doc(as('alice'), 'users/alice'), { exp: 99999 }));
  });
  test('不可以自己加溫習時數（hours）', async () => {
    await assertFails(updateDoc(doc(as('alice'), 'users/alice'), { hours: '999.0' }));
  });
  test('不可以自己加貼紙（ownedStickers）', async () => {
    await assertFails(updateDoc(doc(as('alice'), 'users/alice'), { 'ownedStickers.5': 10 }));
  });
  test('不可以自己標記電郵已驗證', async () => {
    await assertFails(updateDoc(doc(as('alice'), 'users/alice'), { emailVerified: true }));
  });
  test('不可以自己寫入電郵驗證 token', async () => {
    await assertFails(updateDoc(doc(as('alice'), 'users/alice'), { emailVerifyToken: 'abc' }));
  });
  test('不可以改 loginId 冒充管理員', async () => {
    await assertFails(updateDoc(doc(as('alice'), 'users/alice'), { loginId: 'admin_main' }));
  });
  test('不可以自己升級做導師', async () => {
    await assertFails(updateDoc(doc(as('alice'), 'users/alice'), { role: 'tutor' }));
  });
  test('不可以自己解除停權', async () => {
    await assertFails(updateDoc(doc(as('alice'), 'users/alice'), { suspended: false }));
  });
  test('不可以改學校／電郵', async () => {
    await assertFails(updateDoc(doc(as('alice'), 'users/alice'), { school: '另一間中學' }));
    await assertFails(updateDoc(doc(as('alice'), 'users/alice'), { contactEmail: 'x@y.com' }));
  });
  test('不可以改別人的資料', async () => {
    await assertFails(updateDoc(doc(as('alice'), 'users/bob'), { username: '被改了' }));
  });
  test('不可以刪除自己的 users 文件', async () => {
    await assertFails(deleteDoc(doc(as('alice'), 'users/alice')));
  });
  test('管理員可以幫學生更正分數', async () => {
    await assertSucceeds(updateDoc(doc(as('admin1'), 'users/bob'), { points: 80 }));
  });
});

// ===================== 註冊 =====================
describe('註冊新帳戶', () => {
  function newProfile(extra = {}) {
    return {
      uid: 'carol', email: 'carol01@concenmate.local', loginId: 'carol01',
      contactEmail: 'carol@example.com', emailVerified: false, emailVerifyToken: null,
      username: 'Carol', school: '', district: '', grade: '',
      favSubjects: '無', dislikeSubjects: '無', birthYear: 2011, birthMonth: 5,
      isSecondaryStudent: false, accountType: 'student',
      hours: '0.0', points: 0, exp: 0, createdAt: new Date(now).toISOString(),
      ...extra,
    };
  }
  async function claimLoginId(loginId = 'carol01') {
    await assertSucceeds(setDoc(doc(as('carol'), `usernames/${loginId}`), { uid: 'carol', authEmail: `${loginId}@concenmate.local` }));
  }
  test('正常註冊可以成功', async () => {
    await claimLoginId();
    await assertSucceeds(setDoc(doc(as('carol'), 'users/carol'), newProfile()));
  });
  // v1.229.0：註冊時可以寫入本學年已確認學歷，但不可以寫其他學年
  const sy = (() => { const d = new Date(); return d.getUTCMonth() + 1 >= 9 ? d.getUTCFullYear() : d.getUTCFullYear() - 1; })();
  test('註冊時可以寫入本學年已確認學歷', async () => {
    await claimLoginId();
    await assertSucceeds(setDoc(doc(as('carol'), 'users/carol'), newProfile({ educationConfirmedYear: sy })));
  });
  test('註冊時不可以寫入下兩個學年的確認紀錄', async () => {
    await claimLoginId();
    await assertFails(setDoc(doc(as('carol'), 'users/carol'), newProfile({ educationConfirmedYear: sy + 2 })));
  });
  test('註冊時不可以自帶學校電郵驗證狀態', async () => {
    await claimLoginId();
    await assertFails(setDoc(doc(as('carol'), 'users/carol'), newProfile({ schoolEmailStatus: 'verified' })));
  });
  test('註冊時不可以自帶驗證 token', async () => {
    await claimLoginId();
    await assertFails(setDoc(doc(as('carol'), 'users/carol'), newProfile({ emailVerifyToken: 'abc' })));
  });
  test('註冊時不可以自稱已驗證電郵', async () => {
    await claimLoginId();
    await assertFails(setDoc(doc(as('carol'), 'users/carol'), newProfile({ emailVerified: true })));
  });
  test('註冊時不可以自帶分數', async () => {
    await claimLoginId();
    await assertFails(setDoc(doc(as('carol'), 'users/carol'), newProfile({ points: 1000 })));
  });
  test('註冊時不可以自帶 role 或貼紙', async () => {
    await claimLoginId();
    await assertFails(setDoc(doc(as('carol'), 'users/carol'), newProfile({ role: 'admin' })));
    await assertFails(setDoc(doc(as('carol'), 'users/carol'), newProfile({ ownedStickers: { 1: 50 } })));
  });
  test('不可以用管理員的帳號 ID 註冊', async () => {
    await assertFails(setDoc(doc(as('carol'), 'users/carol'), newProfile({ loginId: 'admin_main' })));
  });
  test('20 歲以上不可以自稱中學生', async () => {
    await claimLoginId();
    await assertFails(setDoc(doc(as('carol'), 'users/carol'), newProfile({ birthYear: 1990, isSecondaryStudent: true })));
  });
  // v1.241.0：年級、學校、地區只可以經 completeProfile（伺服器）填寫
  test('註冊時不可以自填年級、學校或地區', async () => {
    await claimLoginId();
    await assertFails(setDoc(doc(as('carol'), 'users/carol'), newProfile({ grade: '中五 (S5)' })));
    await assertFails(setDoc(doc(as('carol'), 'users/carol'), newProfile({ school: '某中學' })));
    await assertFails(setDoc(doc(as('carol'), 'users/carol'), newProfile({ district: '沙田區' })));
  });
  test('註冊時不可以直接標記為中學生', async () => {
    await claimLoginId();
    await assertFails(setDoc(doc(as('carol'), 'users/carol'), newProfile({ isSecondaryStudent: true })));
  });
  test('帳號 ID 格式不正確不可以霸位', async () => {
    await assertFails(setDoc(doc(as('carol'), 'usernames/AB'), { uid: 'carol' }));
    await assertFails(setDoc(doc(as('carol'), 'usernames/carol02'), { uid: 'carol', role: 'admin' }));
    await assertFails(setDoc(doc(as('carol'), 'usernames/carol03'), { uid: 'carol', authEmail: 'victim@gmail.com' }));
  });
  test('已有帳戶資料的用戶不可以再霸佔其他帳號 ID', async () => {
    await assertFails(setDoc(doc(as('alice'), 'usernames/alice_second'), { uid: 'alice' }));
  });
  test('不可以搶別人已經用了的帳號 ID', async () => {
    await assertFails(setDoc(doc(as('carol'), 'usernames/alice01'), { uid: 'carol' }));
  });
  test('任何人不可以列出全部帳號 ID', async () => {
    await assertFails(getDocs(collection(anon(), 'usernames')));
  });
});

// ===================== 伺服器專用資料 =====================
describe('伺服器專用資料：前端完全讀寫不到', () => {
  test('學生不可以自己把學校電郵改為已驗證，亦不可以改本學年確認紀錄', async () => {
    await assertFails(updateDoc(doc(as('alice'), 'users/alice'), { schoolEmailStatus: 'verified' }));
    await assertFails(updateDoc(doc(as('alice'), 'users/alice'), { educationConfirmedYear: 2099 }));
  });
  test('學校電郵驗證資料：學生讀寫不到，域名紀錄只限管理員讀', async () => {
    await assertFails(getDoc(doc(as('alice'), 'schoolEmailTokens/x')));
    await assertFails(getDoc(doc(as('alice'), 'schoolEmailIndex/x')));
    await assertFails(getDoc(doc(as('alice'), 'schoolEmailDomains/x.edu.hk')));
    await assertSucceeds(getDoc(doc(as('admin1'), 'schoolEmailDomains/x.edu.hk')));
    await assertFails(setDoc(doc(as('admin1'), 'schoolEmailDomains/x.edu.hk'), { status: 'approved' }));
  });
  test('重設密碼 token', async () => {
    await assertFails(getDoc(doc(as('alice'), 'passwordResets/tok123')));
    await assertFails(getDoc(doc(anon(), 'passwordResets/tok123')));
  });
  test('速率限制紀錄', async () => {
    await assertFails(getDoc(doc(as('alice'), 'rateLimits/k1')));
    await assertFails(setDoc(doc(as('alice'), 'rateLimits/k1'), { count: 0 }));
  });
  test('舉報只可以經伺服器建立', async () => {
    await assertFails(addDoc(collection(as('alice'), 'reports'), { text: 'x' }));
  });
});

// ===================== 網站設定 =====================
describe('網站設定（admin_config）', () => {
  test('學生不可以改扭蛋收費', async () => {
    await assertFails(setDoc(doc(as('alice'), 'admin_config/gacha'), { costNormal: 0, costLucky: 0 }));
  });
  test('學生不可以把自己加入管理員名單', async () => {
    await assertFails(setDoc(doc(as('alice'), 'admin_config/adminIds'), { ids: ['admin_main', 'alice01'] }));
  });
  test('管理員可以改扭蛋收費', async () => {
    await assertSucceeds(setDoc(doc(as('admin1'), 'admin_config/gacha'), { costNormal: 20, costLucky: 180 }));
  });
  test('未登入訪客可以讀 Landing page 文案', async () => {
    await assertSucceeds(getDoc(doc(anon(), 'admin_config/landingContent')));
  });
});

// ===================== 在線狀態 =====================
describe('在線狀態（presence）', () => {
  test('可以更新自己的在線時間', async () => {
    await assertSucceeds(setDoc(doc(as('alice'), 'presence/alice'), { lastSeenAt: now }));
  });
  test('不可以改別人的在線時間', async () => {
    await assertFails(setDoc(doc(as('alice'), 'presence/bob'), { lastSeenAt: now }));
  });
  test('不可以夾帶其他欄位', async () => {
    await assertFails(setDoc(doc(as('alice'), 'presence/alice'), { lastSeenAt: now, points: 999 }));
  });
});

// ===================== 好友及私訊 =====================
describe('好友及私訊', () => {
  test('送出邀請的人不可以自己「接受」邀請', async () => {
    await assertFails(updateDoc(doc(as('bob'), 'friendRequests/alice_bob'), { status: 'accepted' }));
  });
  test('收到邀請的人可以接受', async () => {
    await assertSucceeds(updateDoc(doc(as('alice'), 'friendRequests/alice_bob'), { status: 'accepted' }));
  });
  test('未成為好友不可以寫入對方好友名單', async () => {
    await assertFails(setDoc(doc(as('bob'), 'users/alice/friends/bob'), { since: now }));
  });
  test('未成為好友不可以私訊', async () => {
    await assertFails(addDoc(collection(as('alice'), 'directChats/alice_bob/messages'), {
      fromUid: 'alice', toUid: 'bob', text: '你好', createdAt: now,
    }));
  });
  test('成為好友後可以私訊，但訊息不可以修改', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'users/alice/friends/bob'), { since: now });
      await setDoc(doc(ctx.firestore(), 'directChats/alice_bob/messages/m1'), { fromUid: 'alice', toUid: 'bob', text: '舊訊息' });
    });
    await assertSucceeds(addDoc(collection(as('alice'), 'directChats/alice_bob/messages'), {
      fromUid: 'alice', toUid: 'bob', text: '你好', createdAt: now,
    }));
    await assertFails(updateDoc(doc(as('alice'), 'directChats/alice_bob/messages/m1'), { text: '改了' }));
  });
  test('第三者不可以讀別人的私訊', async () => {
    await assertFails(getDocs(collection(as('carol'), 'directChats/alice_bob/messages')));
  });
  test('訊息不可以冒認別人發出', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'users/alice/friends/bob'), { since: now });
    });
    await assertFails(addDoc(collection(as('alice'), 'directChats/alice_bob/messages'), {
      fromUid: 'bob', toUid: 'alice', text: '冒認', createdAt: now,
    }));
  });
});

// ===================== 溫習室 =====================
describe('溫習室', () => {
  test('房主可以改房間名稱', async () => {
    await assertSucceeds(updateDoc(doc(as('alice'), 'rooms/r1'), { name: '新房名' }));
  });
  test('非房主不可以改房間名稱', async () => {
    await assertFails(updateDoc(doc(as('bob'), 'rooms/r1'), { name: '被改了' }));
  });
  test('非參與者不可以亂改房間人數', async () => {
    await assertFails(updateDoc(doc(as('bob'), 'rooms/r1'), { participantCount: 0 }));
  });
  test('非參與者不可以把心跳時間改舊（令房間被清走）', async () => {
    await assertFails(updateDoc(doc(as('bob'), 'rooms/r1'), { lastActiveAt: 1 }));
  });
  test('非房主不可以刪除仲有人的房間', async () => {
    await assertFails(deleteDoc(doc(as('bob'), 'rooms/r1')));
  });
  test('冇入場證不可以直接加入房間', async () => {
    await assertFails(setDoc(doc(as('bob'), 'rooms/r1/participants/bob'), { uid: 'bob', joinedAt: now }));
  });
  test('不可以改其他同學的「容許合照」設定', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'rooms/r1/participants/alice'), { uid: 'alice', allowPhoto: false, joinedAt: now });
    });
    await assertFails(updateDoc(doc(as('bob'), 'rooms/r1/participants/alice'), { allowPhoto: true }));
    await assertSucceeds(updateDoc(doc(as('alice'), 'rooms/r1/participants/alice'), { allowPhoto: true }));
  });
  test('非參與者不可以讀房間參與者名單（v1.230.0）', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'rooms/r1/participants/alice'), { uid: 'alice', joinedAt: now });
    });
    await assertFails(getDocs(collection(as('bob'), 'rooms/r1/participants')));
  });
  test('參與者可以讀房間參與者名單', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'rooms/r1/participants/alice'), { uid: 'alice', joinedAt: now });
    });
    await assertSucceeds(getDocs(collection(as('alice'), 'rooms/r1/participants')));
  });
  test('非參與者不可以讀視像訊號', async () => {
    await assertFails(getDocs(collection(as('bob'), 'rooms/r1/signals')));
  });
});

// ===================== v1.240.0：溫習室分池 =====================
describe('溫習室分池（中一至中三只可用中學生溫習室；中四至中六兩邊都可；其他用戶只可用公開）', () => {
  const d = new Date();
  const schoolYear = (d.getUTCMonth() + 1) >= 9 ? d.getUTCFullYear() : d.getUTCFullYear() - 1;
  const verified = { isSecondaryStudent: true, schoolEmailStatus: 'verified', educationConfirmedYear: schoolYear, birthYear: d.getUTCFullYear() - 14, birthMonth: 1 };
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'users/jr'), student('jr', 'jr01', { ...verified, grade: '中一 (S1)' }));
      await setDoc(doc(db, 'users/sr'), student('sr', 'sr01', { ...verified, grade: '中五 (S5)', birthYear: d.getUTCFullYear() - 17 }));
      await setDoc(doc(db, 'users/srUnv'), student('srUnv', 'srunv01', { grade: '中五 (S5)', isSecondaryStudent: true, birthYear: d.getUTCFullYear() - 17 }));
      await setDoc(doc(db, 'users/jrUnv'), student('jrUnv', 'jrunv01', { grade: '中二 (S2)', isSecondaryStudent: true }));
      await setDoc(doc(db, 'users/uni'), student('uni', 'uni01', { grade: '大專/大學', isSecondaryStudent: false, birthYear: 2004 }));
      await setDoc(doc(db, 'rooms/rs'), { hostUid: 'bob', name: '中學房', roomPool: 'secondary', participantCount: 1, lastActiveAt: now, createdAt: now });
      await setDoc(doc(db, 'rooms/rp'), { hostUid: 'bob', name: '公開房', roomPool: 'public', participantCount: 1, lastActiveAt: now, createdAt: now });
    });
  });
  const newRoom = (uid, pool) => ({ hostUid: uid, name: '新房', roomPool: pool, participantCount: 0, lastActiveAt: now, createdAt: now });

  test('已驗證中一：可讀中學房，不可讀公開房', async () => {
    await assertSucceeds(getDoc(doc(as('jr'), 'rooms/rs')));
    await assertFails(getDoc(doc(as('jr'), 'rooms/rp')));
  });
  test('已驗證中一：可在中學生溫習室開房，不可在公開溫習室開房', async () => {
    await assertSucceeds(setDoc(doc(as('jr'), 'rooms/room_1700000000001'), newRoom('jr', 'secondary')));
    await assertFails(setDoc(doc(as('jr'), 'rooms/room_1700000000002'), newRoom('jr', 'public')));
  });
  test('已驗證中五：兩邊都可讀、都可開房', async () => {
    await assertSucceeds(getDoc(doc(as('sr'), 'rooms/rs')));
    await assertSucceeds(getDoc(doc(as('sr'), 'rooms/rp')));
    await assertSucceeds(setDoc(doc(as('sr'), 'rooms/room_1700000000003'), newRoom('sr', 'secondary')));
    await assertSucceeds(setDoc(doc(as('sr'), 'rooms/room_1700000000004'), newRoom('sr', 'public')));
  });
  test('已驗證中五：可用查詢列出兩邊的房間', async () => {
    const { query, where } = await import('firebase/firestore');
    await assertSucceeds(getDocs(query(collection(as('sr'), 'rooms'), where('roomPool', '==', 'secondary'))));
    await assertSucceeds(getDocs(query(collection(as('sr'), 'rooms'), where('roomPool', '==', 'public'))));
  });
  test('未驗證中五：只可用公開溫習室', async () => {
    await assertFails(getDoc(doc(as('srUnv'), 'rooms/rs')));
    await assertSucceeds(getDoc(doc(as('srUnv'), 'rooms/rp')));
  });
  test('未驗證中二：兩邊都不可用', async () => {
    await assertFails(getDoc(doc(as('jrUnv'), 'rooms/rs')));
    await assertFails(getDoc(doc(as('jrUnv'), 'rooms/rp')));
    await assertFails(setDoc(doc(as('jrUnv'), 'rooms/room_1700000000005'), newRoom('jrUnv', 'public')));
  });
  test('大專生：只可用公開溫習室', async () => {
    await assertFails(getDoc(doc(as('uni'), 'rooms/rs')));
    await assertSucceeds(getDoc(doc(as('uni'), 'rooms/rp')));
    await assertFails(setDoc(doc(as('uni'), 'rooms/room_1700000000006'), newRoom('uni', 'secondary')));
  });
  test('未驗證中一中二：查詢公開溫習室會被拒', async () => {
    const { query, where } = await import('firebase/firestore');
    await assertFails(getDocs(query(collection(as('jrUnv'), 'rooms'), where('roomPool', '==', 'public'))));
  });
});

// ===================== v1.241.0：安全修補 =====================
describe('安全修補 v1.241.0', () => {
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'users/uni'), student('uni', 'uni01', { grade: '大專/大學', isSecondaryStudent: false, birthYear: 2004 }));
      await setDoc(doc(db, 'users/alice/friends/bob'), { since: now });
      await setDoc(doc(db, 'roomInvites/inv1'), { fromUid: 'alice', toUid: 'bob', status: 'pending', roomId: 'room_1700000000009' });
      await setDoc(doc(db, 'admin_config/turnSettings'), { enabled: true });
    });
  });
  test('一般用戶不可以讀取管理員名單', async () => {
    await assertFails(getDoc(doc(as('alice'), 'admin_config/adminIds')));
  });
  test('管理員可以讀取管理員名單', async () => {
    await assertSucceeds(getDoc(doc(as('admin1'), 'admin_config/adminIds')));
  });
  test('一般用戶不可以讀取中轉伺服器設定', async () => {
    await assertFails(getDoc(doc(as('alice'), 'admin_config/turnSettings')));
  });
  test('一般用戶仍然可以讀取扭蛋設定', async () => {
    await assertSucceeds(getDoc(doc(as('alice'), 'admin_config/gacha')));
  });
  test('房號格式不正確不可以開房', async () => {
    await assertFails(setDoc(doc(as('uni'), "rooms/x');alert(1)"), { hostUid: 'uni', name: 'x', roomPool: 'public', participantCount: 0, lastActiveAt: now, createdAt: now }));
  });
  test('開房一定要指定溫習室', async () => {
    await assertFails(setDoc(doc(as('uni'), 'rooms/room_1700000000010'), { hostUid: 'uni', name: 'x', participantCount: 0, lastActiveAt: now, createdAt: now }));
  });
  test('邀請不可以改收件人', async () => {
    await assertFails(updateDoc(doc(as('alice'), 'roomInvites/inv1'), { toUid: 'uni' }));
  });
  test('收件人可以接受邀請', async () => {
    await assertSucceeds(updateDoc(doc(as('bob'), 'roomInvites/inv1'), { status: 'accepted', respondedAt: now }));
  });
  test('非好友不可以開對話', async () => {
    await assertFails(setDoc(doc(as('uni'), 'directChats/alice_uni'), { participants: ['alice', 'uni'], lastMessage: '你好', lastSenderUid: 'uni', lastMessageAt: now }));
  });
  test('好友可以開對話', async () => {
    await assertSucceeds(setDoc(doc(as('alice'), 'directChats/alice_bob'), { participants: ['alice', 'bob'], lastMessage: '你好', lastSenderUid: 'alice', lastMessageAt: now }));
  });
  test('不可以冒認對方發出最後訊息', async () => {
    await assertFails(setDoc(doc(as('alice'), 'directChats/alice_bob'), { participants: ['alice', 'bob'], lastMessage: '假訊息', lastSenderUid: 'bob', lastMessageAt: now }));
  });
  test('非好友仍可清零自己的未讀', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'directChats/alice_uni'), { participants: ['alice', 'uni'], lastMessage: '舊', lastSenderUid: 'alice', unread: { uni: 2 } });
    });
    await assertSucceeds(updateDoc(doc(as('uni'), 'directChats/alice_uni'), { 'unread.uni': 0 }));
    await assertFails(updateDoc(doc(as('uni'), 'directChats/alice_uni'), { lastMessage: '騷擾', lastSenderUid: 'uni' }));
  });
});

// ===================== v1.242.0：私隱設定 =====================
describe('私隱 v1.242.0（學校只限好友、溫習相片私人／公開、公開 ID）', () => {
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'users/carl'), student('carl', 'carl01', { grade: '大專/大學', isSecondaryStudent: false, birthYear: 2004 }));
      await setDoc(doc(db, 'users/bob/friends/alice'), { since: now });
      await setDoc(doc(db, 'friendProfiles/bob'), { school: '測試中學' });
      await setDoc(doc(db, 'studyPhotos/p1'), { uid: 'bob', photoUrl: 'https://x', createdAt: now });
      await setDoc(doc(db, 'publicIds/K7P2QX'), { uid: 'bob' });
    });
  });
  test('好友可以看到學校', async () => {
    await assertSucceeds(getDoc(doc(as('alice'), 'friendProfiles/bob')));
  });
  test('非好友看不到學校', async () => {
    await assertFails(getDoc(doc(as('carl'), 'friendProfiles/bob')));
  });
  test('學生不可以自己改好友資料', async () => {
    await assertFails(setDoc(doc(as('bob'), 'friendProfiles/bob'), { school: '假學校' }));
  });
  test('相片預設私人：好友可以看', async () => {
    await assertSucceeds(getDoc(doc(as('alice'), 'studyPhotos/p1')));
  });
  test('相片預設私人：非好友不可以看', async () => {
    await assertFails(getDoc(doc(as('carl'), 'studyPhotos/p1')));
  });
  test('相片設為公開後：非好友可以看', async () => {
    await assertSucceeds(updateDoc(doc(as('bob'), 'users/bob'), { photosPublic: true }));
    await assertSucceeds(getDoc(doc(as('carl'), 'studyPhotos/p1')));
  });
  test('相片公開設定只可以係 true／false', async () => {
    await assertFails(updateDoc(doc(as('bob'), 'users/bob'), { photosPublic: 'yes' }));
  });
  test('私人相片：非好友不可以用查詢列出', async () => {
    const { query, where } = await import('firebase/firestore');
    await assertFails(getDocs(query(collection(as('carl'), 'studyPhotos'), where('uid', '==', 'bob'))));
  });
  test('好友可以用查詢列出相片', async () => {
    const { query, where } = await import('firebase/firestore');
    await assertSucceeds(getDocs(query(collection(as('alice'), 'studyPhotos'), where('uid', '==', 'bob'))));
  });
  test('可以用公開 ID 查人，但不可以列出全部', async () => {
    await assertSucceeds(getDoc(doc(as('carl'), 'publicIds/K7P2QX')));
    await assertFails(getDocs(collection(as('carl'), 'publicIds')));
  });
  test('學生不可以自己改公開 ID', async () => {
    await assertFails(updateDoc(doc(as('bob'), 'users/bob'), { publicId: 'AAAAAA' }));
    await assertFails(setDoc(doc(as('bob'), 'publicIds/AAAAAA'), { uid: 'bob' }));
  });
});

// ===================== v1.246.0：相片審查紀錄 =====================
describe('相片審查紀錄（imageChecks）只限伺服器', () => {
  test('學生不可以讀寫相片審查紀錄', async () => {
    await assertFails(getDoc(doc(as('alice'), 'imageChecks/abc')));
    await assertFails(setDoc(doc(as('alice'), 'imageChecks/abc'), { ok: true }));
  });
});

// ===================== v1.248.0：同意接收補習資訊 =====================
describe('同意接收補習資訊（直接促銷同意）', () => {
  test('學生可以同意或取消，並記低當時時間', async () => {
    await assertSucceeds(updateDoc(doc(as('bob'), 'users/bob'), { tutorInfoOptIn: true, tutorInfoOptInAt: Date.now() }));
    await assertSucceeds(updateDoc(doc(as('bob'), 'users/bob'), { tutorInfoOptIn: false, tutorInfoOptInAt: Date.now() }));
  });
  test('冇時間、時間造假或者唔係 true／false 都不可以', async () => {
    await assertFails(updateDoc(doc(as('bob'), 'users/bob'), { tutorInfoOptIn: true }));
    await assertFails(updateDoc(doc(as('bob'), 'users/bob'), { tutorInfoOptIn: true, tutorInfoOptInAt: Date.now() - 86400000 }));
    await assertFails(updateDoc(doc(as('bob'), 'users/bob'), { tutorInfoOptIn: 'yes', tutorInfoOptInAt: Date.now() }));
  });
  test('不可以改其他人的同意設定', async () => {
    await assertFails(updateDoc(doc(as('alice'), 'users/bob'), { tutorInfoOptIn: true, tutorInfoOptInAt: Date.now() }));
  });
});

// ===================== v1.249.0：註冊時同意接收補習資訊 =====================
describe('註冊時的補習資訊同意', () => {
  test('時間造假不可以', async () => {
    await assertFails(updateDoc(doc(as('bob'), 'users/bob'), { tutorInfoOptIn: true, tutorInfoOptInAt: Date.now() + 86400000 }));
  });
});

// ===================== v1.250.0：地區補習廣告 =====================
describe('地區補習廣告（tutorAds）', () => {
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'tutorAds/ad1'), { title: '數學補習', active: true, districts: ['荃灣區'], clicks: 3 });
    });
  });
  test('已登入學生可以睇廣告', async () => {
    await assertSucceeds(getDoc(doc(as('alice'), 'tutorAds/ad1')));
  });
  test('學生不可以新增、修改或刪除廣告', async () => {
    await assertFails(setDoc(doc(as('alice'), 'tutorAds/ad2'), { title: 'x', active: true }));
    await assertFails(updateDoc(doc(as('alice'), 'tutorAds/ad1'), { title: '改咗' }));
    await assertFails(deleteDoc(doc(as('alice'), 'tutorAds/ad1')));
  });
  // v1.267.0：點擊／曝光改由伺服器統計，學生連加 1 都不可以
  test('學生不可以直接改點擊次數', async () => {
    await assertFails(updateDoc(doc(as('alice'), 'tutorAds/ad1'), { clicks: 4 }));
    await assertFails(updateDoc(doc(as('alice'), 'tutorAds/ad1'), { clicks: 100 }));
    await assertFails(updateDoc(doc(as('alice'), 'tutorAds/ad1'), { clicks: 5, active: false }));
  });
  // v1.259.0：曝光次數及收費記錄
  test('學生不可以直接改曝光次數', async () => {
    await assertFails(updateDoc(doc(as('alice'), 'tutorAds/ad1'), { views: 1 }));
    await assertFails(updateDoc(doc(as('alice'), 'tutorAds/ad1'), { views: 50 }));
    await assertFails(updateDoc(doc(as('alice'), 'tutorAds/ad1'), { views: 2, clicks: 4 }));
  });
  test('廣告每日統計只限管理員讀取，任何人都不可以直接寫入', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'tutorAdStats/ad1/days/2026-12-01'), { views: 5 });
    });
    await assertFails(getDoc(doc(as('alice'), 'tutorAdStats/ad1/days/2026-12-01')));
    await assertSucceeds(getDoc(doc(as('admin1'), 'tutorAdStats/ad1/days/2026-12-01')));
    await assertFails(setDoc(doc(as('alice'), 'tutorAdStats/ad1/days/2026-12-01'), { views: 999 }));
    await assertFails(setDoc(doc(as('admin1'), 'tutorAdStats/ad1/days/2026-12-01'), { views: 999 }));
  });
  // v1.264.0：廣告統計——連結咗嘅導師可以睇自己廣告，其他導師／學生唔得
  test('廣告的導師可以讀取自己廣告的統計', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'tutorAds/adT'), { title: 'T', active: true, tutorUid: 'tina', views: 0, clicks: 0 });
      await setDoc(doc(db, 'tutorAdStats/adT/days/2026-12-01'), { views: 10, uniques: 8, clicks: 1 });
      await setDoc(doc(db, 'tutorAdStats/ad1/days/2026-12-01'), { views: 3 });
    });
    await assertSucceeds(getDoc(doc(as('tina'), 'tutorAdStats/adT/days/2026-12-01')));
    await assertSucceeds(getDocs(collection(as('tina'), 'tutorAdStats/adT/days')));
    await assertFails(getDoc(doc(as('alice'), 'tutorAdStats/adT/days/2026-12-01')));
    await assertFails(getDoc(doc(as('tina'), 'tutorAdStats/ad1/days/2026-12-01')));
    await assertFails(setDoc(doc(as('tina'), 'tutorAdStats/adT/days/2026-12-02'), { views: 999 }));
  });
  test('收費記錄只限管理員讀寫', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'tutorAdBilling/ad1'), { feeHkd: 300, paid: false });
    });
    await assertFails(getDoc(doc(as('alice'), 'tutorAdBilling/ad1')));
    await assertFails(setDoc(doc(as('alice'), 'tutorAdBilling/ad1'), { feeHkd: 0, paid: true }));
    await assertSucceeds(getDoc(doc(as('admin1'), 'tutorAdBilling/ad1')));
    await assertSucceeds(setDoc(doc(as('admin1'), 'tutorAdBilling/ad1'), { feeHkd: 300, paid: true }));
  });
});

// ===================== v1.251.0：分步驟註冊、未滿 16 歲當初中 =====================
describe('註冊時揀中學生（須完成學校電郵驗證）', () => {
  function prof(extra = {}) {
    return {
      uid: 'carol', email: 'carol02@concenmate.local', loginId: 'carol02',
      contactEmail: '', emailVerified: false, emailVerifyToken: null,
      username: 'Carol', school: '', district: '', grade: '',
      favSubjects: '無', dislikeSubjects: '無', birthYear: 2011, birthMonth: 5,
      isSecondaryStudent: false, accountType: 'student',
      hours: '0.0', points: 0, exp: 0, createdAt: new Date(now).toISOString(),
      ...extra,
    };
  }
  beforeEach(async () => {
    await assertSucceeds(setDoc(doc(as('carol'), 'usernames/carol02'), { uid: 'carol', authEmail: 'carol02@concenmate.local' }));
  });
  test('可以帶 signupVerifyRequired: true 註冊（毋須聯絡電郵）', async () => {
    await assertSucceeds(setDoc(doc(as('carol'), 'users/carol'), prof({ signupVerifyRequired: true })));
  });
  test('signupVerifyRequired 只可以係 true', async () => {
    await assertFails(setDoc(doc(as('carol'), 'users/carol'), prof({ signupVerifyRequired: false })));
  });
  test('學生不可以自行清除 signupVerifyRequired', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'users/carol'), prof({ signupVerifyRequired: true }));
    });
    await assertFails(updateDoc(doc(as('carol'), 'users/carol'), { signupVerifyRequired: false }));
  });
  test('學生不可以讀取驗證碼紀錄', async () => {
    await assertFails(getDoc(doc(as('carol'), 'schoolEmailCodes/carol')));
  });
  test('學生不可以讀取或寫入電郵驗證碼紀錄', async () => {
    await assertFails(getDoc(doc(as('carol'), 'emailVerifyCodes/carol')));
    await assertFails(setDoc(doc(as('carol'), 'emailVerifyCodes/carol'), { codeHash: 'x' }));
  });
});

describe('導師瀏覽統計及廣告申請', () => {
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'tutors/tina'), { status: 'active', displayName: 'Tina', profileViews: 3 });
      await setDoc(doc(db, 'tutorNotes/n1'), { tutorUid: 'tina', status: 'published', title: 'A', previewCount: 2 });
      await setDoc(doc(db, 'tutorAdRequests/r1'), { tutorUid: 'tina', status: 'pending', title: 'X', districts: [], months: 1 });
    });
  });
  const goodReq = { tutorUid: 'tina', tutorName: 'Tina', title: '數學補習', body: '', contact: 'WhatsApp', linkUrl: '', districts: ['荃灣區'], months: 3, status: 'pending', createdAt: 1 };
  // v1.267.0：瀏覽／預覽次數改由伺服器（recordTutorView）統計
  test('學生不可以直接改導師頁瀏覽次數或其他欄位', async () => {
    await assertFails(updateDoc(doc(as('carol'), 'tutors/tina'), { profileViews: 4 }));
    await assertFails(updateDoc(doc(as('carol'), 'tutors/tina'), { profileViews: 10 }));
    await assertFails(updateDoc(doc(as('carol'), 'tutors/tina'), { displayName: 'Hack' }));
  });
  test('導師不可以自己加瀏覽次數', async () => {
    await assertFails(updateDoc(doc(as('tina'), 'tutors/tina'), { profileViews: 4 }));
  });
  test('學生不可以直接改教材預覽次數', async () => {
    await assertFails(updateDoc(doc(as('carol'), 'tutorNotes/n1'), { previewCount: 3 }));
    await assertFails(updateDoc(doc(as('carol'), 'tutorNotes/n1'), { previewCount: 9 }));
    await assertFails(updateDoc(doc(as('carol'), 'tutorNotes/n1'), { priceCents: 1 }));
  });
  test('已批准導師可以提交廣告申請，學生不可以', async () => {
    await assertSucceeds(addDoc(collection(as('tina'), 'tutorAdRequests'), goodReq));
    await assertFails(addDoc(collection(as('carol'), 'tutorAdRequests'), Object.assign({}, goodReq, { tutorUid: 'carol' })));
  });
  test('廣告申請不可以自行設為已批准或加入其他欄位', async () => {
    await assertFails(addDoc(collection(as('tina'), 'tutorAdRequests'), Object.assign({}, goodReq, { status: 'approved' })));
    await assertFails(addDoc(collection(as('tina'), 'tutorAdRequests'), Object.assign({}, goodReq, { adId: 'x' })));
    await assertFails(updateDoc(doc(as('tina'), 'tutorAdRequests/r1'), { status: 'approved' }));
  });
  test('只有申請人本人可以讀取及撤回', async () => {
    await assertSucceeds(getDoc(doc(as('tina'), 'tutorAdRequests/r1')));
    await assertFails(getDoc(doc(as('carol'), 'tutorAdRequests/r1')));
    await assertSucceeds(deleteDoc(doc(as('tina'), 'tutorAdRequests/r1')));
  });
});

describe('未滿 16 歲一律當初中', () => {
  const t0 = Date.now();
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      const y = new Date().getUTCFullYear();
      await setDoc(doc(db, 'users/kid'), student('kid', 'kid01', { grade: '', isSecondaryStudent: false, birthYear: y - 14, birthMonth: 1 }));
      await setDoc(doc(db, 'users/adult'), student('adult', 'adult01', { grade: '大專/大學', isSecondaryStudent: false, birthYear: y - 19, birthMonth: 1 }));
      await setDoc(doc(db, 'rooms/rp2'), { hostUid: 'adult', name: '公開房', roomPool: 'public', participantCount: 1, lastActiveAt: t0, createdAt: t0 });
    });
  });
  test('14 歲揀「其他」：不可以入公開溫習室', async () => {
    await assertFails(getDoc(doc(as('kid'), 'rooms/rp2')));
  });
  test('19 歲大專生：可以入公開溫習室', async () => {
    await assertSucceeds(getDoc(doc(as('adult'), 'rooms/rp2')));
  });
});

// v1.265.0：防止假冒作者名稱及扮官方暱稱
describe('作者名稱不可以假冒', () => {
  const t0 = Date.now();
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'users/alice'), student('alice', 'alice01', { publicId: 'ALICE1' }));
      await setDoc(doc(db, 'qa_posts/q1'), { uid: 'alice', authorName: 'alice01', subject: '數學', title: 'T', body: 'B', commentCount: 0, createdAt: t0 });
      await setDoc(doc(db, 'buddyPosts/b1'), { authorUid: 'alice', authorName: 'alice01', role: 'study_together', subjects: [], content: 'hi', commentCount: 0, createdAt: t0 });
    });
  });
  test('問答區：用自己暱稱發問可以，用別人暱稱或加多餘欄位不可以', async () => {
    const base = { uid: 'alice', subject: '數學', title: '題目', body: '內容', photos: [], commentCount: 0, createdAt: t0 };
    await assertSucceeds(addDoc(collection(as('alice'), 'qa_posts'), { ...base, authorName: 'alice01' }));
    await assertFails(addDoc(collection(as('alice'), 'qa_posts'), { ...base, authorName: 'bob01' }));
    await assertFails(addDoc(collection(as('alice'), 'qa_posts'), { ...base, authorName: '管理員' }));
    await assertFails(addDoc(collection(as('alice'), 'qa_posts'), { ...base, authorName: 'alice01', pinned: true }));
  });
  test('問答區：作者不可以事後改作者名稱，但可以改內容', async () => {
    await assertSucceeds(updateDoc(doc(as('alice'), 'qa_posts/q1'), { body: '改內容' }));
    await assertFails(updateDoc(doc(as('alice'), 'qa_posts/q1'), { authorName: 'ConcenMate 官方' }));
  });
  test('問答區回答：作者名稱必須是自己', async () => {
    await assertSucceeds(addDoc(collection(as('bob'), 'qa_posts/q1/comments'), { uid: 'bob', authorName: 'bob01', body: '答', photos: [], createdAt: t0 }));
    await assertFails(addDoc(collection(as('bob'), 'qa_posts/q1/comments'), { uid: 'bob', authorName: 'alice01', body: '答', photos: [], createdAt: t0 }));
  });
  test('留言牆：作者名稱及公開 ID 必須是自己', async () => {
    const base = { authorUid: 'alice', role: 'study_together', subjects: ['數學'], content: '一起溫書', commentCount: 0, createdAt: t0 };
    await assertSucceeds(addDoc(collection(as('alice'), 'buddyPosts'), { ...base, authorName: 'alice01', authorPublicId: 'ALICE1' }));
    await assertFails(addDoc(collection(as('alice'), 'buddyPosts'), { ...base, authorName: 'bob01', authorPublicId: 'ALICE1' }));
    await assertFails(addDoc(collection(as('alice'), 'buddyPosts'), { ...base, authorName: 'alice01', authorPublicId: 'BOB999' }));
  });
  test('留言牆回應：作者名稱必須是自己', async () => {
    await assertSucceeds(addDoc(collection(as('bob'), 'buddyPosts/b1/comments'), { authorUid: 'bob', authorName: 'bob01', text: '好', createdAt: t0 }));
    await assertFails(addDoc(collection(as('bob'), 'buddyPosts/b1/comments'), { authorUid: 'bob', authorName: 'ConcenMate', text: '好', createdAt: t0 }));
  });
  test('暱稱不可以包含官方或管理員字眼', async () => {
    await assertFails(updateDoc(doc(as('alice'), 'users/alice'), { username: '管理員小明' }));
    await assertFails(updateDoc(doc(as('alice'), 'users/alice'), { username: 'Admin Team' }));
    await assertFails(updateDoc(doc(as('alice'), 'users/alice'), { username: 'Concen Mate 客服' }));
    await assertSucceeds(updateDoc(doc(as('alice'), 'users/alice'), { username: '小明' }));
  });
});

// v1.266.0：管理員未經雙重驗證登入，就當普通用戶
describe('管理員雙重驗證', () => {
  test('管理員用雙重驗證登入可以讀其他用戶資料，未經雙重驗證就不可以', async () => {
    await assertSucceeds(getDoc(doc(as('admin1'), 'users/bob')));
    await assertFails(getDoc(doc(asNoMfa('admin1'), 'users/bob')));
  });
  test('未經雙重驗證的管理員仍可讀管理員名單（用來顯示管理後台入口去設定），學生不可以', async () => {
    await assertSucceeds(getDoc(doc(asNoMfa('admin1'), 'admin_config/adminIds')));
    await assertFails(getDoc(doc(as('alice'), 'admin_config/adminIds')));
  });
  test('未經雙重驗證的管理員不可以改網站設定', async () => {
    await assertFails(setDoc(doc(asNoMfa('admin1'), 'admin_config/landingContent'), { texts: { a: 'x' } }));
  });
});
