// ConcenMate · app-core.js
// ------------------------------------------------------------
// Phase 5（程式碼結構化）第一步：呢個檔案原本係 index.html 入面一個
// <script type="module">…</script> 區塊，而家搬咗出嚟做獨立檔案，用
// <script type="module" src="app-core.js"> 載入，行為完全一樣（module
// script 本身已經係 deferred + 自己一個獨立 scope，搬出嚟唔會影響執行
// 次序或者變數可見範圍）。
//
// 內容包括：Firebase 初始化（Auth／Firestore／Storage）、App Check、
// 大廳房間列表監聽同幽靈房自動清理、登入狀態監聽、電郵驗證流程、個人
// 檔案更新。呢個檔案入面唔係 window.xxx 嘅變數（例如 db、auth、
// firebaseConfig）淨係喺呢個檔案內部用得到——其他分頁用 window.db／
// window.fs／window.storage／window.storageApi 嚟攞返呢度初始化好嘅
// 物件（見底下 window.db = db 等幾句）。
//
// 日後想再抽多啲功能出獨立檔案（例如 room.js、admin.js），可以參考
// 呢個做法：搵一段已經用緊 <script type="module"> 嘅區塊，或者由未來
// 逐步將 index.html 主檔嘅函式改用 import/export 接駁。

