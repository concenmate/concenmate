// ConcenMate · tutor-panel.js
// ------------------------------------------------------------
// 導師後台（Phase B／C：科目、課題、PDF 筆記管理）。同 admin-panel.js
// 一樣唔係 ES module，同其他 <script> 區塊共用全域 scope，喺
// index.html 尾段用 <script src="tutor-panel.js"> 載入，一定要喺
// app-core.js／app-features.js 之後，因為要用到佢哋已經定義好嘅
// window.db／window.fs／window.storage／window.storageApi／
// window.callCloudFunction／window.currentUser 等物件。
//
// 呢個檔案負責兩件事：
//   1. applyRoleBasedSidebar() —— 揀咗導師呢條路嘅帳戶（無論已經批核
//      定審批緊）登入之後，將側邊欄由學生嗰一套（視訊溫習室／學科溫
//      習卡…）完全換做淨係「主頁」＋「管理教材」兩項，同學生／Admin
//      介面徹底分開——⚠️ 呢度特登用 accountType==='tutor'（喺註冊或者
//      事後申請導師嗰刻就已經寫低，唔使等批核）嚟判斷，唔係用
//      role==='tutor'（要批核之後先會有）：如果淨係睇 role，審批中嘅
//      導師申請人喺批核之前會不斷見到一整套學生功能，同「揀咗導師就
//      應該見到導師介面」呢個預期唔一致。真正嘅操作權限（新增科目、
//      上傳教材）依然由 role／tutors.status 把關，同呢度嘅介面判斷
//      完全分開。
//   2. 「管理教材」分頁本身：role==='tutor'（已批核）先顯示真正嘅
//      科目 → 課題 → 教材管理介面；accountType==='tutor' 但仲未批核
//      （或者被拒）就顯示審批狀態畫面。教材支援上傳、揀預覽頁、定
//      價、刪除，實際嘅 PDF 檔案處理（讀頁數、抽頁產生預覽版）全部
//      喺 functions/index.js 嘅 beginTutorNoteUpload／
//      registerTutorNoteUpload／selectTutorNotePreviewPages／
//      deleteTutorNote 度做，呢度淨係負責前端顯示同觸發呼叫。

// ===================== 側邊欄按帳戶類型切換 =====================
window.applyRoleBasedSidebar = function() {
  // ⚠️ 兩個條件用 OR：accountType==='tutor' 涵蓋「揀咗導師呢條路但仲
  // 未批核」，role==='tutor' 額外兜住 Phase A 剛推出嗰陣（accountType
  // 呢個欄位出現之前）已經批核咗嘅舊帳戶——嗰批帳戶嘅 users 文件冇
  // accountType 呢個欄位，淨係靠 role 先識別得到，唔加呢個 OR 佢哋登
  // 入會變返見到成套學生側邊欄。
  const isTutorPath = !!(window.currentUser && (window.currentUser.accountType === 'tutor' || window.currentUser.role === 'tutor'));
  document.querySelectorAll('.student-only-nav').forEach((btn) => {
    btn.style.display = isTutorPath ? 'none' : '';
  });
  const tutorBtn = document.getElementById('nav-btn-tutor-materials');
  if (tutorBtn) tutorBtn.style.display = isTutorPath ? '' : 'none';
  const tutorProfileBtn = document.getElementById('nav-btn-tutor-profile');
  if (tutorProfileBtn) tutorProfileBtn.style.display = isTutorPath ? '' : 'none';
  if (typeof window.updateTutorAdsNav === 'function') window.updateTutorAdsNav();

  // ⚠️ 導師帳戶唔應該見到「等級／今日目標／溫習日曆／本日時數／積分」
  // 呢批學生／Admin 專用嘅統計資訊。呢度特登唔用返上面 .student-only-nav
  // 嗰個泛用 toggle：嗰個 toggle 對冇揀導師嘅帳戶會做 style.display=''
  // （即係清走 inline 樣式，返去食 CSS class 預設值），但呢幾個元素本身
  // 冇 CSS class 定義 display，一定要靠 updateUserAuthUI() 剛剛先設落嘅
  // inline display:flex/block 先顯示得啱；如果套用返嗰個泛用 toggle，
  // 學生登入時就會因為呢個 reset 而累到呢幾個元素唔見咗。所以呢度淨係
  // 喺導師嗰陣主動隱藏，唔係導師就乜都唔做，原封不動保留
  // updateUserAuthUI() 已經設好嘅顯示狀態。
  // v1.257.2：導師都顯示頂部藍色狀態列（今日目標、等級）
  ['header-user-stats', 'otter-pet-card', 'home-goal-card', 'study-calendar-card', 'home-stat-hours-pill', 'home-stat-pts-pill'].forEach((id) => {
    const el = document.getElementById(id);
    if (el && isTutorPath) el.style.display = 'none';
  });

  // 導師帳戶：主頁改為顯示「粉絲」（已經有，見 index.html home-stat-
  // followers 呢粒 pill，冇 student-only-nav 所以導師都見到）同「已上
  // 架教材」呢兩項數字，唔需要溫習時數／積分。呢粒教材數目 pill 預設
  // display:none（學生帳戶唔應該見到），淨係導師先顯示，並且觸發一次
  // 讀取去攞返實際數字。
  const overviewCard = document.getElementById('tutor-home-overview');
  if (overviewCard) {
    if (!isTutorPath) overviewCard.style.display = 'none';
    else if (typeof window.renderTutorHomeOverview === 'function') window.renderTutorHomeOverview();
  }

  const materialsPill = document.getElementById('home-stat-materials-pill');
  if (materialsPill) {
    materialsPill.style.display = isTutorPath ? '' : 'none';
    if (isTutorPath && typeof window.loadTutorHomeMaterialsCount === 'function') {
      window.loadTutorHomeMaterialsCount();
    }
  }
};

(function() {
  // ===================== 內部狀態 =====================
  let tutorSubjects = [];
  let tutorTopics = [];
  let tutorNotes = [];
  let selectedSubjectId = null;
  let selectedTopicId = null;
  let subjectsUnsub = null;
  let topicsUnsub = null;
  let notesUnsub = null;
  let lastRegisteredNoteId = null; // 上傳完成、等緊揀預覽頁嗰份教材
  let tutorDirectoryUnsub = null;
  let tutorDirectoryAllTutors = []; // 快取最新一批已上架導師（{ uid, ...data }），用來喺切 tab 嗰陣即時篩選，唔使再問多次伺服器
  let tutorDirectorySelectedSubject = null; // null＝「全部」
  let currentTutorViewUid = null; // 而家「導師專頁」顯示緊邊位導師，畀「粉絲」數字撳落去開追蹤名單用
  window.getCurrentTutorViewUid = function() { return currentTutorViewUid; };

  function escapeHtmlLocal(str) {
    return String(str == null ? '' : str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function centsToDollarStr(cents) {
    return 'HK$' + ((cents || 0) / 100).toFixed(2);
  }

  // ===================== 「溫習資源」分頁：導師名錄（學生用） =====================
  // 淨係列出已上架（status==='active'）嘅導師，資料嚟自 tutors
  // collection——同 admin 後台「🎓 導師申請 → 導師名單」讀緊嗰個
  // collection 一樣。撳張卡就開返 app-features.js 嗰個現成嘅「查看用戶
  // 資料卡」彈出視窗（window.viewUserProfile()），入面已經有齊追蹤掣、
  // 粉絲人數呢啲，唔使再寫多一套追蹤邏輯。
  // ⚠️ 之前呢個函數每次撳返「溫習資源」分頁都會先拆咗（unsubscribe）
  // 舊嘅監聽器，再重新訂閱一次——即係每次揭返呢個分頁都要重新問一次
  // 伺服器攞晒 100 位導師嘅資料，先會顯示到內容，呢個就係「Loading 好
  // 耐」嘅主因。而家跟返 app-features.js 嘅 loadQAPosts()／
  // loadFriendsList() 同一套做法：
  // 監聽器一登入／一開始訂閱就持續運作，唔理你而家揭緊邊個分頁，已經
  // 訂閱緊嘅話就直接用返 cache 即時畫返出嚟，唔使再問多次伺服器。
  window.renderTutorDirectoryTab = function() {
    const tabsContainer = document.getElementById('tutor-directory-tabs');
    const listContainer = document.getElementById('tutor-directory-list');
    if (!listContainer || !window.db || !window.fs) return;
    tutorDirectorySelectedSubject = null;

    if (tutorDirectoryUnsub) {
      // 已經訂閱緊：即刻用返 cache 畫，唔使等網絡來回
      renderTutorDirectoryTabsUI();
      renderTutorDirectoryListUI();
      return;
    }

    listContainer.innerHTML = `<p style="text-align:center; color:#999; padding:20px;">${window.t('vip.loadingDirectory', '載入導師名錄中…')}</p>`;
    const q = window.fs.query(
      window.fs.collection(window.db, 'tutors'),
      window.fs.orderBy('createdAt', 'desc'),
      window.fs.limit(100)
    );
    tutorDirectoryUnsub = window.fs.onSnapshot(q, (snapshot) => {
      tutorDirectoryAllTutors = snapshot.docs
        .filter((d) => (d.data().status || 'active') === 'active')
        .map((docSnap) => ({ uid: docSnap.id, ...docSnap.data() }));
      renderTutorDirectoryTabsUI();
      renderTutorDirectoryListUI();
    }, (err) => {
      if (tabsContainer) tabsContainer.innerHTML = '';
      listContainer.innerHTML = `<div class="card" style="color:#C0524A;">${window.t('vip.loadDirectoryFailedTemplate', '載入導師名錄失敗：{msg}').replace('{msg}', escapeHtmlLocal(err.message || err))}</div>`;
    });
  };

  // 分科目 tab 列：按 TUTOR_DSE_SUBJECTS 嘅固定順序排列，只顯示現時有
  // 已上架導師任教嘅科目（避免一大堆冇導師嘅空 tab）；導師自行輸入、
  // 唔喺固定清單入面嘅科目就跟出現次序排喺最後。一個導師教多過一科
  // 嘅話，會同時出現喺佢任教嘅每一個科目 tab 之下。
  function renderTutorDirectoryTabsUI() {
    const tabsContainer = document.getElementById('tutor-directory-tabs');
    if (!tabsContainer) return;

    const subjectsInUse = new Set();
    tutorDirectoryAllTutors.forEach((t) => {
      (t.subjectsIntended || []).forEach((s) => { if (s) subjectsInUse.add(s); });
    });
    if (!subjectsInUse.size) { tabsContainer.innerHTML = ''; return; }

    const fixedList = (window.TUTOR_DSE_SUBJECTS || []).filter((s) => subjectsInUse.has(s) && s !== '其他（自行輸入）');
    const extraList = [...subjectsInUse].filter((s) => !fixedList.includes(s)).sort((a, b) => a.localeCompare(b, 'zh-Hant'));
    const orderedSubjects = [...fixedList, ...extraList];

    const makeTabBtn = (label, value) => {
      const active = tutorDirectorySelectedSubject === value;
      return `<button type="button" class="btn ${active ? 'btn-primary' : 'btn-outline'}" style="font-size:13px; padding:5px 12px;" onclick="window.selectTutorDirectorySubject(${value === null ? 'null' : window.jsArg(value)})">${escapeHtmlLocal(label)}</button>`;
    };

    tabsContainer.innerHTML = [makeTabBtn(window.t('room.filterAll', '全部'), null), ...orderedSubjects.map((s) => makeTabBtn(window.translateSubjectName ? window.translateSubjectName(s) : s, s))].join('');
  }

  // 導師專頁：學生撳導師卡片（頭像除外）入嚟嘅完整版面，顯示呢位導師
  // 嘅頭像、簡介、任教科目、追蹤掣，同埋已上架嘅教材列表（試睇／
  // 購買，後者暫時仍在開發中）。由 switchTab('tutor-view', null, uid)
  // 觸發（見 app-features.js）。
  window.openTutorProfileView = async function(uid) {
    if (!uid) return;
    currentTutorViewUid = uid;
    const avatarEl = document.getElementById('tutorview-avatar');
    const nameEl = document.getElementById('tutorview-name');
    const bioEl = document.getElementById('tutorview-bio');
    const subjectsEl = document.getElementById('tutorview-subjects');
    const followerCountEl = document.getElementById('tutorview-follower-count');
    const followWrap = document.getElementById('tutorview-follow-wrap');
    const notesWrap = document.getElementById('tutorview-notes-wrap');
    if (nameEl) nameEl.innerText = window.t('qa.loading', '載入中…');
    if (bioEl) bioEl.innerText = '';
    if (subjectsEl) subjectsEl.innerHTML = '';
    if (followerCountEl) followerCountEl.innerText = '0';
    if (followWrap) followWrap.innerHTML = '';
    if (notesWrap) notesWrap.innerHTML = `<p style="font-size:13px; color:#999; text-align:center; padding:10px;">${window.t('qa.loading', '載入中…')}</p>`;
    if (avatarEl) { avatarEl.innerHTML = ''; avatarEl.innerText = ''; }
    // v1.256.0：導師預覽自己的公開頁——返回掣改為返回導師檔案
    const isSelfPreview = !!(window.currentUser && uid === window.currentUser.uid);
    const backBtn = document.getElementById('tutorview-back-btn');
    if (backBtn) {
      backBtn.textContent = isSelfPreview ? window.t('tutorview.backToProfile', '← 返回導師檔案') : window.t('tutorview.backButton', '← 返回教材中心');
      backBtn.onclick = () => window.switchTab(isSelfPreview ? 'tutor-profile' : 'vip');
    }
    const previewNote = document.getElementById('tutorview-preview-note');
    if (previewNote) previewNote.style.display = isSelfPreview ? '' : 'none';
    const metaEl = document.getElementById('tutorview-meta');
    if (metaEl) metaEl.innerHTML = '';
    const badgeEl = document.getElementById('tutorview-badge');
    const subtitleEl = document.getElementById('tutorview-subtitle');
    if (badgeEl) badgeEl.innerHTML = '';
    if (subtitleEl) subtitleEl.textContent = '';
    // v1.257.1：預先喺背景載入 PDF 顯示元件，撳「預覽」時唔使再等
    if (typeof window.ensurePdfJs === 'function') window.ensurePdfJs().catch(() => {});

    if (!window.db || !window.fs) return;
    try {
      const [tutorSnap, userSnap] = await Promise.all([
        window.fs.getDoc(window.fs.doc(window.db, 'tutors', uid)),
        window.fs.getDoc(window.publicProfileRef(uid)),
      ]);
      if (!tutorSnap.exists()) {
        if (nameEl) nameEl.innerText = window.t('tutorview.notFound', '找不到這位導師');
        return;
      }
      const t = tutorSnap.data();
      const u = userSnap.exists() ? userSnap.data() : {};

      if (nameEl) nameEl.innerText = t.displayName || window.t('tutorview.defaultName', '導師');
      if (bioEl) bioEl.innerText = t.bio || '';
      if (avatarEl) {
        if (u.avatarBase64) {
          avatarEl.innerHTML = `<img src="${u.avatarBase64}" style="width:100%; height:100%; object-fit:cover; border-radius:50%;" alt="${window.t('tutorview.avatarAlt', '導師頭像')}">`;
        } else {
          avatarEl.innerText = '';
        }
      }
      if (subjectsEl) {
        subjectsEl.innerHTML = (t.subjectsIntended || [])
          .map((s) => `<span class="tag" style="background:#F6F7FB; color:#29395C;">${escapeHtmlLocal(window.translateSubjectName ? window.translateSubjectName(s) : s)}</span>`)
          .join('');
      }
      // v1.257.3：已核實標記放喺名稱旁邊；性別及學歷放喺名稱下面；其餘資料用資料格顯示
      if (badgeEl && t.instagramVerified === true) {
        badgeEl.innerHTML = `<span style="display:inline-block; font-size:12px; padding:2px 10px; border-radius:99px; background:var(--brand-100); color:var(--brand-800);">${window.t('tutorview.igVerifiedBadge', '✓ 已核實導師身份')}</span>`;
      }
      if (subtitleEl) {
        const g = t.gender === 'male' ? window.t('reg.genderMale', '男') : (t.gender === 'female' ? window.t('reg.genderFemale', '女') : '');
        const edu = t.school ? `${t.school}${t.major ? '（' + t.major + '）' : ''}` : '';
        subtitleEl.textContent = [g, edu].filter(Boolean).join(' · ');
      }
      if (metaEl) {
        const cell = (label, valueHtml) => `<div style="background:#F5F7F8; border-radius:10px; padding:8px 12px;"><div style="font-size:12px; color:#6B7894;">${label}</div><div style="font-size:14px; color:#29395C; margin-top:2px; word-break:break-all;">${valueHtml}</div></div>`;
        const dists = (t.districts || []).map((d) => window.translateDistrictName ? window.translateDistrictName(d) : d);
        const cells = [];
        if (dists.length) cells.push(cell(window.t('tutorview.cellDistricts', '任教區域'), escapeHtmlLocal(dists.join('、'))));
        cells.push(cell(window.t('tutorview.cellOnline', '網課'), t.teachOnline ? window.t('reg.onlineYes', '會') : window.t('reg.onlineNo', '不會')));
        if (t.publicContact) cells.push(cell(window.t('tutorview.phoneTitle', '聯絡電話'), escapeHtmlLocal(t.publicContact)));
        if (t.publicInstagram) cells.push(cell('Instagram', `<a href="https://www.instagram.com/${encodeURIComponent(t.publicInstagram)}/" target="_blank" rel="noopener">@${escapeHtmlLocal(t.publicInstagram)}</a>`));
        metaEl.innerHTML = `<div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(180px, 1fr)); gap:8px;">${cells.join('')}</div>`
          + ((t.publicContact || t.publicInstagram) ? `<p style="font-size:12px; color:#8A90A0; margin-top:8px; line-height:1.6;">${window.t('tutorview.contactSafety', '未滿 18 歲的同學，請在家長或監護人同意下聯絡導師。補習安排及收費由導師與學生自行商討，書伴不參與。')}</p>` : '');
      }
      if (!isSelfPreview) {
        countOnce('t:' + uid, () => window.fs.updateDoc(window.fs.doc(window.db, 'tutors', uid), { profileViews: window.fs.increment(1) }).catch(() => {}));
      }
      if (followerCountEl) followerCountEl.innerText = u.followerCount || 0;
      if (window.currentUser && uid !== window.currentUser.uid && typeof window.renderFollowButton === 'function') {
        window.renderFollowButton(uid, u, 'tutorview-follow-wrap');
      }
      window.renderTutorNotesInProfileCard(uid, 'tutorview-notes-wrap');
    } catch (err) {
      if (nameEl) nameEl.innerText = window.t('tutorview.loadFailed', '載入失敗');
      if (notesWrap) notesWrap.innerHTML = `<p style="font-size:13px; color:#c0392b; text-align:center;">${escapeHtmlLocal(err.message || err)}</p>`;
    }
  };

  // v1.257.0：瀏覽統計——同一個瀏覽器分頁內每位導師／每份教材只計一次
  const countedViews = new Set();
  function countOnce(key, fn) {
    if (countedViews.has(key)) return;
    countedViews.add(key);
    try { fn(); } catch (e) { /* 統計失敗不影響使用 */ }
  }

  // v1.256.0：導師公開資料（性別、學歷、任教區域、網課）
  function tutorMetaHtml(t, compact) {
    const parts = [];
    const g = t.gender === 'male' ? window.t('reg.genderMale', '男') : (t.gender === 'female' ? window.t('reg.genderFemale', '女') : '');
    if (!compact && (g || t.school)) {
      const edu = t.school ? `${escapeHtmlLocal(t.school)}${t.major ? '（' + escapeHtmlLocal(t.major) + '）' : ''}` : '';
      parts.push([g ? escapeHtmlLocal(g) : '', edu].filter(Boolean).join(' · '));
    }
    const dists = (t.districts || []).map((d) => window.translateDistrictName ? window.translateDistrictName(d) : d);
    const where = [];
    if (dists.length) where.push(escapeHtmlLocal(dists.join('、')));
    if (t.teachOnline) where.push(window.t('tutorview.online', '網課'));
    if (where.length) parts.push(`${window.t('tutorview.teachIn', '任教：')}${where.join(' · ')}`);
    return parts.map((x) => `<div>${x}</div>`).join('');
  }

  window.selectTutorDirectorySubject = function(subject) {
    tutorDirectorySelectedSubject = subject || null;
    renderTutorDirectoryTabsUI();
    renderTutorDirectoryListUI();
  };

  function renderTutorDirectoryListUI() {
    const listContainer = document.getElementById('tutor-directory-list');
    if (!listContainer) return;

    const filtered = tutorDirectorySelectedSubject
      ? tutorDirectoryAllTutors.filter((t) => (t.subjectsIntended || []).includes(tutorDirectorySelectedSubject))
      : tutorDirectoryAllTutors;

    if (!filtered.length) {
      listContainer.innerHTML = tutorDirectorySelectedSubject
        ? `<div class="card" style="text-align:center; color:#999;">${window.t('vip.noTutorsForSubjectTemplate', '暫時未有教授「{subject}」的已上架導師').replace('{subject}', escapeHtmlLocal(window.translateSubjectName ? window.translateSubjectName(tutorDirectorySelectedSubject) : tutorDirectorySelectedSubject))}</div>`
        : `<div class="card" style="text-align:center; color:#999;">${window.t('vip.noTutorsYet', '目前尚未有已上架的導師')}</div>`;
      return;
    }

    // v1.259.0：導師列表中間插入廣告格（第 3 位導師之後，之後每 8 位一格）
    const adPos = typeof window.adSlotPositions === 'function' ? window.adSlotPositions(filtered.length, 3, 8) : [];
    listContainer.innerHTML = filtered.map((t, idx) => {
      const uid = t.uid;
      const subjectsHtml = (t.subjectsIntended || [])
        .map((s) => `<span class="tag" style="background:#F6F7FB; color:#29395C; margin-right:4px;">${escapeHtmlLocal(window.translateSubjectName ? window.translateSubjectName(s) : s)}</span>`)
        .join('');
      // 撳頭像／導師名稱：只開細細張「資料卡」（window.viewUserProfile()），
      // 純顯示基本身份資訊；撳卡片其他位置（簡介、科目標籤、「查看 ›」、
      // 空白位）：用 switchTab() 真正切換去「導師專頁」呢個分頁（見
      // index.html 嘅 #tab-tutor-view），入面先由 window.openTutorProfileView()
      // 載入呢位導師嘅完整資料同已上架嘅教材——⚠️ 之前呢度試過直接
      // call window.openTutorProfileView()，漏咗實際切換分頁嗰步，資料
      // 有載入但個分頁冇顯示出嚟，撳落去好似「冇反應」。
      // 頭像／名稱嘅 onclick 一定要 stopPropagation，唔係嘅話會同時觸發
      // 埋外層卡片個 onclick，變咗兩樣嘢一齊觸發。
      return `
        <div class="card" style="cursor:pointer;" onclick="switchTab('tutor-view', null, '${uid}')">
          <div style="display:flex; align-items:center; gap:10px;">
            <div style="width:44px; height:44px; border-radius:50%; background:var(--brand-100); display:flex; align-items:center; justify-content:center; font-size:20px; flex-shrink:0; cursor:pointer;" onclick="event.stopPropagation(); window.viewUserProfile('${uid}')"></div>
            <div style="min-width:0; flex:1;">
              <p style="font-size:15px; font-weight:bold; color:var(--brand-800); margin-bottom:2px; cursor:pointer; width:fit-content;" onclick="event.stopPropagation(); window.viewUserProfile('${uid}')">${escapeHtmlLocal(t.displayName || window.t('tutorview.defaultName', '導師'))}</p>
              <p style="font-size:13px; color:#666; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtmlLocal(t.bio || '')}</p>
            </div>
            <span style="font-size:13px; color:var(--brand-600); flex-shrink:0;">${window.t('vip.viewLabel', '查看 ›')}</span>
          </div>
          ${subjectsHtml ? `<div style="margin-top:8px;">${subjectsHtml}</div>` : ''}
          ${tutorMetaHtml(t, true) ? `<div style="margin-top:6px; font-size:12px; color:#6B7894;">${tutorMetaHtml(t, true)}</div>` : ''}
        </div>
      ` + (adPos.includes(idx + 1) ? '<div class="card cm-ad-slot" data-placement="tutorDirectory" style="display:none;"></div>' : '');
    }).join('');
    if (adPos.length && typeof window.fillAdSlots === 'function') window.fillAdSlots(listContainer);
  }

  // ===================== 分頁入口 =====================
  // ===================== v1.256.0：導師主頁總覽 =====================
  // 一次過讀取申請、導師資料、科目同教材，畫出審批狀態同待辦事項。
  // 讀取完成前卡片保持空白，唔會先顯示預設內容再跳轉。
  window.renderTutorHomeOverview = async function() {
    const card = document.getElementById('tutor-home-overview');
    const u = window.currentUser;
    if (!card || !u || !window.db || !window.fs) return;
    const uid = u.uid;
    let app = null, tutor = null, subjectCount = 0, notes = [];
    try {
      const [aSnap, tSnap, sSnap, nSnap] = await Promise.all([
        window.fs.getDoc(window.fs.doc(window.db, 'tutorApplications', uid)),
        window.fs.getDoc(window.fs.doc(window.db, 'tutors', uid)).catch(() => null),
        window.fs.getDocs(window.fs.query(window.fs.collection(window.db, 'tutorSubjects'), window.fs.where('tutorUid', '==', uid))).catch(() => null),
        window.fs.getDocs(window.fs.query(window.fs.collection(window.db, 'tutorNotes'), window.fs.where('tutorUid', '==', uid))).catch(() => null),
      ]);
      app = aSnap && aSnap.exists() ? aSnap.data() : null;
      tutor = tSnap && tSnap.exists() ? tSnap.data() : null;
      subjectCount = sSnap ? sSnap.size : 0;
      notes = nSnap ? nSnap.docs.map((d) => d.data()) : [];
    } catch (err) {
      card.style.display = 'none';
      return;
    }
    if (!window.currentUser || window.currentUser.uid !== uid) return;
    const approved = u.role === 'tutor' && tutor && tutor.status === 'active';
    const suspended = tutor && tutor.status === 'suspended';
    let statusText, statusStyle;
    if (approved) { statusText = window.t('tutorHome.statusApproved', '已批准'); statusStyle = 'background:var(--brand-100); color:var(--brand-800);'; }
    else if (suspended) { statusText = window.t('tutorHome.statusSuspended', '已停權'); statusStyle = 'background:#FBEAEA; color:#8a2f2f;'; }
    else if (app && app.status === 'rejected') { statusText = window.t('tutor.s6', '導師申請未獲批准'); statusStyle = 'background:#FBEAEA; color:#8a2f2f;'; }
    else { statusText = window.t('tutor.s4', '導師申請審批中'); statusStyle = 'background:#FFF4D6; color:#7A5A00;'; }

    const published = notes.filter((n) => n.status === 'published').length;
    const totalPreviews = notes.reduce((sum, n) => sum + Number(n.previewCount || 0), 0);
    const todos = [];
    if (approved) {
      if (!tutor.bio) todos.push({ text: window.t('tutorHome.todoBio', '填寫自我介紹，讓學生更了解你'), tab: 'tutor-profile' });
      if (app && app.instagram && app.instagramVerified !== true) todos.push({ text: window.t('tutorHome.todoIg', 'Instagram 待核實：請留意 Instagram 收件匣及「訊息請求」'), tab: 'tutor-profile' });
      if (subjectCount === 0) todos.push({ text: window.t('tutorHome.todoSubject', '在「管理教材」新增第一個科目'), tab: 'tutor-materials' });
      else if (published === 0) todos.push({ text: window.t('tutorHome.todoNote', '上載第一份教材'), tab: 'tutor-materials' });
    } else if (!suspended && app && app.status === 'pending') {
      todos.push({ text: window.t('tutorHome.todoPending', '查看申請進度'), tab: 'tutor-materials' });
    } else if (app && app.status === 'rejected') {
      todos.push({ text: window.t('tutor.s3', '重新申請'), tab: 'tutor-materials' });
    }

    const stat = (num, label) => `<div style="flex:1; min-width:110px; background:#F5F7F8; border-radius:12px; padding:10px 12px;"><div style="font-size:20px; font-weight:800; color:var(--brand-800);">${num}</div><div style="font-size:12px; color:#6B7894;">${label}</div></div>`;
    card.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:10px;">
        <h3 style="font-size:16px; font-weight:bold; color:var(--brand-800);">${window.t('tutorHome.title', '導師總覽')}</h3>
        <span style="font-size:12px; font-weight:700; padding:3px 10px; border-radius:99px; ${statusStyle}">${statusText}</span>
      </div>
      ${approved ? `<div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:10px;">
        ${stat(subjectCount, window.t('tutorHome.subjects', '科目'))}
        ${stat(published, window.t('home.statMaterials', '已上架教材'))}
        ${stat(notes.length - published, window.t('tutorHome.drafts', '未上架教材'))}
        ${stat(Number(tutor.profileViews || 0), window.t('tutorStats.profileViews', '導師頁瀏覽次數'))}
        ${stat(totalPreviews, window.t('tutorStats.totalPreviews', '教材預覽次數'))}
      </div>` : ''}
      ${todos.length ? `<div style="font-size:13px; font-weight:bold; color:#555; margin-bottom:4px;">${window.t('tutorHome.todoTitle', '待辦事項')}</div>
        ${todos.map((x) => `<button type="button" onclick="window.switchTab('${x.tab}')" style="display:flex; justify-content:space-between; align-items:center; width:100%; text-align:left; background:#fff; border:1px solid #E3E7EF; border-radius:10px; padding:9px 12px; margin-bottom:6px; cursor:pointer; font-size:14px; color:var(--brand-800);"><span>${escapeHtmlLocal(x.text)}</span><span style="color:var(--brand-600);">›</span></button>`).join('')}`
      : `<p style="font-size:13px; color:#6B7894;">${window.t('tutorHome.allDone', '暫時沒有待辦事項。')}</p>`}
    `;
    card.style.display = '';
  };

  // ===================== v1.255.0：導師檔案（導師自行修改公開資料） =====================
  // v1.259.0：導師檔案右邊的即時預覽卡（只讀取表格欄位，不會寫入任何資料）
  function renderTutorProfileLivePreview(t, igVerified) {
    const box = document.getElementById('tp-live-preview');
    if (!box) return;
    const val = (id) => (document.getElementById(id) ? document.getElementById(id).value : '');
    const name = val('tp-name').trim() || window.t('tutorview.defaultName', '導師');
    const bio = val('tp-bio').trim();
    const countEl = document.getElementById('tp-bio-count');
    if (countEl) countEl.textContent = bio.length + ' / 300';
    const subjects = val('tp-subjects').split('、').map((x) => x.trim()).filter(Boolean).slice(0, 3);
    const dists = val('tp-districts').split('、').map((x) => x.trim()).filter(Boolean).map((d) => window.translateDistrictName ? window.translateDistrictName(d) : d);
    const online = val('tp-online') === 'yes';
    const phone = val('tp-contact').trim();
    const ig = val('tp-ig').trim().replace(/^@/, '');
    const showIg = !!(document.getElementById('tp-show-ig') && document.getElementById('tp-show-ig').checked);
    const g = t.gender === 'male' ? window.t('reg.genderMale', '男') : (t.gender === 'female' ? window.t('reg.genderFemale', '女') : '');
    const edu = t.school ? `${t.school}${t.major ? '（' + t.major + '）' : ''}` : '';
    const u = window.currentUser || {};
    const avatar = u.avatarBase64 && /^data:image\//.test(u.avatarBase64)
      ? `<img src="${u.avatarBase64}" alt="" style="width:100%; height:100%; object-fit:cover; border-radius:50%;">`
      : escapeHtmlLocal(name.slice(0, 1));
    const row = (label, value) => `<div class="tp-pv-row"><span>${label}</span><b>${value}</b></div>`;
    const igValue = !showIg ? window.t('tutorProf.pvIgHidden', '不公開')
      : (igVerified ? '@' + escapeHtmlLocal(ig) : window.t('tutorProf.pvIgAfterVerify', '核實後顯示'));
    box.innerHTML = `
      <div class="tp-pv-head">
        <div class="tp-pv-avatar">${avatar}</div>
        <div style="min-width:0;">
          <div class="tp-pv-name">${escapeHtmlLocal(name)}</div>
          ${igVerified ? `<span class="tp-pill ok" style="margin:2px 0 0;">${window.t('tutorview.igVerifiedBadge', '✓ 已核實導師身份')}</span>` : ''}
          ${[g, edu].filter(Boolean).length ? `<div class="tp-pv-sub">${escapeHtmlLocal([g, edu].filter(Boolean).join(' · '))}</div>` : ''}
        </div>
      </div>
      ${subjects.length ? `<div class="tp-pv-tags">${subjects.map((x) => `<span class="tag" style="background:#F6F7FB; color:#29395C;">${escapeHtmlLocal(window.translateSubjectName ? window.translateSubjectName(x) : x)}</span>`).join('')}</div>` : ''}
      ${bio ? `<div class="tp-pv-bio">${escapeHtmlLocal(bio)}</div>` : `<div class="tp-pv-bio" style="color:#A0A7B5;">${window.t('tutorProf.pvNoBio', '未填寫自我介紹')}</div>`}
      <div class="tp-pv-rows">
        ${row(window.t('tutorview.cellDistricts', '任教區域'), dists.length ? escapeHtmlLocal(dists.join('、')) : '—')}
        ${row(window.t('tutorview.cellOnline', '網課'), online ? window.t('reg.onlineYes', '會') : window.t('reg.onlineNo', '不會'))}
        ${row(window.t('tutorview.phoneTitle', '聯絡電話'), phone ? escapeHtmlLocal(phone) : window.t('tutorProf.pvIgHidden', '不公開'))}
        ${row('Instagram', igValue)}
      </div>`;
  }

  window.renderTutorProfileTab = async function() {
    const panel = document.getElementById('tutor-profile-panel');
    if (!panel || !window.currentUser || !window.db || !window.fs) return;
    if (window.currentUser.role !== 'tutor') {
      panel.innerHTML = `<div class="card" style="text-align:center; padding:24px 12px;">
        <p style="font-size:14px; color:#666;">${window.t('tutorProf.notApproved', '導師申請批准後，即可在這裡編輯導師檔案。')}</p>
        <button class="btn btn-outline" type="button" style="margin-top:10px;" onclick="window.switchTab('tutor-materials')">${window.t('tutorProf.viewProgress', '查看申請進度')}</button>
      </div>`;
      return;
    }
    panel.innerHTML = '<div class="card"><p style="text-align:center; color:#999; padding:20px;">' + window.t('tutorProf.loading', '載入中…') + '</p></div>';
    let t = {}, app = {};
    try {
      const [tSnap, aSnap] = await Promise.all([
        window.fs.getDoc(window.fs.doc(window.db, 'tutors', window.currentUser.uid)),
        window.fs.getDoc(window.fs.doc(window.db, 'tutorApplications', window.currentUser.uid)),
      ]);
      t = tSnap.exists() ? tSnap.data() : {};
      app = aSnap.exists() ? aSnap.data() : {};
    } catch (err) {
      panel.innerHTML = `<p class="card" style="text-align:center; color:#c0392b; font-size:13px;">${window.t('tutorProf.loadFailed', '載入導師檔案失敗：')}${escapeHtmlLocal(err.message || err)}</p>`;
      return;
    }
    // v1.259.0：導師檔案重新排版——左邊分組填寫（公開資料／任教資料／聯絡方式），
    // 右邊即時預覽學生會看到的導師卡，下面是不可自行更改的帳戶資料
    const L = 'class="tp-label"';
    const igVerified = app.instagramVerified === true;
    const genderText = t.gender === 'male' ? window.t('reg.genderMale', '男') : (t.gender === 'female' ? window.t('reg.genderFemale', '女') : '—');
    const eduText = t.school ? `${escapeHtmlLocal(t.school)}（${escapeHtmlLocal(t.major || '—')}，${t.eduStatus === 'graduated' ? window.t('reg.eduGraduated', '已畢業') : window.t('reg.eduStudying', '就讀中')}）` : '—';
    const sec = (title, hint, body) => `<div class="card tp-sec"><div class="tp-sec-title">${title}</div>${hint ? `<div class="tp-sec-hint">${hint}</div>` : ''}<div class="tp-sec-body">${body}</div></div>`;
    panel.innerHTML = `
      <div class="tp-grid">
        <div class="tp-main">
          ${sec(window.t('tutorProf.secPublic', '公開資料'), window.t('tutorProf.secPublicHint', '學生在導師名錄及導師頁會看到這些內容。'), `
            <div>
              <label ${L}>${window.t('reg.tutorNameLabel', '導師稱呼 *')}</label>
              <input type="text" id="tp-name" class="input-field" maxlength="30" value="${escapeHtmlLocal(t.displayName || '')}">
            </div>
            <div>
              <div style="display:flex; justify-content:space-between; align-items:baseline;"><label ${L}>${window.t('tutorProf.bioLabel', '自我介紹')}</label><span id="tp-bio-count" class="tp-count"></span></div>
              <textarea id="tp-bio" class="input-field" rows="4" maxlength="300" placeholder="${escapeHtmlLocal(window.t('tutorProf.bioPlaceholder', '簡單介紹你的教學經驗及風格（最多 300 字）'))}">${escapeHtmlLocal(t.bio || '')}</textarea>
            </div>`)}
          ${sec(window.t('tutorProf.secTeach', '任教資料'), '', `
            <div>
              <label ${L}>${window.t('reg.tutorSubjectsLabel', '任教學科 *（最多 3 項）')}</label>
              <div id="tp-subjects-picker"></div>
              <input type="hidden" id="tp-subjects" value="${escapeHtmlLocal((t.subjectsIntended || []).join('、'))}">
            </div>
            <div>
              <label ${L}>${window.t('reg.tutorDistrictsLabel', '任教區域（可選多區）')}</label>
              <div id="tp-districts-picker"></div>
              <input type="hidden" id="tp-districts" value="${escapeHtmlLocal((t.districts || []).join('、'))}">
            </div>
            <div>
              <label ${L}>${window.t('reg.tutorOnlineLabel', '會否教授網課 *')}</label>
              <input type="hidden" id="tp-online" value="${t.teachOnline ? 'yes' : 'no'}">
              <div class="tp-seg" id="tp-online-seg">
                <button type="button" data-v="yes" class="${t.teachOnline ? 'active' : ''}">${window.t('reg.onlineYes', '會')}</button>
                <button type="button" data-v="no" class="${t.teachOnline ? '' : 'active'}">${window.t('reg.onlineNo', '不會')}</button>
              </div>
            </div>`)}
          ${sec(window.t('tutorProf.secContact', '聯絡方式'), window.t('tutorProf.secContactHint', '只會公開你選擇公開的資料。'), `
            <div>
              <label ${L}>Instagram ID *
                <span class="tp-pill ${igVerified ? 'ok' : 'wait'}">${igVerified ? window.t('tutorProf.igVerified', '已核實') : window.t('tutorProf.igPending', '待核實')}</span>
              </label>
              <div class="tp-prefix-wrap"><span class="tp-prefix">@</span><input type="text" id="tp-ig" class="input-field" maxlength="31" autocapitalize="none" autocorrect="off" spellcheck="false" value="${escapeHtmlLocal(app.instagram || '')}"></div>
              <p class="tp-hint">${window.t('tutorProf.igHint2', '更改 Instagram ID 後需要重新核實，核實前不會影響你的導師身份。')}</p>
              <label class="tp-check">
                <input type="checkbox" id="tp-show-ig" ${t.showInstagram === true ? 'checked' : ''}>
                <span>${window.t('tutorProf.showIg', '在導師頁公開我的 Instagram ID（核實後才會顯示）')}</span>
              </label>
            </div>
            <div>
              <label ${L}>${window.t('tutorProf.phoneLabel', '公開聯絡電話（可留空）')}</label>
              <input type="tel" id="tp-contact" class="input-field" inputmode="tel" maxlength="16" value="${escapeHtmlLocal(t.publicContact || '')}" placeholder="${escapeHtmlLocal(window.t('tutorProf.phonePlaceholder', '例如：61234567'))}" oninput="this.value=this.value.replace(/[^0-9+ ]/g,'').slice(0,16)">
              <p class="tp-hint">${window.t('tutorProf.phoneHint', '會顯示在你的導師頁，學生可以直接致電或 WhatsApp 聯絡你。請只填寫你願意公開的號碼。')}</p>
            </div>`)}
        </div>
        <div class="tp-side">
          <div class="card tp-preview-card">
            <div class="tp-sec-title">${window.t('tutorProf.previewTitle', '學生看到的樣子')}</div>
            <div id="tp-live-preview"></div>
            <div class="tp-actions">
              <button class="btn btn-primary" type="button" id="tp-save-btn" onclick="window.saveTutorProfile()">${window.t('tutorProf.save', '儲存導師檔案')}</button>
              <button class="btn btn-outline" type="button" onclick="window.switchTab('tutor-view', null, window.currentUser.uid)">${window.t('tutorProf.preview', '預覽公開頁')}</button>
            </div>
            <p class="tp-hint" style="margin-top:6px;">${window.t('tutorProf.previewNote', '預覽會隨你的修改即時更新，按「儲存導師檔案」後才會公開。')}</p>
          </div>
          <div class="card tp-sec">
            <div class="tp-sec-title">${window.t('tutorProf.secAccount', '帳戶資料')}</div>
            <div class="tp-fixed-row"><span>${window.t('admin.tutorAppGender', '性別：')}</span><b>${genderText}</b></div>
            <div class="tp-fixed-row"><span>${window.t('admin.tutorAppEdu', '學歷：')}</span><b>${eduText}</b></div>
            <p class="tp-hint">${window.t('tutorProf.fixedHint', '如需更改性別或學歷，請聯絡 support@concenmate.com')}</p>
          </div>
        </div>
      </div>`;
    if (typeof window.renderStudentFavSubjectChipPicker === 'function') window.renderStudentFavSubjectChipPicker('tp-subjects-picker', 'tp-subjects', 3);
    if (typeof window.renderRegDistrictPicker === 'function') window.renderRegDistrictPicker('tp-districts-picker', 'tp-districts');
    const seg = document.getElementById('tp-online-seg');
    if (seg) seg.querySelectorAll('button[data-v]').forEach((btn) => {
      btn.onclick = () => {
        document.getElementById('tp-online').value = btn.getAttribute('data-v');
        seg.querySelectorAll('button').forEach((b2) => b2.classList.toggle('active', b2 === btn));
        renderTutorProfileLivePreview(t, igVerified);
      };
    });
    // 任何輸入或點選都即時更新預覽（科目及地區選擇器會改寫隱藏欄位，所以點擊後再讀一次）
    const mainCol = panel.querySelector('.tp-main');
    if (mainCol) {
      mainCol.addEventListener('input', () => renderTutorProfileLivePreview(t, igVerified));
      mainCol.addEventListener('click', () => setTimeout(() => renderTutorProfileLivePreview(t, igVerified), 0));
    }
    renderTutorProfileLivePreview(t, igVerified);
  };

  // ===================== v1.257.0：導師自助申請地區補習廣告 =====================
  // 只在後台開放地區廣告後（admin_config/navVisibility.adsEnabled）先顯示；管理員可預覽。
  // 導師提交申請 → 超級管理員在「地區補習廣告」分頁批核並設定刊登日期；費用另行安排。
  // ===================== v1.264.0：導師「廣告管理」頁 =====================
  // 已批核導師、而且開放咗地區廣告（或者管理員預覽）先會見到側邊欄「廣告管理」
  window.updateTutorAdsNav = function() {
    const btn = document.getElementById('nav-btn-tutor-ads');
    if (!btn) return;
    const u = window.currentUser;
    const isAdmin = typeof window.isCurrentUserAdmin === 'function' && window.isCurrentUserAdmin();
    const show = !!(u && u.role === 'tutor' && (window.tutorAdsEnabled === true || isAdmin));
    btn.style.display = show ? '' : 'none';
  };
  const TAD_PL = { leaderboard: ['tutorAd.stPlLeaderboard', '溫習排行榜'], tutorDirectory: ['tutorAd.stPlTutorDirectory', '教材中心'], roomLobby: ['tutorAd.stPlRoomLobby', '溫習室大廳'], roomBanner: ['tutorAd.stPlRoomBanner', '溫習室內橫額'], streamBanner: ['tutorAd.stPlStreamBanner', 'Study with me 橫額'] };
  const TAD_AGE = { le14: ['tutorAd.stAgeLe14', '14 歲或以下'], '15to17': ['tutorAd.stAge15to17', '15–17 歲'], ge18: ['tutorAd.stAgeGe18', '18 歲或以上'] };
  let tadStatsOpen = null;
  // v1.264.0：廣告管理頁分頁（ads 我的廣告／reqs 申請記錄／apply 申請廣告）
  let tadTab = 'ads';
  window.setTutorAdsTab = function(tab) {
    tadTab = tab;
    ['ads', 'reqs', 'apply'].forEach((k) => {
      const b = document.getElementById('tad-tabbtn-' + k);
      const pane = document.getElementById('tad-pane-' + k);
      if (b) b.classList.toggle('active', k === tab);
      if (pane) pane.style.display = k === tab ? '' : 'none';
    });
  };
  function tadSum(days, field, metric) {
    const out = {};
    days.forEach((d) => { const m = d[field] || {}; Object.keys(m).forEach((k) => { out[k] = (out[k] || 0) + Number((m[k] || {})[metric] || 0); }); });
    return out;
  }
  // 私隱：少於 5 人的類別合併為「其他」，「未知／未填」亦歸入「其他」
  function tadMergeSmall(obj) {
    const out = {}; let rest = 0;
    Object.entries(obj).forEach(([k, v]) => { if (v >= 5 && k !== 'unknown') out[k] = v; else rest += v; });
    if (rest > 0) out.__rest = rest;
    return out;
  }
  function tadBars(title, obj, labelFn, color) {
    const entries = Object.entries(obj).filter(([, v]) => v > 0).sort((a, b) => (a[0] === '__rest') - (b[0] === '__rest') || b[1] - a[1]);
    const total = entries.reduce((t, [, v]) => t + v, 0);
    const max = entries.reduce((m, [, v]) => Math.max(m, v), 0) || 1;
    const rows = entries.length ? entries.map(([k, v]) => {
      const label = k === '__rest' ? window.t('tutorAd.stOthers', '其他') : labelFn(k);
      return `<div style="display:grid; grid-template-columns:100px 1fr 70px; gap:8px; align-items:center; font-size:12px; margin:4px 0;">
        <span style="color:#4A5670; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtmlLocal(label)}</span>
        <span style="background:#EEF1F6; border-radius:999px; height:10px; overflow:hidden;"><span style="display:block; height:100%; width:${Math.max(2, v / max * 100).toFixed(1)}%; background:${color || '#6F8FC9'}; border-radius:999px;"></span></span>
        <span style="color:var(--brand-800); text-align:right;">${(v / total * 100).toFixed(0)}%</span></div>`;
    }).join('') : `<p style="font-size:12px; color:#999; margin:6px 0;">${window.t('tutorAd.stNoData', '暫時未有數據')}</p>`;
    return `<div style="border:1px solid var(--brand-200); border-radius:12px; padding:12px 14px; background:#fff;"><div style="font-weight:bold; color:var(--brand-800); font-size:14px; margin-bottom:6px;">${title}</div>${rows}</div>`;
  }
  function tadLine(days) {
    if (!days.length) return `<p style="font-size:12px; color:#999;">${window.t('tutorAd.stNoData', '暫時未有數據')}</p>`;
    const W = 700, H = 180, L = 32, R = 10, T = 10, B = 24;
    const ser = [['views', '#6F8FC9', window.t('tutorAd.stKViews', '曝光')], ['uniques', '#29395C', window.t('tutorAd.stKUniques', '觀看人數')], ['clicks', '#E0A52B', window.t('tutorAd.stKClicks', '點擊')]];
    const max = Math.max(1, ...days.map((d) => Math.max(Number(d.views || 0), Number(d.uniques || 0), Number(d.clicks || 0))));
    const x = (i) => L + (days.length === 1 ? (W - L - R) / 2 : i * (W - L - R) / (days.length - 1));
    const y = (v) => T + (H - T - B) * (1 - v / max);
    const grid = [0, 0.5, 1].map((f) => `<line x1="${L}" x2="${W - R}" y1="${y(max * f)}" y2="${y(max * f)}" stroke="#EEF1F6"/><text x="${L - 6}" y="${y(max * f) + 4}" font-size="10" text-anchor="end" fill="#8A93A6">${Math.round(max * f)}</text>`).join('');
    const step = Math.max(1, Math.ceil(days.length / 8));
    const xl = days.map((d, i) => (i % step === 0 || i === days.length - 1) ? `<text x="${x(i)}" y="${H - 6}" font-size="10" text-anchor="middle" fill="#8A93A6">${d.day.slice(5)}</text>` : '').join('');
    const lines = ser.map(([k, c]) => `<polyline points="${days.map((d, i) => `${x(i).toFixed(1)},${y(Number(d[k] || 0)).toFixed(1)}`).join(' ')}" fill="none" stroke="${c}" stroke-width="2.2"/>` + days.map((d, i) => `<circle cx="${x(i).toFixed(1)}" cy="${y(Number(d[k] || 0)).toFixed(1)}" r="2.5" fill="${c}"><title>${d.day}：${Number(d[k] || 0)}</title></circle>`).join('')).join('');
    const legend = ser.map(([, c, l]) => `<span style="display:inline-flex; align-items:center; gap:4px; margin-right:12px;"><span style="width:12px; height:3px; background:${c}; display:inline-block;"></span>${l}</span>`).join('');
    return `<div style="font-size:12px; color:#4A5670; margin-bottom:4px;">${legend}</div><svg viewBox="0 0 ${W} ${H}" style="width:100%; height:auto; display:block;">${grid}${lines}${xl}</svg>`;
  }
  window.toggleTutorAdStats = async function(adId) {
    const box = document.getElementById('tad-stats-' + adId);
    if (!box) return;
    if (tadStatsOpen === adId) { tadStatsOpen = null; box.innerHTML = ''; box.style.display = 'none'; return; }
    if (tadStatsOpen) { const old = document.getElementById('tad-stats-' + tadStatsOpen); if (old) { old.innerHTML = ''; old.style.display = 'none'; } }
    tadStatsOpen = adId;
    box.style.display = 'block';
    box.innerHTML = `<p style="font-size:13px; color:#999; padding:8px 0;">${window.t('qa.loading', '載入中…')}</p>`;
    let days = [];
    try {
      const snap = await window.fs.getDocs(window.fs.collection(window.db, 'tutorAdStats', adId, 'days'));
      days = snap.docs.map((d) => Object.assign({ day: d.id }, d.data())).sort((a, b) => a.day.localeCompare(b.day));
    } catch (e) {
      box.innerHTML = `<p style="font-size:13px; color:#c0392b;">${escapeHtmlLocal(window.friendlyErrorText ? window.friendlyErrorText(e) : (e.message || e))}</p>`;
      return;
    }
    const td = window.translateDistrictName || ((n) => n);
    const tg = window.translateGradeName || ((n) => n);
    box.innerHTML = `
      <div style="border:1px solid var(--brand-200); border-radius:12px; padding:12px 14px; margin-top:10px; background:#fff;">
        <div style="font-weight:bold; color:var(--brand-800); font-size:14px; margin-bottom:6px;">${window.t('tutorAd.stDailyTrend', '每日走勢')}</div>${tadLine(days)}
      </div>
      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(260px, 1fr)); gap:10px; margin-top:10px;">
        ${tadBars(window.t('tutorAd.stByPlacementViews', '各位置曝光'), tadSum(days, 'byPlacement', 'views'), (k) => TAD_PL[k] ? window.t(TAD_PL[k][0], TAD_PL[k][1]) : window.t('tutorAd.stOthers', '其他'))}
        ${tadBars(window.t('tutorAd.stByGrade', '年級（觀看人數）'), tadMergeSmall(tadSum(days, 'byGrade', 'uniques')), tg)}
        ${tadBars(window.t('tutorAd.stByAge', '年齡層（觀看人數）'), tadMergeSmall(tadSum(days, 'byAge', 'uniques')), (k) => TAD_AGE[k] ? window.t(TAD_AGE[k][0], TAD_AGE[k][1]) : k)}
        ${tadBars(window.t('tutorAd.stByDistrict', '學校地區（觀看人數）'), tadMergeSmall(tadSum(days, 'byDistrict', 'uniques')), td)}
      </div>
      <p style="font-size:12px; color:#8A93A6; line-height:1.7; margin:8px 0 0;">${window.t('tutorAd.statsPrivacy', '觀看人數：同一部裝置每日只計一次。為保障學生私隱，少於 5 人的類別會合併為「其他」，只顯示百分比。')}</p>`;
  };

  window.renderTutorAdsTab = async function() {
    const panel = document.getElementById('tutor-ads-panel');
    if (!panel || !window.currentUser) return;
    const isAdmin = typeof window.isCurrentUserAdmin === 'function' && window.isCurrentUserAdmin();
    if (window.currentUser.role !== 'tutor' || (window.tutorAdsEnabled !== true && !isAdmin)) {
      panel.innerHTML = `<div class="card"><p style="text-align:center; color:#888; padding:20px;">${window.t('tutorAd.notOpen', '地區補習廣告暫未開放')}</p></div>`;
      return;
    }
    panel.innerHTML = `<div class="card"><p style="text-align:center; color:#999; padding:20px;">${window.t('qa.loading', '載入中…')}</p></div>`;
    tadStatsOpen = null;
    let reqs = [], myAds = [];
    try {
      const [rSnap, aSnap] = await Promise.all([
        window.fs.getDocs(window.fs.query(window.fs.collection(window.db, 'tutorAdRequests'), window.fs.where('tutorUid', '==', window.currentUser.uid))),
        window.fs.getDocs(window.fs.query(window.fs.collection(window.db, 'tutorAds'), window.fs.where('tutorUid', '==', window.currentUser.uid))),
      ]);
      reqs = rSnap.docs.map((d) => Object.assign({ id: d.id }, d.data())).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      myAds = aSnap.docs.map((d) => Object.assign({ id: d.id }, d.data())).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    } catch (e) { /* 讀唔到就當冇 */ }
    const todayIso = new Date().toISOString().slice(0, 10);
    const adCat = (a) => !a.active ? 'off' : (a.endDate && a.endDate < todayIso ? 'ended' : (a.startDate && a.startDate > todayIso ? 'scheduled' : 'live'));
    const catText = { off: window.t('tutorAd.adOff', '已停用'), ended: window.t('tutorAd.adEnded', '已完結'), scheduled: window.t('tutorAd.adScheduled', '未開始'), live: window.t('tutorAd.adLive', '刊登中') };
    const catColor = { off: ['#F3DCD9', '#8A2F2F'], ended: ['#EEF1F6', '#6B7894'], scheduled: ['#FBEBD3', '#8A5A12'], live: ['var(--brand-100)', 'var(--brand-700)'] };
    const pill = (txt, c) => `<span style="font-size:11px; font-weight:bold; padding:2px 8px; border-radius:999px; background:${c[0]}; color:${c[1]}; white-space:nowrap;">${txt}</span>`;
    const totViews = myAds.reduce((t, a) => t + Number(a.views || 0), 0);
    const totClicks = myAds.reduce((t, a) => t + Number(a.clicks || 0), 0);
    const liveN = myAds.filter((a) => adCat(a) === 'live').length;
    const pendingN = reqs.filter((r) => r.status === 'pending').length;
    const kpi = (n, l) => `<div class="tm-stat" style="flex:1; min-width:110px; background:#fff; border:1px solid var(--brand-200);"><div class="tm-stat-num">${n}</div><div class="tm-stat-label">${l}</div></div>`;
        const adsHtml = myAds.length ? myAds.map((a) => {
      const v = Number(a.views || 0), c = Number(a.clicks || 0), cat = adCat(a);
      const img = /^https:\/\//i.test(a.imageUrl || '') ? a.imageUrl : '';
      return `<div style="border:1px solid var(--brand-200); border-radius:12px; padding:12px; background:#FBFCFE;">
        <div style="display:flex; gap:12px; flex-wrap:wrap; align-items:flex-start;">
          ${img ? `<img src="${escapeHtmlLocal(img)}" alt="" style="width:180px; max-width:100%; aspect-ratio:2/1; object-fit:cover; border-radius:8px; background:#EEF1F6;">` : ''}
          <div style="flex:1; min-width:200px;">
            <div style="display:flex; justify-content:space-between; gap:8px; align-items:center;"><b style="color:var(--brand-800); font-size:15px;">${escapeHtmlLocal(a.title || '')}</b>${pill(catText[cat], catColor[cat])}</div>
            <div style="font-size:12px; color:#7A8499; margin-top:2px;">${escapeHtmlLocal(a.startDate || '—')} ~ ${escapeHtmlLocal(a.endDate || '—')}</div>
            <div style="display:flex; gap:16px; margin-top:8px; flex-wrap:wrap;">
              ${[[v, window.t('tutorAd.views', '曝光次數')], [c, window.t('tutorAd.clicks', '點擊次數')], [v ? (c / v * 100).toFixed(1) + '%' : '—', window.t('tutorAd.ctr', '點擊率')]].map(([n, l]) => `<div><div style="font-size:18px; font-weight:800; color:var(--brand-800);">${n}</div><div style="font-size:11px; color:#7A8499;">${l}</div></div>`).join('')}
            </div>
            <button class="btn btn-outline" type="button" style="font-size:12px; padding:4px 10px; margin-top:8px;" onclick="window.toggleTutorAdStats('${a.id}')">${window.t('tutorAd.viewStats', '查看詳細數據')}</button>
          </div>
        </div>
        <div id="tad-stats-${a.id}" style="display:none;"></div>
      </div>`;
    }).join('') : `<p style="font-size:13px; color:#8A93A6;">${window.t('tutorAd.noAds', '你暫時未有刊登中的廣告。提交申請並獲批准後，廣告及成效數據會在這裏顯示。')}</p><div><button type="button" class="btn btn-primary" style="font-size:13px;" onclick="window.setTutorAdsTab('apply')">${window.t('tutorAd.tabApply', '申請廣告')}</button></div>`;
    const statusText = (r) => r.status === 'approved' ? window.t('tutorAd.statusApproved', '已批准') : (r.status === 'rejected' ? window.t('tutorAd.statusRejected', '未獲批准') : window.t('tutorAd.statusPending', '審批中'));
    const statusColor = (r) => r.status === 'approved' ? catColor.live : (r.status === 'rejected' ? catColor.off : catColor.scheduled);
    const reqsHtml = reqs.length ? `<div style="display:flex; flex-direction:column; gap:8px;">${reqs.map((r) => `
      <div style="border:1px solid #E3E7EF; border-radius:10px; padding:10px 12px; font-size:13px;">
        <div style="display:flex; justify-content:space-between; gap:8px; align-items:center;"><b style="color:var(--brand-800);">${escapeHtmlLocal(r.title)}</b>${pill(statusText(r), statusColor(r))}</div>
        <div style="font-size:12px; color:#7A8499; margin-top:2px;">${r.createdAt ? new Date(r.createdAt).toLocaleDateString('zh-HK') : ''}　${window.t('tutorAd.monthsOpt', '{n} 個月').replace('{n}', r.months || 1)}　${escapeHtmlLocal((r.districts || []).map((d) => (window.translateDistrictName ? window.translateDistrictName(d) : d)).join('、'))}</div>
        ${r.status === 'rejected' && r.rejectReason ? `<div style="color:#8a2f2f; margin-top:4px;">${window.t('feat.s11', '原因：')}${escapeHtmlLocal(r.rejectReason)}</div>` : ''}
        ${r.status === 'pending' ? `<button class="btn btn-outline" style="font-size:12px; padding:2px 8px; margin-top:6px;" onclick="window.withdrawTutorAdRequest('${r.id}')">${window.t('tutorAd.withdraw', '撤回申請')}</button>` : ''}
      </div>`).join('')}</div>` : `<p style="font-size:13px; color:#8A93A6;">${window.t('tutorAd.noReqs', '未有申請記錄')}</p>`;
    const L = 'class="tp-label"';
    const profileContact = '';
    const formHtml = pendingN ? `<p style="font-size:13px; color:#6B7894;">${window.t('tutorAd.onePending', '你已有一個審批中的申請，處理後才可以再提交。')}</p>` : `
      <p style="font-size:13px; color:#6B7894; line-height:1.7; margin:0 0 10px;">${window.t('tutorAd.intro', '廣告會顯示在所選地區的溫習排行榜、教材中心、溫習室大廳、溫習室內及 Study with me 橫額，並標明「廣告」。提交後我們會聯絡你確認刊登日期及費用。')}</p>
      <div style="display:flex; flex-direction:column; gap:12px;">
        <div><label ${L}>${window.t('tutorAd.fTitle', '廣告標題 *')}</label><input id="tad-title" class="input-field" maxlength="40"></div>
        <div><label ${L}>${window.t('tutorAd.fBody', '內容（最多 120 字）')}</label><textarea id="tad-body" class="input-field" rows="2" maxlength="120"></textarea></div>
        <div><label ${L}>${window.t('tutorAd.fContact', '聯絡方式 *')}</label><input id="tad-contact" class="input-field" maxlength="60" value="${escapeHtmlLocal(profileContact)}"></div>
        <div><label ${L}>${window.t('tutorAd.fLink', '連結（可留空，必須以 https:// 開頭）')}</label><input id="tad-link" class="input-field" maxlength="300" placeholder="https://"><p class="tp-hint">${window.t('tutorAd.linkHint', '填寫連結後，廣告會顯示「了解更多」按鈕；廣告亦會顯示「查看導師」按鈕，直接打開你的導師頁面。')}</p></div>
        <div><label ${L}>${window.t('tutorAd.fDistricts', '顯示地區 *')}</label><div id="tad-districts-picker"></div><input type="hidden" id="tad-districts" value=""></div>
        <div><label ${L}>${window.t('tutorAd.fMonths', '刊登月數 *')}</label>
          <select id="tad-months" class="input-field" style="max-width:200px;">${[1, 2, 3, 6, 12].map((m) => `<option value="${m}">${window.t('tutorAd.monthsOpt', '{n} 個月').replace('{n}', m)}</option>`).join('')}</select></div>
        <p class="tp-hint" style="margin:0;">${window.t('tutorAd.imageHint', '廣告圖片（橫向 2:1，建議 1200 × 600 像素）請於我們聯絡你時提供。')}</p>
        <div><button class="btn btn-primary" type="button" id="tad-submit" onclick="window.submitTutorAdRequest()">${window.t('tutorAd.submit', '提交廣告申請')}</button></div>
      </div>`;
    const tabBtn = (k, label, n) => `<button type="button" class="room-subject-tab-btn${tadTab === k ? ' active' : ''}" id="tad-tabbtn-${k}" onclick="window.setTutorAdsTab('${k}')" style="flex:1; text-align:center;">${label}${n ? `<span style="margin-left:6px; font-size:11px; font-weight:bold; padding:0 7px; border-radius:999px; background:#E0A52B; color:#fff;">${n}</span>` : ''}</button>`;
    const pane = (k, title, body) => `<div id="tad-pane-${k}" class="card" style="${tadTab === k ? '' : 'display:none;'}"><div style="font-size:16px; font-weight:800; color:var(--brand-800); margin-bottom:10px;">${title}</div>${body}</div>`;
    panel.innerHTML = `
      ${window.tutorAdsEnabled !== true ? `<div class="card" style="background:#FFF7E6; color:#8a6d1f; font-size:13px;">${window.t('tutorAd.adminPreview', '（管理員預覽，未對導師開放）')}</div>` : ''}
      <div class="card" style="background:transparent; box-shadow:none; padding:0;"><div class="tm-stats" style="display:flex; gap:10px; flex-wrap:wrap;">
        ${kpi(liveN, window.t('tutorAd.adLive', '刊登中'))}${kpi(pendingN, window.t('tutorAd.statusPending', '審批中'))}${kpi(totViews, window.t('tutorAd.views', '曝光次數'))}${kpi(totClicks, window.t('tutorAd.clicks', '點擊次數'))}
      </div></div>
      <div style="display:flex; gap:6px; margin:4px 0 12px;">
        ${tabBtn('ads', window.t('tutorAd.myAdsTitle', '我的廣告'), 0)}${tabBtn('reqs', window.t('tutorAd.reqsTitle', '申請記錄'), pendingN)}${tabBtn('apply', window.t('tutorAd.tabApply', '申請廣告'), 0)}
      </div>
      ${pane('ads', window.t('tutorAd.myAdsTitle', '我的廣告'), `<div style="display:flex; flex-direction:column; gap:10px;">${adsHtml}</div>`)}
      ${pane('reqs', window.t('tutorAd.reqsTitle', '申請記錄'), reqsHtml)}
      ${pane('apply', window.t('tutorAd.title', '申請地區補習廣告'), formHtml)}`;
    if (!pendingN) {
      // 預設帶入導師檔案的電話及任教區域
      try {
        const tSnap = await window.fs.getDoc(window.fs.doc(window.db, 'tutors', window.currentUser.uid));
        const t = tSnap.exists() ? tSnap.data() : {};
        const c = document.getElementById('tad-contact');
        if (c && !c.value && t.publicContact) c.value = t.publicContact;
        const dh = document.getElementById('tad-districts');
        if (dh && !dh.value && Array.isArray(t.districts)) dh.value = t.districts.join('、');
      } catch (e) {}
      if (typeof window.renderRegDistrictPicker === 'function') window.renderRegDistrictPicker('tad-districts-picker', 'tad-districts');
    }
  };
  // 舊名稱保留（其他地方仍可能呼叫）
  window.renderTutorAdRequestSection = function() { return window.renderTutorAdsTab(); };

  window.submitTutorAdRequest = async function() {
    const val = (id) => (document.getElementById(id) ? document.getElementById(id).value.trim() : '');
    const title = val('tad-title');
    const contact = val('tad-contact');
    const linkUrl = val('tad-link');
    const districts = val('tad-districts').split('、').map((x) => x.trim()).filter(Boolean);
    if (!title) { window.showToast(window.t('tutorAd.needTitle', '請填寫廣告標題'), '⚠️'); return; }
    if (!contact) { window.showToast(window.t('tutorAd.needContact', '請填寫聯絡方式'), '⚠️'); return; }
    if (linkUrl && !/^https:\/\/[^\s"'<>`]+$/i.test(linkUrl)) { window.showToast(window.t('tutorAd.badLink', '連結必須以 https:// 開頭'), '⚠️'); return; }
    if (!districts.length) { window.showToast(window.t('reg.needTutorDistrict', '請至少選擇一個任教區域'), '⚠️'); return; }
    const btn = document.getElementById('tad-submit');
    if (btn) btn.disabled = true;
    try {
      await window.fs.addDoc(window.fs.collection(window.db, 'tutorAdRequests'), {
        tutorUid: window.currentUser.uid,
        tutorName: String(window.currentUser.username || '').slice(0, 30),
        title, body: val('tad-body'), contact, linkUrl, districts,
        months: parseInt(val('tad-months'), 10) || 1,
        status: 'pending',
        createdAt: Date.now(),
      });
      window.showToast(window.t('tutorAd.submitted', '已提交廣告申請，我們會盡快聯絡你'), '');
      tadTab = 'reqs';
      window.renderTutorAdRequestSection();
    } catch (err) {
      window.showToast(window.friendlyErrorText ? window.friendlyErrorText(err) : (err.message || err), '❌');
      if (btn) btn.disabled = false;
    }
  };

  window.withdrawTutorAdRequest = async function(id) {
    if (!(await window.appConfirm(window.t('tutorAd.confirmWithdraw', '確定撤回這個廣告申請？')))) return;
    try {
      await window.fs.deleteDoc(window.fs.doc(window.db, 'tutorAdRequests', id));
      window.renderTutorAdRequestSection();
    } catch (err) {
      window.showToast(window.friendlyErrorText ? window.friendlyErrorText(err) : (err.message || err), '❌');
    }
  };

  window.saveTutorProfile = async function() {
    const val = (id) => (document.getElementById(id) ? document.getElementById(id).value : '');
    const displayName = val('tp-name').trim();
    if (!displayName) { window.showToast(window.t('tutorProf.needName', '請填寫導師稱呼'), '⚠️'); return; }
    const subjects = val('tp-subjects').split('、').map((x) => x.trim()).filter(Boolean).slice(0, 3);
    if (subjects.length === 0) { window.showToast(window.t('core.selectAtLeastOneTeachSubject', '請至少填寫一個想教的科目'), '⚠️'); return; }
    const districts = val('tp-districts').split('、').map((x) => x.trim()).filter(Boolean);
    const teachOnline = val('tp-online') === 'yes';
    if (districts.length === 0 && !teachOnline) { window.showToast(window.t('reg.needTutorDistrict', '請至少選擇一個任教區域'), '⚠️'); return; }
    const instagram = val('tp-ig').trim().replace(/^@/, '');
    const phone = val('tp-contact').trim();
    if (phone && !/^\+?[0-9 ]{8,15}$/.test(phone)) { window.showToast(window.t('tutorProf.badPhone', '請輸入正確的電話號碼（最少 8 位數字）'), '⚠️'); return; }
    if (!/^[A-Za-z0-9._]{3,30}$/.test(instagram)) { window.showToast(window.t('reg.needTutorIg3', '請填寫正確的 Instagram ID（最少 3 個字元，只可包含英文字母、數字、句號及底線）'), '⚠️'); return; }
    const btn = document.getElementById('tp-save-btn');
    if (btn) btn.disabled = true;
    try {
      const res = await window.callCloudFunction('updateTutorProfile', { displayName, bio: val('tp-bio').trim(), subjects, districts, teachOnline, instagram, publicContact: phone, showInstagram: !!(document.getElementById('tp-show-ig') && document.getElementById('tp-show-ig').checked) });
      window.showToast(res && res.instagramChanged
        ? window.t('tutorProf.savedIgChanged', '已儲存。我們會經 Instagram 重新核實你的新帳戶。')
        : window.t('tutorProf.saved', '已儲存導師檔案'), '');
      window.renderTutorProfileTab();
      if (typeof window.renderTutorHomeOverview === 'function') window.renderTutorHomeOverview();
    } catch (err) {
      window.showToast(window.friendlyErrorText ? window.friendlyErrorText(err) : (err.message || err), '❌');
    } finally {
      if (btn) btn.disabled = false;
    }
  };

  window.renderTutorMaterialsTab = async function() {
    const onTutorPath = !!(window.currentUser && (window.currentUser.accountType === 'tutor' || window.currentUser.role === 'tutor'));
    if (!onTutorPath || !window.db || !window.fs) return;

    const pendingPanel = document.getElementById('tutor-materials-pending-panel');
    const approvedPanel = document.getElementById('tutor-materials-approved-panel');

    if (window.currentUser.role === 'tutor') {
      // 已經批核：顯示返正常嘅科目／課題／教材管理介面
      if (pendingPanel) pendingPanel.style.display = 'none';
      if (approvedPanel) approvedPanel.style.display = 'block';
      loadTutorSubjects();
      renderTutorMatStats();
      return;
    }

    // 未批核（或者已被拒）：唔顯示管理介面，改為顯示審批狀態
    if (approvedPanel) approvedPanel.style.display = 'none';
    const statsBoxPending = document.getElementById('tutor-mat-stats');
    if (statsBoxPending) statsBoxPending.innerHTML = '';
    if (!pendingPanel) return;
    pendingPanel.style.display = 'block';
    pendingPanel.innerHTML = ('<p style="text-align:center; color:#999; padding:20px;">' + window.t('tutor.s1', '正在查詢申請狀態…') + '</p>');
    try {
      const snap = await window.fs.getDoc(window.fs.doc(window.db, 'tutorApplications', window.currentUser.uid));
      if (!snap.exists()) {
        pendingPanel.innerHTML = `
          <div style="text-align:center; padding:20px;">
            <div style="font-size:40px; margin-bottom:8px;"></div>
            <p style="font-size:14px; color:#666;">${window.t('tutor.s2', '找不到導師申請紀錄，請重新提交申請。')}</p>
            <button class="btn btn-primary" type="button" style="margin-top:10px;" onclick="window.openTutorApplyModal()">${window.t('tutor.s3', '重新申請')}</button>
          </div>
        `;
        return;
      }
      const app = snap.data();
      if (app.status === 'pending') {
        // v1.255.0：審批中頁面——顯示三個步驟的進度
        const igDone = app.instagramVerified === true;
        const step = (done, active, title, desc) => `
          <div style="display:flex; gap:12px; align-items:flex-start; text-align:left; padding:10px 0;">
            <div style="flex-shrink:0; width:28px; height:28px; border-radius:50%; display:flex; align-items:center; justify-content:center; font-weight:700; font-size:14px; ${done ? 'background:var(--brand-500); color:#fff;' : (active ? 'border:2px solid var(--brand-500); color:var(--brand-600);' : 'border:2px solid #D5DAE3; color:#A0A7B5;')}">${done ? '✓' : ''}</div>
            <div>
              <div style="font-size:15px; font-weight:700; color:${done || active ? 'var(--brand-800)' : '#A0A7B5'};">${title}</div>
              ${desc ? `<div style="font-size:13px; color:#6B7894; margin-top:2px; line-height:1.6;">${desc}</div>` : ''}
            </div>
          </div>`;
        const igDesc = igDone
          ? window.t('tutorPend.igDone', '已確認你的 Instagram 帳戶。')
          : window.t('tutorPend.igWaiting', '我們會經 Instagram 向 @{ig} 傳送確認訊息，請留意收件匣及「訊息請求」。').replace('{ig}', escapeHtmlLocal(app.instagram || ''));
        pendingPanel.innerHTML = `
          <div style="padding:20px 16px; max-width:440px; margin:0 auto;">
            <h3 style="font-size:17px; font-weight:bold; color:var(--brand-800); margin-bottom:4px; text-align:center;">${window.t('tutor.s4', '導師申請審批中')}</h3>
            <p style="font-size:13px; color:#6B7894; text-align:center; margin-bottom:14px;">${window.t('tutorPend.sub', '批准後，這裡會變成教材管理後台。')}</p>
            ${step(true, false, window.t('tutorPend.step1', '已提交申請'), '')}
            ${app.instagram ? step(igDone, !igDone, window.t('tutorPend.step2', 'Instagram 身份核實'), igDesc) : ''}
            ${step(false, igDone || !app.instagram, window.t('tutorPend.step3', '管理員批核'), window.t('tutorPend.step3d', '批核結果會在這裡顯示。'))}
          </div>
        `;
      } else if (app.status === 'rejected') {
        pendingPanel.innerHTML = `
          <div style="text-align:center; padding:30px 16px;">
            <div style="font-size:44px; margin-bottom:10px;"></div>
            <h3 style="font-size:17px; font-weight:bold; color:var(--brand-800); margin-bottom:6px;">${window.t('tutor.s6', '導師申請未獲批准')}</h3>
            ${app.rejectionReason ? `<p style="font-size:14px; color:#8a2f2f; background:#FBEAEA; border-radius:8px; padding:8px 10px; max-width:360px; margin:0 auto 10px;">${window.t('feat.s11', '原因：')}${escapeHtmlLocal(app.rejectionReason)}</p>` : ''}
            <button class="btn btn-primary" type="button" onclick="window.openTutorApplyModal()">${window.t('tutor.s3', '重新申請')}</button>
          </div>
        `;
      } else {
        pendingPanel.innerHTML = `
          <div style="text-align:center; padding:30px 16px;">
            <div style="font-size:44px; margin-bottom:10px;"></div>
            <p style="font-size:14px; color:#666;">${window.t('tutor.s7', '您的導師申請已經批核，請重新登入以更新帳戶狀態。')}</p>
          </div>
        `;
      }
    } catch (err) {
      pendingPanel.innerHTML = `<p style="text-align:center; color:#c0392b; font-size:13px;">${window.t('tutor.applyStatusFailed', '查詢申請狀態失敗：')}${escapeHtmlLocal(err.message || err)}</p>`;
    }
  };

  // v1.259.0：管理教材頁首數據（科目、已上架教材、學生預覽、導師頁瀏覽）
  // 讀取完成先一次過顯示，唔會先出 0 再跳數字
  async function renderTutorMatStats() {
    const box = document.getElementById('tutor-mat-stats');
    const u = window.currentUser;
    if (!box || !u) return;
    try {
      const [notesSnap, subjSnap, tutorSnap] = await Promise.all([
        window.fs.getDocs(window.fs.query(window.fs.collection(window.db, 'tutorNotes'), window.fs.where('tutorUid', '==', u.uid))),
        window.fs.getDocs(window.fs.query(window.fs.collection(window.db, 'tutorSubjects'), window.fs.where('tutorUid', '==', u.uid))),
        window.fs.getDoc(window.fs.doc(window.db, 'tutors', u.uid)).catch(() => null),
      ]);
      const notes = notesSnap.docs.map((d) => d.data());
      const published = notes.filter((n) => n.status === 'published').length;
      const previews = notes.reduce((sum, n) => sum + (Number(n.previewCount) || 0), 0);
      const views = tutorSnap && tutorSnap.exists() ? Number(tutorSnap.data().profileViews || 0) : 0;
      const cell = (num, label) => `<div class="tm-stat"><div class="tm-stat-num">${num}</div><div class="tm-stat-label">${label}</div></div>`;
      box.innerHTML = cell(subjSnap.size, window.t('tutorHome.subjects', '科目'))
        + cell(published, window.t('tutorMat.statPublished', '已上架教材'))
        + cell(previews, window.t('tutorStats.totalPreviews', '教材預覽次數'))
        + cell(views, window.t('tutorStats.profileViews', '導師頁瀏覽次數'));
    } catch (e) {
      box.innerHTML = '';
    }
  }

  // 右邊冇教材可以顯示時嘅提示（例如未有科目／未有課題）
  function showTutorNotesPlaceholder(msg, fullWidth) {
    const ph = document.getElementById('tutor-notes-placeholder');
    if (!ph) return;
    if (!msg) { ph.style.display = 'none'; return; }
    ph.textContent = msg;
    ph.style.gridColumn = fullWidth ? '1 / -1' : '';
    ph.style.display = 'block';
  }

  // ===================== 科目 =====================
  function loadTutorSubjects() {
    if (subjectsUnsub) subjectsUnsub();
    const q = window.fs.query(
      window.fs.collection(window.db, 'tutorSubjects'),
      window.fs.where('tutorUid', '==', window.currentUser.uid),
      window.fs.orderBy('createdAt', 'asc')
    );
    subjectsUnsub = window.fs.onSnapshot(q, (snapshot) => {
      tutorSubjects = snapshot.docs;
      if (selectedSubjectId && !tutorSubjects.some((d) => d.id === selectedSubjectId)) {
        selectedSubjectId = null;
        selectedTopicId = null;
      }
      renderTutorSubjectTabsUI();
      if (!selectedSubjectId && tutorSubjects.length > 0) {
        window.selectTutorSubject(tutorSubjects[0].id);
      } else if (!selectedSubjectId) {
        document.getElementById('tutor-topics-card').style.display = 'none';
        document.getElementById('tutor-notes-card').style.display = 'none';
        showTutorNotesPlaceholder(window.t('tutor.s8', '還未有任何科目，點擊「＋ 新增科目」開始。'), true);
      }
    }, (err) => {
      const el = document.getElementById('tutor-subject-tabs');
      if (el) el.innerHTML = `<p style="color:#c0392b; font-size:13px;">${window.t('tutor.loadSubjectsFailed', '載入科目失敗：')}${escapeHtmlLocal(err.message || err)}</p>`;
    });
  }

  function renderTutorSubjectTabsUI() {
    const container = document.getElementById('tutor-subject-tabs');
    if (!container) return;
    if (tutorSubjects.length === 0) {
      container.innerHTML = '';
      return;
    }
    container.innerHTML = tutorSubjects.map((d) => {
      const s = d.data();
      const active = d.id === selectedSubjectId;
      return `<button type="button" class="tm-subject-tab${active ? ' active' : ''}" onclick="window.selectTutorSubject('${d.id}')">${escapeHtmlLocal(window.translateSubjectName ? window.translateSubjectName(s.name) : s.name)}</button>`;
    }).join('');
  }

  window.selectTutorSubject = function(subjectId) {
    selectedSubjectId = subjectId;
    selectedTopicId = null;
    renderTutorSubjectTabsUI();
    document.getElementById('tutor-topics-card').style.display = 'block';
    document.getElementById('tutor-notes-card').style.display = 'none';
    // v1.258.0：切換科目時即刻清走上一科嘅課題，等新資料讀到先顯示（唔會閃舊內容）
    tutorTopics = [];
    const topicTabs = document.getElementById('tutor-topic-tabs');
    if (topicTabs) topicTabs.innerHTML = '<p style="font-size:13px; color:#999; padding:4px 6px;">' + window.t('qa.loading', '載入中…') + '</p>';
    showTutorNotesPlaceholder('', false);
    loadTutorTopics(subjectId);
  };

  // HKDSE 常見科目清單（核心＋選修），揀「其他」先出現自訂文字輸入
  // 格——用固定清單嚟揀，避免各導師自己隨意打字令同一科出現唔同名
  // 稱（例如「Maths」「數學」「Math」混雜），方便日後學生瀏覽篩選。
  // ⚠️ 掛喺 window 度：app-core.js（註冊表格）同 app-features.js（事後
  // 補交導師申請）嘅 renderTutorSubjectChipPicker() 都要用返同一份
  // HKDSE 科目清單，等成個 app 入面所有「想教的科目」揀嘅嘢都一致。
  const TUTOR_DSE_SUBJECTS = window.TUTOR_DSE_SUBJECTS = [
    '中國語文', '英國語文', '數學（必修部分）', '數學延伸部分單元一（M1）', '數學延伸部分單元二（M2）',
    '公民與社會發展',
    '中國歷史', '歷史', '地理', '經濟', '企業、會計與財務概論（BAFS）', '倫理與宗教',
    '中國文學', '英語文學',
    '物理', '化學', '生物',
    '資訊及通訊科技', '健康管理與社會關懷', '科技與生活', '設計與應用科技', '旅遊與款待',
    '視覺藝術', '音樂', '體育',
    '其他（自行輸入）',
  ];

  // v1.255.0：新增科目只可揀導師登記的任教學科（最多 3 科，可在「導師檔案」修改）
  window.openTutorAddSubjectModal = async function() {
    const select = document.getElementById('tutor-add-subject-select');
    let allowed = [];
    try {
      const tSnap = await window.fs.getDoc(window.fs.doc(window.db, 'tutors', window.currentUser.uid));
      allowed = (tSnap.exists() && Array.isArray(tSnap.data().subjectsIntended)) ? tSnap.data().subjectsIntended : [];
    } catch (e) { allowed = []; }
    const existing = new Set(tutorSubjects.map((d) => d.data().name));
    const options = allowed.filter((s) => !existing.has(s));
    if (options.length === 0) {
      window.showToast(window.t('tutor.allSubjectsAdded', '已新增全部任教學科。如要教其他科目，請先在「導師檔案」修改任教學科。'), '');
      return;
    }
    if (select) {
      select.innerHTML = options.map((s) => `<option value="${escapeHtmlLocal(s)}">${escapeHtmlLocal(window.translateSubjectName ? window.translateSubjectName(s) : s)}</option>`).join('');
      select.value = options[0];
    }
    const customInput = document.getElementById('tutor-add-subject-custom');
    if (customInput) customInput.value = '';
    window.onTutorAddSubjectSelectChange();
    window.openModal('modal-tutor-add-subject');
  };

  window.onTutorAddSubjectSelectChange = function() {
    const select = document.getElementById('tutor-add-subject-select');
    const wrap = document.getElementById('tutor-add-subject-custom-wrap');
    if (!select || !wrap) return;
    wrap.style.display = select.value === '其他（自行輸入）' ? 'block' : 'none';
  };

  window.confirmTutorAddSubject = async function() {
    const select = document.getElementById('tutor-add-subject-select');
    let name = select ? select.value : '';
    if (name === '其他（自行輸入）') {
      name = (document.getElementById('tutor-add-subject-custom').value || '').trim();
    }
    if (!name) { window.showToast(window.t('tutor.s9', '請填寫科目名稱'), '⚠️'); return; }
    try {
      const ref = await window.fs.addDoc(window.fs.collection(window.db, 'tutorSubjects'), {
        tutorUid: window.currentUser.uid,
        name: name.slice(0, 30),
        createdAt: Date.now(),
      });
      window.closeModal('modal-tutor-add-subject');
      window.selectTutorSubject(ref.id);
      window.showToast(window.t('tutor.s10', '已新增科目'), '✅');
    } catch (err) {
      window.showToast(window.t('tutor.s11', '新增科目失敗：') + (err.message || err), '❌');
    }
  };

  window.getSelectedTutorSubjectId = function() { return selectedSubjectId; };
  window.getSelectedTutorTopicId = function() { return selectedTopicId; };

  window.deleteTutorSubject = async function(subjectId) {
    if (!subjectId) { window.showToast(window.t('tutor.s12', '請先選擇一個科目'), '⚠️'); return; }
    const topicsSnap = await window.fs.getDocs(window.fs.query(
      window.fs.collection(window.db, 'tutorTopics'),
      window.fs.where('subjectId', '==', subjectId)
    ));
    if (!topicsSnap.empty) {
      window.showToast(window.t('tutor.s13', '這個科目底下還有課題，請先刪除全部課題'), '⚠️');
      return;
    }
    if (!(await window.appConfirm(window.t('tutor.confirmDeleteSubject', '確定刪除這個科目？')))) return;
    try {
      await window.fs.deleteDoc(window.fs.doc(window.db, 'tutorSubjects', subjectId));
      window.showToast(window.t('tutor.s14', '已刪除科目'), '✅');
    } catch (err) {
      window.showToast(window.t('tutor.s15', '刪除失敗：') + (err.message || err), '❌');
    }
  };

  // ===================== 課題 =====================
  function loadTutorTopics(subjectId) {
    if (topicsUnsub) topicsUnsub();
    const q = window.fs.query(
      window.fs.collection(window.db, 'tutorTopics'),
      window.fs.where('subjectId', '==', subjectId),
      window.fs.orderBy('createdAt', 'asc')
    );
    topicsUnsub = window.fs.onSnapshot(q, (snapshot) => {
      tutorTopics = snapshot.docs;
      if (selectedTopicId && !tutorTopics.some((d) => d.id === selectedTopicId)) {
        selectedTopicId = null;
      }
      renderTutorTopicTabsUI();
      if (!selectedTopicId && tutorTopics.length > 0) {
        window.selectTutorTopic(tutorTopics[0].id);
      } else if (!selectedTopicId) {
        document.getElementById('tutor-notes-card').style.display = 'none';
        showTutorNotesPlaceholder(window.t('tutor.s16', '這個科目還未有任何課題，點擊「＋ 新增課題」開始。'), false);
      }
    }, (err) => {
      const el = document.getElementById('tutor-topic-tabs');
      if (el) el.innerHTML = `<p style="color:#c0392b; font-size:13px;">${window.t('tutor.loadTopicsFailed', '載入課題失敗：')}${escapeHtmlLocal(err.message || err)}</p>`;
    });
  }

  function renderTutorTopicTabsUI() {
    const container = document.getElementById('tutor-topic-tabs');
    if (!container) return;
    if (tutorTopics.length === 0) {
      container.innerHTML = ('<p style="font-size:13px; color:#999; padding:4px 6px;">' + window.t('tutorMat.noTopics', '未有課題') + '</p>');
      return;
    }
    container.innerHTML = tutorTopics.map((d) => {
      const t = d.data();
      const active = d.id === selectedTopicId;
      return `<button type="button" class="tm-topic-item${active ? ' active' : ''}" onclick="window.selectTutorTopic('${d.id}')">${escapeHtmlLocal(t.name)}</button>`;
    }).join('');
  }

  window.selectTutorTopic = function(topicId) {
    selectedTopicId = topicId;
    renderTutorTopicTabsUI();
    showTutorNotesPlaceholder('', false);
    const topicDoc = tutorTopics.find((d) => d.id === topicId);
    const headingEl = document.getElementById('tutor-notes-heading');
    if (headingEl) headingEl.textContent = topicDoc ? (topicDoc.data().name || '') : '';
    const countEl = document.getElementById('tutor-notes-count');
    if (countEl) countEl.textContent = '';
    const gridEl = document.getElementById('tutor-notes-grid');
    if (gridEl) gridEl.innerHTML = '';
    document.getElementById('tutor-notes-card').style.display = 'block';
    document.getElementById('tutor-note-upload-panel').style.display = 'none';
    loadTutorNotes(topicId);
  };

  window.promptCreateTutorTopic = async function() {
    if (!selectedSubjectId) { window.showToast(window.t('tutor.s12', '請先選擇一個科目'), '⚠️'); return; }
    const name = ((await window.appPrompt(window.t('tutor.newTopicPrompt', '新課題名稱（例如：三角函數）：'), '')) || '').trim();
    if (!name) return;
    try {
      const ref = await window.fs.addDoc(window.fs.collection(window.db, 'tutorTopics'), {
        tutorUid: window.currentUser.uid,
        subjectId: selectedSubjectId,
        name: name.slice(0, 30),
        createdAt: Date.now(),
      });
      window.selectTutorTopic(ref.id);
      window.showToast(window.t('tutor.s17', '已新增課題'), '✅');
    } catch (err) {
      window.showToast(window.t('tutor.s18', '新增課題失敗：') + (err.message || err), '❌');
    }
  };

  window.deleteTutorTopic = async function(topicId) {
    if (!topicId) { window.showToast(window.t('tutor.s19', '請先選擇一個課題'), '⚠️'); return; }
    const notesSnap = await window.fs.getDocs(window.fs.query(
      window.fs.collection(window.db, 'tutorNotes'),
      window.fs.where('topicId', '==', topicId),
      window.fs.where('tutorUid', '==', window.currentUser.uid)
    ));
    if (!notesSnap.empty) {
      window.showToast(window.t('tutor.s20', '這個課題底下還有教材，請先刪除全部教材'), '⚠️');
      return;
    }
    if (!(await window.appConfirm(window.t('tutor.confirmDeleteTopic', '確定刪除這個課題？')))) return;
    try {
      await window.fs.deleteDoc(window.fs.doc(window.db, 'tutorTopics', topicId));
      window.showToast(window.t('tutor.s21', '已刪除課題'), '✅');
    } catch (err) {
      window.showToast(window.t('tutor.s15', '刪除失敗：') + (err.message || err), '❌');
    }
  };

  // ===================== 主頁：導師「已上架教材」數目 =====================
  // 導師主頁唔再顯示溫習時數／積分，改為顯示粉絲數（沿用現成嘅
  // followerCount）同呢個「已上架教材」數目。查詢淨係帶 tutorUid 呢
  // 個篩選條件（唔加 status），因為 firestore.rules 嘅 tutorNotes 讀取
  // 規則係 tutorUid==自己 OR status=='published' 二揀一就roK——淨係帶
  // tutorUid 已經滿足第一支，唔使煩多一個 composite index；已上架嘅
  // 數目喺前端用 status==='published' 篩返出嚟就得。
  window.loadTutorHomeMaterialsCount = async function() {
    const el = document.getElementById('home-stat-materials');
    if (!el || !window.currentUser || !window.db || !window.fs) return;
    try {
      const snap = await window.fs.getDocs(window.fs.query(
        window.fs.collection(window.db, 'tutorNotes'),
        window.fs.where('tutorUid', '==', window.currentUser.uid)
      ));
      const publishedCount = snap.docs.filter((d) => d.data().status === 'published').length;
      el.innerText = publishedCount;
    } catch (err) {
      console.error('讀取導師已上架教材數目失敗:', err);
    }
  };

  // ===================== 教材（PDF 筆記） =====================
  function loadTutorNotes(topicId) {
    if (notesUnsub) notesUnsub();
    // ⚠️ 一定要連 tutorUid 都一齊帶落 query（唔淨係 topicId），因為
    // firestore.rules 嘅 tutorNotes 讀取規則係按每份文件嘅內容判斷
    // （status=='published' 或者 tutorUid== 自己），對於「列表」查詢，
    // Firestore 要求規則嘅條件一定要由 query 本身嘅篩選條件保證到，
    // 唔會逐份文件咁check——冇帶埋 tutorUid 呢個條件嘅話，Firestore
    // 會直接拒絕成個 query（Missing or insufficient permissions），
    // 唔理個 collection 入面實際上有冇文件都一樣。呢度「管理教材」
    // 本身就淨係應該顯示自己嘅教材，所以帶埋呢個篩選條件完全合理。
    const q = window.fs.query(
      window.fs.collection(window.db, 'tutorNotes'),
      window.fs.where('topicId', '==', topicId),
      window.fs.where('tutorUid', '==', window.currentUser.uid),
      window.fs.orderBy('createdAt', 'asc')
    );
    notesUnsub = window.fs.onSnapshot(q, (snapshot) => {
      // 排序：Firestore query 本身跟 createdAt 排（唔使加新 composite index），
      // 但如果導師用「拖曳排序」自訂過順序，文件會有 order 呢個欄位，
      // 呢度就喺前端用 order（有嘅話）覆蓋返 createdAt 嚟排，兩者並存。
      tutorNotes = snapshot.docs.slice().sort((a, b) => {
        const da = a.data(), db_ = b.data();
        const oa = typeof da.order === 'number' ? da.order : da.createdAt;
        const ob = typeof db_.order === 'number' ? db_.order : db_.createdAt;
        return oa - ob;
      });
      renderTutorNotesGridUI();
    }, (err) => {
      const el = document.getElementById('tutor-notes-grid');
      if (el) el.innerHTML = `<p style="color:#c0392b; font-size:13px;">${window.t('tutor.loadNotesFailed', '載入教材失敗：')}${escapeHtmlLocal(err.message || err)}</p>`;
    });
  }

  const NOTE_STATUS_LABEL = {
    draft: '上傳中',
    awaiting_preview_selection: '待選擇預覽頁',
    published: '已上架',
    delisted: '已下架（導師停權）',
    removed: '已下架',
  };

  function buildTutorNoteCardHtml(docSnap, dragEnabled) {
    const n = docSnap.data();
    const id = docSnap.id;
    // v1.259.0：狀態改用翻譯字典，卡片重新排版（縮圖＋狀態標籤、標題、價錢、操作列）
    const statusLabel = window.t('tutorMat.status.' + n.status, NOTE_STATUS_LABEL[n.status] || n.status || '');
    const dragAttrs = dragEnabled
      ? `draggable="true" data-note-id="${id}" ondragstart="window.handleTutorNoteDragStart(event)" ondragover="window.handleTutorNoteDragOver(event)" ondrop="window.handleTutorNoteDrop(event)" ondragend="window.handleTutorNoteDragEnd(event)"`
      : `data-note-id="${id}"`;
    const pagesText = n.pageCount ? (n.pageCount + window.t('tutor.s23', ' 頁')) : window.t('tutor.s24', '頁數計算中…');
    const previewText = n.previewPages && n.previewPages.length ? window.t('tutor.s25', '　預覽頁：') + n.previewPages.join(', ') : '';
    const btn = (label, onclick, cls) => `<button type="button" class="btn ${cls || 'btn-outline'}" onclick="${onclick}">${label}</button>`;
    return `
      <div class="tm-note-card" style="${dragEnabled ? 'cursor:grab;' : ''}" ${dragAttrs}>
        <div class="tm-note-thumb">
          <div id="tutor-note-thumb-${id}" class="tutor-note-thumb" style="width:100%; height:100%; display:flex; align-items:center; justify-content:center;">
            <span style="font-size:11px; color:#A7B0C2;">${window.t('tutor.s30', '縮圖載入中…')}</span>
          </div>
          <span class="tm-note-pill ${escapeHtmlLocal(n.status || '')}">${escapeHtmlLocal(statusLabel)}</span>
          ${dragEnabled ? ('<span class="tm-note-drag" title="' + window.t('tutor.s22', '拖曳可調整排序') + '">⠿</span>') : ''}
        </div>
        <div class="tm-note-body">
          <div class="tm-note-title">${escapeHtmlLocal(n.title)}</div>
          ${n.description ? `<div class="tm-note-desc">${escapeHtmlLocal(n.description)}</div>` : ''}
          <div class="tm-note-row">
            <span class="tm-note-price">${centsToDollarStr(n.priceCents)}</span>
            <span class="tm-note-meta">${pagesText}</span>
          </div>
          ${previewText ? `<div class="tm-note-meta">${previewText.trim()}</div>` : ''}
          ${n.status === 'published' ? `<div class="tm-note-meta">${window.t('tutorStats.notePreviews', '學生預覽 {n} 次').replace('{n}', Number(n.previewCount || 0))}</div>` : ''}
          <div class="tm-note-actions">
            ${n.fullStoragePath ? btn(window.t('tutor.s26', '預覽整份文件'), `window.previewTutorNoteFull('${id}')`) : ''}
            ${n.status === 'published' && n.previewStoragePath ? btn(window.t('tutor.s27', '預覽（學生視角）'), `window.previewTutorNoteStudentView('${id}')`) : ''}
            ${n.status === 'awaiting_preview_selection' || n.status === 'published' ? btn(window.t('tutor.s28', '選擇預覽頁'), `window.openTutorPreviewPicker('${id}', ${n.pageCount || 0})`) : ''}
            ${n.status === 'draft' ? btn(window.t('tutor.s29', '重試讀取頁數'), `window.retryRegisterTutorNote('${id}')`) : ''}
            ${btn(window.t('qa.edit', '編輯'), `window.promptEditTutorNote('${id}')`)}
            <button type="button" class="tm-link-danger" style="margin-left:auto;" onclick="window.deleteTutorNoteConfirm('${id}')">${window.t('qa.delete', '刪除')}</button>
          </div>
        </div>
      </div>
    `;
  }

  // ---------- 拖曳排序（多過一份教材先啟用） ----------
  // 做法：拖曳完成之後，將目前排列順序寫返做每份教材嘅 order 欄位
  // （用 10 為單位隔開，方便將來插入），寫入 Firestore 之後 onSnapshot
  // 會自動重新排序、重新 render，唔使自己手動搬 DOM。
  let dragNoteId = null;

  window.handleTutorNoteDragStart = function(ev) {
    dragNoteId = ev.currentTarget.getAttribute('data-note-id');
    ev.currentTarget.style.opacity = '0.5';
    ev.dataTransfer.effectAllowed = 'move';
  };

  window.handleTutorNoteDragOver = function(ev) {
    ev.preventDefault();
    ev.dataTransfer.dropEffect = 'move';
  };

  window.handleTutorNoteDragEnd = function(ev) {
    ev.currentTarget.style.opacity = '';
  };

  window.handleTutorNoteDrop = async function(ev) {
    ev.preventDefault();
    const targetId = ev.currentTarget.getAttribute('data-note-id');
    if (!dragNoteId || dragNoteId === targetId) return;

    const ids = tutorNotes.map((d) => d.id);
    const fromIdx = ids.indexOf(dragNoteId);
    const toIdx = ids.indexOf(targetId);
    if (fromIdx === -1 || toIdx === -1) return;

    ids.splice(toIdx, 0, ids.splice(fromIdx, 1)[0]);

    // 先喺前端即時重排一次（樂觀更新，畫面即時反映），寫入 Firestore
    // 成功之後 onSnapshot 會再確認返一次順序
    tutorNotes.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
    renderTutorNotesGridUI();

    try {
      await Promise.all(ids.map((id, idx) =>
        window.fs.updateDoc(window.fs.doc(window.db, 'tutorNotes', id), { order: (idx + 1) * 10 })
      ));
    } catch (err) {
      window.showToast(window.t('tutor.s31', '儲存排序失敗：') + (err.message || err), '❌');
    }
  };

  // 導師預覽：分兩個掣，一個開「整份PDF」（fullStoragePath，只有導師本人／admin睇到），
  // 一個開「學生視角」（previewStoragePath，即係公開嗰幾頁預覽PDF，同學生實際見到嘅一樣）。
  // ⚠️ 原本用 <iframe src="PDF網址"> 靠瀏覽器內建 PDF viewer 顯示，但
  // 手機（尤其 iOS Safari）嗰個內建viewer塞喺iframe入面嗰陣，揭頁唔
  // 穩定，淨係睇到第一頁。改用 pdf.js（index.html 引入嘅
  // window.pdfjsLib）自己讀PDF、自己將每一頁畫落<canvas>，自己控制
  // 「上一頁／下一頁」，桌面同手機行為完全一致。
  function findTutorNoteDocById(noteId) {
    return tutorNotes.find((d) => d.id === noteId) || null;
  }

  let pdfPreviewDoc = null;   // 而家個modal入面開緊嘅 pdf.js document
  let pdfPreviewPage = 1;     // 而家顯示緊第幾頁

  async function renderPdfPreviewPage(pageNum) {
    if (!pdfPreviewDoc) return;
    const page = await pdfPreviewDoc.getPage(pageNum);
    const canvas = document.getElementById('pdf-preview-canvas');
    const wrap = document.getElementById('pdf-preview-canvas-wrap');
    if (!canvas || !wrap) return;
    const targetWidth = Math.max(wrap.clientWidth - 24, 200);
    const baseViewport = page.getViewport({ scale: 1 });
    const scale = targetWidth / baseViewport.width;
    const viewport = page.getViewport({ scale });
    const ctx = canvas.getContext('2d');
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    await page.render({ canvasContext: ctx, viewport }).promise;
    pdfPreviewPage = pageNum;
    const label = document.getElementById('pdf-preview-page-label');
    if (label) label.innerText = pageNum + ' / ' + pdfPreviewDoc.numPages;
  }

  window.pdfPreviewPrevPage = function() {
    if (pdfPreviewDoc && pdfPreviewPage > 1) renderPdfPreviewPage(pdfPreviewPage - 1);
  };
  window.pdfPreviewNextPage = function() {
    if (pdfPreviewDoc && pdfPreviewPage < pdfPreviewDoc.numPages) renderPdfPreviewPage(pdfPreviewPage + 1);
  };

  // v1.256.1：經 Firebase SDK 直接讀取檔案內容（每次都按 storage.rules 檢查權限），
  // 唔再產生可以轉發俾其他人嘅永久下載連結
  // v1.257.1：已下載的檔案暫存喺記憶體（每份最多一次下載），再開即時顯示
  const pdfBytesCache = {};
  async function loadPdfDocFromStorage(storagePath) {
    if (!pdfBytesCache[storagePath]) {
      pdfBytesCache[storagePath] = window.storageApi.getBytes(window.storageApi.ref(window.storage, storagePath))
        .catch((e) => { delete pdfBytesCache[storagePath]; throw e; });
    }
    const bytes = await pdfBytesCache[storagePath];
    // pdf.js 會接管傳入嘅 buffer，所以每次俾一份複本
    return window.pdfjsLib.getDocument({ data: new Uint8Array(bytes).slice() }).promise;
  }

  async function showPdfPreviewModal(storagePath, titleText) {
    const titleEl = document.getElementById('pdf-preview-title');
    if (titleEl) titleEl.innerText = titleText;
    if (typeof window.openModal === 'function') window.openModal('modal-pdf-preview');
    const label = document.getElementById('pdf-preview-page-label');
    if (label) label.innerText = window.t('qa.loading', '載入中…');
    const loadingEl = document.getElementById('pdf-preview-loading');
    const canvasEl = document.getElementById('pdf-preview-canvas');
    if (canvasEl) { canvasEl.width = 0; canvasEl.height = 0; canvasEl.style.visibility = 'hidden'; }
    if (loadingEl) loadingEl.style.display = 'flex';
    try {
      await window.ensurePdfJs();
      pdfPreviewDoc = await loadPdfDocFromStorage(storagePath);
      await renderPdfPreviewPage(1);
      if (loadingEl) loadingEl.style.display = 'none';
      if (canvasEl) canvasEl.style.visibility = '';
    } catch (err) {
      // ⚠️ 呢度最常見嘅失敗原因唔係檔案本身有問題，而係 Firebase Storage
      // bucket 未開放俾呢個網站嘅 origin 跨域讀取（CORS）——pdf.js 一定
      // 要用 fetch() 攞成份 PDF 嘅原始資料先畫得落 canvas，冇開 CORS 嘅
      // 話瀏覽器會擋低，出返 "Failed to fetch"。呢個要喺 Firebase／GCP
      // 專案設定 Storage bucket CORS 先根治，唔係前端程式碼可以自己搞
      // 掂。喺未設定好之前，都要俾導師/學生繼續用得到功能，所以呢度會
      // 自動降級：關咗個彈出視窗，改為喺新分頁直接開個 PDF 網址（呢個
      // 純粹瀏覽器顯示 PDF，唔涉及 fetch()，唔會撞到 CORS）。
      // v1.256.1：唔再改用新分頁開啟（會露出可轉發的下載連結）
      console.error('PDF 預覽失敗:', err);
      if (loadingEl) loadingEl.style.display = 'none';
      if (canvasEl) canvasEl.style.visibility = '';
      window.closePdfPreviewModal();
      window.showToast(window.t('tutor.previewFailed', '暫時未能預覽檔案，請稍後再試'), '⚠️');
    }
  }

  window.closePdfPreviewModal = function() {
    pdfPreviewDoc = null; // 清空返，避免個PDF留喺記憶體度
    if (typeof window.closeModal === 'function') window.closeModal('modal-pdf-preview');
  };

  window.previewTutorNoteFull = async function(noteId) {
    const docSnap = findTutorNoteDocById(noteId);
    const n = docSnap && docSnap.data();
    if (!n || !n.fullStoragePath) { window.showToast(window.t('tutor.s33', '找不到這份教材的檔案'), '⚠️'); return; }
    showPdfPreviewModal(n.fullStoragePath, window.t('tutor.previewWholeTitle', '預覽整份文件：') + (n.title || ''));
  };

  window.previewTutorNoteStudentView = async function(noteId) {
    const docSnap = findTutorNoteDocById(noteId);
    const n = docSnap && docSnap.data();
    if (!n || !n.previewStoragePath) { window.showToast(window.t('tutorview.noPreviewSet', '這份教材尚未設定預覽頁'), '⚠️'); return; }
    showPdfPreviewModal(n.previewStoragePath, window.t('tutor.previewStudentTitle', '預覽（學生視角）：') + (n.title || ''));
  };

  // ===================== 「查看用戶資料卡」入面嘅導師教材列表（學生用） =====================
  // 學生喺「溫習資源」點開某位導師嘅資料卡（window.viewUserProfile()）
  // 嗰陣，如果對方係導師，就喺卡入面顯示佢已上架嘅 PDF 筆記，畀學生
  // 「瀏覽＋試睇」。試睇淨係讀 previewStoragePath（已經喺 storage.rules
  // 開放俾所有已登入用戶），唔會亦唔應該讀到 fullStoragePath（淨係
  // 導師本人／admin 先讀得到）。「購買」暫時仲未起（Phase D 先有真正
  // 嘅付款／購買紀錄），撳落去先顯示「開發中」提示，唔會扣任何嘢。
  window.renderTutorNotesInProfileCard = async function(tutorUid, wrapId) {
    const wrap = document.getElementById(wrapId || 'tutorview-notes-wrap');
    if (!wrap || !tutorUid || !window.db || !window.fs) return;
    try {
      const notesSnap = await window.fs.getDocs(window.fs.query(
        window.fs.collection(window.db, 'tutorNotes'),
        window.fs.where('tutorUid', '==', tutorUid),
        window.fs.where('status', '==', 'published')
      ));
      if (notesSnap.empty) {
        wrap.innerHTML = `<p style="font-size:13px; color:#999; text-align:center; padding:10px;">${window.t('tutorview.noMaterialsYet', '這位導師暫時未有已上架的教材')}</p>`;
        return;
      }

      const notes = notesSnap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => (typeof a.order === 'number' ? a.order : a.createdAt) - (typeof b.order === 'number' ? b.order : b.createdAt));

      // 教材文件本身淨係存咗 topicId，冇存埋課題名稱，呢度逐個獨立
      // topicId 攞多次 tutorTopics 文件嚟顯示返課題名（tutorTopics 對
      // 所有已登入用戶開放讀取，見 firestore.rules）
      const topicIds = [...new Set(notes.map((n) => n.topicId).filter(Boolean))];
      const topicNameMap = {};
      await Promise.all(topicIds.map(async (tid) => {
        try {
          const tSnap = await window.fs.getDoc(window.fs.doc(window.db, 'tutorTopics', tid));
          if (tSnap.exists()) topicNameMap[tid] = tSnap.data().name || '';
        } catch (e) { /* 讀唔到就唔顯示課題名，唔影響其他資訊顯示 */ }
      }));

      wrap.innerHTML = `
        <div style="display:flex; flex-direction:column; gap:8px;">
          ${notes.map((n) => `
            <div class="card" style="padding:10px 12px;">
              <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
                <div style="min-width:0;">
                  <div style="font-weight:700; font-size:14px; color:var(--brand-800); overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtmlLocal(n.title)}</div>
                  ${topicNameMap[n.topicId] ? `<div style="font-size:12px; color:#888; margin-top:2px;">${escapeHtmlLocal(topicNameMap[n.topicId])}</div>` : ''}
                </div>
                <div style="font-size:13px; color:#3F588F; font-weight:700; flex-shrink:0; white-space:nowrap;">${centsToDollarStr(n.priceCents)}</div>
              </div>
              <div style="display:flex; gap:6px; margin-top:8px;">
                ${n.previewStoragePath
                  ? `<button class="btn btn-outline" type="button" style="font-size:12px; padding:4px 10px; flex:1; justify-content:center;" onclick="window.previewPublicTutorNote('${n.id}')">${window.t('tutorview.preview', '預覽')}</button>`
                  : ''}
                <button class="btn btn-outline" type="button" style="font-size:12px; padding:4px 10px; flex:1; justify-content:center; opacity:.6;" onclick="window.showToast(window.t('tutorview.buyComingSoon', '購買功能仍在開發中，敬請期待'), '🚧')">${window.t('tutorview.buy', '購買')}</button>
              </div>
            </div>
          `).join('')}
        </div>
      `;
    } catch (err) {
      wrap.innerHTML = `<p style="font-size:13px; color:#c0392b;">${window.t('tutorview.loadMaterialsFailedTemplate', '載入教材失敗：{msg}').replace('{msg}', escapeHtmlLocal(err.message || err))}</p>`;
    }
  };

  // 學生「試睇」：直接由 Firestore 讀返呢份教材文件（唔靠 tutorNotes
  // 呢個模組內部快取，因為嗰個快取淨係喺導師管理緊自己教材嗰陣先有
  // 資料，學生睇緊第三方導師嘅教材時個快取係空嘅）
  window.previewPublicTutorNote = async function(noteId) {
    if (!noteId || !window.db || !window.fs) return;
    try {
      const snap = await window.fs.getDoc(window.fs.doc(window.db, 'tutorNotes', noteId));
      if (!snap.exists() || snap.data().status !== 'published') { window.showToast(window.t('tutorview.noteNotFound', '找不到這份教材'), '⚠️'); return; }
      const n = snap.data();
      if (!n.previewStoragePath) { window.showToast(window.t('tutorview.noPreviewSet', '這份教材尚未設定預覽頁'), '⚠️'); return; }
      showPdfPreviewModal(n.previewStoragePath, window.t('tutorview.previewTitlePrefix', '預覽：') + (n.title || ''));
      if (window.currentUser && n.tutorUid !== window.currentUser.uid) {
        countOnce('n:' + noteId, () => window.fs.updateDoc(window.fs.doc(window.db, 'tutorNotes', noteId), { previewCount: window.fs.increment(1) }).catch(() => {}));
      }
    } catch (err) {
      window.showToast(window.t('tutorview.openFileFailedTemplate', '開啟檔案失敗：{msg}').replace('{msg}', err.message || err), '❌');
    }
  };

  // ---------- 教材卡第一頁縮圖 ----------
  // 圖三要求：教材卡直接顯示PDF第一頁嘅縮圖，唔使撳「預覽整份文件」先
  // 見到。用 pdf.js 讀 fullStoragePath 嘅第一頁，畫落一個細嘅離屏
  // canvas，轉做 dataURL 塞入卡片入面嘅 <img>。用 thumbCache 做記憶體
  // 快取（key 係 storagePath），避免拖曳排序、切換課題嗰陣重新render
  // 成個grid時，同一份教材要重新讀多次PDF、重新畫多次。
  const thumbCache = {};

  async function loadTutorNoteThumbnails(docs) {
    try { await window.ensurePdfJs(); } catch (e) {
      console.warn(e);
      docs.forEach((d) => { const el = document.getElementById('tutor-note-thumb-' + d.id); if (el) el.innerHTML = ''; });
      return;
    }
    for (const docSnap of docs) {
      const n = docSnap.data();
      const id = docSnap.id;
      const el = document.getElementById('tutor-note-thumb-' + id);
      if (!el || !n.fullStoragePath) continue;
      if (thumbCache[n.fullStoragePath]) {
        el.innerHTML = `<img src="${thumbCache[n.fullStoragePath]}" style="width:100%; height:100%; object-fit:cover; object-position:top;" alt="">`;
        continue;
      }
      try {
        const pdfDoc = await loadPdfDocFromStorage(n.fullStoragePath);
        const page = await pdfDoc.getPage(1);
        const baseViewport = page.getViewport({ scale: 1 });
        const scale = 240 / baseViewport.width;
        const viewport = page.getViewport({ scale });
        const offCanvas = document.createElement('canvas');
        offCanvas.width = viewport.width;
        offCanvas.height = viewport.height;
        await page.render({ canvasContext: offCanvas.getContext('2d'), viewport }).promise;
        const dataUrl = offCanvas.toDataURL('image/jpeg', 0.8);
        thumbCache[n.fullStoragePath] = dataUrl;
        // 用戶可能喺載入緊期間已經切走課題／重排咗，重新check返個容器仲喺唔喺度
        const elAfter = document.getElementById('tutor-note-thumb-' + id);
        if (elAfter) elAfter.innerHTML = `<img src="${dataUrl}" style="width:100%; height:100%; object-fit:cover; object-position:top;" alt="">`;
      } catch (err) {
        // 同 showPdfPreviewModal() 嗰個 catch 一樣，最常見原因係 Storage
        // bucket 未開 CORS，唔係真係個檔案壞咗，所以呢度顯示中性嘅
        // 佔位圖示（📄）就算，唔使用「失敗」呢種會嚇親人嘅字眼——一旦
        // CORS 設定好，下次載入呢個分頁就會自動變返縮圖，唔使改碼。
        const elFail = document.getElementById('tutor-note-thumb-' + id);
        if (elFail) elFail.innerHTML = '';
      }
    }
  }

  function renderTutorNotesGridUI() {
    const container = document.getElementById('tutor-notes-grid');
    if (!container) return;
    const countEl = document.getElementById('tutor-notes-count');
    if (countEl) {
      const pub = tutorNotes.filter((d) => d.data().status === 'published').length;
      countEl.textContent = window.t('tutorMat.notesCount', '共 {n} 份教材，{p} 份已上架').replace('{n}', tutorNotes.length).replace('{p}', pub);
    }
    if (tutorNotes.length === 0) {
      container.innerHTML = ('<p style="font-size:13px; color:#999; grid-column:1/-1;">' + window.t('tutor.s35', '這個課題還未有任何教材，點擊「上傳教材」開始。') + '</p>');
      return;
    }
    const dragEnabled = tutorNotes.length > 1;
    container.innerHTML = tutorNotes.map((d) => buildTutorNoteCardHtml(d, dragEnabled)).join('');
    loadTutorNoteThumbnails(tutorNotes);
  }

  // ---------- 上傳流程 ----------
  window.openTutorNoteUploadForm = function() {
    if (!selectedTopicId) { window.showToast(window.t('tutor.s19', '請先選擇一個課題'), '⚠️'); return; }
    const panel = document.getElementById('tutor-note-upload-panel');
    if (!panel) return;
    panel.style.display = 'block';
    panel.innerHTML = `
      <h4 style="font-size:14px; font-weight:bold; color:var(--brand-800); margin-bottom:8px;">${window.t('tutor.s36', '上傳新教材')}</h4>
      <label style="font-size:13px; font-weight:bold; color:#555;">${window.t('tutormat.noteTitleLabel', '標題 *')}</label>
      <input id="tutor-note-title" class="input-field" type="text" maxlength="80" style="width:100%; margin-bottom:8px;" placeholder="${window.t('tutor.s37', '例如：三角函數重點筆記')}">
      <label style="font-size:13px; font-weight:bold; color:#555;">${window.t('tutormat.noteDescLabel', '簡介')}</label>
      <textarea id="tutor-note-desc" class="input-field" rows="2" maxlength="1000" style="width:100%; margin-bottom:8px; resize:vertical;" placeholder="${window.t('tutor.s38', '簡單介紹這份筆記的內容')}"></textarea>
      <label style="font-size:13px; font-weight:bold; color:#555;">${window.t('tutormat.notePriceLabel', '定價（港幣，最低 $10，只能為整數）*')}</label>
      <input id="tutor-note-price" class="input-field" type="number" min="10" step="1" style="width:100%; margin-bottom:8px;" placeholder="${window.t('tutor.s39', '例如：30')}">
      <label style="font-size:13px; font-weight:bold; color:#555;">${window.t('tutor.s40', 'PDF 檔案 *（上限 50MB）')}</label>
      <input id="tutor-note-file" type="file" accept="application/pdf" style="width:100%; margin-bottom:10px;">
      <p id="tutor-note-upload-progress" style="font-size:13px; color:#888; margin-bottom:8px;"></p>
      <div style="display:flex; gap:8px;">
        <button class="btn btn-outline" type="button" onclick="document.getElementById('tutor-note-upload-panel').style.display='none';">${window.t('common.cancel', '取消')}</button>
        <button class="btn btn-primary" type="button" id="tutor-note-upload-btn" onclick="window.submitTutorNoteUpload()">${window.t('tutor.s41', '送出')}</button>
      </div>
    `;
  };

  window.submitTutorNoteUpload = async function() {
    const title = (document.getElementById('tutor-note-title').value || '').trim();
    const description = (document.getElementById('tutor-note-desc').value || '').trim();
    const priceDollar = parseFloat(document.getElementById('tutor-note-price').value);
    const fileInput = document.getElementById('tutor-note-file');
    const file = fileInput.files && fileInput.files[0];
    const progressEl = document.getElementById('tutor-note-upload-progress');
    const btn = document.getElementById('tutor-note-upload-btn');

    if (!title) { window.showToast(window.t('tutor.s42', '請填寫標題'), '⚠️'); return; }
    // ⚠️ 定價一定要係 HKD$10 或以上嘅整數（唔可以有仙）——用
    // Number.isInteger() 驗證返個原始輸入係咪已經係整數，唔淨係四捨五
    // 入之後先啱，例如打 "10.5" 呢種都要擋低，唔可以靜雞雞變咗 $11。
    if (Number.isNaN(priceDollar) || !Number.isInteger(priceDollar) || priceDollar < 10) {
      window.showToast(window.t('tutor.s43', '定價必須為 $10 或以上的整數金額'), '⚠️');
      return;
    }
    if (!file) { window.showToast(window.t('tutor.s44', '請選擇 PDF 檔案'), '⚠️'); return; }
    if (file.type !== 'application/pdf') { window.showToast(window.t('tutor.s45', '只可以上傳 PDF 檔案'), '⚠️'); return; }
    if (file.size > 50 * 1024 * 1024) { window.showToast(window.t('tutor.s46', '檔案不可以超過 50MB'), '⚠️'); return; }

    const priceCents = Math.round(priceDollar * 100);
    if (btn) { btn.disabled = true; btn.innerText = window.t('tutor.s47', '處理中…'); }

    try {
      if (progressEl) progressEl.innerText = window.t('tutor.s48', '正在建立教材紀錄…');
      const beginResult = await window.callCloudFunction('beginTutorNoteUpload', {
        subjectId: selectedSubjectId,
        topicId: selectedTopicId,
        title,
        description,
        priceCents,
      });
      const noteId = beginResult.noteId;

      if (progressEl) progressEl.innerText = window.t('tutor.s49', '正在上傳 PDF 檔案…');
      const storagePath = `tutor_notes/${window.currentUser.uid}/${noteId}/full.pdf`;
      const fileRef = window.storageApi.ref(window.storage, storagePath);
      await window.storageApi.uploadBytes(fileRef, file, { contentType: 'application/pdf' });

      if (progressEl) progressEl.innerText = window.t('tutor.s50', '正在讀取頁數…');
      const registerResult = await window.callCloudFunction('registerTutorNoteUpload', { noteId });

      document.getElementById('tutor-note-upload-panel').style.display = 'none';
      window.showToast(window.t('tutor.s51', '教材上傳成功！請選擇預覽頁'), '✅');
      window.openTutorPreviewPicker(noteId, registerResult.pageCount);
    } catch (err) {
      window.showToast(window.t('tutor.s52', '上傳失敗：') + (err.message || err), '❌');
    } finally {
      if (btn) { btn.disabled = false; btn.innerText = window.t('tutor.s41', '送出'); }
    }
  };

  // PDF 檔案本身其實已經上傳成功（見「預覽整份文件」掣可以睇到），
  // 但登記頁數嗰步（registerTutorNoteUpload）唔一定同一次過成功
  // （例如網路波動、Cloud Function 一時逾時），呢種情況教材會卡喺
  // status:'draft'，冇任何一個掣可以再叫得郁——所以喺度加返一個
  // 「重試讀取頁數」，畀導師唔使刪走再重新上傳一次成個檔案。
  window.retryRegisterTutorNote = async function(noteId) {
    try {
      window.showToast(window.t('tutor.s53', '正在重試讀取頁數…'), '🔁');
      const registerResult = await window.callCloudFunction('registerTutorNoteUpload', { noteId });
      window.showToast(window.t('tutor.s54', '已成功讀取頁數，請選擇預覽頁'), '✅');
      window.openTutorPreviewPicker(noteId, registerResult.pageCount);
    } catch (err) {
      window.showToast(window.t('tutor.s55', '重試失敗：') + (err.message || err), '❌');
    }
  };

  // ---------- 揀預覽頁 ----------
  window.openTutorPreviewPicker = function(noteId, pageCount) {
    if (!pageCount || pageCount < 1) { window.showToast(window.t('tutor.s56', '這份教材還未完成頁數讀取，請稍後再試'), '⚠️'); return; }
    lastRegisteredNoteId = noteId;
    const panel = document.getElementById('tutor-note-upload-panel');
    if (!panel) return;

    const checkboxes = Array.from({ length: pageCount }, (_, i) => i + 1).map((p) => `
      <label style="display:inline-flex; align-items:center; gap:4px; font-size:13px; border:1px solid #E3EAF6; border-radius:6px; padding:4px 8px; margin:2px;">
        <input type="checkbox" value="${p}" class="tutor-preview-page-checkbox" onchange="window.enforceTutorPreviewPageLimit()"> ${window.t('tutor.pageNumTemplate', '第 {p} 頁').replace('{p}', p)}
      </label>
    `).join('');

    panel.style.display = 'block';
    panel.innerHTML = `
      <h4 style="font-size:14px; font-weight:bold; color:var(--brand-800); margin-bottom:6px;">${window.t('tutor.choosePreviewTemplate', '選擇預覽頁（最多 3 頁，共 {n} 頁）').replace('{n}', pageCount)}</h4>
      <p style="font-size:12px; color:#888; margin-bottom:8px;">${window.t('tutor.s57', '學生在購買前可以看到這幾頁的內容，請選擇最能夠展示筆記質素的頁數。')}</p>
      <div id="tutor-preview-page-list" style="max-height:220px; overflow-y:auto; margin-bottom:10px;">${checkboxes}</div>
      <div style="display:flex; gap:8px;">
        <button class="btn btn-outline" type="button" onclick="document.getElementById('tutor-note-upload-panel').style.display='none';">${window.t('tutor.s58', '稍後再選')}</button>
        <button class="btn btn-primary" type="button" id="tutor-preview-confirm-btn" onclick="window.confirmTutorPreviewPages()">${window.t('tutor.s59', '確認並發佈')}</button>
      </div>
    `;
  };

  window.enforceTutorPreviewPageLimit = function() {
    const boxes = Array.from(document.querySelectorAll('.tutor-preview-page-checkbox'));
    const checked = boxes.filter((b) => b.checked);
    if (checked.length > 3) {
      checked[checked.length - 1].checked = false;
      window.showToast(window.t('tutor.s60', '預覽頁最多只能選擇 3 頁'), '⚠️');
    }
  };

  window.confirmTutorPreviewPages = async function() {
    const pages = Array.from(document.querySelectorAll('.tutor-preview-page-checkbox'))
      .filter((b) => b.checked)
      .map((b) => parseInt(b.value, 10));
    if (pages.length === 0) { window.showToast(window.t('tutor.s61', '請至少選擇一頁作為預覽'), '⚠️'); return; }

    const btn = document.getElementById('tutor-preview-confirm-btn');
    if (btn) { btn.disabled = true; btn.innerText = window.t('tutor.s47', '處理中…'); }
    try {
      await window.callCloudFunction('selectTutorNotePreviewPages', { noteId: lastRegisteredNoteId, pages });
      document.getElementById('tutor-note-upload-panel').style.display = 'none';
      window.showToast(window.t('tutor.s62', '教材已經發佈！'), '🎉');
    } catch (err) {
      window.showToast(window.t('tutor.s63', '設定預覽頁失敗：') + (err.message || err), '❌');
    } finally {
      if (btn) { btn.disabled = false; btn.innerText = window.t('tutor.s59', '確認並發佈'); }
    }
  };

  // ---------- 編輯／刪除 ----------
  // 改用 modal-tutor-edit-note 表格式編輯（標題／簡介／定價），取代舊版
  // 一個接一個彈出嘅 prompt()，editingNoteId 記住而家編緊邊份教材。
  let editingNoteId = null;

  window.promptEditTutorNote = function(noteId) {
    const docSnap = tutorNotes.find((d) => d.id === noteId);
    if (!docSnap) return;
    const n = docSnap.data();
    editingNoteId = noteId;

    const titleEl = document.getElementById('tutor-edit-note-title');
    const descEl = document.getElementById('tutor-edit-note-desc');
    const priceEl = document.getElementById('tutor-edit-note-price');
    if (titleEl) titleEl.value = n.title || '';
    if (descEl) descEl.value = n.description || '';
    if (priceEl) priceEl.value = Math.round((n.priceCents || 0) / 100);

    if (typeof window.openModal === 'function') window.openModal('modal-tutor-edit-note');
  };

  window.confirmTutorEditNote = async function() {
    if (!editingNoteId) return;
    const titleEl = document.getElementById('tutor-edit-note-title');
    const descEl = document.getElementById('tutor-edit-note-desc');
    const priceEl = document.getElementById('tutor-edit-note-price');

    const newTitle = (titleEl && titleEl.value || '').trim();
    if (!newTitle) { window.showToast(window.t('tutor.s64', '請輸入標題'), '⚠️'); return; }
    const newPriceDollar = parseFloat(priceEl && priceEl.value);
    if (Number.isNaN(newPriceDollar) || !Number.isInteger(newPriceDollar) || newPriceDollar < 10) {
      window.showToast(window.t('tutor.s43', '定價必須為 $10 或以上的整數金額'), '⚠️');
      return;
    }

    try {
      await window.fs.updateDoc(window.fs.doc(window.db, 'tutorNotes', editingNoteId), {
        title: newTitle.slice(0, 80),
        description: ((descEl && descEl.value) || '').trim().slice(0, 1000),
        priceCents: Math.round(newPriceDollar * 100),
        updatedAt: Date.now(),
      });
      window.showToast(window.t('tutor.s65', '已更新教材資料'), '✅');
      if (typeof window.closeModal === 'function') window.closeModal('modal-tutor-edit-note');
      editingNoteId = null;
    } catch (err) {
      window.showToast(window.t('tutor.s66', '更新失敗：') + (err.message || err), '❌');
    }
  };

  window.deleteTutorNoteConfirm = async function(noteId) {
    if (!(await window.appConfirm(window.t('tutor.confirmDeleteNote', '確定刪除這份教材？已上傳的 PDF 檔案會一併刪除，這個操作無法復原。')))) return;
    try {
      await window.callCloudFunction('deleteTutorNote', { noteId });
      window.showToast(window.t('tutor.s67', '已刪除教材'), '🗑️');
    } catch (err) {
      window.showToast(window.t('tutor.s15', '刪除失敗：') + (err.message || err), '❌');
    }
  };
})();