import { initializeApp } from "https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js";
    import { initializeAppCheck, ReCaptchaEnterpriseProvider } from "https://www.gstatic.com/firebasejs/12.19.0/firebase-app-check.js";
    import { getAuth, initializeAuth, indexedDBLocalPersistence, GoogleAuthProvider, signInWithPopup, reauthenticateWithPopup, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, onAuthStateChanged, deleteUser, EmailAuthProvider, reauthenticateWithCredential, updatePassword, getMultiFactorResolver, multiFactor, TotpMultiFactorGenerator } from "https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js";
    import { getFirestore, initializeFirestore, doc, setDoc, getDoc, updateDoc, deleteDoc, collection, onSnapshot, addDoc, getDocs, increment, query, where, orderBy, limit, arrayUnion, arrayRemove, documentId, startAfter, runTransaction, getCountFromServer, writeBatch } from "https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js";
    import { getStorage, ref as storageRef, uploadBytes, getDownloadURL, getBytes, deleteObject } from "https://www.gstatic.com/firebasejs/12.19.0/firebase-storage.js";
    import { getFunctions, httpsCallable } from "https://www.gstatic.com/firebasejs/12.19.0/firebase-functions.js";

    // 正式站（concenmate.com）用嘅真正 Firebase 專案 —— 有真實學生資料。
    const firebaseConfigProd = {
      apiKey: "AIzaSyDcxw01cH4Xdsp8xK4Xq69lnt3kCsEZTkQ",
      authDomain: "concenmate-app.firebaseapp.com",
      projectId: "concenmate-app",
      storageBucket: "concenmate-app.firebasestorage.app",
      messagingSenderId: "215862346156",
      appId: "1:215862346156:web:1cc2037abde0e5a24cba09",
      measurementId: "G-MJSTJ0KRN6"
    };

    // 開發／測試站用嘅獨立 Firebase 專案（concenmate-dev）—— 完全獨立
    // 嘅資料庫，任何測試都唔會掂到真實學生資料。
    const firebaseConfigDev = {
      apiKey: "AIzaSyCFHVPX_vbOM2sIKstPC-9r9B7wMyuzsFY",
      authDomain: "concenmate-dev.firebaseapp.com",
      projectId: "concenmate-dev",
      storageBucket: "concenmate-dev.firebasestorage.app",
      messagingSenderId: "85883990627",
      appId: "1:85883990627:web:eb9194378888c3f3dfbe56"
    };

    // window.IS_PROD_SITE 喺檔案最頭已經根據網址判斷咗（見 <head> 入面
    // 「環境判斷」嗰段），呢度淨係揀返啱嘅設定用。
    const firebaseConfig = window.IS_PROD_SITE ? firebaseConfigProd : firebaseConfigDev;

    const app = initializeApp(firebaseConfig);

    // ── App Check（Phase 4 安全硬化）──────────────────────────
    // 兩個環境分別用返自己獨立嘅 reCAPTCHA Enterprise 金鑰（喺
    // Google Cloud Console → Fraud Defense 度建立），令 Storage／
    // Firestore 淨係接受「真係嚟自呢個 app」嘅請求，擋走人哋直接
    // 打 API 嘅嘗試。呢個過程對用戶完全透明，唔會見到任何驗證方塊。
    const APP_CHECK_SITE_KEY_PROD = "6Lcv77QtAAAAAJZug6sVl1c9kGfo5WysiYdj8XL0"; // concenmate-app-web
    const APP_CHECK_SITE_KEY_DEV  = "6LdvC7UtAAAAALix2ouHlGXFLZ17zQpsqQX7kNXc"; // concenmate-dev-web
    const appCheckSiteKey = window.IS_PROD_SITE ? APP_CHECK_SITE_KEY_PROD : APP_CHECK_SITE_KEY_DEV;
    // v1.235.9：iPhone App（capacitor://localhost）用不到網頁版 reCAPTCHA，每次讀寫／呼叫 Cloud Functions
    // 都要等它逾時，令登入及開房慢了數秒。iPhone App 暫不啟用網頁版 App Check（上架前改用 App Attest）。
    const isIosApp = window.IS_NATIVE_APP && window.Capacitor && typeof window.Capacitor.getPlatform === 'function' && window.Capacitor.getPlatform() === 'ios';
    if (!isIosApp) try {
      initializeAppCheck(app, {
        provider: new ReCaptchaEnterpriseProvider(appCheckSiteKey),
        isTokenAutoRefreshEnabled: true
      });
    } catch (e) {
      console.warn('App Check 初始化失敗（唔會影響其他功能，但保護力會減弱）:', e);
    }

    // v1.235.8：iPhone App（capacitor://localhost）用 getAuth() 會一直等待載入彈出視窗登入用的元件而卡住，
    // 登入及判斷登入狀態都不會完成。App 內改用 initializeAuth＋indexedDB（不載入該元件）；網站照舊用 getAuth()。
    const auth = window.IS_NATIVE_APP
      ? initializeAuth(app, { persistence: indexedDBLocalPersistence })
      : getAuth(app);
    // v1.235.10：iPhone App 的網頁元件（WKWebView）每次寫入資料時，Firestore 預設要先偵測連線方式，
    // 開房要連續讀寫十多次，所以特別慢。iPhone App 直接用長輪詢（long polling），跳過偵測。
    const db = isIosApp
      ? initializeFirestore(app, { experimentalForceLongPolling: true })
      : getFirestore(app);
    const storage = getStorage(app);
    // ⚠️ region 一定要同 functions/index.js 嘅 setGlobalOptions({ region })
    // 一致（而家係 asia-east1），唔係嘅話前端會揾唔到個 function（404）。
    const cloudFunctions = getFunctions(app, "asia-east1");

    window.db = db;
    window.fs = { doc, setDoc, getDoc, updateDoc, deleteDoc, collection, onSnapshot, addDoc, getDocs, increment, query, where, orderBy, limit, arrayUnion, arrayRemove, documentId, startAfter, runTransaction, getCountFromServer, writeBatch };
    window.storage = storage;
    window.storageApi = { ref: storageRef, uploadBytes, getDownloadURL, getBytes, deleteObject };

    // v1.225.0：停權狀態（永久停權 suspended，或暫時停權 suspendedUntil 未到期）
    window.isSuspendedNow = function(u) {
      return !!u && (u.suspended === true || (typeof u.suspendedUntil === 'number' && u.suspendedUntil > Date.now()));
    };
    window.suspensionMessage = function(u, fallback) {
      if (u && u.suspended !== true && typeof u.suspendedUntil === 'number') {
        const when = new Date(u.suspendedUntil).toLocaleString(window.dateLocale(), { year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
        return window.t('core.accountSuspendedUntilTemplate', '你的帳戶因違反使用守則被暫停使用，直至 {date}。如有疑問請聯絡管理員。').replace('{date}', when);
      }
      return fallback;
    };

    // 呼叫 Cloud Functions 嘅共用 helper：window.callCloudFunction('functionName', {...data})
    // 回傳 Promise，resolve 做嗰個 function return 咗嘅 data；function 嗰邊用
    // HttpsError 拋出嘅錯誤，呢度會變成一個帶住 .code／.message 嘅 Error。
    // ---------- v1.266.0：管理員雙重驗證（驗證器 App，TOTP） ----------
    // 已設定雙重驗證的帳戶登入（或重新驗證）時，Firebase 會先拋出
    // auth/multi-factor-auth-required，呢度彈出輸入框收 6 位碼完成登入。
    const cmEsc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    function cmPromptTotpCode(isRetry) {
      return new Promise((resolve) => {
        const wrap = document.createElement('div');
        wrap.style.cssText = 'position:fixed; inset:0; background:rgba(20,30,60,0.55); z-index:100000; display:flex; align-items:center; justify-content:center; padding:20px;';
        wrap.innerHTML = `
          <div role="dialog" aria-modal="true" style="background:#fff; border-radius:16px; max-width:380px; width:100%; padding:24px; box-shadow:0 10px 40px rgba(0,0,0,0.25);">
            <h3 style="font-size:18px; font-weight:bold; color:var(--brand-800); margin:0 0 8px;">${cmEsc(window.t('mfa.promptTitle', '雙重驗證'))}</h3>
            <p style="font-size:14px; color:#555; line-height:1.6; margin:0 0 14px;">${cmEsc(window.t('mfa.promptDesc', '請打開手機的驗證器 App，輸入 ConcenMate 的 6 位數字驗證碼。'))}</p>
            ${isRetry ? `<p style="font-size:13px; color:#C0524A; margin:0 0 10px;">${cmEsc(window.t('mfa.wrongCode', '驗證碼不正確或已過期，請再試一次'))}</p>` : ''}
            <input type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" class="input-field" style="font-size:22px; letter-spacing:6px; text-align:center;" placeholder="000000">
            <div style="display:flex; gap:10px; margin-top:16px;">
              <button type="button" class="btn btn-outline" style="flex:1;" data-act="cancel">${cmEsc(window.t('common.cancel', '取消'))}</button>
              <button type="button" class="btn btn-primary" style="flex:1;" data-act="ok">${cmEsc(window.t('mfa.verify', '驗證'))}</button>
            </div>
          </div>`;
        document.body.appendChild(wrap);
        const input = wrap.querySelector('input');
        const done = (v) => { wrap.remove(); resolve(v); };
        const submit = () => {
          const code = (input.value || '').replace(/\D/g, '');
          if (code.length !== 6) { window.showToast(window.t('verify.badCode', '請輸入 6 位數字驗證碼'), ''); return; }
          done(code);
        };
        wrap.querySelector('[data-act="ok"]').onclick = submit;
        wrap.querySelector('[data-act="cancel"]').onclick = () => done(null);
        input.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
        setTimeout(() => input.focus(), 50);
      });
    }
    // 包住任何登入／重新驗證動作：遇到要求雙重驗證就彈框收碼，最多試 5 次
    async function cmWithMfa(fn) {
      try {
        return await fn();
      } catch (err) {
        if (!err || err.code !== 'auth/multi-factor-auth-required') throw err;
        const resolver = getMultiFactorResolver(auth, err);
        const hint = resolver.hints.find(h => h.factorId === TotpMultiFactorGenerator.FACTOR_ID);
        if (!hint) throw err;
        let retry = false;
        for (let i = 0; i < 5; i++) {
          const code = await cmPromptTotpCode(retry);
          if (code === null) { const e = new Error('cancelled'); e.code = 'auth/mfa-cancelled'; throw e; }
          try {
            return await resolver.resolveSignIn(TotpMultiFactorGenerator.assertionForSignIn(hint.uid, code));
          } catch (e2) {
            if (e2 && e2.code === 'auth/invalid-verification-code') { retry = true; continue; }
            throw e2;
          }
        }
        const e3 = new Error('too many'); e3.code = 'auth/too-many-requests'; throw e3;
      }
    }
    window.cmWithMfa = cmWithMfa;

    // 管理後台入口檢查：管理員未用雙重驗證登入就顯示設定／重新登入畫面。
    // 回傳 true＝已用雙重驗證登入，可以入後台。
    window.cmAdminMfaGate = async function(force) {
      const gate = document.getElementById('admin-mfa-gate');
      const user = auth.currentUser;
      if (!user || !gate) return false;
      try {
        const tok = await user.getIdTokenResult();
        if (tok.claims && tok.claims.firebase && tok.claims.firebase.sign_in_second_factor) {
          gate.style.display = 'none';
          return true;
        }
      } catch (_) {}
      // 畫面已經顯示緊（例如設定到一半），後台名單更新再觸發檢查時唔好重畫，以免設定步驟被清走
      if (!force && gate.style.display === 'block' && gate.dataset.uid === user.uid && gate.innerHTML) return false;
      gate.dataset.uid = user.uid;
      const enrolled = multiFactor(user).enrolledFactors.some(f => f.factorId === TotpMultiFactorGenerator.FACTOR_ID);
      gate.style.display = 'block';
      const box = (inner) => `<div style="max-width:480px; margin:0 auto; padding:60px 24px;"><div style="background:#fff; border-radius:16px; padding:28px; box-shadow:0 4px 20px rgba(30,50,100,0.08);">${inner}</div></div>`;
      if (enrolled) {
        gate.innerHTML = box(`
          <h2 style="font-size:20px; font-weight:bold; color:var(--brand-800); margin:0 0 10px;">${cmEsc(window.t('mfa.reloginTitle', '請重新登入'))}</h2>
          <p style="font-size:14px; color:#555; line-height:1.7; margin:0 0 18px;">${cmEsc(window.t('mfa.reloginDesc', '這個管理員帳戶已設定雙重驗證，但今次登入未經驗證。請登出，再登入一次，並輸入驗證器 App 的 6 位數字驗證碼。'))}</p>
          <button type="button" class="btn btn-primary" style="width:100%;" onclick="window.cmMfaLogoutAndLogin()">${cmEsc(window.t('mfa.logoutRelogin', '登出並重新登入'))}</button>
          <button type="button" class="btn btn-outline" style="width:100%; margin-top:10px;" onclick="window.location.hash=''">${cmEsc(window.t('html.s58', '返回主頁'))}</button>`);
        return false;
      }
      gate.innerHTML = box(`
        <h2 style="font-size:20px; font-weight:bold; color:var(--brand-800); margin:0 0 10px;">${cmEsc(window.t('mfa.setupTitle', '設定雙重驗證'))}</h2>
        <p style="font-size:14px; color:#555; line-height:1.7; margin:0 0 10px;">${cmEsc(window.t('mfa.setupDesc', '為保障用戶資料，管理員帳戶必須設定雙重驗證，才可以使用管理後台。設定後，每次登入除了密碼，還要輸入驗證器 App 顯示的 6 位數字驗證碼。'))}</p>
        <p style="font-size:14px; color:#555; line-height:1.7; margin:0 0 18px;">${cmEsc(window.t('mfa.setupStep1', '第一步：在手機安裝驗證器 App，例如 Google Authenticator 或 Microsoft Authenticator。'))}</p>
        <div id="mfa-setup-area"><button type="button" class="btn btn-primary" style="width:100%;" onclick="window.cmMfaStartSetup()">${cmEsc(window.t('mfa.start', '開始設定'))}</button></div>
        <button type="button" class="btn btn-outline" style="width:100%; margin-top:10px;" onclick="window.location.hash=''">${cmEsc(window.t('html.s58', '返回主頁'))}</button>`);
      return false;
    };

    window.cmMfaLogoutAndLogin = async function() {
      try { await window.logoutWithFirebase(); } catch (_) {}
      window.location.hash = '';
      setTimeout(() => { if (typeof window.openModal === 'function') window.openModal('modal-login'); }, 300);
    };

    let cmMfaSecret = null;
    function cmLoadQrLib() {
      if (window.qrcode) return Promise.resolve();
      return new Promise((resolve, reject) => {
        const el = document.createElement('script');
        el.src = 'js/vendor/qrcode-generator.js?v=' + String(window.APP_VERSION || '').replace(/^v/, '');
        el.onload = resolve; el.onerror = reject;
        document.body.appendChild(el);
      });
    }
    window.cmMfaStartSetup = async function() {
      const area = document.getElementById('mfa-setup-area');
      const user = auth.currentUser;
      if (!area || !user) return;
      area.innerHTML = `<p style="font-size:14px; color:#888; text-align:center;">${cmEsc(window.t('mfa.preparing', '準備中…'))}</p>`;
      try {
        await window.callCloudFunction('prepareAdminMfa', {});
        await user.reload();
        await user.getIdToken(true);
        const session = await multiFactor(user).getSession();
        cmMfaSecret = await TotpMultiFactorGenerator.generateSecret(session);
      } catch (e) {
        console.error('設定雙重驗證失敗:', e);
        const msg = (e && e.code === 'auth/requires-recent-login')
          ? window.t('mfa.needRecentLogin', '為保障帳戶安全，請先登出再登入，然後在 5 分鐘內完成設定。')
          : (window.friendlyErrorText ? window.friendlyErrorText(e) : String(e && e.message || e));
        area.innerHTML = `<p style="font-size:14px; color:#C0524A; line-height:1.6;">${cmEsc(msg)}</p>
          <button type="button" class="btn btn-primary" style="width:100%; margin-top:12px;" onclick="window.cmMfaStartSetup()">${cmEsc(window.t('mfa.retry', '再試一次'))}</button>`;
        return;
      }
      const account = (window.currentUser && window.currentUser.loginId) || user.email || 'admin';
      const url = cmMfaSecret.generateQrCodeUrl(account, window.IS_PROD_SITE ? 'ConcenMate' : 'ConcenMate 測試');
      let qrHtml = '';
      try {
        await cmLoadQrLib();
        const qr = window.qrcode(0, 'M');
        qr.addData(url);
        qr.make();
        qrHtml = qr.createSvgTag({ cellSize: 5, margin: 2, scalable: true });
      } catch (_) { qrHtml = ''; }
      const key = cmMfaSecret.secretKey.replace(/(.{4})/g, '$1 ').trim();
      area.innerHTML = `
        <p style="font-size:14px; color:#555; line-height:1.7; margin:0 0 10px;">${cmEsc(window.t('mfa.setupStep2', '第二步：用驗證器 App 掃描以下二維碼。如果正在用手機，可以按「在驗證器 App 開啟」，或者在 App 內選擇「輸入設定金鑰」再輸入金鑰。'))}</p>
        ${qrHtml ? `<div style="width:200px; height:200px; margin:0 auto 12px;">${qrHtml}</div>` : ''}
        <a href="${cmEsc(url)}" class="btn btn-outline" style="display:block; text-align:center; text-decoration:none; margin-bottom:10px;">${cmEsc(window.t('mfa.openApp', '在驗證器 App 開啟'))}</a>
        <p style="font-size:13px; color:#777; margin:0 0 4px;">${cmEsc(window.t('mfa.keyLabel', '設定金鑰：'))}</p>
        <p style="font-family:monospace; font-size:15px; background:#F2F4F8; border-radius:8px; padding:10px; word-break:break-all; margin:0 0 16px; user-select:all;">${cmEsc(key)}</p>
        <p style="font-size:14px; color:#555; line-height:1.7; margin:0 0 8px;">${cmEsc(window.t('mfa.setupStep3', '第三步：輸入驗證器 App 顯示的 6 位數字驗證碼，完成設定。'))}</p>
        <input type="text" id="mfa-enroll-code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" class="input-field" style="font-size:22px; letter-spacing:6px; text-align:center;" placeholder="000000">
        <button type="button" id="mfa-enroll-btn" class="btn btn-primary" style="width:100%; margin-top:12px;" onclick="window.cmMfaFinishSetup()">${cmEsc(window.t('mfa.finish', '完成設定'))}</button>`;
    };
    window.cmMfaFinishSetup = async function() {
      const user = auth.currentUser;
      const input = document.getElementById('mfa-enroll-code');
      const btn = document.getElementById('mfa-enroll-btn');
      if (!user || !cmMfaSecret || !input) return;
      const code = (input.value || '').replace(/\D/g, '');
      if (code.length !== 6) { window.showToast(window.t('verify.badCode', '請輸入 6 位數字驗證碼'), ''); return; }
      if (btn) btn.disabled = true;
      try {
        const assertion = TotpMultiFactorGenerator.assertionForEnrollment(cmMfaSecret, code);
        await multiFactor(user).enroll(assertion, window.t('mfa.factorName', '驗證器 App'));
        cmMfaSecret = null;
        window.showToast(window.t('mfa.enrolled', '雙重驗證已設定'), '');
        // 設定完成後有機會已經自動更新登入憑證；冇的話就要重新登入一次
        if (await window.cmAdminMfaGate(true)) {
          if (typeof window.checkAdminHashRoute === 'function') window.checkAdminHashRoute();
        }
      } catch (e) {
        if (btn) btn.disabled = false;
        if (e && e.code === 'auth/invalid-verification-code') {
          window.showToast(window.t('mfa.wrongCode', '驗證碼不正確或已過期，請再試一次'), '');
        } else if (e && e.code === 'auth/requires-recent-login') {
          window.showToast(window.t('mfa.needRecentLogin', '為保障帳戶安全，請先登出再登入，然後在 5 分鐘內完成設定。'), '');
        } else {
          console.error('完成雙重驗證設定失敗:', e);
          window.showToast(window.friendlyErrorText ? window.friendlyErrorText(e) : String(e && e.message || e), '');
        }
      }
    };

    window.callCloudFunction = async function(name, data) {
      const fn = httpsCallable(cloudFunctions, name);
      try {
        const result = await fn(data || {});
        return result.data;
      } catch (err) {
        // v1.238.0：伺服器錯誤訊息係中文，按用戶語言換成對應翻譯（見 i18n.js translateServerMessage）
        if (err && typeof err.message === 'string' && typeof window.translateServerMessage === 'function') {
          const translated = window.translateServerMessage(err.message);
          if (translated !== err.message) { try { err.message = translated; } catch (e) { /* 唯讀就照用原文 */ } }
        }
        throw err;
      }
    };

    // 側邊選單喺窄螢幕（≤900px，見 index.html 嘅 CSS）變成撳☰先滑出嚟
    // 嘅浮層選單。forceOpen 冇傳就當「切換」；傳 true/false 就強制開／關
    // （揀咗某個分頁之後要強制關返，見 switchTab）。加/減 body 嘅捲動
    // 鎖定，係因為選單開住嗰陣如果個背景版面都仲郁得，會令人以為個
    // 選單冇真正蓋住成個畫面、好易誤觸背後嘅按鈕。
    window.toggleMobileNav = function(forceOpen) {
      const asideEl = document.querySelector('aside');
      const backdropEl = document.getElementById('mobile-nav-backdrop');
      if (!asideEl) return;
      const shouldOpen = typeof forceOpen === 'boolean' ? forceOpen : !asideEl.classList.contains('mobile-nav-open');
      asideEl.classList.toggle('mobile-nav-open', shouldOpen);
      if (backdropEl) backdropEl.classList.toggle('show', shouldOpen);
      document.body.style.overflow = shouldOpen ? 'hidden' : '';
    };

    // 幽靈房自動清理：房間冇人心跳（見 updateRoomHeartbeat）超過呢個時間，
    // 就當佢係冇人打理嘅幽靈房（例如房主手機突然關機、瀏覽器崩潰，嚟唔切
    // 觸發正常嘅退房流程），下次有人打開大廳就會順手刪走，唔使等房主親自嚟關。
    const ROOM_STALE_MS = 5 * 60 * 1000; // 5 分鐘

    // 幽靈房快速清理：如果房間人數已經跌返 0/4（例如最後一個人直接關咗
    // 瀏覽器，冇正式觸發退房流程），唔使等到成 5 分鐘冇心跳先清走，只要
    // 過咗一個短緩衝期（避開啱啱建立房間、host 仲未真正加入嗰陣一閃即
    // 逝嘅 0 人狀態，見 handleCreateRoomSubmit／joinRoomParticipants）就
    // 即刻清，唔留低「🟢 直播中」但其實已經冇人嘅幽靈房卡喺大廳。
    // ⚠️ 呢個快速清理需要 Firestore 安全規則配合先真正得——目前
    // rooms/{roomId} 嘅 delete 規則淨係容許房主本人即時刪，或者任何人喺
    // 房間已經 5 分鐘冇心跳之後先可以刪。要令非房主用家都可以「即刻」刪走
    // 一間 0 人嘅房，需要手動喺 Firebase Console 幫個 delete 規則加多一個
    // 條件（記得連同你其他 collection 嘅規則一齊保留，唔好覆蓋走）：
    //   resource.data.participantCount is number && resource.data.participantCount <= 0
    // 冇加呢條規則之前，呢個快速清理喺「執行緊清理嗰個人啱啱好就係房主」
    // 先會成功；如果唔係房主，Firestore 會拒絕呢次刪除，而個房照舊會喺
    // 現有嘅 5 分鐘冇心跳機制之下自動清走（唔會即刻，但仍然會自動清）。
    const EMPTY_ROOM_GRACE_MS = 20 * 1000; // 20 秒緩衝期
    let lastGcAttempt = 0;
    async function gcStaleRooms(roomEntries) {
      const now = Date.now();
      if (now - lastGcAttempt < 60 * 1000) return; // 至多每分鐘掃一次，避免頻繁寫入
      lastGcAttempt = now;
      for (const { id, data } of roomEntries) {
        const lastActive = typeof data.lastActiveAt === 'number'
          ? data.lastActiveAt
          : (typeof data.createdAt === 'number' ? data.createdAt : 0);
        const createdAt = typeof data.createdAt === 'number' ? data.createdAt : lastActive;
        const isStale = !!(lastActive && (now - lastActive > ROOM_STALE_MS));
        const isEmptyPastGrace = typeof data.participantCount === 'number' && data.participantCount <= 0
          && !!createdAt && (now - createdAt > EMPTY_ROOM_GRACE_MS);
        if (isStale || isEmptyPastGrace) {
          try { await deleteDoc(doc(db, "rooms", id)); } catch (e) { /* 可能已經被其他人清走，或者權限未足夠，忽略 */ }
        }
      }
    }

    // 大廳嘅學科分類 Tab：揀「全部」或者「必修科目／選修科目／其他」
    // 呢三個分類（跟疑難解答區一致嘅分法，見 app-features.js 嘅
    // getRoomSubjectCategory()）——建立房間嗰個下拉選單已經改用晒完整
    // HKDSE 科目清單（見 index.html 嘅 modal-room-subject），逐科做
    // Tab 唔切實際，所以改用分類篩選。房間資料本身淨係靠 Firestore
    // 一條 listener 攞（見 listenToPublicRooms），撳唔同 Tab 淨係喺
    // 已經攞落嚟嘅資料度做本機篩選，唔使開多條連線。
    let latestRoomsData = [];
    let roomSubjectFilter = '全部';
    // roomSubjectFilter 存嘅係英文分類代碼（'core'／'elective'／
    // 'other'，同 getRoomSubjectCategory() 回傳嘅值一致），畫面顯示
    // 一定要轉返做中文，唔可以將個代碼直接印出嚟畀用戶睇到（見用家
    // 反映「目前『core』分類沒有公開的溫習房」呢句嘢）。
    const ROOM_SUBJECT_FILTER_LABELS = { core: '必修科目', elective: '選修科目', other: '其他' };

    window.setRoomSubjectFilter = function(category) {
      roomSubjectFilter = category;
      // 特登淨係揀 #room-subject-tabs 入面嗰幾粒掣（唔係成頁所有
      // .room-subject-tab-btn）——呢個 class 仲有喺「書伴廣場」嗰邊
      // 重用緊（見 index.html 嘅註解），淨係揀返自己嗰組先唔會撞埋
      // 兩邊個 active 狀態。
      document.querySelectorAll('#room-subject-tabs .room-subject-tab-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.subject === category);
      });
      renderPublicRoomsList();
    };

    let noRoomPoolAccess = false;
    function renderPublicRoomsList() {
      const roomsListEl = document.getElementById('public-rooms-container');
      if (!roomsListEl) return;
      if (noRoomPoolAccess) {
        roomsListEl.innerHTML = `
          <div style="grid-column: 1 / -1; text-align:center; padding: 40px; background: white; border-radius: 16px; border: 1px solid var(--brand-200);">
            <p style="font-size:14px; font-weight:bold; color:var(--brand-800);">${window.t('room.noAccessTitle', '你暫時未能使用溫習室')}</p>
            <p style="font-size:13px; color:#666; margin-top:4px;">${window.t('room.poolHintNone', '你暫時未能使用溫習室：中一至中三同學需完成學生身份驗證後使用中學生溫習室；其他同學請先完成個人資料。')}</p>
            <button class="btn btn-primary" type="button" style="margin-top:10px;" onclick="window.showRoomAccessHint && window.showRoomAccessHint(null)">${window.t('room.noAccessBtn', '了解如何開始使用')}</button>
          </div>
        `;
        return;
      }

      const filtered = roomSubjectFilter === '全部'
        ? latestRoomsData
        : latestRoomsData.filter(r => (typeof window.getRoomSubjectCategory === 'function' ? window.getRoomSubjectCategory(r.room.subject) : 'other') === roomSubjectFilter);

      if (filtered.length === 0) {
        const categoryLabel = ROOM_SUBJECT_FILTER_LABELS[roomSubjectFilter]
          ? window.t(`room.filter${roomSubjectFilter.charAt(0).toUpperCase()}${roomSubjectFilter.slice(1)}`, ROOM_SUBJECT_FILTER_LABELS[roomSubjectFilter])
          : roomSubjectFilter;
        roomsListEl.innerHTML = `
          <div style="grid-column: 1 / -1; text-align:center; padding: 40px; background: white; border-radius: 16px; border: 1px solid var(--brand-200);">
            <div style="font-size:36px; margin-bottom:8px;"></div>
            <p style="font-size:13px; font-weight:bold; color:var(--brand-800);">${roomSubjectFilter === '全部' ? window.t('room.emptyLobbyAll', '目前大廳沒有公開的溫習房') : window.t('room.emptyLobbyCategoryTemplate', `目前「${window.escapeHtml(categoryLabel)}」分類沒有公開的溫習房`).replace('{category}', window.escapeHtml(categoryLabel))}</p>
            <p style="font-size:13px; color:#666; margin-top:4px;">${window.t('room.emptyLobbyHint', '點擊上方「+ 建立新溫習房」來開立第一個房間吧！')}</p>
          </div>
        `;
        return;
      }

      // v1.259.0：大廳房間列表中間插入廣告格（第 4 間房之後，之後每 8 間一格）
      const adPos = typeof window.adSlotPositions === 'function' ? window.adSlotPositions(filtered.length, 4, 8) : [];
      roomsListEl.innerHTML = filtered.map(({ id: roomId, room, createdAtMs, isMyRoom }, idx) => `
        <div class="room-item-card">
          <div>
            <div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:6px;">
              <span class="tag" style="background:#F6F7FB; color:#29395C;">${window.escapeHtml(window.translateSubjectName ? window.translateSubjectName(room.subject || '數學') : (room.subject || '數學'))}</span>
              <span style="font-size:13px; color:#3F588F; font-weight:bold;">${window.t('room.liveNow', '直播中')}</span>
            </div>
            <h4 style="font-size:14px; font-weight:bold; color:var(--brand-800); margin-bottom:4px;">${room.hasPassword ? (window.cmIcon ? window.cmIcon('lock', 14) + ' ' : '') : ''}${window.escapeHtml(room.name)}</h4>
            <p style="font-size:13px; color:#666;">${window.t('room.hostPrefix', '房主：')}<strong>${window.escapeHtml(room.hostName || window.t('room.anonymousStudent', '匿名同學'))}</strong></p>
            <p style="font-size:13px; color:#888; margin-top:2px;">${window.t('room.capacityInfoTemplate', '{count}/{max} 人 · 每輪專注：{duration} 分鐘').replace('{count}', room.participantCount || 0).replace('{max}', (typeof window.resolveRoomCapacity === 'function') ? window.resolveRoomCapacity(room) : (window.ROOM_CAPACITY || 4)).replace('{duration}', room.duration || 30)}</p>
          </div>

          <div style="display:flex; gap:6px; margin-top:12px;">
            <button class="btn btn-primary" style="flex:1; justify-content:center; font-size:13px; padding:6px;" onclick="joinPublicRoom(${window.jsArg(roomId)}, ${window.jsArg(room.name)}, ${window.jsArg(room.subject)}, ${Number(room.duration) || 0}, ${window.jsArg(room.hostName)}, ${isMyRoom ? 'true' : 'false'}, ${Number(createdAtMs) || 0}, ${window.jsArg(room.hostUid || '')}, this)">
              ${window.t('room.joinRoom', '加入房間')}
            </button>
            ${isMyRoom ? `<button class="btn btn-red" style="font-size:13px; padding:6px;" onclick="deleteRoomQuick('${roomId}')">${window.t('room.deleteRoom', '刪除')}</button>` : ''}
          </div>
        </div>
      ` + (adPos.includes(idx + 1) ? '<div class="room-item-card cm-ad-slot" data-placement="roomLobby" style="display:none;"></div>' : '')).join('');
      if (adPos.length && typeof window.fillAdSlots === 'function') window.fillAdSlots(roomsListEl);
    }

    let unsubscribeRooms = null;
    let suspensionListenerUnsubscribe = null;

    // 效能優化：以前呢個 listener 冇上限咁監聽成個 rooms collection，
    // 用得越耐、（未清走嘅幽靈）房越多，每次房間心跳更新（每 45 秒一次）
    // 都要重新處理成個 collection 兼重畫成個大廳清單，會越用越慢。而家
    // 改成淨係揀最近有活動嘅頭 ROOMS_LISTEN_LIMIT 間房（用 lastActiveAt
    // 排序），大廳一定睇到最新嘅房，同埋唔理房間數量點樣增長，監聽同
    // 渲染嘅負擔都封頂喺呢個數目。
    const ROOMS_LISTEN_LIMIT = 40;

    // 效能優化：房間心跳更新頻密（每 45 秒一房），如果好多間房幾乎同
    // 一時間更新，以前會觸發同樣多次嘅成個大廳重畫。而家用一個好短嘅
    // debounce（收到之後等一陣，期間嘅重複觸發都合埋一齊），確保短時間
    // 內嚟幾多次更新，都淨係實際重畫一次。
    let renderPublicRoomsListTimer = null;
    function scheduleRenderPublicRoomsList() {
      if (renderPublicRoomsListTimer) return;
      renderPublicRoomsListTimer = setTimeout(() => {
        renderPublicRoomsListTimer = null;
        renderPublicRoomsList();
      }, 400);
    }

    // 兩池溫習室（「中學溫習室」／「公開溫習室」）：判斷返而家登入緊
    // 嘅用戶自己屬於邊一池——淨係註冊嗰陣揀咗「本人確認現時為中學
    // 生」（isSecondaryStudent === true）先算「中學溫習室」池，其他
    // 一律當「公開溫習室」池（大專生、自修生、成年人、同埋呢個欄位
    // 推出之前註冊、未填過嘅舊帳戶）。呢個判斷要同 firestore.rules 嘅
    // viewerRoomPool() 完全一致（見嗰邊嘅註解解釋點解「未知」預設當
    // 公開池唔當中學池），唔可以兩邊各自寫一套、之後改壞咗一邊。
    // v1.229.0：中學生帳戶＝學歷中學生＋學校電郵已驗證＋本學年已確認學歷＋未滿 20 歲
    // （同 firestore.rules viewerRoomPool() 及 functions isSecondaryEligible() 一致）
    // v1.240.0：一個用戶可以使用 0、1 或 2 個溫習室（見 app-features.js window.canUseRoomPool）。
    // 呢度返回「而家揀咗」嘅溫習室：自己撳過就跟自己揀，否則預設中學生溫習室優先；
    // 兩邊都用唔到就返回 null。
    let userSelectedRoomPool = null;
    window.getViewerRoomPool = function() {
      const allowed = typeof window.getAllowedRoomPools === 'function' ? window.getAllowedRoomPools(window.currentUser) : [];
      if (userSelectedRoomPool && allowed.includes(userSelectedRoomPool)) return userSelectedRoomPool;
      return allowed[0] || null;
    };

    // 管理員專用：撳「🛠️ 轉換溫習室」掣之後暫存嘅覆寫值。null 代表跟返
    // 管理員自己帳戶實際所屬嗰池（同一般用戶一樣嘅行為）。呢個淨係
    // 影響管理員「而家喺大廳睇緊邊個池」，唔會影響管理員自己建房嗰陣
    // 所屬嘅池（建房嗰邊 room-video.js 一直都係直接用
    // window.getViewerRoomPool()，冇受呢個覆寫影響）。
    let adminRoomPoolOverride = null;

    // 大廳實際攞緊嚟顯示嘅池：管理員如果揀咗覆寫，就用返個覆寫值；
    // 其他情況（包括非管理員用戶）一律用返自己帳戶實際所屬嗰池。
    function getLobbyViewPool() {
      if (adminRoomPoolOverride && typeof window.isCurrentUserAdmin === 'function' && window.isCurrentUserAdmin()) {
        return adminRoomPoolOverride;
      }
      const own = window.getViewerRoomPool();
      if (!own && typeof window.isCurrentUserAdmin === 'function' && window.isCurrentUserAdmin()) return 'public';
      return own;
    }
    window.getLobbyViewPool = getLobbyViewPool;

    // 管理員撳「🛠️ 轉換溫習室」掣嗰陣叫呢個 function：喺兩個池之間切換
    // （唔理而家係咪跟緊自己帳戶嘅池，撳一下就切去另一個），重新訂閱
    // 大廳（即時生效），同埋刷新標題。
    window.toggleAdminRoomPool = function() {
      adminRoomPoolOverride = (getLobbyViewPool() === 'secondary') ? 'public' : 'secondary';
      listenToPublicRooms();
    };

    // 更新「公開溫習大廳」標題，喺後面加返「（中學溫習室）」／「（公開
    // 溫習室）」，等用戶一眼睇到自己而家喺邊一個池，唔使撳「！」先知。
    // 管理員專用嘅「🛠️ 轉換溫習室」掣，都喺呢度同步顯示／隱藏。
    window.updateRoomLobbyTitle = function() {
      const titleEl = document.getElementById('room-lobby-title');
      const isAdmin = typeof window.isCurrentUserAdmin === 'function' && window.isCurrentUserAdmin();
      const viewPool = getLobbyViewPool();
      // v1.223.1：唔再顯示「公開溫習大廳」標題，兩粒溫習室掣已經足夠說明
      if (titleEl) titleEl.innerText = '';
      // v1.223.1：兩粒掣——睇緊嗰個池藍色，另一個淺灰加鎖（管理員冇鎖，可以撳嚟切換）
      const lockSvg = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
      [['secondary', window.t('room.poolPillSecondary', '中學生溫習室')], ['public', window.t('room.poolPillPublic', '公開溫習室')]].forEach(([pool, label]) => {
        const el = document.getElementById('room-pool-pill-' + pool);
        if (!el) return;
        const mine = pool === viewPool;
        const usable = isAdmin || (typeof window.canUseRoomPool === 'function' && window.canUseRoomPool(window.currentUser, pool));
        el.className = 'room-pool-pill ' + (mine ? 'is-mine' : 'is-other');
        el.setAttribute('aria-pressed', mine ? 'true' : 'false');
        el.innerHTML = (!mine && !usable ? lockSvg : '') + '<span>' + window.escapeHtml(label) + '</span>';
        el.title = mine ? '' : (isAdmin ? window.t('room.poolPillAdminSwitch', '切換檢視此溫習室') : (usable ? window.t('room.poolPillSwitchTip', '點擊切換到這個溫習室') : window.t('room.poolPillLockedTip', '你的帳戶不屬於這個溫習室，點擊了解原因')));
      });
      const hintEl = document.getElementById('room-pool-hint');
      if (hintEl) {
        const bothUsable = !isAdmin && typeof window.getAllowedRoomPools === 'function' && window.getAllowedRoomPools(window.currentUser).length === 2;
        if (!viewPool) {
          hintEl.innerText = window.t('room.poolHintNone', '你暫時未能使用溫習室：中一至中三同學需完成學生身份驗證後使用中學生溫習室；其他同學請先完成個人資料。');
        } else if (bothUsable) {
          hintEl.innerText = viewPool === 'secondary'
            ? window.t('room.poolHintSecondaryBoth', '你在「中學生溫習室」：在這裏建立的房間只供中學生加入。你亦可切換到「公開溫習室」。')
            : window.t('room.poolHintPublicBoth', '你在「公開溫習室」：在這裏建立的房間供中四或以上同學及其他用戶加入。你亦可切換到「中學生溫習室」。');
        } else {
          hintEl.innerText = viewPool === 'secondary'
            ? window.t('room.poolHintSecondary', '你在「中學生溫習室」：只會看到中學生開的公開房間。想和非中學生的朋友一起溫習，可用好友邀請或密碼房。')
            : window.t('room.poolHintPublicV2', '你在「公開溫習室」：供中四或以上同學及其他用戶使用，中一至中三同學不會在這裏出現。想和初中朋友一起溫習，可用好友邀請或密碼房。');
        }
      }
    };
    window.onRoomPoolPillClick = function(pool) {
      const isAdmin = typeof window.isCurrentUserAdmin === 'function' && window.isCurrentUserAdmin();
      if (pool === getLobbyViewPool()) return;
      if (isAdmin) {
        adminRoomPoolOverride = (pool === window.getViewerRoomPool()) ? null : pool;
        listenToPublicRooms();
        return;
      }
      // v1.240.0：可以用嘅溫習室就直接切換；用唔到就講原因
      if (typeof window.canUseRoomPool === 'function' && window.canUseRoomPool(window.currentUser, pool)) {
        userSelectedRoomPool = pool;
        listenToPublicRooms();
        return;
      }
      window.showRoomAccessHint(pool);
    };
    // 解釋點解用唔到某個溫習室（pool 為 null 代表兩個都用唔到，例如撳「建立新溫習房」）
    window.showRoomAccessHint = async function(pool) {
      const u = window.currentUser;
      if (!u) return;
      const ask = (msg) => (typeof window.appConfirm === 'function' ? window.appConfirm(msg) : Promise.resolve(window.confirm(msg)));
      if (typeof window.isProfileComplete === 'function' && !window.isProfileComplete(u)) {
        if (await ask(window.t('room.needProfileHint', '請先完成個人資料（年級及學校），才可以使用溫習室。要現在填寫嗎？'))) window.openCompleteProfileModal();
        return;
      }
      if (pool === 'public' || (pool === null && window.isJuniorSecondary(u))) {
        if (window.isSecondaryEligible(u)) {
          await ask(window.t('room.publicJuniorHint', '公開溫習室只開放給中四或以上的同學及其他用戶。中一至中三同學請使用中學生溫習室。'));
          return;
        }
        if (await ask(window.t('room.publicJuniorVerifyHint', '公開溫習室只開放給中四或以上的同學及其他用戶。中一至中三同學請先到「學生身份驗證」完成驗證，然後使用中學生溫習室。要現在前往嗎？'))) {
          if (typeof window.switchTab === 'function') window.switchTab('verification', document.getElementById('nav-btn-verification'));
        }
        return;
      }
      if (pool === 'secondary' || pool === null) { window.showSecondaryRoomHint(); return; }
      window.openRoomPoolInfoModal();
    };

    // 分類說明彈窗（見 index.html #modal-room-pool-info）：彈出之前先
    // 填返「你現時所屬」嗰句提示，等用戶睇解釋嗰陣可以即刻對應返自己。
    window.openRoomPoolInfoModal = function() {
      const hintEl = document.getElementById('room-lobby-you-are-in-hint');
      if (hintEl) {
        const allowed = typeof window.getAllowedRoomPools === 'function' ? window.getAllowedRoomPools(window.currentUser) : [];
        if (allowed.length === 2) hintEl.innerText = window.t('room.youCanUseBoth', '你可以使用：中學生溫習室及公開溫習室');
        else if (allowed[0] === 'secondary') hintEl.innerText = window.t('room.youAreInSecondary', '你目前屬於：中學溫習室');
        else if (allowed[0] === 'public') hintEl.innerText = window.t('room.youAreInPublic', '你目前屬於：公開溫習室');
        else hintEl.innerText = window.t('room.youCanUseNone', '你暫時未能使用任何溫習室');
      }
      if (typeof window.openModal === 'function') window.openModal('modal-room-pool-info');
    };

    function listenToPublicRooms() {
      if (unsubscribeRooms) unsubscribeRooms();

      // ⚠️ 呢度特登唔用 orderBy('lastActiveAt')：加咗 where('roomPool', ...)
      // 之後，再加一個唔同欄位嘅 orderBy 會使 Firestore 要求一個複合
      // index（要喺 Firebase Console 手動建，對唔熟技術嘅用戶嚟講係
      // 額外一重障礙）。所以呢度淨係用單一欄位嘅 where + limit（唔使
      // index），排序改為喺下面攞到資料之後喺前端做（見
      // latestRoomsData.sort()），效果一樣，用戶睇唔出分別。
      //
      // 另外要留意：呢個 where 篩選會令「呢個功能推出之前建立、文件
      // 入面完全冇 roomPool 呢個欄位」嘅舊房間，喺呢個新 listener 入面
      // 一定攞唔返嚟（Firestore 嘅 == 篩選本身就唔會撞中冇呢個欄位嘅
      // 文件）。因為房間本身係短命嘅直播 session（有心跳過期自動清走
      // 機制，見 gcStaleRooms／allow delete 嗰 5 分鐘規則），呢個影響
      // 淨係一次性、好短暫（deploy 嗰刻仲生存緊嘅舊房間，等佢過期或者
      // 房主重新開房就會用返新格式），唔使特登另外寫遷移邏輯。
      const viewerPool = getLobbyViewPool();
      window.updateRoomLobbyTitle();
      // v1.240.0：兩個溫習室都用唔到，就唔查詢，大廳顯示原因
      noRoomPoolAccess = !viewerPool;
      if (!viewerPool) {
        unsubscribeRooms = null;
        latestRoomsData = [];
        scheduleRenderPublicRoomsList();
        return;
      }

      // ⚠️ 管理員撳「🛠️ 轉換溫習室」睇緊唔屬於自己個池嗰邊（例如管理員
      // 本身屬於「公開溫習室」池，但撳咗轉去睇「中學溫習室」）嗰陣，
      // 下面呢條 where('roomPool','==',viewerPool) 查詢會出事：Firestore
      // 對 list／query 操作嘅權限驗證，係靜態噉睇「呢條 query 嘅篩選
      // 條件，結構上係咪同 rules 入面其中一個 OR 分支吻合」，唔係真係
      // 逐份文件走一次規則。firestore.rules 嘅 allow read 入面雖然有
      // isAdmin() 呢個完全唔睇 resource.data、淨係睇請求者身份嘅分
      // 支，理論上管理員應該兩個池都睇得晒，但一旦 query 嘅篩選值
      // （viewerPool）同「淨係睇 resource.data」嗰個分支
      // （roomPool==viewerRoomPool(database)，即管理員自己實際所屬嗰
      // 池）對唔上，Firestore 就會判定成條 query「有機會攞到冇權限
      // 睇嘅文件」，直接連成個 list 都拒絕晒（"Missing or insufficient
      // permissions"），即使管理員本身其實靠 isAdmin() 已經有權睇。
      //
      // 修補：管理員睇緊唔屬於自己個池嗰一邊嗰陣，唔加 roomPool 呢個
      // 篩選（純粹靠 isAdmin() 呢個唔涉及 resource.data 嘅分支通過驗
      // 證），攞返嚟之後先喺前端揀返啱嗰個池嘅房間先顯示——用戶睇落
      // 嘅效果一樣，淨係查詢方式唔同。一般用戶／管理員睇自己所屬嗰
      // 池嗰陣完全冇改變，繼續用返原本嘅 where 篩選。
      const isAdminViewer = typeof window.isCurrentUserAdmin === 'function' && window.isCurrentUserAdmin();
      const viewingOwnPool = typeof window.canUseRoomPool === 'function' ? window.canUseRoomPool(window.currentUser, viewerPool) : (viewerPool === window.getViewerRoomPool());
      const useUnfilteredAdminQuery = isAdminViewer && !viewingOwnPool;

      const roomsRef = useUnfilteredAdminQuery
        ? query(collection(db, "rooms"), limit(ROOMS_LISTEN_LIMIT))
        : query(collection(db, "rooms"), where("roomPool", "==", viewerPool), limit(ROOMS_LISTEN_LIMIT));
      unsubscribeRooms = onSnapshot(roomsRef, (snapshot) => {
        // 順手掃一次有冇幽靈房（心跳過期），唔使阻住畫面渲染
        gcStaleRooms(snapshot.docs.map(d => ({ id: d.id, data: d.data() })));

        latestRoomsData = snapshot.docs.map((roomDoc) => {
          const room = roomDoc.data();
          const roomId = roomDoc.id;
          const isMyRoom = window.currentUser && room.hostUid === window.currentUser.uid;
          // 兼容修復前用 ISO 字串儲存嘅 createdAt（舊房間），統一轉做數字 timestamp
          let createdAtMs = 0;
          if (typeof room.createdAt === 'number') {
            createdAtMs = room.createdAt;
          } else if (room.createdAt) {
            const parsed = new Date(room.createdAt).getTime();
            createdAtMs = isNaN(parsed) ? 0 : parsed;
          }
          return { id: roomId, room, createdAtMs, isMyRoom };
        }).filter((entry) => !useUnfilteredAdminQuery || entry.room.roomPool === viewerPool);
        // orderBy 冇喺 Firestore 查詢度做（見上面註解），呢度喺前端補返
        // 「最新活動優先」嘅排序，等大廳畫面睇落同以前一樣。
        latestRoomsData.sort((a, b) => {
          const aTime = (typeof a.room.lastActiveAt === 'number') ? a.room.lastActiveAt : a.createdAtMs;
          const bTime = (typeof b.room.lastActiveAt === 'number') ? b.room.lastActiveAt : b.createdAtMs;
          return bTime - aTime;
        });

        scheduleRenderPublicRoomsList();
      }, (error) => {
        console.error("監聽公開房間失敗:", error);
        // ⚠️ 之前呢度淨係 console.error，冇更新返畫面——一旦查詢失敗
        // （例如權限規則評估出錯、離線），大廳就會一直卡死喺「正在
        // 透過 Firebase 加載公開溫習房列表…」呢句初始畫面，用戶完全
        // 唔知發生咗咩事、亦冇辦法重試，睇落好似個功能壞咗噉。而家
        // 改為明確顯示錯誤同「重新載入」按鈕。
        const roomsListEl = document.getElementById('public-rooms-container');
        if (roomsListEl) {
          roomsListEl.innerHTML = `
            <div style="grid-column: 1 / -1; text-align:center; padding: 40px; background: white; border-radius: 16px; border: 1px solid var(--brand-200);">
              <div style="font-size:36px; margin-bottom:8px;"></div>
              <p style="font-size:13px; font-weight:bold; color:var(--brand-800);">${window.t('room.loadErrorTitle', '暫時未能載入公開溫習房列表')}</p>
              <p style="font-size:13px; color:#666; margin-top:4px;">${window.t('room.loadErrorHint', '請檢查網絡連線，或稍後再試。')}</p>
              <button class="btn btn-primary" type="button" style="margin-top:10px;" onclick="window.retryListenToPublicRooms && window.retryListenToPublicRooms()">${window.t('room.reload', '重新載入')}</button>
            </div>
          `;
        }
      });
    }
    window.retryListenToPublicRooms = listenToPublicRooms;

    onAuthStateChanged(auth, async (user) => {
      if (user) {
        const userDocRef = doc(db, "users", user.uid);
        try {
          const userDoc = await getDoc(userDocRef);
          if (userDoc.exists()) {
            window.currentUser = userDoc.data();
            document.documentElement.classList.toggle('cm-google-acct', isGoogleAuthUser(user));

            // 「分區溫習排行榜」補漏：喺呢個 district 欄位推出之前已經
            // 註冊咗嘅舊帳戶，users/{uid} 文件冇呢個欄位，唔會出現喺任
            // 何分區排行榜。呢度靜靜雞喺登入嗰陣試下用返 school 呢個
            // 已有欄位喺清單度反查一次（見 lookupDistrictBySchoolName），
            // 撞啱就自動幫佢哋補返個 district，唔使等佢哋自己去「我的
            // 帳戶」重新按一次儲存。反查唔到（自行輸入或者清單冇）嘅
            // 話就乜都唔做，冇 district 純粹代表暫時唔會出現喺分區榜，
            // 但唔會影響學校榜（學校榜淨係靠 school 呢個欄位）。特登唔
            // await——呢個純粹背景補漏，唔應該累到登入流程等埋佢寫完
            // 先繼續。
            if (window.currentUser && !window.currentUser.district && window.currentUser.school && typeof window.lookupDistrictBySchoolName === 'function') {
              const backfillDistrict = window.lookupDistrictBySchoolName(window.currentUser.school);
              if (backfillDistrict) {
                window.currentUser.district = backfillDistrict;
                updateDoc(userDocRef, { district: backfillDistrict }).catch((e) => {
                  console.warn('補寫學校地區失敗（唔影響使用）:', e);
                });
              }
            }
          } else if (isGoogleAuthUser(user)) {
            // v1.236.0：第一次用 Google 登入、未建立帳戶資料 → 顯示「完成註冊」表格，填好才可使用
            window.currentUser = null;
            if (typeof window.updateUserAuthUI === 'function') window.updateUserAuthUI();
            window.openGoogleCompleteRegistration(user);
            return;
          } else {
            window.currentUser = {
              uid: user.uid,
              email: user.email,
              username: user.email.split('@')[0],
              school: '未設定',
              grade: '中六 (S6 DSE)',
              hours: '0.0',
              points: 0,
              exp: 0
            };
          }
        } catch (e) {
          console.error("讀取用戶 Firebase 資料失敗:", e);
        }

        // 停權檢查：管理員可以喺「管理後台 → 用戶管理」停權濫用嘅帳戶，
        // 一旦帳戶被停權，登入嗰刻即刻強制登出，唔可以再用。signOut() 會
        // 觸發多一次 onAuthStateChanged（user=null），到時先處理登出後
        // 嘅畫面更新，所以呢度可以直接 return。
        if (window.currentUser && window.isSuspendedNow(window.currentUser)) {
          window.showToast(window.suspensionMessage(window.currentUser, window.t('core.accountSuspendedContactAdmin', '你的帳戶已被管理員停權，如有疑問請聯絡管理員')), '🚫');
          await signOut(auth);
          return;
        }

        // 記低「最後上線時間」，俾管理後台「用戶管理」分頁顯示（見
        // admin-panel.js 嘅 formatLastLoginDisplay()）。用 Date.now()
        // 呢個前端時間戳，同呢個 app 其他 createdAt／updatedAt 欄位一致
        // 嘅做法，冇特登用 Firestore serverTimestamp。故意唔 await——
        // 呢個純粹背景記錄用，唔應該累到登入流程等埋佢寫完先繼續；
        // 寫失敗都唔緊要（例如離線），淨係 console 記低，唔會嚇親用戶。
        updateDoc(userDocRef, { lastLoginAt: Date.now() }).catch((e) => {
          console.warn('記錄最後上線時間失敗（唔影響使用）:', e);
        });

        // 即時停權監聽：管理員喺後台撳「停權」嗰刻，唔使等呢個用戶下次
        // 登入先生效——直接監聽緊自己嗰份 users/{uid} 文件，一見到
        // suspended 變咗 true 就即刻強制登出，唔理佢而家仲喺唔喺線
        // （例如仲留喺視訊溫習室入面）都會即時被踢出登入狀態。
        if (suspensionListenerUnsubscribe) { suspensionListenerUnsubscribe(); suspensionListenerUnsubscribe = null; }
        suspensionListenerUnsubscribe = onSnapshot(userDocRef, async (snap) => {
          // v1.220.0：免費扭蛋券／碎片由伺服器派發，喺度即時同步返畫面
          if (snap.exists() && window.currentUser) {
            const d = snap.data();
            if (typeof d.freeGachaTickets === 'number') window.currentUser.freeGachaTickets = d.freeGachaTickets;
            if (typeof d.stickerFragments === 'number') window.currentUser.stickerFragments = d.stickerFragments;
            if (d.stones && typeof d.stones === 'object') {
              window.currentUser.stones = d.stones;
              window.currentUser.stoneMinutes = d.stoneMinutes || 0;
              if (typeof d.activeStone === 'number' && !window._pendingStoneChoice) window.currentUser.activeStone = d.activeStone;
              if (typeof window.updateOtterStatsCard === 'function') window.updateOtterStatsCard();
            }
            if (typeof window.refreshGachaTicketUI === 'function') window.refreshGachaTicketUI();
          }
          if (snap.exists() && window.isSuspendedNow(snap.data()) && window.currentUser) {
            window.showToast(window.suspensionMessage(snap.data(), window.t('core.accountSuspendedLoggingOut', '你的帳戶已被管理員停權，即將登出')), '🚫');
            if (suspensionListenerUnsubscribe) { suspensionListenerUnsubscribe(); suspensionListenerUnsubscribe = null; }
            // 如果仲留喺視訊溫習室入面（例如房主俾人喺後台停權嗰刻仲喺度
            // 直播緊），一定要喺 signOut() 之前（趁認證仲有效）行齊「離開
            // 房間」嗰套清理流程，唔係個 participants 紀錄會冇人清走，
            // 個位會一直留喺房度、其他人望落去仲以為佢喺度（見返呢個
            // bug 之前嘅截圖：Test1 俾停權登出咗，個視訊格仍然留低）
            if (typeof state !== 'undefined' && state.currentRoomId && typeof doLeaveRoom === 'function') {
              try { await doLeaveRoom(false); } catch (e) { console.error('停權時自動退出房間失敗:', e); }
            }
            signOut(auth);
          }
        }, (err) => {
          console.error('監聽帳戶停權狀態失敗:', err);
        });

        listenToPublicRooms();
        if (typeof window.loadFriendRequests === 'function') {
          window.loadFriendRequests();
        }
        // 好友名單一登入就要即刻載入（唔使等用家真係撳入「夥伴與讀書會」
        // 分頁），因為即時對話個「💬」浮動掣同上線狀態全站都要用到呢份資料
        if (typeof window.loadFriendsList === 'function') {
          window.loadFriendsList();
        }
        if (typeof window.loadRoomInvites === 'function') {
          window.loadRoomInvites();
        }
        if (typeof window.loadGachaConfigFromFirestore === 'function') {
          window.loadGachaConfigFromFirestore();
        }
        if (typeof window.loadNavIconsFromFirestore === 'function') {
          window.loadNavIconsFromFirestore();
        }
        if (typeof window.loadLevelConfigFromFirestore === 'function') {
          window.loadLevelConfigFromFirestore();
        }
        if (typeof window.loadAdminIdsFromFirestore === 'function') {
          window.loadAdminIdsFromFirestore();
        }
        if (typeof window.loadScoringRulesFromFirestore === 'function') {
          window.loadScoringRulesFromFirestore();
        }
        if (typeof window.loadRoomSettingsFromFirestore === 'function') {
          window.loadRoomSettingsFromFirestore();
        }
        if (typeof window.loadAntiIdleRulesFromFirestore === 'function') {
          window.loadAntiIdleRulesFromFirestore();
        }
      } else {
        window.currentUser = null;
        if (suspensionListenerUnsubscribe) { suspensionListenerUnsubscribe(); suspensionListenerUnsubscribe = null; }
      }
      // Landing page（未登入主頁）嘅文案／圖片設定特登放喺 if/else
      // 之外、兩種情況都會叫——同埋冇登入都要套用，先叫得過淨係喺
      // if (user) 入面嗰堆 loadXxxFromFirestore()（admin_config/
      // landingContent 喺 firestore.rules 入面已經特登開放俾未登入
      // 用戶讀取，見 admin-panel.js 嘅 loadLandingContentFromFirestore
      // 定義處嘅說明）。放喺呢度（而唔係成個檔案最頂、Firebase 岩岩
      // init 完嗰陣）係因為呢度係 onAuthStateChanged 嘅 callback，
      // 保證成個頁面所有 <script> 都已經載入執行完（包括
      // admin-panel.js），window.loadLandingContentFromFirestore 先
      // 實際存在，唔會因為載入順序問題而靜靜雞冧咗。
      if (typeof window.loadLandingContentFromFirestore === 'function') {
        window.loadLandingContentFromFirestore();
      }
      // 全站公告橫幅同Landing page文案一樣，登入前後都要顯示，所以都
      // 放喺呢度（if/else之外），唔放入落面if(user){...}嗰堆
      // loadXxxFromFirestore()——道理同上面嗰段註解一樣。
      if (typeof window.loadSiteAnnouncementFromFirestore === 'function') {
        window.loadSiteAnnouncementFromFirestore();
      }
      // 科目清單／地區清單／服務條款與私隱政策內容（低優先第11-13項）
      // 一樣要登入前後都載入——科目清單同地區清單喺註冊表格已經要用
      // （申請做導師、揀學校地區），服務條款連結喺註冊表格嘅同意
      // checkbox都已經可以撳到，全部都發生喺登入之前。
      if (typeof window.loadSubjectListFromFirestore === 'function') {
        window.loadSubjectListFromFirestore();
      }
      if (typeof window.loadDistrictListFromFirestore === 'function') {
        window.loadDistrictListFromFirestore();
      }
      if (typeof window.loadSchoolListFromFirestore === 'function') {
        window.loadSchoolListFromFirestore();
      }
      if (typeof window.loadLegalContentFromFirestore === 'function') {
        window.loadLegalContentFromFirestore();
      }
      // 登入／登出狀態一改變，「目前語言」嘅判斷依據都可能跟住變（已
      // 登入睇 users/{uid}.language，登出返又退返去睇 localStorage——
      // 見 i18n.js 嘅 window.getAppLanguage），所以要即刻重新套用一次，
      // 等 header 嗰個語言掣文字、側邊選單都同步跟到。
      if (typeof window.applyAppLanguage === 'function') {
        window.applyAppLanguage();
      }
      if (typeof window.updateUserAuthUI === 'function') {
        window.updateUserAuthUI();
      }
      // v1.233.0：App 推送通知——登入後登記裝置
      if (window.currentUser && window.cmPush) window.cmPush.onLogin();
      if (typeof window.updateAdminEntryButton === 'function') {
        window.updateAdminEntryButton();
      }
      if (typeof window.checkAdminHashRoute === 'function') {
        window.checkAdminHashRoute();
      }
      if (typeof window.checkEmailVerifyHashRoute === 'function') {
        window.checkEmailVerifyHashRoute();
      }
      if (typeof window.checkSchoolEmailHashRoute === 'function') {
        window.checkSchoolEmailHashRoute();
      }
      if (typeof window.checkJoinRoomHashRoute === 'function') {
        window.checkJoinRoomHashRoute();
      }
      // 忘記密碼嗰個 reset-password hash route 特登唔理登入定登出都要行——
      // 用戶就係因為唔記得密碼、登入唔到先撳連結入嚟，唔可以好似其他
      // hash route 咁要求「先登入先處理」
      if (typeof window.checkPasswordResetHashRoute === 'function') {
        window.checkPasswordResetHashRoute();
      }
    });

    // ===================== 📧 電郵驗證 =====================
    // 帳號 ID 登入本身完全唔變——用戶始終係用帳號 ID + 密碼登入，呢個
    // 「電郵驗證」淨係額外驗證緊 profileData.contactEmail（用戶自己填嘅
    // 聯絡電郵）係咪佢哋真係擁有嘅電郵，同 Firebase Auth 內部用嗰個合成
    // email 完全冇關係、唔會影響返登入方式。
    //
    // 做法：註冊（或者之後改電郵）嗰陣產生一個隨機 token，存落
    // users/{uid}.emailVerifyToken，經 EmailJS 寄一個帶住呢個 token 嘅
    // 連結（#verify-email=uid:token）去用戶個電郵信箱。用戶撳個連結
    // 開返個網站，程式會檢查而家登入緊嗰個帳戶係咪岩岩好個 uid、token
    // 啱唔啱，啱先寫 emailVerified: true。因為冇後端，寫入呢步一定要
    // 用戶本人登入緊先做得到（Firestore 規則淨係俾用戶自己改自己嘅
    // users/{uid} 文件）。

    // ⚠️ v1.201.0：驗證電郵改由伺服器（sendVerificationEmail Cloud Function）
    // 產生 token 同寄出，前端唔再自己寫 emailVerifyToken，亦唔再載入
    // EmailJS 瀏覽器 SDK——咁 EmailJS 後台先可以開「Use Private Key」。
    // 舊參數保留但唔再使用，方便其他地方照舊呼叫。
    window.sendVerificationEmail = async function() {
      return window.callCloudFunction('sendVerificationEmail', {});
    };

    // 撳完驗證連結、開返網站之後嘅處理——特登唔要求撳連結嗰部裝置一定要
    // 登入緊嗰個帳戶先做得到（以前嘅做法係前端直接 updateDoc 自己個
    // users/{uid} 文件，Firestore 規則淨係俾用戶自己改自己，所以一定要
    // 喺嗰部裝置登入緊先掂得到；而家改用 verifyEmailToken 呢個 Cloud
    // Function，用 Admin SDK 核對 uid+token 岩唔岩、寫 emailVerified，
    // 完全唔理呢部裝置有冇登入、登入緊邊個帳戶——喺手機開封信、喺電腦
    // 撳連結，或者根本未登入過都做得到，先真正解決咗「電郵驗證一定要
    // 撳連結嗰部裝置登入返嗰個帳戶」嘅限制）。
    window.checkEmailVerifyHashRoute = async function() {
      const match = (window.location.hash || '').match(/^#verify-email=([^:]+):([0-9a-f]+)$/);
      if (!match) return;
      const [, linkUid, token] = match;
      window.location.hash = '';
      try {
        const result = await window.callCloudFunction('verifyEmailToken', { uid: linkUid, token });
        if (result && result.alreadyVerified) {
          window.showToast(window.t('core.emailAlreadyVerified', '這個電郵地址已經驗證過了'), 'ℹ️');
        } else {
          window.showToast(window.t('core.emailVerifySuccess', '電郵驗證成功！'), '✅');
        }
        // 如果撳連結嗰部裝置岩岩好登入緊就係嗰個帳戶本人，即刻更新返
        // 本機狀態，唔使用戶自己再撳多次「重新整理」先解鎖到個 app
        if (window.currentUser && window.currentUser.uid === linkUid) {
          window.currentUser.emailVerified = true;
          window.currentUser.emailVerifyToken = null;
          if (typeof window.updateProfileEmailVerifyUI === 'function') window.updateProfileEmailVerifyUI();
          if (typeof window.updateUserAuthUI === 'function') window.updateUserAuthUI();
        }
      } catch (e) {
        if (e.code === 'functions/failed-precondition' || e.code === 'failed-precondition') {
          window.showToast(window.t('core.verifyLinkExpiredResend', '這個驗證連結已經失效，可以在「編輯個人資料」中重新發送'), '⚠️');
        } else if (e.code === 'functions/not-found' || e.code === 'not-found') {
          window.showToast(window.t('core.accountNotFoundMaybeDeleted', '找不到這個帳戶，可能已經被刪除'), '❌');
        } else {
          window.showToast(window.t('core.verifyFailedTemplate', '驗證失敗：{error}').replace('{error}', window.friendlyErrorText(e)), '❌');
        }
      }
    };
    window.addEventListener('hashchange', () => { window.checkEmailVerifyHashRoute(); });
    window.addEventListener('hashchange', () => { if (window.checkSchoolEmailHashRoute) window.checkSchoolEmailHashRoute(); });

    // ===================== 🔗 分享連結邀請入房 =====================
    // 撳完（WhatsApp／Instagram 等社交媒體傳過嚟嘅）連結 #join-room=<roomId>
    // 開返網站之後嘅處理——同電郵驗證嗰個 #verify-email= 用返一樣嘅「hash
    // route」做法：登入狀態一有變、或者 hash 一改變都check 一次，未登入
    // 就叫佢先登入（hash 冇被清走，登入完成之後 onAuthStateChanged 會自動
    // 再 check 多一次，唔使朋友自己記得再撳多次連結）。
    window.checkJoinRoomHashRoute = async function() {
      const match = (window.location.hash || '').match(/^#join-room=([A-Za-z0-9_-]+)$/);
      if (!match) return;
      const roomId = match[1];
      if (!window.currentUser) {
        window.showToast(window.t('core.needLoginToJoinRoom', '請先登入或註冊帳戶，才可以加入這個溫習室'), '⚠️');
        return; // 特登唔清走個 hash，等登入完成之後可以自動重試
      }
      try {
        const roomSnap = await getDoc(doc(db, 'rooms', roomId));
        if (!roomSnap.exists()) {
          window.showToast(window.t('core.roomNoLongerExists', '這個溫習室已經不存在（可能已經解散或連結已經失效）'), '🚫');
          window.location.hash = '';
          return;
        }
        const room = roomSnap.data();
        let createdAtMs = 0;
        if (typeof room.createdAt === 'number') {
          createdAtMs = room.createdAt;
        } else if (room.createdAt) {
          const parsed = new Date(room.createdAt).getTime();
          createdAtMs = isNaN(parsed) ? 0 : parsed;
        }
        const isMyRoom = !!(window.currentUser && room.hostUid === window.currentUser.uid);
        window.location.hash = ''; // 先清走 hash，避免加入失敗／人數已滿之後撳其他連結又再彈返一次
        if (typeof window.joinPublicRoom === 'function') {
          await window.joinPublicRoom(roomId, room.name, room.subject, room.duration, room.hostName, isMyRoom, createdAtMs, room.hostUid || '');
        }
      } catch (e) {
        console.error('經分享連結加入房間失敗:', e);
        window.showToast(window.t('core.joinRoomFailedGeneric', '加入房間失敗，請再試一次'), '❌');
        window.location.hash = '';
      }
    };
    window.addEventListener('hashchange', () => { window.checkJoinRoomHashRoute(); });

    // ===================== 🔑 忘記密碼（電郵驗證碼重設） =====================
    // 帳號 ID 登入制度入面，Firebase Auth 真正嘅 email 係合成嘅
    // `{id}@concenmate.local`，所以用唔到 Firebase 內建嘅 sendPasswordResetEmail()，
    // 要由 Cloud Function（Admin SDK）寄驗證碼及更改密碼。速率限制：同一帳號 ID
    // 每小時最多 5 次、每 60 秒最多 1 次；驗證碼最多試 5 次。
    // v1.260.0：重設密碼改為「帳號 ID ＋ 6 位數字驗證碼」，電郵不再包含任何連結
    // （近年詐騙連結多，用戶對電郵連結有戒心）。流程：
    //   1) requestPasswordReset：寄驗證碼到帳戶登記電郵（唔透露帳號存唔存在）
    //   2) 同一個網頁彈出「設定新密碼」：輸入驗證碼＋新密碼 → confirmPasswordReset
    window.handleForgotPasswordSubmit = async function(e) {
      e.preventDefault();
      const loginId = (document.getElementById('forgot-account-id').value || '').trim();
      if (!loginId) return;
      const btn = document.getElementById('forgot-password-submit-btn');
      if (btn) { btn.disabled = true; btn.innerText = window.t('common.processing', '處理中...'); }
      try {
        await window.callCloudFunction('requestPasswordReset', { loginId });
        window.pendingPasswordResetLoginId = loginId;
        window.closeModal('modal-forgot-password');
        const form = document.getElementById('reset-password-form');
        if (form) form.reset();
        window.openModal('modal-reset-password');
        const codeEl = document.getElementById('reset-code');
        if (codeEl) setTimeout(() => codeEl.focus(), 50);
        startResetResendCooldown();
      } catch (error) {
        window.showToast(window.t('core.processFailedTemplate', '處理失敗：{error}').replace('{error}', window.friendlyErrorText(error)), '❌');
      } finally {
        if (btn) { btn.disabled = false; btn.innerText = window.t('auth.forgotSubmitBtn', '寄出驗證碼'); }
      }
    };

    let resetResendTimer = null;
    function startResetResendCooldown() {
      const b = document.getElementById('reset-resend-btn');
      if (!b) return;
      let left = 60;
      b.disabled = true;
      b.textContent = window.t('verify.resendIn', '{s} 秒後可重寄').replace('{s}', left);
      clearInterval(resetResendTimer);
      resetResendTimer = setInterval(() => {
        left--;
        if (left <= 0) {
          clearInterval(resetResendTimer);
          b.disabled = false;
          b.textContent = window.t('auth.resetResend', '重新寄出驗證碼');
          return;
        }
        b.textContent = window.t('verify.resendIn', '{s} 秒後可重寄').replace('{s}', left);
      }, 1000);
    }
    window.resendPasswordResetCode = async function() {
      const loginId = window.pendingPasswordResetLoginId;
      if (!loginId) { window.closeModal('modal-reset-password'); window.openModal('modal-forgot-password'); return; }
      try {
        await window.callCloudFunction('requestPasswordReset', { loginId });
        window.showToast(window.t('verify.codeSentShort', '驗證碼已重新寄出'), '');
        startResetResendCooldown();
      } catch (error) {
        window.showToast(window.friendlyErrorText(error), '');
      }
    };

    // 舊版電郵入面嘅「#reset-password=…」連結已經停用：提示用戶改用驗證碼
    window.checkPasswordResetHashRoute = function() {
      const match = (window.location.hash || '').match(/^#reset-password=([0-9a-f]+)$/);
      if (!match) return;
      window.location.hash = '';
      window.showToast(window.t('core.resetLinkNowCode', '重設密碼已改用電郵驗證碼，請重新申請'), '');
      window.openModal('modal-forgot-password');
    };
    window.addEventListener('hashchange', () => { window.checkPasswordResetHashRoute(); });

    window.handleResetPasswordSubmit = async function(e) {
      e.preventDefault();
      const loginId = window.pendingPasswordResetLoginId;
      if (!loginId) {
        window.closeModal('modal-reset-password');
        window.openModal('modal-forgot-password');
        return;
      }
      const code = (document.getElementById('reset-code').value || '').trim();
      if (!/^[0-9]{6}$/.test(code)) {
        window.showToast(window.t('verify.badCode', '請輸入 6 位數字驗證碼'), '');
        return;
      }
      const newPwd = document.getElementById('reset-new-password').value;
      const confirmPwd = document.getElementById('reset-confirm-password').value;
      if (!newPwd || newPwd.length < 8) {
        window.showToast(window.t('core.resetNewPasswordMin6', '新密碼最少需要 8 位'), '');
        return;
      }
      if (newPwd !== confirmPwd) {
        window.showToast(window.t('core.resetPasswordMismatch', '兩次輸入的新密碼不一致'), '');
        return;
      }
      const btn = document.getElementById('reset-password-submit-btn');
      if (btn) { btn.disabled = true; btn.innerText = window.t('common.changing', '更改中...'); }
      try {
        await window.callCloudFunction('confirmPasswordReset', { loginId, code, newPassword: newPwd });
        window.pendingPasswordResetLoginId = null;
        const form = document.getElementById('reset-password-form');
        if (form) form.reset();
        window.closeModal('modal-reset-password');
        window.showToast(window.t('core.resetPasswordSuccess', '密碼已成功重設！現在可以使用新密碼登入'), '');
        window.openModal('modal-login');
        const idEl = document.getElementById('login-account-id');
        if (idEl && !idEl.value) idEl.value = loginId;
      } catch (error) {
        window.showToast(window.t('core.resetPasswordFailedTemplate', '重設密碼失敗：{error}').replace('{error}', window.friendlyErrorText(error)), '');
        const codeEl = document.getElementById('reset-code');
        if (codeEl) { codeEl.value = ''; codeEl.focus(); }
      } finally {
        if (btn) { btn.disabled = false; btn.innerText = window.t('auth.resetSubmitBtn', '確認重設密碼'); }
      }
    };

    // 「編輯個人資料」度嘅「重新發送驗證電郵」掣：改咗電郵、或者第一封
    // 冇收到，都可以隨時重新整多個新 token 再寄一次
    window.resendVerificationEmail = async function() {
      if (!window.currentUser || !auth.currentUser) return;
      const toEmail = window.currentUser.contactEmail;
      if (!toEmail) { window.showToast(window.t('core.needFillEmailBeforeSave', '請先在上面填寫電郵地址，再按「儲存修改資料」'), '⚠️'); return; }
      const btn = document.getElementById('resend-verify-email-btn');
      const gateBtn = document.getElementById('verify-gate-resend-btn');
      if (btn) { btn.disabled = true; btn.innerText = window.t('common.sendingDots', '發送中...'); }
      if (gateBtn) gateBtn.disabled = true;
      let sentOk = false;
      try {
        const res = await window.sendVerificationEmail();
        if (res && res.alreadyVerified) {
          window.currentUser.emailVerified = true;
          window.showToast(window.t('core.emailAlreadyVerified', '這個電郵地址已經驗證過了'), 'ℹ️');
          if (typeof window.updateProfileEmailVerifyUI === 'function') window.updateProfileEmailVerifyUI();
          if (typeof window.updateUserAuthUI === 'function') window.updateUserAuthUI();
          return;
        }
        window.currentUser.emailVerified = false;
        sentOk = true;
        window.showToast(window.t('verify.emailCodeSentToast', '已寄出驗證碼，請查看你的信箱（包括垃圾郵件夾）'), '');
        if (typeof window.updateProfileEmailVerifyUI === 'function') window.updateProfileEmailVerifyUI();
        if (typeof window.updateUserAuthUI === 'function') window.updateUserAuthUI();
      } catch (e) {
        window.showToast(window.t('core.sendFailedTemplate', '發送失敗：{error}').replace('{error}', window.friendlyErrorText(e)), '❌');
      } finally {
        if (btn) { btn.disabled = false; btn.innerText = window.t('profile.resendVerifyBtn', '重新發送驗證電郵'); }
        if (gateBtn) {
          if (sentOk) window.startEmailCodeResendCooldown(); else gateBtn.disabled = false;
        }
      }
    };

    // v1.255.0：電郵驗證碼——重寄冷卻 60 秒
    let emailCodeCooldownTimer = null;
    window.startEmailCodeResendCooldown = function() {
      const gateBtn = document.getElementById('verify-gate-resend-btn');
      if (!gateBtn) return;
      let left = 60;
      clearInterval(emailCodeCooldownTimer);
      gateBtn.disabled = true;
      const tick = () => {
        if (left <= 0) {
          clearInterval(emailCodeCooldownTimer);
          gateBtn.disabled = false;
          gateBtn.innerText = window.t('verify.resendEmailCodeBtn', '重新寄出驗證碼');
          return;
        }
        gateBtn.innerText = window.t('verify.resendIn', '{s} 秒後可重寄').replace('{s}', left);
        left--;
      };
      tick();
      emailCodeCooldownTimer = setInterval(tick, 1000);
    };

    // v1.255.0：輸入電郵驗證碼
    let emailCodeSubmitting = false;
    window.submitEmailVerifyCode = async function() {
      if (emailCodeSubmitting || !window.currentUser || !auth.currentUser) return;
      const input = document.getElementById('verify-gate-code');
      const code = input ? input.value.trim() : '';
      if (!/^[0-9]{6}$/.test(code)) { window.showToast(window.t('verify.badCode', '請輸入 6 位數字驗證碼'), '⚠️'); return; }
      const btn = document.getElementById('verify-gate-confirm-btn');
      emailCodeSubmitting = true;
      if (btn) btn.disabled = true;
      try {
        await window.callCloudFunction('verifyEmailCode', { code });
        window.currentUser.emailVerified = true;
        if (input) input.value = '';
        window.showToast(window.t('core.emailVerifiedWelcome', '電郵已驗證，歡迎使用 ConcenMate！'), '');
        window.updateUserAuthUI();
        if (typeof window.updateProfileEmailVerifyUI === 'function') window.updateProfileEmailVerifyUI();
      } catch (e) {
        window.showToast(window.friendlyErrorText ? window.friendlyErrorText(e) : (e.message || e), '⚠️');
        if (input) input.select();
      } finally {
        emailCodeSubmitting = false;
        if (btn) btn.disabled = false;
      }
    };

    // 「請先驗證電郵」鎖畫面度嘅「已經驗證咗，重新整理」掣：因為驗證
    // 連結可能喺第二個分頁／裝置撳嘅，呢邊個 window.currentUser 未必
    // 即時知道，所以要重新去 Firestore 攞返最新狀態先可以判斷解唔解鎖
    window.recheckEmailVerification = async function() {
      if (!window.currentUser || !auth.currentUser) return;
      try {
        const snap = await getDoc(doc(db, 'users', auth.currentUser.uid));
        if (snap.exists()) {
          window.currentUser = snap.data();
        }
        if (window.currentUser.emailVerified) {
          window.showToast(window.t('core.emailVerifiedWelcome', '電郵已驗證，歡迎使用 ConcenMate！'), '✅');
        } else {
          window.showToast(window.t('core.emailNotYetVerifiedCheckInbox', '尚未完成驗證，請檢查郵件並點擊當中的連結'), '📧');
        }
        window.updateUserAuthUI();
      } catch (e) {
        window.showToast(window.t('core.checkFailedTemplate', '檢查失敗：{error}').replace('{error}', window.friendlyErrorText(e)), '❌');
      }
    };

    // 「編輯個人資料」表格入面，聯絡電郵嗰行嘅「已驗證／未驗證」徽章、
    // 同「重新發送驗證電郵」掣，跟返 window.currentUser 現時嘅狀態嚟畫
    window.updateProfileEmailVerifyUI = function() {
      const emailInput = document.getElementById('prof-contact-email');
      const badge = document.getElementById('prof-email-verify-badge');
      const resendBtn = document.getElementById('resend-verify-email-btn');
      if (!emailInput || !badge || !resendBtn || !window.currentUser) return;

      emailInput.value = window.currentUser.contactEmail || '';

      if (!window.currentUser.contactEmail) {
        badge.innerText = '';
        badge.style.background = 'transparent';
        resendBtn.style.display = 'none';
      } else if (window.currentUser.emailVerified) {
        badge.innerText = window.t ? window.t('profile.emailVerifiedBadge', '已驗證') : '已驗證';
        badge.style.background = '#DFF3E3';
        badge.style.color = '#2A7A46';
        resendBtn.style.display = 'none';
      } else {
        badge.innerText = window.t ? window.t('profile.emailNotVerifiedBadge', '未驗證') : '未驗證';
        badge.style.background = '#FDECEA';
        badge.style.color = '#C0392B';
        resendBtn.style.display = 'inline-block';
      }
    };

    // ===================== 👤 個人資料頁 Tab 切換 =====================
    // 「編輯個人資料」入面分咗「個人資料」同「更改登入密碼」兩個 Tab，
    // 純粹前端切換顯示／隱藏，唔涉及任何資料存取。
    window.switchProfileSubtab = function(tab) {
      // v1.233.0：多了「通知」分頁（只在 App 內顯示）
      ['info', 'password', 'notify'].forEach((k) => {
        const panel = document.getElementById('profile-subtab-' + k);
        const btn = document.getElementById('profile-subtab-btn-' + k);
        const on = k === tab;
        if (panel) panel.style.display = on ? '' : 'none';
        if (btn) {
          btn.style.background = on ? 'var(--brand-100)' : 'transparent';
          btn.style.color = on ? 'var(--brand-800)' : '#999';
        }
      });
      if (tab === 'notify' && typeof window.renderPushSettings === 'function') window.renderPushSettings();
    };

    // ===================== 🔑 更改登入密碼 =====================
    // 「編輯個人資料」度嘅「更改密碼」表格：用戶要先打啱「目前密碼」
    // （reauthenticateWithCredential 重新驗證一次身份，Firebase Auth 對
    // 呢類敏感操作嘅安全要求），先至可以用 updatePassword 改做新密碼。
    // 呢個純粹係前端 Firebase Auth SDK 就做得到，唔使 Cloud Functions
    // （因為用戶本身就係登入緊嘅帳戶自己改自己嘅密碼）。
    // ⚠️ 帳號登入用嘅係合成 email（`{id}@concenmate.local`，見上面
    // registerWithFirebase 嘅註解），唔係用戶個「聯絡電郵」，reauthenticate
    // 要用返 window.currentUser.email（即係嗰個合成 authEmail）先啱。
    window.changeUserPassword = async function(e) {
      e.preventDefault();
      if (!window.currentUser || !auth.currentUser) {
        window.showToast(window.t('room.needLoginToInvite', '請先登入'), '⚠️');
        return;
      }

      const currentPwd = document.getElementById('chpwd-current').value;
      const newPwd = document.getElementById('chpwd-new').value;
      const confirmPwd = document.getElementById('chpwd-confirm').value;

      if (!currentPwd || !newPwd || !confirmPwd) {
        window.showToast(window.t('core.fillAllFields', '請填妥所有欄位'), '⚠️');
        return;
      }
      if (newPwd.length < 8) {
        window.showToast(window.t('core.changeNewPasswordMin6', '新密碼最少要 8 個字元'), '⚠️');
        return;
      }
      if (newPwd !== confirmPwd) {
        window.showToast(window.t('core.changePasswordMismatchRecheck', '兩次輸入的新密碼不一致，請重新檢查'), '⚠️');
        return;
      }
      if (newPwd === currentPwd) {
        window.showToast(window.t('core.newPasswordSameAsCurrent', '新密碼不可以與目前密碼相同'), '⚠️');
        return;
      }

      const btn = document.getElementById('change-password-submit-btn');
      if (btn) { btn.disabled = true; btn.innerText = window.t('common.changing', '更改中...'); }

      try {
        const credential = EmailAuthProvider.credential(window.currentUser.email, currentPwd);
        await cmWithMfa(() => reauthenticateWithCredential(auth.currentUser, credential));
        await updatePassword(auth.currentUser, newPwd);
        const form = document.getElementById('change-password-form');
        if (form) form.reset();
        window.showToast(window.t('core.changePasswordSuccess', '密碼已成功更改！下次登入請使用新密碼'), '✅');
      } catch (error) {
        if (error.code === 'auth/wrong-password' || error.code === 'auth/invalid-credential') {
          window.showToast(window.t('core.currentPasswordWrong', '目前密碼輸入錯誤，請再試一次'), '❌');
        } else if (error.code === 'auth/weak-password') {
          window.showToast(window.t('core.newPasswordTooWeak', '新密碼強度不足，請試下混合英文字母同數字'), '❌');
        } else if (error.code === 'auth/too-many-requests') {
          window.showToast(window.t('core.tooManyAttemptsRetryLater', '嘗試次數太多，請稍後再試'), '⚠️');
        } else {
          window.showToast(window.t('core.changePasswordFailedTemplate', '更改密碼失敗：{error}').replace('{error}', window.friendlyErrorText(error)), '❌');
        }
      } finally {
        if (btn) { btn.disabled = false; btn.innerText = window.t('profile.changePasswordBtn', '更改密碼'); }
      }
    };

    // v1.230.0：用戶自行刪除帳戶——先用密碼重新驗證，再由伺服器刪除全部個人資料
    window.deleteMyAccount = async function() {
      const pwdEl = document.getElementById('delete-account-password');
      const pwd = pwdEl ? pwdEl.value : '';
      if (!auth.currentUser || !window.currentUser) return;
      const viaGoogle = isGoogleAuthUser(auth.currentUser);
      if (!pwd && !viaGoogle) { window.showToast(window.t('profile.deleteNeedPassword', '請先輸入目前登入密碼'), '⚠️'); return; }
      if (!(await window.appConfirm(window.t('profile.deleteConfirm1', '確定永久刪除你的帳戶？所有資料將會刪除，不能復原。')))) return;
      const typed = await window.appPrompt(window.t('profile.deleteConfirm2', '請輸入你的帳號 ID 以確認刪除：'), '');
      if (typed == null) return;
      if (String(typed).trim().toLowerCase() !== String(window.currentUser.loginId || window.currentUser.username || '').toLowerCase()) {
        window.showToast(window.t('profile.deleteIdMismatch', '帳號 ID 不正確，已取消刪除'), '⚠️');
        return;
      }
      const btn = document.getElementById('delete-account-btn');
      if (btn) { btn.disabled = true; btn.innerText = window.t('profile.deleting', '正在刪除…'); }
      try {
        if (viaGoogle) {
          await cmWithMfa(() => reauthenticateWithPopup(auth.currentUser, new GoogleAuthProvider()));
        } else {
          const credential = EmailAuthProvider.credential(window.currentUser.email, pwd);
          await cmWithMfa(() => reauthenticateWithCredential(auth.currentUser, credential));
        }
        await auth.currentUser.getIdToken(true);
        await window.callCloudFunction('deleteMyAccount', { confirm: 'DELETE' });
        window.showToast(window.t('profile.deleted', '帳戶已刪除，多謝你使用 ConcenMate'), '✅');
        try { await signOut(auth); } catch (_) {}
        setTimeout(() => { window.location.hash = ''; window.location.reload(); }, 1500);
      } catch (error) {
        if (error.code === 'auth/wrong-password' || error.code === 'auth/invalid-credential') {
          window.showToast(window.t('core.currentPasswordWrong', '目前密碼輸入錯誤，請再試一次'), '❌');
        } else {
          window.showToast(window.friendlyErrorText ? window.friendlyErrorText(error) : (error.message || error), '❌');
        }
        if (btn) { btn.disabled = false; btn.innerText = window.t('profile.deleteBtn', '永久刪除我的帳戶'); }
      }
    };

    // 帳號 ID 登入制度：Firebase Auth 本身淨係支援電郵/密碼，冇「用戶名登入」
    // 呢種 provider，所以做法係：每個帳號 ID 背後仍然對應一個真正嘅 Firebase
    // Auth email——新帳號用合成嘅 `{id}@concenmate.local`（唔係真實可送達
    // 嘅電郵，純粹畀 Firebase Auth 內部識別用）；`usernames/{idLower}` 呢個
    // 頂層 collection 就做「ID → { uid, authEmail }」嘅對應表，登入嗰陣先
    // 查呢個表攞返 authEmail，先至真正用嚟 signInWithEmailAndPassword。
    // ===================== v1.236.0：Google 註冊／登入（網站） =====================
    function isGoogleAuthUser(u) {
      return !!(u && Array.isArray(u.providerData) && u.providerData.some(p => p && p.providerId === 'google.com'));
    }
    window.isGoogleAccount = function() { return isGoogleAuthUser(auth.currentUser); };
    // v1.251.1：fromRegister＝喺註冊視窗撳；如果呢個 Google 帳戶已註冊，會直接登入並提示
    window.signInWithGoogle = async function(fromRegister) {
      if (window.IS_NATIVE_APP) {
        window.showToast(window.t('auth.googleNotInApp', 'App 暫未支援 Google 登入，請使用帳號 ID 登入'), '');
        return;
      }
      try {
        const provider = new GoogleAuthProvider();
        provider.setCustomParameters({ prompt: 'select_account' });
        const cred = await cmWithMfa(() => signInWithPopup(auth, provider));
        window.closeModal('modal-login');
        // 已有帳戶資料：onAuthStateChanged 會照常登入；未有：會自動顯示「完成註冊」
        const snap = await getDoc(doc(db, 'users', cred.user.uid)).catch(() => null);
        if (snap && snap.exists()) {
          window.closeModal('modal-register');
          if (fromRegister === 'register') {
            window.showToast(window.t('auth.googleAlreadyRegistered', '此 Google 帳戶已經註冊，已為你直接登入'), '');
          } else {
            window.showToast(window.t('core.welcomeBack', '歡迎回來 ConcenMate！'), '');
          }
          if (typeof window.switchTab === 'function') window.switchTab('home');
        }
      } catch (error) {
        if (error && (error.code === 'auth/popup-closed-by-user' || error.code === 'auth/cancelled-popup-request')) return;
        if (error && error.code === 'auth/popup-blocked') {
          window.showToast(window.t('auth.googlePopupBlocked', '瀏覽器擋住了 Google 登入視窗，請容許彈出視窗後再試'), '⚠️');
          return;
        }
        window.showToast(window.t('auth.googleLoginFailedTemplate', 'Google 登入失敗：{error}').replace('{error}', window.friendlyErrorText ? window.friendlyErrorText(error) : (error.message || error)), '❌');
      }
    };
    // 顯示註冊表格的「Google 模式」：隱藏密碼及電郵欄（電郵用 Google 帳戶的）
    // v1.265.0：暱稱保留字（同 firestore.rules 的 usernameReserved() 一致）
    window.isReservedUsername = function(name) {
      return /(admin|concenmate|管理員|管理员|官方|客服|系統|系统)/i.test(String(name || '').replace(/\s/g, ''));
    };
    window.openGoogleCompleteRegistration = function(user) {
      const modal = document.getElementById('modal-register');
      if (!modal) return;
      window.__googleRegUser = { uid: user.uid, email: user.email || '', name: user.displayName || '' };
      modal.classList.add('cm-google-mode');
      ['reg-password', 'reg-password-confirm', 'reg-contact-email'].forEach(id => { const el = document.getElementById(id); if (el) el.required = false; });
      const em = document.getElementById('reg-contact-email'); if (em) em.value = user.email || '';
      // v1.236.1：唔再自動填 Google 真名做暱稱（暱稱公開顯示，保護學生私隱）
      const banner = document.getElementById('reg-google-banner');
      if (banner) {
        banner.style.display = 'block';
        banner.textContent = window.t('auth.googleCompleteBannerTemplate', '你正以 Google 帳戶（{email}）註冊。請填寫以下資料完成註冊；之後按「使用 Google 帳戶登入」即可登入。').replace('{email}', user.email || '');
      }
      window.closeModal('modal-login');
      window.openModal('modal-register');
    };
    function leaveGoogleMode() {
      const modal = document.getElementById('modal-register');
      if (modal) modal.classList.remove('cm-google-mode');
      ['reg-password', 'reg-password-confirm', 'reg-contact-email'].forEach(id => { const el = document.getElementById(id); if (el) el.required = true; });
      const banner = document.getElementById('reg-google-banner'); if (banner) banner.style.display = 'none';
      window.__googleRegUser = null;
      if (typeof window.regWizardReset === 'function') window.regWizardReset();
    }
    // 取消註冊：Google 模式下要一併登出（未完成註冊的 Google 登入不保留）
    window.cancelRegister = async function() {
      const wasGoogle = !!window.__googleRegUser;
      window.closeModal('modal-register');
      leaveGoogleMode();
      window.__regTutorMode = false;
      if (wasGoogle) { try { await signOut(auth); } catch (_) {} }
    };

    window.registerWithFirebase = async function(loginId, password, profileData) {
      const idLower = loginId.toLowerCase();

      let existing;
      try {
        existing = await getDoc(doc(db, 'usernames', idLower));
      } catch (e) {
        window.showToast(window.t('core.checkAccountIdFailed', '檢查帳號 ID 失敗，請檢查網絡連線後再試'), '❌');
        return;
      }
      if (existing.exists()) {
        window.showToast(window.t('core.accountIdTaken', '這個帳號 ID 已經有人使用，請更換一個'), '⚠️');
        return;
      }

      const googleUser = (window.__googleRegUser && auth.currentUser && auth.currentUser.uid === window.__googleRegUser.uid) ? auth.currentUser : null;
      const authEmail = googleUser ? (googleUser.email || '') : `${idLower}@concenmate.local`;
      let userCredential = null;
      if (!googleUser) {
        try {
          userCredential = await createUserWithEmailAndPassword(auth, authEmail, password);
        } catch (error) {
          window.showToast(window.t('core.registerFailedTemplate', "註冊失敗：{error}").replace('{error}', window.friendlyErrorText(error)), "❌");
          return;
        }
      }
      const uid = googleUser ? googleUser.uid : userCredential.user.uid;
      if (googleUser) profileData.contactEmail = googleUser.email || '';

      try {
        // Google 帳戶：對應表記錄 provider，用帳號 ID＋密碼登入時會提示改用 Google
        await setDoc(doc(db, 'usernames', idLower), googleUser ? { uid, provider: 'google', createdAt: Date.now() } : { uid, authEmail, createdAt: Date.now() });

        // ⚠️ 導師帳號（accountType === 'tutor'）喺呢一步都係先建立一個
        // 同學生帳號結構完全一樣嘅 users/{uid} 文件（school／grade 呢類
        // 學生專屬欄位留空就得，唔係硬性需要）——「導師」呢個身份本身
        // 唔係喺呢度賦予嘅，而係下面另外呼叫 applyTutorRole 建立一份
        // 待審批嘅 tutorApplications 文件，一定要管理員批准後
        // approveTutorApplication 先會將 role 改做 'tutor'（見
        // firestore.rules 同 functions/index.js）。呢個帳戶喺批核之前
        // 同一般學生帳戶冇分別，可以正常使用平台其他功能。
        const newProfile = {
          uid: uid,
          email: authEmail,
          loginId: loginId,
          contactEmail: profileData.contactEmail || '',
          // Google 帳戶的電郵已由 Google 驗證，毋須再寄驗證電郵（rules 會核對）
          emailVerified: !!googleUser,
          emailVerifyToken: null,
          username: profileData.username,
          school: profileData.school || '',
          // 「學校所在地區」——排行榜功能（分區溫習排行榜）用嚟將同學
          // 歸類落 18 區其中一區。呢個值嚟自註冊表格「先揀地區、再揀
          // 學校」個兩級選單嘅第一級（reg-school-district），就算揀咗
          // 「其他（自行輸入學校名稱）」，都一樣已經揀咗地區，所以呢度
          // 一定攞得到（導師帳號冇呢個欄位，留空就得）。
          district: profileData.district || '',
          grade: profileData.grade || '',
          favSubjects: profileData.favSubjects || '無',
          dislikeSubjects: profileData.dislikeSubjects || '無',
          // 出生年月（冇「日」）：純粹自我申報，唔即時用嚟限制任何功能，
          // 留為日後身份驗證／溫習室分流用途。isSecondaryStudent 同樣係
          // 自我申報，用戶剔咗都唔代表已經通過身份驗證。
          birthYear: profileData.birthYear || null,
          birthMonth: profileData.birthMonth || null,
          isSecondaryStudent: !!profileData.isSecondaryStudent,
          // accountType 喺呢度就已經寫死（唔使等下面嗰個 applyTutorRole
          // 呼叫完成先有），等揀咗「🎓 我是導師」嗰邊嘅用戶一註冊完成，
          // 側邊欄即刻就顯示導師殼＋審批中提示，唔使畀佢哋先見到一
          // 閃即逝嘅學生介面先至轉做導師介面。
          accountType: profileData.accountType === 'tutor' ? 'tutor' : 'student',
          hours: "0.0",
          points: 0,
          exp: 0,
          createdAt: new Date().toISOString(),
          // v1.249.0：註冊時是否同意接收補習資訊（記低同意時間作紀錄）
          tutorInfoOptIn: profileData.tutorInfoOptIn === true,
          tutorInfoOptInAt: Date.now(),
          // v1.251.0：揀咗中學生 → 要完成學校電郵驗證先可以使用（由伺服器驗證成功後清除）
          ...(profileData.signupSecondary ? { signupVerifyRequired: true } : {})
          // v1.239.0：學歷改為註冊後在「完成個人資料」填寫，屆時由伺服器記錄本學年已確認
        };

        await setDoc(doc(db, "users", uid), newProfile);
        window.currentUser = newProfile;
        // v1.251.0：中學生——即時把學歷設為中學生（伺服器再核對年齡），之後進入學校電郵驗證
        if (profileData.signupSecondary) {
          try {
            const r = await window.callCloudFunction('confirmEducation', { isSecondary: true });
            newProfile.isSecondaryStudent = true;
            if (r && r.educationConfirmedYear) newProfile.educationConfirmedYear = r.educationConfirmedYear;
          } catch (e) { console.error('註冊時設定中學生失敗（驗證頁會再試）:', e); }
        }

        // 寄驗證電郵係「錦上添花」，就算寄唔到（例如 EmailJS 未設定、
        // 用戶網絡有問題）都唔應該擋住成個註冊流程，所以特登唔用
        // await、亦都唔理佢嘅失敗
        if (newProfile.contactEmail && !googleUser) {
          window.sendVerificationEmail().then(() => { if (window.startEmailCodeResendCooldown) window.startEmailCodeResendCooldown(); }).catch(e => console.error('寄驗證電郵失敗:', e));
        }

        // 揀咗「🎓 我是導師」嗰邊嘅話，帳戶一建立好就即刻連同表格填低
        // 嘅資料一併送出導師申請（呼叫返同「我的帳戶」入面嗰個申請掣
        // 完全一樣嘅 applyTutorRole），唔使佢哋註冊完再走多一步。呢一步
        // 就算失敗（例如網絡問題）都唔應該累事個帳戶註冊唔到，所以
        // 用 try/catch 包住，失敗嘅話事後仲可以喺「我的帳戶」補交。
        let tutorApplySucceeded = null;
        if (profileData.accountType === 'tutor') {
          try {
            await window.callCloudFunction('applyTutorRole', {
              displayName: profileData.username,
              bio: profileData.tutorBio || '',
              subjectsIntended: profileData.tutorSubjects || [],
              contactInfo: profileData.contactEmail || '',
              gender: profileData.tutorGender || '',
              eduStatus: profileData.tutorEduStatus || '',
              school: profileData.tutorSchool || '',
              major: profileData.tutorMajor || '',
              instagram: profileData.tutorInstagram || '',
              districts: profileData.tutorDistricts || [],
              teachOnline: profileData.tutorTeachOnline === true,
            });
            tutorApplySucceeded = true;
          } catch (applyErr) {
            console.error('註冊時自動送出導師申請失敗：', applyErr);
            tutorApplySucceeded = false;
          }
        }

        window.closeModal('modal-register');
        if (googleUser) {
          // Google 帳戶完成註冊：重新載入一次，讓登入流程完整初始化（好友、通知、排行榜等）
          leaveGoogleMode();
          window.showToast(window.t('core.registerSuccessGoogleTemplate', '註冊成功！你的帳號 ID 是「{id}」，之後按「使用 Google 帳戶登入」即可登入').replace('{id}', loginId), '');
          setTimeout(() => window.location.reload(), 1500);
          return;
        }
        window.updateUserAuthUI();
        if (profileData.signupSecondary) {
          window.showToast(window.t('reg.secondaryNextToast', '帳戶已建立！最後一步：驗證學校電郵'), '');
          return;
        }
        if (profileData.accountType === 'tutor') {
          if (tutorApplySucceeded) {
            window.showToast(window.t('core.registerSuccessTutorAppliedTemplate', `註冊成功！您的帳號 ID 是「${loginId}」。導師身份申請已經一併送出，請等候管理員審批，審批結果會在「我的帳戶」顯示`).replace('{id}', loginId), "🎓");
          } else {
            window.showToast(window.t('core.registerSuccessTutorApplyFailedTemplate', `註冊成功！您的帳號 ID 是「${loginId}」。不過導師申請未能送出，請登入後在「我的帳戶」重新申請`).replace('{id}', loginId), "⚠️");
          }
        } else if (newProfile.contactEmail) {
          window.showToast(window.t('core.registerSuccessNeedVerifyCodeTemplate', `註冊成功！你的帳號 ID 是「${loginId}」，請記住以用作登入。最後一步：輸入寄到你電郵的 6 位數字驗證碼`).replace('{id}', loginId), "✨");
        } else {
          window.showToast(window.t('core.registerSuccessRememberIdTemplate', `註冊成功！你的帳號 ID 是「${loginId}」，記住他來登入`).replace('{id}', loginId), "✨");
        }
        window.switchTab('home');
      } catch (error) {
        // Firestore 寫入失敗（多數係撞正個 ID 岩岩俾人搶咗）：要清理返啱啱建立
        // 嗰個 Auth 帳號，否則會留低一個冇對應 Firestore 資料嘅「孤兒」帳號
        console.error('註冊寫入 Firestore 失敗，清理返啱啱建立的 Auth 帳號:', error);
        if (userCredential) { try { await deleteUser(userCredential.user); } catch (e2) { /* 清理失敗都唔緊要，唔好擋住原本嘅錯誤訊息 */ } }
        window.showToast(window.t('core.registerFailedIdTakenTemplate', "註冊失敗，帳號 ID 可能剛被使用，請換一個再試：{error}").replace('{error}', window.friendlyErrorText(error)), "❌");
      }
    };

    window.loginWithFirebase = async function(idOrEmail, password) {
      try {
        // 登入一律用帳號 ID，唔再支援直接打電郵登入
        if (idOrEmail.includes('@')) {
          window.showToast(window.t('core.useAccountIdNotEmail', '請使用「帳號 ID」登入，而非電郵地址'), '⚠️');
          return;
        }
        const idLower = idOrEmail.toLowerCase();
        const mapSnap = await getDoc(doc(db, 'usernames', idLower));
        if (mapSnap.exists() && mapSnap.data().provider === 'google') {
          window.showToast(window.t('auth.useGoogleForThisAccount', '這個帳戶使用 Google 註冊，請按「使用 Google 帳戶登入」'), '');
          return;
        }
        if (!mapSnap.exists()) {
          // v1.207.1：帳號 ID 唔存在同密碼錯用同一句提示，避免有人逐個 ID
          // 試，靠提示分辨邊個帳號存在（帳號探測）。
          window.showToast(window.t('core.loginFailedTemplate', '登入失敗：{error}').replace('{error}', window.friendlyErrorText({ code: 'auth/invalid-credential' })), '❌');
          return;
        }
        const authEmail = mapSnap.data().authEmail;

        const userCredential = await cmWithMfa(() => signInWithEmailAndPassword(auth, authEmail, password));
        const user = userCredential.user;

        const userDocRef = doc(db, "users", user.uid);
        const userDoc = await getDoc(userDocRef);
        if (userDoc.exists()) {
          window.currentUser = userDoc.data();
        } else {
          window.currentUser = {
            uid: user.uid,
            email: user.email,
            username: user.email.split('@')[0],
            school: '未設定',
            grade: '中六 (S6 DSE)',
            hours: '0.0'
          };
        }

        // 停權檢查：一定要喺呢度（撳「登入」嗰一刻）就即刻擋，唔可以淨係
        // 靠 onAuthStateChanged 嗰個監聽器事後先發現——如果淨係靠嗰邊，
        // 呢度會照樣即刻顯示咗登入成功嘅畫面同埋觸發埋 forceRefreshChatDock
        // 等操作，兩者夾埋一齊跑，好大機會撞到 onAuthStateChanged 嗰邊
        // 先一步 signOut() 咗，於是啲請求會因為認證突然被清走而報
        // 「Missing or insufficient permissions」，而唔係清清楚楚話畀
        // 用戶知「你已被停權」。
        if (window.currentUser && window.isSuspendedNow(window.currentUser)) {
          const suspendedUser = window.currentUser;
          window.currentUser = null;
          await signOut(auth);
          window.showToast(window.suspensionMessage(suspendedUser, window.t('core.accountSuspendedCannotLogin', '你的帳戶已被管理員停權，無法登入，如有疑問請聯絡管理員')), '🚫');
          return;
        }

        window.closeModal('modal-login');
        window.updateUserAuthUI();
        window.showToast(window.t('core.welcomeBack', "歡迎回來 ConcenMate！"), "👋");
        window.switchTab('home');
      } catch (error) {
        window.showToast(window.t('core.loginFailedTemplate', "登入失敗：{error}").replace('{error}', window.friendlyErrorText(error)), "❌");
      }
    };

    window.logoutWithFirebase = async function() {
      // v1.233.0：登出前取消此裝置的推送通知登記（要趁仍然登入）
      try { if (window.cmPush) await window.cmPush.onLogout(); } catch (_) {}
      await signOut(auth);
      window.currentUser = null;
      window.updateUserAuthUI();
      window.showToast(window.t('core.logoutSuccess', "已成功登出。"), "🚪");
      // 登出之後要停止好友相關嘅即時監聽，唔係已經冇權限讀但仍然掛住個 listener
      if (typeof window.stopFriendListeners === 'function') window.stopFriendListeners();
      if (typeof window.stopRoomInvitesListener === 'function') window.stopRoomInvitesListener();
      if (typeof window.stopBuddyWallListeners === 'function') window.stopBuddyWallListeners();
    };

    // ===================== 導師「想教的科目」勾選式選擇器 =====================
    // 原本呢個位係一個「用逗號分隔」嘅純文字輸入格，容易打錯字或者格式
    // 唔一致（例如有人打「數學」有人打「Math」），同「管理教材」分頁
    // 新增科目嗰陣用嘅固定 HKDSE 科目清單唔統一。而家改用同一份清單
    // （window.TUTOR_DSE_SUBJECTS，由 tutor-panel.js 定義並掛喺 window
    // 度，注意呢個檔案本身喺 tutor-panel.js 之前載入，但呢個函數要用戶
    // 撳咗「我是導師」或者開咗「申請成為導師」視窗先會被叫，到嗰時全部
    // <script> 都已經載入完，唔會撞到 TUTOR_DSE_SUBJECTS 未定義嘅問題）
    // 畫成可以剔選多科嘅 chip，同埋保留一個文字輸入畀清單以外嘅科目。
    // 用返個原本嘅 hidden input 做「真正嘅欄位」，將剔選結果用頓號合埋
    // 一齊寫入去，咁樣 handleRegisterSubmit()／submitTutorApplication()
    // 嗰套「讀 .value 再用逗號分割」嘅邏輯完全唔使改。
    window.renderTutorSubjectChipPicker = function(pickerId, hiddenInputId) {
      const picker = document.getElementById(pickerId);
      const hiddenInput = document.getElementById(hiddenInputId);
      if (!picker || !hiddenInput || !window.TUTOR_DSE_SUBJECTS) return;

      const selected = new Set((hiddenInput.value || '').split(/[,，、]/).map((s) => s.trim()).filter(Boolean));
      const fixedSubjects = window.TUTOR_DSE_SUBJECTS.filter((s) => s !== '其他（自行輸入）');
      const escAttr = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

      function sync() {
        hiddenInput.value = Array.from(selected).join('、');
      }

      function render() {
        const chipsHtml = fixedSubjects.map((s) => {
          const active = selected.has(s);
          return `<button type="button" class="tag" data-subject="${escAttr(s)}"
            style="cursor:pointer; border:1px solid ${active ? 'var(--brand-500)' : '#ddd'};
            background:${active ? 'var(--brand-500)' : '#F5F7F8'}; color:${active ? '#fff' : '#555'};
            border-radius:99px; padding:4px 10px; font-size:13px; margin:0 6px 6px 0;">${active ? '✓ ' : ''}${window.escapeHtml(window.translateSubjectName ? window.translateSubjectName(s) : s)}</button>`;
        }).join('');
        const customSelected = Array.from(selected).filter((s) => !fixedSubjects.includes(s));
        const customChipsHtml = customSelected.map((s) => `
          <button type="button" class="tag" data-custom-subject="${escAttr(s)}"
            style="cursor:pointer; border:1px solid var(--brand-500); background:var(--brand-500);
            color:#fff; border-radius:99px; padding:4px 10px; font-size:13px; margin:0 6px 6px 0;">✓ ${window.escapeHtml(s)} ✕</button>
        `).join('');
        picker.innerHTML = `
          <div style="display:flex; flex-wrap:wrap;">${chipsHtml}${customChipsHtml}</div>
          <input type="text" id="${pickerId}-custom" class="input-field" placeholder="${window.t('subject.customPlaceholderAdd', '其他科目（自行輸入，按 Enter 新增）')}" style="width:100%; margin-top:4px;">
        `;
        picker.querySelectorAll('button[data-subject]').forEach((btn) => {
          btn.onclick = () => {
            const subj = btn.getAttribute('data-subject');
            if (selected.has(subj)) selected.delete(subj); else selected.add(subj);
            sync();
            render();
          };
        });
        picker.querySelectorAll('button[data-custom-subject]').forEach((btn) => {
          btn.onclick = () => {
            selected.delete(btn.getAttribute('data-custom-subject'));
            sync();
            render();
          };
        });
        const customInput = document.getElementById(`${pickerId}-custom`);
        if (customInput) {
          customInput.onkeydown = (e) => {
            if (e.key !== 'Enter') return;
            e.preventDefault();
            const v = customInput.value.trim();
            if (v) { selected.add(v); sync(); render(); }
          };
        }
      }

      render();
      sync();
    };

    // ===================== 學生「喜愛學科」／「討厭學科」勾選式選擇器（最多揀 4 科） =====================
    // 同上面導師嗰個 renderTutorSubjectChipPicker() 用同一套 UI 風格、
    // 亦都借用返同一份 window.TUTOR_DSE_SUBJECTS 固定科目清單（喺
    // tutor-panel.js 定義），令成個 app 入面「科目」呢個概念全部用同
    // 一份分類，方便日後按學生「喜愛學科」推送對應導師嘅廣告。同導師
    // 嗰個唔同嘅係呢度多咗一個上限（預設 4 科），揀夠上限之後其餘
    // 未揀嘅 chip 會變成灰色唔畀再撳，敇止學生亂咁揀晒成個清單，令
    // 「喜愛學科」呢個資料失去篩選意義。呢個函數本身淨係「畀一個
    // hidden input 用剔選 chip 揀最多 N 科」，冚唔到「喜愛」定「討厭」
    // 呢啲語意，所以「討厭學科」欄位都直接借用返呢個函數（唔使另外
    // 寫多次一模一樣嘅邏輯），淨係傳唔同嘅 pickerId／hiddenInputId。
    // v1.253.1：導師「就讀／畢業院校」下拉選單（最後一項「其他」→ 自行輸入）
    window.populateTutorSchoolSelect = function() {
      const sel = document.getElementById('reg-tutor-school-select');
      if (!sel || sel.options.length > 1) return;
      (window.HK_TERTIARY_INSTITUTIONS_COMMON || []).forEach(name => {
        const o = document.createElement('option'); o.value = name; o.textContent = name; sel.appendChild(o);
      });
      const other = document.createElement('option');
      other.value = '__other'; other.textContent = window.t('reg.tutorSchoolOther', '其他（自行輸入）');
      sel.appendChild(other);
    };
    window.onTutorSchoolSelectChange = function() {
      const sel = document.getElementById('reg-tutor-school-select');
      const input = document.getElementById('reg-tutor-school');
      if (!sel || !input) return;
      const isOther = sel.value === '__other';
      input.style.display = isOther ? '' : 'none';
      input.value = isOther ? '' : sel.value;
      if (isOther) input.focus();
    };

    // v1.253.0：任教區域多選（十八區，按港島／九龍／新界分組）
    window.renderRegDistrictPicker = function(pickerId, hiddenInputId) {
      const picker = document.getElementById(pickerId);
      const hiddenInput = document.getElementById(hiddenInputId);
      if (!picker || !hiddenInput || !window.HK_DISTRICT_REGION_GROUPS) return;
      const selected = new Set((hiddenInput.value || '').split('、').map(s => s.trim()).filter(Boolean));
      const tr = (d) => window.translateDistrictName ? window.translateDistrictName(d) : d;
      function render() {
        picker.innerHTML = window.HK_DISTRICT_REGION_GROUPS.map(g => `
          <div style="font-size:12px; color:#6B7894; margin:4px 0 2px;">${window.escapeHtml(tr(g.region))}</div>
          <div style="display:flex; flex-wrap:wrap;">${g.districts.map(d => {
            const on = selected.has(d);
            return `<button type="button" class="tag" data-district="${window.escapeHtml(d)}" style="cursor:pointer; border:1px solid ${on ? 'var(--brand-500)' : '#ddd'}; background:${on ? 'var(--brand-500)' : '#F5F7F8'}; color:${on ? '#fff' : '#555'}; border-radius:99px; padding:4px 10px; font-size:13px; margin:0 6px 6px 0;">${on ? '✓ ' : ''}${window.escapeHtml(tr(d))}</button>`;
          }).join('')}</div>`).join('');
        picker.querySelectorAll('button[data-district]').forEach(btn => {
          btn.onclick = () => {
            const d = btn.getAttribute('data-district');
            if (selected.has(d)) selected.delete(d); else selected.add(d);
            hiddenInput.value = Array.from(selected).join('、');
            render();
          };
        });
      }
      render();
    };

    window.renderStudentFavSubjectChipPicker = function(pickerId, hiddenInputId, maxSelect) {
      const picker = document.getElementById(pickerId);
      const hiddenInput = document.getElementById(hiddenInputId);
      const max = maxSelect || 4;
      if (!picker || !hiddenInput || !window.TUTOR_DSE_SUBJECTS) return;

      const selected = new Set((hiddenInput.value || '').split(/[,，、]/).map((s) => s.trim()).filter(Boolean));
      const fixedSubjects = window.TUTOR_DSE_SUBJECTS.filter((s) => s !== '其他（自行輸入）');
      const escAttr = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

      function sync() {
        hiddenInput.value = Array.from(selected).join('、');
      }

      function render() {
        const atMax = selected.size >= max;
        const chipsHtml = fixedSubjects.map((s) => {
          const active = selected.has(s);
          const disabled = atMax && !active;
          return `<button type="button" class="tag" data-subject="${escAttr(s)}" ${disabled ? 'disabled' : ''}
            style="cursor:${disabled ? 'not-allowed' : 'pointer'}; border:1px solid ${active ? 'var(--brand-500)' : '#ddd'};
            background:${active ? 'var(--brand-500)' : (disabled ? '#eee' : '#F5F7F8')}; color:${active ? '#fff' : (disabled ? '#bbb' : '#555')};
            border-radius:99px; padding:4px 10px; font-size:13px; margin:0 6px 6px 0;">${active ? '✓ ' : ''}${window.escapeHtml(window.translateSubjectName ? window.translateSubjectName(s) : s)}</button>`;
        }).join('');
        const customSelected = Array.from(selected).filter((s) => !fixedSubjects.includes(s));
        const customChipsHtml = customSelected.map((s) => `
          <button type="button" class="tag" data-custom-subject="${escAttr(s)}"
            style="cursor:pointer; border:1px solid var(--brand-500); background:var(--brand-500);
            color:#fff; border-radius:99px; padding:4px 10px; font-size:13px; margin:0 6px 6px 0;">✓ ${window.escapeHtml(s)} ✕</button>
        `).join('');
        picker.innerHTML = `
          <div style="display:flex; flex-wrap:wrap;">${chipsHtml}${customChipsHtml}</div>
          <input type="text" id="${pickerId}-custom" class="input-field" placeholder="${atMax ? window.t('subject.maxReachedPlaceholderTemplate', `最多可揀 ${max} 科`).replace('{max}', max) : window.t('subject.customPlaceholderAdd', '其他科目（自行輸入，按 Enter 新增）')}" style="width:100%; margin-top:4px;" ${atMax ? 'disabled' : ''}>
          <p style="font-size:12px; color:#999; margin-top:4px;">${window.t('subject.selectedCountTemplate', `已選 ${selected.size} / ${max} 科`).replace('{n}', selected.size).replace('{max}', max)}</p>
        `;
        picker.querySelectorAll('button[data-subject]').forEach((btn) => {
          btn.onclick = () => {
            const subj = btn.getAttribute('data-subject');
            if (selected.has(subj)) {
              selected.delete(subj);
            } else {
              if (selected.size >= max) {
                window.showToast && window.showToast(window.t('subject.maxFavToastTemplate', `最多只可以揀 ${max} 個喜愛學科`).replace('{max}', max), '⚠️');
                return;
              }
              selected.add(subj);
            }
            sync();
            render();
          };
        });
        picker.querySelectorAll('button[data-custom-subject]').forEach((btn) => {
          btn.onclick = () => {
            selected.delete(btn.getAttribute('data-custom-subject'));
            sync();
            render();
          };
        });
        const customInput = document.getElementById(`${pickerId}-custom`);
        if (customInput) {
          customInput.onkeydown = (e) => {
            if (e.key !== 'Enter') return;
            e.preventDefault();
            const v = customInput.value.trim();
            if (!v) return;
            if (selected.size >= max) {
              window.showToast && window.showToast(window.t('subject.maxFavToastTemplate', `最多只可以揀 ${max} 個喜愛學科`).replace('{max}', max), '⚠️');
              return;
            }
            selected.add(v);
            sync();
            render();
          };
        }
      }

      render();
      sync();
    };

    // ===================== 單選科目剔選器（一次淨係揀到一科） =====================
    // 同上面兩個剔選器（「想教的科目」／「喜愛／討厭學科」）用返同一
    // 套 UI 風格、同一份 window.TUTOR_DSE_SUBJECTS 清單，但呢度淨係
    // 畀揀一科——撳另一個 chip 就自動取消之前揀開嗰個，唔使加減／
    // 上限咁複雜嘅邏輯。用喺「疑難解答區」嘅「發起提問」，一條問題
    // 淨係屬於一科，多選冇意思。
    window.renderSingleSubjectChipPicker = function(pickerId, hiddenInputId) {
      const picker = document.getElementById(pickerId);
      const hiddenInput = document.getElementById(hiddenInputId);
      if (!picker || !hiddenInput || !window.TUTOR_DSE_SUBJECTS) return;

      let selected = (hiddenInput.value || '').trim();
      const fixedSubjects = window.TUTOR_DSE_SUBJECTS.filter((s) => s !== '其他（自行輸入）');
      const escAttr = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

      function sync() {
        hiddenInput.value = selected;
      }

      function render() {
        const chipsHtml = fixedSubjects.map((s) => {
          const active = selected === s;
          return `<button type="button" class="tag" data-subject="${escAttr(s)}"
            style="cursor:pointer; border:1px solid ${active ? 'var(--brand-500)' : '#ddd'};
            background:${active ? 'var(--brand-500)' : '#F5F7F8'}; color:${active ? '#fff' : '#555'};
            border-radius:99px; padding:4px 10px; font-size:13px; margin:0 6px 6px 0;">${active ? '✓ ' : ''}${window.escapeHtml(window.translateSubjectName ? window.translateSubjectName(s) : s)}</button>`;
        }).join('');
        const isCustomSelected = selected && !fixedSubjects.includes(selected);
        const customChipHtml = isCustomSelected ? `
          <button type="button" class="tag" data-custom-subject="${escAttr(selected)}"
            style="cursor:pointer; border:1px solid var(--brand-500); background:var(--brand-500);
            color:#fff; border-radius:99px; padding:4px 10px; font-size:13px; margin:0 6px 6px 0;">✓ ${window.escapeHtml(selected)} ✕</button>
        ` : '';
        picker.innerHTML = `
          <div style="display:flex; flex-wrap:wrap;">${chipsHtml}${customChipHtml}</div>
          <input type="text" id="${pickerId}-custom" class="input-field" placeholder="${window.t('subject.customPlaceholderSelect', '其他科目（自行輸入，按 Enter 選定）')}" style="width:100%; margin-top:4px;">
        `;
        picker.querySelectorAll('button[data-subject]').forEach((btn) => {
          btn.onclick = () => {
            const subj = btn.getAttribute('data-subject');
            selected = (selected === subj) ? '' : subj; // 撳多次同一個 chip 可以取消揀選
            sync();
            render();
          };
        });
        picker.querySelectorAll('button[data-custom-subject]').forEach((btn) => {
          btn.onclick = () => {
            selected = '';
            sync();
            render();
          };
        });
        const customInput = document.getElementById(`${pickerId}-custom`);
        if (customInput) {
          customInput.onkeydown = (e) => {
            if (e.key !== 'Enter') return;
            e.preventDefault();
            const v = customInput.value.trim();
            if (v) { selected = v; sync(); render(); }
          };
        }
      }

      render();
      sync();
    };

    // ===================== 香港中學名單（按地區分組，註冊表格用） =====================
    // 資料來源：教育局（EDB）各區中學名單官方網頁（2026-09 整理），只
    // 包括官立／資助／直接資助計劃／英基學校協會／私立中學，唔包括
    // 小學、幼稚園同埋補習／教育中心。18 區分類跟返教育局／政府慣用
    // 嘅十八區劃分。呢份清單只供學生註冊嗰陣揀返自己間學校用，如果
    // 見到有學校執笠／改名／清單有錯漏，可以自行喺「其他」度輸入。
    window.HK_SECONDARY_SCHOOLS_BY_DISTRICT = {
      "中西區": ["英皇書院","樂善堂梁銶琚書院","高主教書院","聖嘉勒女書院","聖若瑟書院","聖類斯中學","聖士提反堂中學","聖士提反女子中學","英華女學校","聖保羅男女中學","聖保羅書院","Island School","德瑞國際學校","香島華德福學校"],
      "灣仔區": ["何東中學","皇仁書院","鄧肇堅維多利亞官立中學","佛教黃鳳翎中學","北角協同中學","香港鄧鏡波書院","瑪利曼中學","聖公會鄧肇堅中學","嘉諾撒聖方濟各書院","聖保祿中學","香港真光中學","東華三院李潤田紀念中學","香港華仁書院","孔聖堂禮仁書院","中華基督教會公理書院","聖保祿學校","香港道爾頓學校","Lycée Français International (French Intl Sch)","香港華德福教育基金會瑪利亞書院"],
      "東區": ["庇理羅士女子中學","金文泰中學","筲箕灣東官立中學","筲箕灣官立中學","嘉諾撒書院","明愛柴灣馬登基金中學","中華基督教會桂華山中學","張祝珊英文中學","張振興伉儷書院","中華傳道會劉永生中學","文理書院（香港）","炮台山循道衛理中學","福建中學（小西灣）","顯理中學","香港中國婦女會中學","伊斯蘭脫維善紀念中學","嶺南衡怡紀念中學","嶺南中學","閩僑中學","港島民生書院","寶血女子中學","慈幼英文學校","聖公會李福慶中學","聖貞德中學","聖馬可中學","衞理中學","漢華中學","蘇浙公學","培僑中學","中華基金中學","Carmel School","漢基國際學校","德思齊加拿大國際學校","培生學校","茵維特學校（香港）","Korean International School"],
      "南區": ["香港仔浸信會呂明才書院","香港仔工業學校","明愛莊月明中學","香港航海學校","香港真光書院","嘉諾撒培德書院","培英中學","嘉諾撒聖心書院","新會商會陳白沙紀念中學","聖公會呂明才中學","聖伯多祿中學","余振強紀念第二中學","港大同學會書院","聖士提反書院","South Island School","West Island School","香港加拿大國際學校","漢鼎書院","Hong Kong International School","蒙特梭利國際學校","新加坡國際學校","港灣學校","弘立書院","滬江維多利亞學校","香港威雅學校"],
      "油尖旺區": ["伊利沙伯中學","官立嘉道理爵士中學（西九龍）","中華基督教會銘基書院","基督教香港信義會信義中學","港九潮州公會中學","麗澤中學","世界龍岡學校劉皇發中學","循道中學","天主教新民書院","保良局莊啓程預科書院","聖芳濟書院","嘉諾撒聖瑪利書院","真光女書院","華仁書院（九龍）","拔萃女書院","香港管理專業協會李國寶中學","九龍三育中學","聖公會諸聖中學","遵理學校（旺角）","California School","倫敦卓越書院（尖沙咀）","香港力邁學校","香港華德福教育基金會瑪利亞書院","Stamford American Sch HK (West Kowloon)","華夏書院"],
      "深水埗區": ["九龍工業學校","佛教大雄中學","中華基督教會銘賢書院","長沙灣天主教英文中學","廠商會中學","路德會協同中學","香港四邑商工總會黃棣珊紀念中學","寶血會上智英文書院","瑪利諾神父教會學校","天主教南華中學","聖母玫瑰書院","保良局唐乃勤初中書院","聖公會聖馬利亞堂莫慶堯中學","德貞女子中學","德雅中學","東華三院張明添中學","中聖書院","地利亞修女紀念學校﹝百老匯﹞","地利亞修女紀念學校（吉利徑）","香島中學","聖瑪加利男女英文中小學","基督教崇真中學","惠僑英文中學","英華書院","滙基書院","宣道國際學校","協同國際學校","路德會呂祥光夜中學","保良局蔡繼有學校","聖道百卉書院","中黃書院"],
      "九龍城區": ["何文田官立中學","賽馬會官立中學","何明華會督銀禧中學","迦密中學","中華基督教會基道中學","陳瑞祺（喇沙）書院","文理書院（九龍）","旅港開平商會中學","嘉諾撒聖家書院","九龍塘學校（中學部）","九龍真光中學","喇沙書院","瑪利諾修院學校（中學部）","民生書院","新亞中學","獻主會聖母院書院","五旬節中學","香港培道中學","香港培正中學","禮賢會彭學高紀念中學","聖公會聖匠中學","聖公會聖三一堂中學","聖公會蔡功譜中學","德蘭中學","順德聯誼總會胡兆熾中學","鄧鏡波學校","東華三院黃笏南中學","華英中學","余振強紀念中學","基督教女青年會丘佐榮中學","拔萃男書院","協恩中學","香港兆基創意書院","保良局顏寶鈴書院","創知中學","King George V School","美國國際學校","泰來書院","香港澳洲國際學校","Nord Anglia International School, HK","劍津英國學校","香港華德福教育基金會瑪利亞書院","斯彼德書院","Stamford American School Hong Kong","耀中國際學校（中學）"],
      "黃大仙區": ["佛教孔仙洲紀念中學","中華基督教會協和書院","中華基督教會基協中學","中華基督教會扶輪中學","佛教志蓮中學","彩虹邨天主教英文中學","可立中學（嗇色園主辦）","潔心林炳炎中學","李求恩紀念中學","樂善堂王仲銘中學","樂善堂余近卿中學","天主教伍華中學","聖母書院","五旬節聖潔會永光書院","保良局何蔭棠中學","保良局第一張永慶中學","救世軍卜維廉中學","聖公會聖本德中學","聖文德書院","香港神託會培敦中學","德愛中學","德望學校","國際基督教優質音樂中學暨小學","香港威雅學校（九龍）"],
      "觀塘區": ["觀塘官立中學","觀塘功樂官立中學","佛教何南金中學","中華基督教會基智中學","中華基督教會蒙民偉書院","五邑司徒浩中學","香港聖公會何明華會督中學","香港道教聯合會青松中學","香港布廠商會朱石麟中學","高雷中學","觀塘瑪利諾書院","梁式芝書院","瑪利諾中學","基督教聖約教會堅樂中學","寧波公學","寧波第二中學","新生命教育協會呂郭碧鳳中學","天主教普照中學","順利天主教中學","聖言中學","聖公會基孝中學","聖公會梁季彜中學","聖安當女書院","聖傑靈女子中學","聖若瑟英文中學","藍田聖保祿中學","仁濟醫院羅陳楚思中學","地利亞修女紀念學校（協和二中）","地利亞修女紀念學校（協和）","基督教中國佈道會聖道迦南書院","福建中學","慕光英文書院","滙基書院（東九龍）","香港紫荊書院","Kellett School","Nord Anglia International School, HK","示昕學校"],
      "葵青區": ["佛教善德英文中學","佛教葉紀南紀念中學","明愛聖若瑟中學","迦密愛禮信中學","中華基督教會全完中學","中華基督教會燕京書院","中華傳道會安柱中學","中華傳道會李賢堯紀念中學","棉紡會中學","天主教母佑會蕭明中學","香港四邑商工總會陳南昌紀念中學","香港道教聯合會圓玄學院第一中學","裘錦秋中學（葵涌）","葵涌蘇浙公學","葵涌循道中學","荔景天主教中學","嶺南鍾榮光博士紀念中學","獅子會蔣翠琼中學","樂善堂顧超文中學","樂善堂梁植偉紀念中學","李惠利中學","保良局羅傑承（一九八三）中學","保祿六世書院","皇仁舊生會中學","天主教慈幼會伍少梅中學","石籬天主教中學","聖公會林護紀念中學","順德聯誼總會李兆基中學","東華三院陳兆民中學","東華三院伍若瑜夫人紀念中學","東華三院吳祥川紀念中學"],
      "荃灣區": ["荃灣官立中學","博愛醫院歷屆總理聯誼會梁省德中學","可風中學（嗇色園主辦）","廖寶珊紀念書院","路德會呂明才中學","保良局李城璧中學","保良局姚連生中學","寶安商會王少清中學","聖公會李炳中學","荃灣聖芳濟中學","紡織學會美國商會胡漢輝中學","荃灣公立何傳耀紀念中學","仁濟醫院林百欣中學","香港蔚來中學","弘爵國際學校"],
      "屯門區": ["南屯門官立中學","屯門官立中學","浸信會永隆中學","佛教沈香林紀念中學","明愛屯門馬登基金中學","迦密唐賓南紀念中學","中華基督教會何福堂書院","中華基督教會譚李麗芬紀念中學","青松侯寶垣中學","宣道中學","香港九龍塘基督教中華宣道會陳瑞芝紀念中學","廠商會蔡章閣中學","鐘聲慈善社胡陳金枝中學","香海正覺蓮社佛教梁植偉中學","嗇色園主辦可藝中學","裘錦秋中學﹝屯門﹞","路德會呂祥光中學","妙法寺劉金龍中學","新生命教育協會平安福音中學","加拿大神召會嘉智中學","保良局百周年李兆忠紀念中學","保良局董玉娣中學","新會商會中學","深培中學","聖公會聖西門呂明才中學","馬錦明慈善基金馬可賓紀念中學","順德聯誼總會梁銶琚中學","順德聯誼總會譚伯羽中學","崇真書院","屯門天主教中學","東華三院辛亥年總理中學","東華三院邱子田紀念中學","東華三院鄺錫坤伉儷中學","仁濟醫院第二中學","仁愛堂田家炳中學","仁愛堂陳黃淑芳紀念中學","恩平工商會李琳明中學","哈羅香港國際學校"],
      "元朗區": ["趙聿修紀念中學","新界鄉議局元朗區中學","天水圍官立中學","元朗公立中學","伯特利中學","佛教茂峰法師紀念中學","明愛元朗陳震夏中學","中華基督教會方潤華中學","中華基督教會基朗中學","中華基督教會基元中學","香港中文大學校友會聯會張煊昌中學","金巴崙長老會耀道中學","基督教香港信義會元朗信義中學","路德會西門英才中學","香港管理專業協會羅桂祥中學","可道中學（嗇色園主辦）","賽馬會萬鈞毅智書院","裘錦秋中學（元朗）","博愛醫院鄧佩瓊紀念中學","天主教培聖中學","伊利沙伯中學舊生會中學","伊利沙伯中學舊生會湯國華中學","天主教崇德英文書院","聖公會白約翰會督中學","十八鄉鄉事委員會公益社中學","順德聯誼總會翁祐中學","天水圍循道衞理中學","東華三院馬振玉紀念中學","東華三院郭一葦中學","東華三院盧幹庭紀念中學","圓玄學院妙法寺內明陳呂重德紀念中學","元朗公立中學校友會鄧兆棠中學","元朗天主教中學","元朗商會中學","中華基督教青年會中學","基督教香港信義會宏信書院","天水圍香島中學","香港青年協會李兆基書院","萬鈞伯裘書院","遵理學校","路德會西門英才夜校","香港華德福教育基金會瑪利亞書院"],
      "北區": ["粉嶺官立中學","上水官立中學","明愛粉嶺陳震夏中學","中華基督教會基新中學","宣道會陳朱素華紀念中學","新界喇沙中學","風采中學（教育評議會主辦）","粉嶺救恩書院","粉嶺禮賢會中學","鳳溪廖萬石堂中學","鳳溪第一中學","香海正覺蓮社佛教馬錦燦紀念英文中學","香港道教聯合會鄧顯紀念中學","保良局馬錦明中學","聖公會陳融中學","聖芳濟各書院","田家炳中學","東華三院甲寅年總理中學","東華三院李嘉誠中學","基督教香港信義會心誠中學","International College Hong Kong (NT)","香港華德福教育基金會瑪利亞書院"],
      "大埔區": ["新界鄉議局大埔區中學","神召會康樂中學","佛教大光慈航中學","迦密聖道中學","迦密柏雨中學","中華基督教會馮梁結紀念中學","中華聖潔會靈風中學","孔教學院大成何郭佩珍中學","港九街坊婦女會孫方中書院","香港教師會李興貴中學","香港紅卍字會大埔卍慈中學","香港道教聯合會圓玄學院第二中學","救恩書院","靈糧堂劉梅軒中學","南亞路德會沐恩中學","聖公會莫壽增會督中學","恩主教書院","王肇枝中學","羅定邦中學","大埔三育中學","American School Hong Kong","Japanese International School","香港墨爾文國際學校","香港西班牙學校","大光德萃書院"],
      "沙田區": ["梁文燕紀念中學（沙田）","沙田官立中學","浸信會呂明才中學","佛教覺光法師中學","佛教黃允畋中學","明愛馬鞍山中學","青年會書院","潮州會館中學","基督書院","香港九龍塘基督教中華宣道會鄭榮之中學","香港中文大學校友會聯會陳震夏中學","東莞工商總會劉百樂中學","香港中國婦女會馮堯敬紀念中學","聖母無玷聖心書院","賽馬會體藝中學","沙田蘇浙公學","天主教郭得勝中學","樂道中學","樂善堂楊葛小琳中學","馬鞍山聖若瑟中學","馬鞍山崇真中學","五育中學","五旬節林漢光中學","保良局朱敬文中學","保良局胡忠中學","博愛醫院陳楷紀念中學","沙田循道衞理中學","沙田培英中學","沙田崇真中學","聖公會林裘謀中學","聖公會曾肇添中學","聖羅撒書院","台山商會中學","曾璧山（崇蘭）中學","東華三院馮黃鳳亭中學","東華三院黃鳳翎中學","東華三院邱金元中學","仁濟醫院董之英紀念中學","香港浸會大學附屬學校王錦輝中小學","林大輝中學","李寶椿聯合世界書院","培僑書院","香港神託會培基書院","德信中學","Shatin College","基督教國際學校","啓新書院"],
      "西貢區": ["將軍澳官立中學","基督教宣道會宣基中學","迦密主恩中學","天主教鳴遠中學","新界西貢坑口區鄭植之中學","香海正覺蓮社佛教正覺中學","港澳信義會慕德中學","香港道教聯合會圓玄學院第三中學","景嶺書院","馬錦明慈善基金馬陳端喜紀念中學","保良局甲子何玉清中學","寶覺中學","博愛醫院八十週年鄧英喜中學","西貢崇真天主教學校（中學部）","順德聯誼總會鄭裕彤中學","東華三院呂潤財紀念中學","威靈頓教育機構張沛松紀念中學","仁濟醫院靚次伯紀念中學","仁濟醫院王華湘中學","啓思中學","播道書院","優才（楊殷有娣）書院","將軍澳香島中學","香港華人基督教聯會真道書院","萬鈞匯知中學","保良局羅氏基金中學","香港學堂國際學校","香港復臨學校","Lycée Français International (French Intl Sch)","香港華德福教育基金會瑪利亞書院","思貝禮國際學校"],
      "離島區": ["長洲官立中學","明愛陳震夏郊野學園","明愛胡振中書院","香港教育工作者聯會黃楚標中學","嗇色園主辦可譽中學暨可譽小學","靈糧堂怡文中學","保良局馬錦明夫人章馥仙中學","東涌天主教學校","佛教筏可紀念中學","港青基信書院","Discovery Bay International School","智新書院"],
    };

    // 十八區點樣歸類做「港島／九龍／新界」三大分區，淨係用嚟喺
    // <optgroup> 度分組顯示，方便學生揀嗰陣冇咁多區一次過睇晒。
    window.HK_DISTRICT_REGION_GROUPS = [
      { region: '香港島', districts: ['中西區', '灣仔區', '東區', '南區'] },
      { region: '九龍', districts: ['油尖旺區', '深水埗區', '九龍城區', '黃大仙區', '觀塘區'] },
      { region: '新界', districts: ['葵青區', '荃灣區', '屯門區', '元朗區', '北區', '大埔區', '沙田區', '西貢區', '離島區'] },
    ];

    // ===================== 香港大專／大學名單（按地區分組，註冊表格用） =====================
    // 資料來源：大學教育資助委員會（UGC）資助院校，加埋主要自資／
    // 私營專上院校嘅本部／主校區所在地（2026-09 整理），只供學生註冊
    // 嗰陣「現時年級」揀咗「大專/大學」之後，喺「院校名稱」揀返自己
    // 間院校用。院校如果有多個校園分佈唔同區，只歸類去主校區嗰一區。
    // 呢份清單唔可能涵蓋所有院校（例如部分細小自資院校、職業訓練局
    // 轄下個別分校），搵唔到都可以用「其他」自行輸入，唔會因為清單
    // 未夠齊全而卡住學生註冊唔到。
    window.HK_TERTIARY_INSTITUTIONS_BY_DISTRICT = {
      "中西區": ["香港大學"],
      "灣仔區": ["香港演藝學院"],
      "東區": ["香港樹仁大學"],
      "油尖旺區": ["香港理工大學", "東華學院"],
      "九龍城區": ["香港城市大學", "香港浸會大學", "香港都會大學"],
      "觀塘區": ["明愛專上學院"],
      "葵青區": ["香港高等教育科技學院（THEi）"],
      "荃灣區": ["香港能仁專上學院"],
      "屯門區": ["嶺南大學", "珠海學院"],
      "大埔區": ["香港教育大學"],
      "沙田區": ["香港中文大學", "香港恒生大學"],
      "西貢區": ["香港科技大學"],
    };

    // 揀「大專/大學」嗰陣未必記得自己間院校主校區喺邊區，所以呢份
    // 「常見院校」清單唔分地區，喺 updateRegSchoolOptions() 入面，無論
    // 揀咗邊個地區，都會加喺該地區專屬清單之後，等搵漏咗都容易搵到。
    window.HK_TERTIARY_INSTITUTIONS_COMMON = [
      "香港大學", "香港中文大學", "香港科技大學", "香港城市大學", "香港理工大學",
      "香港浸會大學", "嶺南大學", "香港教育大學", "香港都會大學", "香港樹仁大學",
      "香港恒生大學", "東華學院", "明愛專上學院", "珠海學院", "香港能仁專上學院",
      "香港高等教育科技學院（THEi）", "香港專業教育學院（IVE）", "香港演藝學院",
    ];

    // 根據學校名稱（精確比對）反查返佢屬於邊一區，畀「我的帳戶」改學校
    // 名稱嗰陣自動補返個 district 欄位用（「分區溫習排行榜」要靠呢個
    // 欄位分組）。註冊表格本身已經係「先揀地區、再揀學校」，唔使呢個
    // 反查；但「我的帳戶」入面個學校名稱一直都係自由輸入格，冇連住地
    // 區選單，所以淨係可以事後咁樣盡量幫手對返。清單入面搵唔到（自行
    // 輸入嘅學校名、清單有錯漏、或者打嘅字同清單唔完全一樣）就會攞
    // null，呢種情況會保留返用戶原本已經有嘅 district（唔會因為呢次對
    // 唔到就清走咗之前啱啱好對到嗰個）。
    window.lookupDistrictBySchoolName = function(schoolName) {
      const trimmed = (schoolName || '').trim();
      if (!trimmed || !window.HK_SECONDARY_SCHOOLS_BY_DISTRICT) return null;
      for (const district in window.HK_SECONDARY_SCHOOLS_BY_DISTRICT) {
        if (window.HK_SECONDARY_SCHOOLS_BY_DISTRICT[district].includes(trimmed)) return district;
      }
      return null;
    };

    // 註冊表格「學校名稱」欄位改為「先揀地區、再揀學校」兩級選單：
    // 揀咗地區先至畀揀學校（第二個 <select> 響第一次都會顯示提示字，
    // 唔會一開波就得個空嘅選單）。呢個函數負責填第一級（地區）嘅
    // <optgroup>，喺頁面載入／打開註冊視窗嗰陣叫一次就夠。
    window.populateRegSchoolDistrictOptions = function() {
      const districtSelect = document.getElementById('reg-school-district');
      if (!districtSelect || !window.HK_DISTRICT_REGION_GROUPS) return;
      if (districtSelect.dataset.populated === '1') return; // 淨係填一次，唔使重複填
      const escAttr = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
      const translateDist = window.translateDistrictName || ((n) => n);
      const groupsHtml = window.HK_DISTRICT_REGION_GROUPS.map((g) => {
        const optionsHtml = g.districts.map((d) => `<option value="${escAttr(d)}" data-district="${escAttr(d)}">${window.escapeHtml(translateDist(d))}</option>`).join('');
        return `<optgroup label="${window.escapeHtml(translateDist(g.region))}" data-district-label="${escAttr(g.region)}">${optionsHtml}</optgroup>`;
      }).join('');
      districtSelect.innerHTML = `<option value="" data-i18n="reg.chooseDistrictFirst">${window.t('reg.chooseDistrictFirst', '請先選擇地區')}</option>${groupsHtml}`;
      districtSelect.dataset.populated = '1';
    };

    // 「學校所在地區」／「學校名稱」呢兩個欄位，顯唔顯示、使唔使填、
    // 用邊份資料，全部跟返「現時年級」揀咗乜嘢嚟決定：
    //   - 中一至中六：兩個都顯示、都必填，「先揀地區、再揀學校」兩級
    //     選單（同以前一樣）。
    //   - 大專/大學：唔使揀地區（好多院校都唔止一個校園，分區意義唔
    //     大），淨係顯示一個「院校名稱」，內容係全港主要大專院校合埋
    //     一份清單（去重）畀你直接揀。
    //   - 其他/自修生：兩個都唔顯示、都唔使填——冇對應學校可揀。
    // 揀唔到嘅（清單唔齊全、自行輸入學校）可以揀「其他」跳出文字
    // 輸入格，唔會因為清單未夠齊全而卡住註冊唔到。
    window.updateRegSchoolOptions = function() {
      const gradeSelect = document.getElementById('reg-grade');
      const districtWrap = document.getElementById('reg-school-district-wrap');
      const schoolWrap = document.getElementById('reg-school-wrap');
      const districtSelect = document.getElementById('reg-school-district');
      const schoolSelect = document.getElementById('reg-school');
      const customWrap = document.getElementById('reg-school-custom-wrap');
      const customInput = document.getElementById('reg-school-custom');
      const schoolLabel = document.getElementById('reg-school-label');
      if (!districtSelect || !schoolSelect) return;

      const grade = gradeSelect ? gradeSelect.value : '';
      const gradeChosen = !!grade;
      const isTertiary = grade === '大專/大學';
      const isOtherSelfStudy = grade === '其他自修生';
      // 未揀「現時年級」之前，都未知係中學、大專定自修生，「學校所在
      // 地區」／「學校名稱」兩個欄位一律先 disable，等揀咗年級先至可
      // 以填，避免有人喺未揀年級嗰陣就亂咁揀個地區。
      const showDistrict = gradeChosen && !isTertiary && !isOtherSelfStudy; // 淨係中學先要揀地區
      const showSchool = gradeChosen && !isOtherSelfStudy; // 自修生完全冇對應學校要揀

      if (districtWrap) districtWrap.style.display = showDistrict ? 'block' : 'none';
      districtSelect.required = showDistrict;
      districtSelect.disabled = !showDistrict;
      if (!showDistrict) districtSelect.value = '';

      if (schoolWrap) schoolWrap.style.display = showSchool ? 'block' : 'none';
      schoolSelect.required = showSchool;
      if (schoolLabel) schoolLabel.innerText = isTertiary ? window.t('auth.institutionNameLabel', '院校名稱 *') : window.t('auth.schoolNameLabel', '學校名稱 *');

      // 「喜愛學科」／「討厭學科」跟中學課程科目設計，淨係揀咗中一至
      // 中六（showDistrict 已經等於「揀咗嘅係中學年級」）先會顯示；
      // 大專/大學／其他自修生／未揀年級就隱藏埋，並且清空之前揀低嘅
      // 選擇（連埋 chip picker 嘅內部揀選狀態一齊重畫過，避免個 picker
      // 記住咗舊選擇，之後暗中將佢寫返落 hidden input）。
      const favWrap = document.getElementById('reg-fav-wrap');
      const dislikeWrap = document.getElementById('reg-dislike-wrap');
      const favInput = document.getElementById('reg-fav');
      const dislikeInput = document.getElementById('reg-dislike');
      const isSecondaryGrade = showDistrict;
      if (favWrap) favWrap.style.display = isSecondaryGrade ? 'block' : 'none';
      if (dislikeWrap) dislikeWrap.style.display = isSecondaryGrade ? 'block' : 'none';
      if (!isSecondaryGrade) {
        if (favInput) favInput.value = '';
        if (dislikeInput) dislikeInput.value = '';
        if (typeof window.renderStudentFavSubjectChipPicker === 'function') {
          window.renderStudentFavSubjectChipPicker('reg-fav-picker', 'reg-fav', 4);
          window.renderStudentFavSubjectChipPicker('reg-dislike-picker', 'reg-dislike', 4);
        }
      }

      const escAttr = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

      if (!showSchool) {
        // 其他/自修生：學校選單清空兼 disable，唔會殘留返之前選咗嘅值。
        schoolSelect.innerHTML = `<option value="">-</option>`;
        schoolSelect.disabled = true;
        if (customWrap) customWrap.style.display = 'none';
        if (customInput) customInput.value = '';
        return;
      }

      if (isTertiary) {
        // 大專/大學：唔跟地區，將全部地區嘅院校加埋「常見院校」清單
        // 合埋一份（去重），畀你直接揀，唔使先揀地區。
        const seen = new Set();
        const combined = [];
        const byDistrict = window.HK_TERTIARY_INSTITUTIONS_BY_DISTRICT || {};
        Object.keys(byDistrict).forEach((d) => {
          (byDistrict[d] || []).forEach((name) => {
            if (!seen.has(name)) { seen.add(name); combined.push(name); }
          });
        });
        (window.HK_TERTIARY_INSTITUTIONS_COMMON || []).forEach((name) => {
          if (!seen.has(name)) { seen.add(name); combined.push(name); }
        });
        const optionsHtml = combined.map((s) => `<option value="${escAttr(s)}">${s}</option>`).join('');
        schoolSelect.innerHTML = `<option value="">${window.t('reg.chooseInstitution', '請選擇院校')}</option>${optionsHtml}<option value="__other__">${window.t('reg.otherInstitution', '其他（自行輸入院校名稱）')}</option>`;
        schoolSelect.disabled = false;
      } else {
        // 中學：維持「先揀地區、再揀學校」。
        const district = districtSelect.value;
        if (!district) {
          schoolSelect.innerHTML = `<option value="">${window.t('reg.chooseDistrictFirst', '請先選擇地區')}</option>`;
          schoolSelect.disabled = true;
        } else {
          const schools = (window.HK_SECONDARY_SCHOOLS_BY_DISTRICT && window.HK_SECONDARY_SCHOOLS_BY_DISTRICT[district]) || [];
          const optionsHtml = schools.map((s) => `<option value="${escAttr(s)}">${s}</option>`).join('');
          schoolSelect.innerHTML = `<option value="">${window.t('reg.chooseSchool', '請選擇學校')}</option>${optionsHtml}<option value="__other__">${window.t('reg.otherSchool', '其他（自行輸入學校名稱）')}</option>`;
          schoolSelect.disabled = false;
        }
      }
      if (customWrap) customWrap.style.display = 'none';
      if (customInput) {
        customInput.value = '';
        customInput.placeholder = isTertiary ? window.t('core.enterInstitutionName', '請輸入院校名稱') : window.t('auth.schoolNameCustomPlaceholder', '請輸入學校名稱');
      }
    };

    // 揀咗「其他（自行輸入學校名稱）」先顯示文字輸入格；一旦打字，
    // 就即刻將個 hidden input（其實就係 #reg-school 本身，因為佢已經
    // 變成一個 <select>）用返個自訂學校名稱覆蓋返，等 handleRegisterSubmit()
    // 讀 #reg-school 個 value 嗰陣唔使另外改邏輯。
    window.handleRegSchoolSelectChange = function() {
      const schoolSelect = document.getElementById('reg-school');
      const customWrap = document.getElementById('reg-school-custom-wrap');
      if (!schoolSelect || !customWrap) return;
      customWrap.style.display = (schoolSelect.value === '__other__') ? 'block' : 'none';
    };

    // 填註冊表格嘅「出生年月」兩級選單（年／月，冇「日」）。淨係填一次
    // 就夠，喺 app-features.js 嘅 openModal() 一打開「註冊」視窗就會叫。
    // 年份範圍由（今年 - 8）到（今年 - 90），即係大約涵蓋 8 歲到 90 歲，
    // 已經足夠寬鬆畀絕大部分會用呢個平台嘅人選擇（中學生、大專生、
    // 成年人），亦唔使因為範圍太窄而逼住有人揀唔到自己出生年份。
    window.populateRegBirthDateOptions = function() {
      const yearSelect = document.getElementById('reg-birth-year');
      const monthSelect = document.getElementById('reg-birth-month');
      if (!yearSelect || !monthSelect) return;
      if (yearSelect.dataset.populated === '1') return;
      const currentYear = new Date().getFullYear();
      let yearOptions = '<option value="">' + window.t('auth.yearOption', '年') + '</option>';
      for (let y = currentYear - 8; y >= currentYear - 90; y--) {
        yearOptions += `<option value="${y}">${y}</option>`;
      }
      yearSelect.innerHTML = yearOptions;
      let monthOptions = '<option value="">' + window.t('auth.monthOption', '月') + '</option>';
      for (let m = 1; m <= 12; m++) {
        monthOptions += `<option value="${m}">${window.t('reg.monthTemplate', '{m} 月').replace('{m}', m)}</option>`;
      }
      monthSelect.innerHTML = monthOptions;
      yearSelect.dataset.populated = '1';
    };

    // 揀完出生年／月之後，喺隔籬即時顯示返約數年齡（純粹畀學生自己
    // 核對填啱冇，呢個唔記錄「日」，所以年齡係約數），同埋順便根據呢個
    // 約數年齡，決定「本人確認現時為中學生」呢個剔選格可唔可以剔——
    // 約數年齡去到 20 歲或以上就自動 disable 並取消剔選（20 歲已經
    // 遠超中六 DSE 學生嘅一般年齡範圍，就算計埋留班／遲入學嘅情況都
    // 好少見），減少擺明係成年人嘅帳戶都剔到呢個選項嘅情況；用返「約
    // 數年齡」判斷已經足夠，唔使因為冇記錄「日」而糾結精確到日嘅年齡。
    const REG_SECONDARY_STUDENT_MAX_AGE = 19; // 約數年齡 19 或以下先可以剔選／揀中一至中六，20 歲或以上一律唔畀
    // 「現時年級」入面邊幾個 value 屬於中學年級，年齡去到 20 歲或以上
    // 就會將呢幾個 disable 埋（連埋上面「本人確認現時為中學生」嗰個
    // 剔選格），道理一樣：20 歲已經遠超中六 DSE 學生嘅一般年齡範圍。
    const REG_SECONDARY_GRADE_VALUES = ['中一 (S1)', '中二 (S2)', '中三 (S3)', '中四 (S4)', '中五 (S5)', '中六 (S6 DSE)'];

    // 「本人現時是否中學生？」由剔選格（容易漏剔，令真正中學生誤入
    // 「公開溫習室」池而唔係「中學溫習室」池，見 window.getViewerRoomPool()）
    // 改做強制揀「是」／「否」嘅按鈕對，用一個隱藏 input（#{prefix}-
    // is-secondary-student）存返 'yes'／'no'／''（未揀）呢個值，等提交
    // 表格嗰陣可以照 .value 讀，同時提交前可以檢查有冇漏揀。prefix 係
    // 'reg'（註冊表格）或者 'prof'（我的帳戶）。
    window.setSecondaryStudentToggle = function(prefix, value) {
      const hiddenInput = document.getElementById(prefix + '-is-secondary-student');
      const yesBtn = document.getElementById(prefix + '-is-secondary-student-yes-btn');
      const noBtn = document.getElementById(prefix + '-is-secondary-student-no-btn');
      if (yesBtn && yesBtn.disabled && value === 'yes') return; // 年齡已經唔畀揀「是」
      if (hiddenInput) hiddenInput.value = value;
      if (yesBtn) yesBtn.classList.toggle('btn-primary', value === 'yes');
      if (yesBtn) yesBtn.classList.toggle('btn-outline', value !== 'yes');
      if (noBtn) noBtn.classList.toggle('btn-primary', value === 'no');
      if (noBtn) noBtn.classList.toggle('btn-outline', value !== 'no');
    };

    window.updateRegBirthAgeDisplay = function() {
      const yearEl = document.getElementById('reg-birth-year');
      const monthEl = document.getElementById('reg-birth-month');
      const displayEl = document.getElementById('reg-birth-age-display');
      const secondaryYesBtn = document.getElementById('reg-is-secondary-student-yes-btn');
      const secondaryHidden = document.getElementById('reg-is-secondary-student');
      const ageHint = document.getElementById('reg-is-secondary-student-age-hint');
      const gradeSelect = document.getElementById('reg-grade');
      const gradeAgeHint = document.getElementById('reg-grade-age-hint');
      if (!yearEl || !monthEl || !displayEl) return;
      const year = parseInt(yearEl.value, 10);
      const month = parseInt(monthEl.value, 10);
      if (!year || !month) {
        displayEl.innerText = '';
        if (secondaryYesBtn) secondaryYesBtn.disabled = false;
        if (ageHint) ageHint.style.display = 'none';
        if (gradeSelect) {
          Array.from(gradeSelect.options).forEach((opt) => {
            if (REG_SECONDARY_GRADE_VALUES.includes(opt.value)) opt.disabled = false;
          });
        }
        if (gradeAgeHint) gradeAgeHint.style.display = 'none';
        return;
      }
      const now = new Date();
      let age = now.getFullYear() - year;
      if ((now.getMonth() + 1) < month) age -= 1;
      displayEl.innerText = (age >= 0 && age <= 120) ? window.t('reg.ageApproxTemplate', '（現年約 {age} 歲）').replace('{age}', age) : '';

      const tooOld = age > REG_SECONDARY_STUDENT_MAX_AGE;

      if (secondaryYesBtn) {
        secondaryYesBtn.disabled = tooOld;
        if (tooOld && secondaryHidden && secondaryHidden.value === 'yes') {
          window.setSecondaryStudentToggle('reg', 'no');
        }
        if (ageHint) ageHint.style.display = tooOld ? 'block' : 'none';
      }

      if (gradeSelect) {
        Array.from(gradeSelect.options).forEach((opt) => {
          if (REG_SECONDARY_GRADE_VALUES.includes(opt.value)) opt.disabled = tooOld;
        });
        // 如果之前已經揀咗中一至中六，而家先變成 20 歲或以上：清走返
        // 個已揀嘅中學年級，並且叫一次 updateRegSchoolOptions() 令下面
        // 「學校所在地區／學校名稱」跟住收返（未揀年級就唔會顯示）。
        if (tooOld && REG_SECONDARY_GRADE_VALUES.includes(gradeSelect.value)) {
          gradeSelect.value = '';
          if (typeof window.updateRegSchoolOptions === 'function') window.updateRegSchoolOptions();
        }
      }
      if (gradeAgeHint) gradeAgeHint.style.display = tooOld ? 'block' : 'none';
    };

    // 「我的帳戶」入面嘅「本人確認現時為中學生」剔選格，都要跟返註冊
    // 表格同一套「約數年齡 20 歲或以上就唔畀剔」邏輯（見上面
    // REG_SECONDARY_STUDENT_MAX_AGE）。呢度冇「出生年月」呢兩個選單
    // 好揀（呢個表格淨係顯示，唔畀改出生年月），直接讀
    // window.currentUser.birthYear／birthMonth 嚟計算——如果係呢個
    // 欄位推出之前註冊嘅好舊帳戶，連 birthYear 都冇填過，就冇年齡
    // 資料可以判斷，呢種情況唔會強行 disable（畀返用戶自己憑良心
    // 剔選，總好過完全冇辦法補回呢個聲明）。
    window.updateProfileSecondaryStudentAgeGate = function() {
      const yesBtn = document.getElementById('prof-is-secondary-student-yes-btn');
      const hiddenInput = document.getElementById('prof-is-secondary-student');
      const ageHint = document.getElementById('prof-is-secondary-student-age-hint');
      if (!yesBtn) return;
      const year = window.currentUser && parseInt(window.currentUser.birthYear, 10);
      const month = window.currentUser && parseInt(window.currentUser.birthMonth, 10);
      if (!year || !month) {
        yesBtn.disabled = false;
        if (ageHint) ageHint.style.display = 'none';
        return;
      }
      const now = new Date();
      let age = now.getFullYear() - year;
      if ((now.getMonth() + 1) < month) age -= 1;
      const tooOld = age > REG_SECONDARY_STUDENT_MAX_AGE;
      yesBtn.disabled = tooOld;
      if (tooOld && hiddenInput && hiddenInput.value === 'yes') {
        window.setSecondaryStudentToggle('prof', 'no');
      }
      if (ageHint) ageHint.style.display = tooOld ? 'block' : 'none';
    };

    // ===== v1.239.0：完成個人資料（註冊後補填，完成送 1 張免費扭蛋券） =====
    // 「完整」= 有年級，並按年級填好學校／地區（中學要地區及學校；大專只要院校；其他／自修生毋須）
    window.isProfileComplete = function(u) {
      if (!u) return true;
      if (u.accountType === 'tutor' || u.role === 'tutor') return true;
      const grade = u.grade || '';
      if (!grade) return false;
      if (grade === '其他自修生') return true;
      if (grade === '大專/大學') return !!u.school;
      return !!u.school && !!u.district;
    };
    window.updateCompleteProfileCard = function() {
      const card = document.getElementById('home-complete-profile-card');
      if (!card) return;
      const u = window.currentUser;
      card.style.display = (u && !window.isProfileComplete(u)) ? 'block' : 'none';
    };
    window.showSecondaryRoomHint = async function() {
      const msg = window.t('profileDone.secondaryHint', '你暫時未可以進入中學溫習室。請先到「學生身份驗證」完成以下步驟：表明你是中學生、以學校電郵（.edu.hk）驗證，以及確認本學年的學歷。要現在前往嗎？');
      const go = typeof window.appConfirm === 'function' ? await window.appConfirm(msg) : window.confirm(msg);
      if (go && typeof window.switchTab === 'function') window.switchTab('verification', document.getElementById('nav-btn-verification'));
    };
    window.openCompleteProfileModal = function() {
      const u = window.currentUser || {};
      // 按出生年月限制：滿 20 歲或以上不可選中學年級／「是中學生」（同註冊時的規則）
      let tooOld = false;
      if (u.birthYear && u.birthMonth) {
        const now = new Date();
        let age = now.getFullYear() - u.birthYear;
        if ((now.getMonth() + 1) < u.birthMonth) age -= 1;
        tooOld = age > REG_SECONDARY_STUDENT_MAX_AGE;
      }
      const gradeSelect = document.getElementById('reg-grade');
      if (gradeSelect) Array.from(gradeSelect.options).forEach((opt) => { if (REG_SECONDARY_GRADE_VALUES.includes(opt.value)) opt.disabled = tooOld; });
      const gradeAgeHint = document.getElementById('reg-grade-age-hint');
      if (gradeAgeHint) gradeAgeHint.style.display = tooOld ? 'block' : 'none';
      const yesBtn = document.getElementById('reg-is-secondary-student-yes-btn');
      if (yesBtn) yesBtn.disabled = tooOld;
      const ageHint = document.getElementById('reg-is-secondary-student-age-hint');
      if (ageHint) ageHint.style.display = tooOld ? 'block' : 'none';
      if (tooOld) window.setSecondaryStudentToggle('reg', 'no');
      else if (u.isSecondaryStudent === true) window.setSecondaryStudentToggle('reg', 'yes');
      // 已有年級（舊帳戶只欠學校）就預先揀好，伺服器亦不會改寫已有年級
      if (gradeSelect && u.grade) gradeSelect.value = u.grade;
      const fields = document.getElementById('register-student-fields');
      if (fields) fields.style.display = 'block';
      if (typeof window.populateRegSchoolDistrictOptions === 'function') window.populateRegSchoolDistrictOptions();
      if (typeof window.updateRegSchoolOptions === 'function') window.updateRegSchoolOptions();
      if (typeof window.renderStudentFavSubjectChipPicker === 'function') {
        window.renderStudentFavSubjectChipPicker('reg-fav-picker', 'reg-fav', 4);
        window.renderStudentFavSubjectChipPicker('reg-dislike-picker', 'reg-dislike', 4);
      }
      if (typeof window.fillRegAccountTable === 'function') window.fillRegAccountTable();
      window.openModal('modal-complete-profile');
    };
    window.submitCompleteProfile = async function() {
      const grade = document.getElementById('reg-grade').value;
      if (!grade) { window.showToast(window.t('core.selectCurrentGrade', '請選擇現時年級'), '⚠️'); return; }
      const answer = document.getElementById('reg-is-secondary-student').value;
      if (answer !== 'yes' && answer !== 'no') { window.showToast(window.t('core.selectIsSecondaryStudent', '請選擇你現時是否中學生'), '⚠️'); return; }
      const isTertiary = grade === '大專/大學';
      const isOtherSelfStudy = grade === '其他自修生';
      let school = '';
      let district = '';
      if (!isOtherSelfStudy) {
        const sel = document.getElementById('reg-school').value.trim();
        school = sel;
        if (sel === '__other__') {
          const customInput = document.getElementById('reg-school-custom');
          school = customInput ? customInput.value.trim() : '';
          if (!school) { window.showToast(isTertiary ? window.t('core.enterInstitutionName', '請輸入院校名稱') : window.t('core.enterSchoolNameReg', '請輸入學校名稱'), '⚠️'); return; }
        } else if (!sel) {
          window.showToast(isTertiary ? window.t('core.selectInstitutionName', '請選擇院校名稱') : window.t('core.selectDistrictAndSchool', '請選擇學校所在地區同學校名稱'), '⚠️');
          return;
        }
        if (!isTertiary) {
          district = document.getElementById('reg-school-district').value.trim();
          if (!district) { window.showToast(window.t('core.selectSchoolDistrict', '請選擇學校所在地區'), '⚠️'); return; }
        }
      }
      const favSubjects = document.getElementById('reg-fav').value.trim();
      const dislikeSubjects = document.getElementById('reg-dislike').value.trim();
      const btn = document.getElementById('complete-profile-submit-btn');
      const oldText = btn ? btn.innerText : '';
      if (btn) { btn.disabled = true; btn.innerText = window.t('common.processing', '處理中...'); }
      try {
        const r = await window.callCloudFunction('completeProfile', { grade, isSecondary: answer === 'yes', school, district, favSubjects, dislikeSubjects });
        Object.assign(window.currentUser, r.profile || {});
        window.closeModal('modal-complete-profile');
        window.showToast(r.rewarded ? window.t('profileDone.rewardToast', '已完成個人資料！送你 1 張免費扭蛋券，可到「時數扭蛋機」使用。') : window.t('profileDone.savedToast', '已儲存個人資料'), r.rewarded ? '🎁' : '✅');
        window.updateCompleteProfileCard();
        if (typeof listenToPublicRooms === 'function') { try { listenToPublicRooms(); } catch (e) {} }
      } catch (err) {
        window.showToast(window.t('profileDone.saveFailed', '儲存失敗：') + (err && err.message ? err.message : ''), '⚠️');
      } finally {
        if (btn) { btn.disabled = false; btn.innerText = oldText; }
      }
    };

    // 註冊表格嘅「🎒 我是學生」／「🎓 我是導師」切換：揀導師嗰邊會顯示
    // 導師申請專用欄位（自我介紹、想教嘅科目），同時隱藏埋學生專用嘅
    // 學校／年級／喜愛學科／討厭學科——並且將呢兩組欄位嘅 required
    // 屬性同步切換，否則揀咗導師之後，瀏覽器仍然會因為個隱藏咗嘅
    // 「學校名稱」欄位冇填而唔畀交表。
    window.setRegisterAccountType = function(type) {
      const typeInput = document.getElementById('reg-account-type');
      if (typeInput) typeInput.value = type;

      const studentBtn = document.getElementById('reg-type-student-btn');
      const tutorBtn = document.getElementById('reg-type-tutor-btn');
      const studentFields = document.getElementById('register-student-fields');
      const tutorFields = document.getElementById('register-tutor-fields');
      const tutorHint = document.getElementById('reg-type-tutor-hint');
      const isTutor = type === 'tutor';

      if (studentBtn) studentBtn.className = 'btn ' + (isTutor ? 'btn-outline' : 'btn-primary');
      if (tutorBtn) tutorBtn.className = 'btn ' + (isTutor ? 'btn-primary' : 'btn-outline');
      if (studentFields) studentFields.style.display = isTutor ? 'none' : 'block';
      if (tutorFields) tutorFields.style.display = isTutor ? 'block' : 'none';
      if (tutorHint) tutorHint.style.display = isTutor ? 'block' : 'none';
      const verifyNotice = document.getElementById('reg-student-verify-notice');
      if (verifyNotice) verifyNotice.style.display = isTutor ? 'none' : 'block';
      const optInWrap = document.getElementById('reg-tutor-info-optin-wrap');
      if (optInWrap) optInWrap.style.display = isTutor ? 'none' : 'flex';

      const schoolInput = document.getElementById('reg-school');
      const gradeInput = document.getElementById('reg-grade');
      const subjectsInput = document.getElementById('reg-tutor-subjects');
      if (schoolInput) schoolInput.required = !isTutor;
      if (gradeInput) gradeInput.required = !isTutor;
      if (subjectsInput) subjectsInput.required = isTutor;

      // 揀「我是導師」先畫個科目剔選器（唔喺頁面一載入就畫，慳返啲
      // 唔使嘅工夫；每次切返導師嗰邊都重畫一次，會保留返之前剔選開嘅
      // 內容，因為 renderTutorSubjectChipPicker() 係由 hidden input 而家
      // 嘅 value 讀返選咗乜嘢）
      // v1.253.0：註冊時任教學科最多 3 項，另加任教區域
      if (isTutor && typeof window.renderStudentFavSubjectChipPicker === 'function') {
        window.renderStudentFavSubjectChipPicker('reg-tutor-subjects-picker', 'reg-tutor-subjects', 3);
      }
      if (isTutor && typeof window.populateTutorSchoolSelect === 'function') {
        window.populateTutorSchoolSelect();
      }
      if (isTutor && typeof window.renderRegDistrictPicker === 'function') {
        window.renderRegDistrictPicker('reg-tutor-districts-picker', 'reg-tutor-districts');
      }

      // 揀「我是學生」就填好「地區／學校」兩級選單，同埋畫返「喜愛
      // 學科」／「討厭學科」嘅剔選器（各自最多 4 科）——道理同上面
      // 導師嗰段一樣，都係由對應嘅 hidden input／select 現有 value
      // 讀返之前揀開嘅嘢，唔會因為切換返學生／導師嚟嚟去去而清空咗
      // 之前填嘅資料。
      if (!isTutor) {
        if (typeof window.populateRegSchoolDistrictOptions === 'function') {
          window.populateRegSchoolDistrictOptions();
        }
        // 重新同步返「學校所在地區／學校名稱」嘅顯示同 disable 狀態，
        // 跟返現時「現時年級」揀咗乜嘢（例如由導師切返學生嗰陣，年級
        // 可能之前已經揀咗，唔應該仍然當做未揀年級噉樣 disable 晒）。
        if (typeof window.updateRegSchoolOptions === 'function') {
          window.updateRegSchoolOptions();
        }
        if (typeof window.renderStudentFavSubjectChipPicker === 'function') {
          window.renderStudentFavSubjectChipPicker('reg-fav-picker', 'reg-fav', 4);
          window.renderStudentFavSubjectChipPicker('reg-dislike-picker', 'reg-dislike', 4);
        }
      }
    };

    // ===================== v1.251.0：註冊分步驟 =====================
    // 1 註冊方式（Google／帳號 ID＋密碼）→ 2 身份（中學生／大學生或其他／導師）→ 3 基本資料
    // → 4 學校電郵驗證碼（只限中學生，帳戶建立後喺 #school-verify-screen 進行，必須完成）
    // v1.252.0：導師註冊完全獨立（首頁「導師註冊」按鈕）：1 註冊方式 → 2 基本資料 → 3 教學資料
    const regState = { step: 1, method: null, identity: null };
    function regIsTutor() { return window.__regTutorMode === true; }
    function regTotalSteps() { return (regIsTutor() || regState.identity === 'secondary') ? 4 : 3; }
    // 每一步對應邊個面板
    function regPanelFor(st) {
      if (regIsTutor()) return ({ 1: 'reg-step-1', 2: 'reg-step-3', 3: 'reg-step-tutor-edu', 4: 'reg-step-tutor' })[st];
      return 'reg-step-' + st;
    }
    window.openRegister = function(mode) {
      window.__regTutorMode = (mode === 'tutor');
      if (typeof window.openModal === 'function') window.openModal('modal-register');
    };
    function regRender() {
      const st = regState.step;
      const tutor = regIsTutor();
      const panel = regPanelFor(st);
      ['reg-step-1', 'reg-step-2', 'reg-step-3', 'reg-step-tutor-edu', 'reg-step-tutor'].forEach(id => { const el = document.getElementById(id); if (el) el.style.display = (id === panel) ? 'flex' : 'none'; });
      const title = document.getElementById('reg-title');
      if (title) title.textContent = tutor ? window.t('reg.tutorTitle', '導師註冊') : window.t('auth.registerTitle', '註冊 ConcenMate 會員');
      // v1.253.0：導師註冊——暱稱改為「導師稱呼」，並加性別
      const nameLabel = document.getElementById('reg-username-label');
      if (nameLabel) nameLabel.textContent = tutor ? window.t('reg.tutorNameLabel', '導師稱呼 *') : window.t('auth.nicknameLabel', '暱稱（顯示用）*');
      const nameInput = document.getElementById('reg-username');
      if (nameInput) nameInput.placeholder = tutor ? window.t('reg.tutorNamePlaceholder', '例如：陳老師') : window.t('profile.usernamePlaceholder', '例如：Alex Wong');
      const genderWrap = document.getElementById('reg-tutor-gender-wrap');
      if (genderWrap) genderWrap.style.display = tutor ? '' : 'none';
      // 同意條款：導師註冊放喺最後一步（教學資料），學生放喺基本資料
      const terms = document.getElementById('reg-terms-wrap');
      const tSlot = document.getElementById('reg-tutor-terms-slot');
      const s3 = document.getElementById('reg-step-3');
      if (terms && tSlot && s3) {
        if (tutor && terms.parentElement !== tSlot) tSlot.appendChild(terms);
        if (!tutor && terms.parentElement !== s3) s3.appendChild(terms);
      }
      const total = regTotalSteps();
      const pt = document.getElementById('reg-progress-text');
      if (pt) pt.textContent = window.t('reg.progress', '第 {n} 步，共 {total} 步').replace('{n}', st).replace('{total}', total);
      const pb = document.getElementById('reg-progress-bar');
      if (pb) pb.style.width = Math.round(st / total * 100) + '%';
      const google = regState.method === 'google';
      const back = document.getElementById('reg-back-btn');
      if (back) back.style.display = (st >= 3 || (st === 2 && !google)) ? '' : 'none';
      const next = document.getElementById('reg-next-btn');
      if (next) next.style.display = ((st === 1 && regState.method === 'id') || (tutor && (st === 2 || st === 3))) ? '' : 'none';
      const submit = document.getElementById('reg-submit-btn');
      if (submit) {
        submit.style.display = st === total ? '' : 'none';
        submit.textContent = tutor
          ? window.t('reg.tutorSubmit', '提交導師申請')
          : (regState.identity === 'secondary'
            ? window.t('reg.submitSecondary', '下一步：驗證學校電郵')
            : window.t('auth.registerSubmitBtn', '完成註冊'));
      }
      const loginLink = document.getElementById('reg-login-link');
      if (loginLink) loginLink.style.display = st === 1 ? '' : 'none';
      // 第 3 步欄位：Google 註冊時帳號 ID 移到第 3 步；中學生毋須填聯絡電郵（驗證後的學校電郵即作聯絡電郵）
      const idWrap = document.getElementById('reg-account-id-wrap');
      const slot = document.getElementById('reg-step3-id-slot');
      const idFields = document.getElementById('reg-id-fields');
      if (idWrap && slot && idFields) {
        if (google && idWrap.parentElement !== slot) slot.appendChild(idWrap);
        if (!google && idWrap.parentElement !== idFields) idFields.insertBefore(idWrap, idFields.firstChild);
      }
      const emailWrap = document.getElementById('reg-contact-email-wrap');
      if (emailWrap) emailWrap.style.display = (!google && regState.identity !== 'secondary') ? '' : 'none';
      document.querySelectorAll('.reg-identity-card').forEach(c => {
        const on = c.getAttribute('data-identity') === regState.identity;
        c.style.borderColor = on ? 'var(--brand-500)' : 'var(--brand-200)';
        c.style.background = on ? 'var(--brand-50, #F3F6FC)' : '#fff';
      });
    }
    window.regWizardReset = function() {
      regState.method = window.__googleRegUser ? 'google' : null;
      regState.step = window.__googleRegUser ? 2 : 1;
      regState.identity = regIsTutor() ? 'tutor' : null;
      if (typeof window.setRegisterAccountType === 'function') window.setRegisterAccountType(regIsTutor() ? 'tutor' : 'student');
      window.__regOptInNudged = false;
      const idFields = document.getElementById('reg-id-fields');
      if (idFields) idFields.style.display = 'none';
      const idBtn = document.getElementById('reg-method-id-btn');
      if (idBtn) idBtn.className = 'btn btn-outline';
      regRender();
    };
    window.regChooseIdMethod = function() {
      regState.method = 'id';
      const idFields = document.getElementById('reg-id-fields');
      if (idFields) idFields.style.display = 'flex';
      const idBtn = document.getElementById('reg-method-id-btn');
      if (idBtn) idBtn.className = 'btn btn-primary';
      regRender();
      const idInput = document.getElementById('reg-account-id');
      if (idInput) idInput.focus();
    };
    window.regGoNext = async function() {
      // 導師註冊第 2 步（基本資料）→ 第 3 步（教學資料）
      if (regIsTutor() && regState.step === 2) {
        const google = regState.method === 'google';
        if (google) {
          const gid = (document.getElementById('reg-account-id').value || '').trim();
          if (!/^[A-Za-z0-9_]{3,20}$/.test(gid)) { window.showToast(window.t('core.accountIdFormatInvalid', '帳號 ID 格式要是 3-20 個英文字母／數字／底線'), '⚠️'); return; }
        }
        if (!(document.getElementById('reg-username').value || '').trim()) { window.showToast(window.t('reg.needNickname', '請填寫暱稱'), '⚠️'); return; }
        if (window.isReservedUsername(document.getElementById('reg-username').value)) { window.showToast(window.t('reg.nicknameReserved', '暱稱不可以包含「管理員」、「官方」、「客服」、「系統」、「admin」或「ConcenMate」等字眼'), '⚠️'); return; }
        if (!document.getElementById('reg-birth-year').value || !document.getElementById('reg-birth-month').value) { window.showToast(window.t('core.selectBirthYearMonth', '請選擇出生年份及月份'), '⚠️'); return; }
        const em = (document.getElementById('reg-contact-email').value || '').trim();
        if (!google && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) { window.showToast(window.t('core.invalidEmailForVerify', '請輸入一個有效的電郵地址，用來做電郵驗證'), '⚠️'); return; }
        if (!document.getElementById('reg-tutor-gender').value) { window.showToast(window.t('reg.needGender', '請選擇性別'), '⚠️'); return; }
        regState.step = 3;
        regRender();
        return;
      }
      // 導師註冊第 3 步（學歷及身份）→ 第 4 步（教學資料）
      if (regIsTutor() && regState.step === 3) {
        if (!document.getElementById('reg-tutor-edu-status').value) { window.showToast(window.t('reg.needEduStatus', '請選擇現況（就讀中／已畢業）'), '⚠️'); return; }
        if (!(document.getElementById('reg-tutor-school').value || '').trim()) { window.showToast(window.t('reg.needTutorSchool', '請填寫就讀／畢業院校'), '⚠️'); return; }
        if (!(document.getElementById('reg-tutor-major').value || '').trim()) { window.showToast(window.t('reg.needTutorMajor', '請填寫主修學科'), '⚠️'); return; }
        const ig = (document.getElementById('reg-tutor-instagram').value || '').trim().replace(/^@/, '');
        if (!/^[A-Za-z0-9._]{3,30}$/.test(ig)) { window.showToast(window.t('reg.needTutorIg3', '請填寫正確的 Instagram ID（最少 3 個字元，只可包含英文字母、數字、句號及底線）'), '⚠️'); return; }
        regState.step = 4;
        regRender();
        return;
      }
      if (regState.step !== 1 || regState.method !== 'id') return;
      const loginId = (document.getElementById('reg-account-id').value || '').trim();
      const pw = document.getElementById('reg-password').value;
      const pw2 = document.getElementById('reg-password-confirm').value;
      if (!/^[A-Za-z0-9_]{3,20}$/.test(loginId)) { window.showToast(window.t('core.accountIdFormatInvalid', '帳號 ID 格式要是 3-20 個英文字母／數字／底線'), '⚠️'); return; }
      if (!pw || pw.length < 8) { window.showToast(window.t('reg.passwordTooShort', '密碼最少要有 8 位'), '⚠️'); return; }
      if (pw !== pw2) { window.checkRegisterPasswordMatch(); window.showToast(window.t('core.registerPasswordMismatch', '兩次輸入的密碼不一致，請重新確認'), '⚠️'); return; }
      const next = document.getElementById('reg-next-btn');
      if (next) next.disabled = true;
      try {
        const existing = await getDoc(doc(db, 'usernames', loginId.toLowerCase()));
        if (existing.exists()) { window.showToast(window.t('core.accountIdTaken', '這個帳號 ID 已經有人使用，請更換一個'), '⚠️'); return; }
      } catch (e) { /* 網絡問題：留待提交時再檢查 */ }
      finally { if (next) next.disabled = false; }
      regState.step = 2;  // 學生：身份；導師：基本資料
      regRender();
    };
    window.regChooseIdentity = function(identity) {
      regState.identity = identity;
      window.setRegisterAccountType(identity === 'tutor' ? 'tutor' : 'student');
      regState.step = 3;
      regRender();
    };
    window.regGoBack = function() {
      if (regState.step > 1) regState.step--;
      if (regState.step === 1 && regState.method === 'google') regState.step = 2;
      regRender();
    };
    window.getRegIdentity = function() { return regState.identity; };

    // 密碼／確認密碼即時對比：打緊字嗰陣就檢查，唔使等撳咗「註冊」
    // 先知道兩次密碼唔一致（見 index.html 個 oninput 掛勾）。確認密碼
    // 未打字之前唔顯示提示，避免一開始就嚇親用戶。
    window.checkRegisterPasswordMatch = function() {
      const password = document.getElementById('reg-password').value;
      const passwordConfirm = document.getElementById('reg-password-confirm').value;
      const mismatchHint = document.getElementById('reg-password-mismatch-hint');
      if (!mismatchHint) return;
      mismatchHint.style.display = (passwordConfirm.length > 0 && password !== passwordConfirm) ? 'block' : 'none';
    };

    window.handleRegisterSubmit = function(e) {
      e.preventDefault();
      const accountType = (document.getElementById('reg-account-type').value === 'tutor') ? 'tutor' : 'student';
      const loginId = document.getElementById('reg-account-id').value.trim();
      const password = document.getElementById('reg-password').value;
      const passwordConfirm = document.getElementById('reg-password-confirm').value;
      const username = document.getElementById('reg-username').value.trim();
      const contactEmail = document.getElementById('reg-contact-email').value.trim();
      if (window.isReservedUsername(username)) { window.showToast(window.t('reg.nicknameReserved', '暱稱不可以包含「管理員」、「官方」、「客服」、「系統」、「admin」或「ConcenMate」等字眼'), '⚠️'); return; }

      // 兩次密碼輸入要完全一致先俾提交，避免同學打錯字自己都唔知，
      // 之後登入嗰陣先發現「個密碼點打都錯」（其實係註冊嗰陣打錯咗）。
      const mismatchHint = document.getElementById('reg-password-mismatch-hint');
      const googleMode = !!window.__googleRegUser;
      if (!googleMode && password !== passwordConfirm) {
        if (mismatchHint) mismatchHint.style.display = 'block';
        window.showToast(window.t('core.registerPasswordMismatch', '兩次輸入的密碼不一致，請重新確認'), '⚠️');
        return;
      }
      if (mismatchHint) mismatchHint.style.display = 'none';

      if (!/^[A-Za-z0-9_]{3,20}$/.test(loginId)) {
        window.showToast(window.t('core.accountIdFormatInvalid', '帳號 ID 格式要是 3-20 個英文字母／數字／底線'), '⚠️');
        return;
      }
      // v1.251.0：分步驟註冊——手動檢查必填欄位（表格用 novalidate，避免瀏覽器停喺隱藏咗嘅步驟）
      const identity = window.getRegIdentity ? window.getRegIdentity() : null;
      if (!identity) { window.showToast(window.t('reg.chooseIdentity', '請先選擇你的身份'), '⚠️'); return; }
      if (!username) { window.showToast(window.t('reg.needNickname', '請填寫暱稱'), '⚠️'); return; }
      const agreeEl = document.getElementById('reg-agree-terms');
      if (agreeEl && !agreeEl.checked) { window.showToast(window.t('reg.needAgree', '請先閱讀並同意服務條款及私隱政策'), '⚠️'); return; }
      const needContactEmail = !googleMode && identity !== 'secondary';
      if (needContactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) {
        window.showToast(window.t('core.invalidEmailForVerify', '請輸入一個有效的電郵地址，用來做電郵驗證'), '⚠️');
        return;
      }

      // 出生年月：學生／導師帳號都要填（唔跟住下面嗰兩組會顯隱切換
      // 嘅欄位），純粹用嚟顯示約數年齡同留為日後身份驗證用途，唔即時
      // 影響任何功能。
      const birthYearRaw = document.getElementById('reg-birth-year').value;
      const birthMonthRaw = document.getElementById('reg-birth-month').value;
      if (!birthYearRaw || !birthMonthRaw) {
        window.showToast(window.t('core.selectBirthYearMonth', '請選擇出生年份及月份'), '⚠️');
        return;
      }
      const birthYear = parseInt(birthYearRaw, 10);
      const birthMonth = parseInt(birthMonthRaw, 10);
      // v1.239.0：年級、是否中學生、學校、喜愛／討厭學科已移到註冊後的「完成個人資料」
      // 視窗（openCompleteProfileModal），註冊時只填基本資料，減少新用戶要填的欄位。
      const isSecondaryStudent = false;
      // v1.251.0：揀「中學生」要未滿 20 歲
      const signupSecondary = identity === 'secondary';
      if (signupSecondary) {
        const now = new Date();
        let age = now.getFullYear() - birthYear;
        if (now.getMonth() + 1 < birthMonth) age--;
        if (age >= 20) { window.showToast(window.t('reg.secondaryTooOld', '根據出生年月，不可以選擇中學生，請返回上一步改選其他身份'), '⚠️'); return; }
      }

      if (accountType === 'student') {
        // v1.249.0：未剔「接收補習資訊」→ 溫和提示一次（兩個選擇都會繼續註冊，唔會擋住）
        const optInEl = document.getElementById('reg-tutor-info-optin');
        const doRegister = (optIn) => window.registerWithFirebase(loginId, password, {
          accountType, username, contactEmail: needContactEmail ? contactEmail : '', birthYear, birthMonth, isSecondaryStudent,
          tutorInfoOptIn: !!optIn, signupSecondary
        });
        if (optInEl && !optInEl.checked && !window.__regOptInNudged && typeof window.openModal === 'function' && document.getElementById('modal-reg-optin-nudge')) {
          window.__regOptInNudged = true;
          window.__regOptInContinue = doRegister;
          window.openModal('modal-reg-optin-nudge');
          return;
        }
        doRegister(optInEl && optInEl.checked);
      } else {
        // v1.253.0：導師註冊資料（學歷、Instagram、任教區域、網課）
        const tutorSubjectsRaw = document.getElementById('reg-tutor-subjects').value.trim();
        const tutorSubjects = tutorSubjectsRaw.split(/[,，、]/).map(s => s.trim()).filter(Boolean).slice(0, 3);
        if (tutorSubjects.length === 0) {
          window.showToast(window.t('core.selectAtLeastOneTeachSubject', '請至少填寫一個想教的科目'), '⚠️');
          return;
        }
        const teachOnlineVal = document.getElementById('reg-tutor-online').value;
        if (!teachOnlineVal) { window.showToast(window.t('reg.needTutorOnline', '請選擇會否教授網課'), '⚠️'); return; }
        const tutorDistricts = (document.getElementById('reg-tutor-districts').value || '').split('、').map(s => s.trim()).filter(Boolean);
        if (tutorDistricts.length === 0 && teachOnlineVal !== 'yes') { window.showToast(window.t('reg.needTutorDistrict', '請至少選擇一個任教區域'), '⚠️'); return; }
        window.registerWithFirebase(loginId, password, {
          accountType, username, contactEmail, tutorSubjects,
          birthYear, birthMonth, isSecondaryStudent,
          tutorGender: document.getElementById('reg-tutor-gender').value,
          tutorEduStatus: document.getElementById('reg-tutor-edu-status').value,
          tutorSchool: document.getElementById('reg-tutor-school').value.trim(),
          tutorMajor: document.getElementById('reg-tutor-major').value.trim(),
          tutorInstagram: document.getElementById('reg-tutor-instagram').value.trim().replace(/^@/, ''),
          tutorDistricts,
          tutorTeachOnline: teachOnlineVal === 'yes'
        });
      }
    };

    window.resolveRegOptInNudge = function(optIn) {
      if (typeof window.closeModal === 'function') window.closeModal('modal-reg-optin-nudge');
      const optInEl = document.getElementById('reg-tutor-info-optin');
      if (optInEl) optInEl.checked = !!optIn;
      const cont = window.__regOptInContinue;
      window.__regOptInContinue = null;
      if (typeof cont === 'function') cont(!!optIn);
    };

    window.handleLoginSubmit = async function(e) {
      e.preventDefault();
      const email = document.getElementById('login-account-id').value.trim();
      const password = document.getElementById('login-password').value;

      // 登入要行幾個必要嘅網絡步驟先得（查帳號 ID 對應嘅登入電郵 → 用
      // Firebase Auth 驗證密碼 → 攞返用戶資料兼檢查有冇被停權），呢幾步
      // 一環扣一環，每一步都要等上一步嘅結果先知道下一步查邊份文件，
      // 冇辦法夾埋一齊做，所以網絡差嗰陣始終要等一等——但唔應該畀人
      // 覺得個網站「死咗機」，所以撳落「登入」之後即刻將粒掣變成
      // loading 狀態，等用戶清楚知道緊「已經撳中,程式正在處理」，
      // 唔係凍結咗。
      const submitBtn = document.getElementById('login-submit-btn');
      const cancelBtn = document.getElementById('login-cancel-btn');
      const originalText = submitBtn ? submitBtn.innerText : '登入';
      if (submitBtn) { submitBtn.disabled = true; submitBtn.innerText = window.t('auth.loggingIn', '登入中...'); }
      if (cancelBtn) cancelBtn.disabled = true;
      try {
        await window.loginWithFirebase(email, password);
      } finally {
        if (submitBtn) { submitBtn.disabled = false; submitBtn.innerText = originalText; }
        if (cancelBtn) cancelBtn.disabled = false;
      }
    };

    window.saveUserProfile = async function(e) {
      e.preventDefault();
      if (!window.currentUser || !auth.currentUser) return;

      // 聯絡電郵／學校名稱／現時年級呢三個欄位已經喺畫面上改做唯讀
      // （disabled，唔可以由用戶自己修改，如需更改須電郵聯絡本公司），
      // 所以呢度一律強制沿用 window.currentUser 現存嘅值，完全唔理會
      // 表格入面嘅 DOM 值——就算有人用 devtools 手動撳走 disabled 屬性
      // 再打新值，呢度都會強制覆蓋返做原本嘅值，唔會寫得入去（同時
      // firestore.rules 嘅 selfUserUpdateOk() 亦都已經封鎖咗呢三個
      // 欄位，雙重把關）。
      const school = window.currentUser.school || '';
      const grade = window.currentUser.grade || '';
      const favSubjects = document.getElementById('prof-fav').value.trim();
      const dislikeSubjects = document.getElementById('prof-dislike').value.trim();
      const username = document.getElementById('prof-username').value.trim();
      // v1.265.0：暱稱不可以扮官方（管理員帳戶除外）
      if (username !== (window.currentUser.username || '') && window.isReservedUsername(username) &&
          !(typeof window.isCurrentUserAdmin === 'function' && window.isCurrentUserAdmin())) {
        window.showToast(window.t('reg.nicknameReserved', '暱稱不可以包含「管理員」、「官方」、「客服」、「系統」、「admin」或「ConcenMate」等字眼'), '⚠️');
        return;
      }
      const secondaryHiddenEl = document.getElementById('prof-is-secondary-student');
      const secondaryYesBtnEl = document.getElementById('prof-is-secondary-student-yes-btn');
      // 「是」個掣 disabled（年齡已達 20 歲或以上）嗰陣一律當 false，
      // 防止有人用 devtools 手動撳走 disabled 屬性再揀「是」嚟繞過呢
      // 重年齡限制——就算真係咁做，呢度都會強制覆蓋返做 false，唔會
      // 寫得入去。
      const isSecondaryStudent = !!(secondaryHiddenEl && secondaryYesBtnEl && !secondaryYesBtnEl.disabled && secondaryHiddenEl.value === 'yes');
      const contactEmail = window.currentUser.contactEmail || '';

      // 電郵、學校、年級三個欄位而家一律唯讀，理論上唔會改動，所以
      // emailChanged／schoolChanged 恆為 false；保留呢兩個變數同下面
      // 嘅邏輯分支，係為咗日後如果經管理後台或者客服流程重新開放編輯
      // 時，唔使再重新接返呢段驗證電郵／地區反查嘅邏輯。
      const emailChanged = contactEmail !== (window.currentUser.contactEmail || '');
      const schoolChanged = school !== (window.currentUser.school || '');
      let district = window.currentUser.district || '';
      if (schoolChanged) {
        const matched = window.lookupDistrictBySchoolName(school);
        if (matched) district = matched;
      }

      // 「是否中學生」呢個聲明改咗（例如舊帳戶而家先補剔），會直接影響
      // 「公開溫習大廳」睇到邊一個池嘅房（見 window.getViewerRoomPool()），
      // 所以要記低改咗未，等下面儲存成功之後可以即時重新訂閱返啱嘅池。
      const secondaryStudentChanged = isSecondaryStudent !== !!window.currentUser.isSecondaryStudent;

      try {
        const userDocRef = doc(db, "users", auth.currentUser.uid);
        const updates = { username, school, district, grade, favSubjects, dislikeSubjects, contactEmail, isSecondaryStudent };
        await updateDoc(userDocRef, updates);
        window.currentUser.username = username;
        window.currentUser.school = school;
        window.currentUser.district = district;
        window.currentUser.grade = grade;
        window.currentUser.favSubjects = favSubjects;
        window.currentUser.dislikeSubjects = dislikeSubjects;
        window.currentUser.contactEmail = contactEmail;
        window.currentUser.isSecondaryStudent = isSecondaryStudent;
        if (emailChanged) {
          window.currentUser.emailVerified = false;
          if (contactEmail) {
            window.sendVerificationEmail().then(() => { if (window.startEmailCodeResendCooldown) window.startEmailCodeResendCooldown(); }).catch(e => console.error('寄驗證電郵失敗:', e));
          }
        }

        window.updateUserAuthUI();
        // 「是否中學生」有改過，即刻重新訂閱一次「公開溫習大廳」（見
        // listenToPublicRooms()），等大廳畫面即時轉去啱嘅池，唔使用戶
        // 自己手動重新整頁先見到效果。
        if (secondaryStudentChanged && typeof listenToPublicRooms === 'function') {
          listenToPublicRooms();
        }
        window.showToast(emailChanged && contactEmail ? window.t('core.profileUpdatedWithVerifyEmail', "已更新資料，並寄出新的驗證電郵") : window.t('core.profileUpdatedSynced', "個人檔案已更新！"), "✅");
      } catch (err) {
        window.showToast(window.t('core.profileUpdateFailedTemplate', "更新失敗：{error}").replace('{error}', window.friendlyErrorText(err)), "❌");
      }
    };
