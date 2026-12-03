// ========================================================================
// 🌐 多語言切換（i18n）—— 第一階段：底層架構
// ========================================================================
// 呢份 Alvis 想要嘅功能分咗三個階段做（已經同 Alvis 傾好）：
//   第一階段（呢份檔案）：起好成套切換機制——字典、語言掣、記憶設定，
//                          淨係將側邊選單／header 呢類常用、少字嘅位
//                          示範性咁轉咗做用字典查字，其餘成個網站絕
//                          大部分文字暫時都仲係寫死喺 index.html／
//                          app-core.js／app-features.js／
//                          admin-panel.js／room-video.js／
//                          tutor-panel.js 入面，跟返而家嘅做法一律顯示
//                          繁體中文書面語——呢個係預期之內，日後每次
//                          有空就逐段搬多啲入嚟呢個字典，個網站識講嘅
//                          語言就會逐步變多，唔使一次過搬晒先可以用。
//   第二階段：English——會譯，交返 Alvis 睇一次啱唔啱用詞。
//   第三階段：廣東話口語（唔係現時嘅書面語）——由 Claude 起草，交 Alvis
//             把關先出街，因為呢個涉及語氣同用字判斷，唔淨係翻譯咁簡單。
//
// 用法（日後想將某段文字都納入呢一套切換機制，跟住做）：
//   1. 喺低下 I18N_DICT 度加一組新 key，例如：
//        'home.welcome': { 'zh-Hant': '你好，同學！', 'en': 'Hello!', 'yue': '' }
//      （'yue' 未有內容嘅話留空字串就得，t() 會自動退返用 'zh-Hant'。）
//   2. 兩種寫法揀一種：
//        a) 靜態文字（HTML 入面寫死嘅一句）：加 data-i18n="home.welcome"
//           屬性落個元素度，例如 <h2 data-i18n="home.welcome">你好，同學！</h2>
//           —— 屬性入面照舊留返現有嘅中文，等字典入面漏咗個 key 都唔會
//           開天窗，套語言切換嗰陣 applyAppLanguage() 會自動幫呢啲元素
//           換返啱嘅語言。
//        b) JS 入面組出嚟嘅文字（例如 template literal）：改用
//           window.t('home.welcome', '你好，同學！') 嚟攞，第二個參數
//           係「字典漏咗呢個 key 都好、都唔會開天窗」嘅保底文字。
//        c) <input placeholder="..."> 呢類位置（唔算 textContent）：
//           改加 data-i18n-placeholder="xxx" 屬性（唔係 data-i18n）。
//
// 呢個檔案要喺 app-features.js／app-core.js 之前載入（見 index.html
// 嘅 <script> 次序），等呢兩個檔案入面用到 window.t／
// window.applyAppLanguage 嗰陣，呢啲 function 已經存在。
(function () {
  window.SUPPORTED_LANGUAGES = ['zh-Hant', 'en', 'yue'];
  window.LANGUAGE_LABELS = { 'zh-Hant': '繁體中文', 'en': 'English', 'yue': '廣東話' };

  // ── HKDSE 科目英文名（跟教育局／考評局官方英文科目名）──
  // 呢份淨係俾「English」語言用：繁體中文／廣東話兩個語言版本嘅科目名
  // 一律維持原本嘅中文（Alvis 明確要求唔好改），科目名本身（見
  // tutor-panel.js 嘅 window.TUTOR_DSE_SUBJECTS）亦都繼續係中文，唔改
  // ——因為呢個陣列同時做緊「篩選用嘅資料值」（data-subject、Firestore
  // 存嘅 post.subjects 等），改咗會累壞晒篩選同已經存落資料庫嘅舊資料。
  // 呢度淨係喺「English」呢個語言先將顯示文字換做官方英文名，經
  // window.translateSubjectName() 呢個函數轉換，唔改任何底層資料值。
  window.DSE_SUBJECT_EN_NAMES = {
    '中國語文': 'Chinese Language',
    '英國語文': 'English Language',
    '數學（必修部分）': 'Mathematics Compulsory Part',
    '數學延伸部分單元一（M1）': 'Mathematics Extended Part Module 1 (M1)',
    '數學延伸部分單元二（M2）': 'Mathematics Extended Part Module 2 (M2)',
    '公民與社會發展': 'Citizenship and Social Development',
    '中國歷史': 'Chinese History',
    '歷史': 'History',
    '地理': 'Geography',
    '經濟': 'Economics',
    '企業、會計與財務概論（BAFS）': 'Business, Accounting and Financial Studies (BAFS)',
    '倫理與宗教': 'Ethics and Religious Studies',
    '中國文學': 'Chinese Literature',
    '英語文學': 'Literature in English',
    '物理': 'Physics',
    '化學': 'Chemistry',
    '生物': 'Biology',
    '資訊及通訊科技': 'Information and Communication Technology',
    '健康管理與社會關懷': 'Health Management and Social Care',
    '科技與生活': 'Technology and Living',
    '設計與應用科技': 'Design and Applied Technology',
    '旅遊與款待': 'Tourism and Hospitality Studies',
    '視覺藝術': 'Visual Arts',
    '音樂': 'Music',
    '體育': 'Physical Education',
    '其他（自行輸入）': 'Other (custom)',
  };

  // 將一個科目名（繁體中文原文）按目前語言轉做顯示用文字：English 先
  // 會查返上面嗰份官方英文名對照表，繁體中文／廣東話一律原文奉還。
  // 揾唔到對應英文名（例如導師自行輸入嘅自訂科目）就自動退返用原文，
  // 唔會開天窗。
  window.translateSubjectName = function (name) {
    if (window.getAppLanguage() === 'en' && window.DSE_SUBJECT_EN_NAMES[name]) {
      return window.DSE_SUBJECT_EN_NAMES[name];
    }
    return name;
  };

  // 將「現時年級」嘅原文值（中一 (S1)／中六 (S6 DSE)／大專/大學／
  // 其他自修生等，同登記／個人資料表格嗰個<select>嘅value一致）按目前
  // 語言轉做顯示文字。同科目名道理一樣：底層存落資料庫嘅值永遠維持
  // 原文（因為leaderboard「自修生/大專大學不適用」等邏輯要靠精確
  // 比對呢個字串，改咗會累壞判斷），淨係顯示文字跟語言轉；揾唔到
  // 對應key（例如舊資料或者未填寫）就自動退返原文，唔會開天窗。
  window.GRADE_VALUE_TO_I18N_KEY = {
    '中一 (S1)': 'profile.gradeS1',
    '中二 (S2)': 'profile.gradeS2',
    '中三 (S3)': 'profile.gradeS3',
    '中四 (S4)': 'profile.gradeS4',
    '中五 (S5)': 'profile.gradeS5',
    '中六 (S6 DSE)': 'profile.gradeS6',
    '大專/大學': 'profile.gradeTertiary',
    '其他自修生': 'profile.gradeOther',
  };
  window.translateGradeName = function (grade) {
    const key = window.GRADE_VALUE_TO_I18N_KEY[grade];
    if (key) return window.t(key, grade);
    return grade;
  };

  // 「喜愛學科」／「討厭學科」等可留白嘅個人資料欄位，留白嗰陣
  // app-core.js會存「無」呢個字落資料庫（唔係空字串）；顯示嗰陣淨係
  // 判斷`值 || 未填寫`係搵唔到「無」呢個情況嘅（因為「無」本身都係
  // truthy），所以呢度額外將「無」都當做未填寫處理，先會跟語言轉。
  window.displayOptionalFieldValue = function (val) {
    if (!val || val === '無') return window.t('common.notFilled', '未填寫');
    return val;
  };

  // ── 香港十八區英文名（跟政府憲報／區議會官方英文區名）── 同上面
  // 學科英文名系統道理一樣：繁體中文／廣東話一律維持原文，篩選用嘅
  // 資料值（<option value="...">、Firestore 存嘅 district 欄位）繼續係
  // 中文，唔改；淨係「English」語言先會將顯示文字換做官方英文區名，
  // 經 window.translateDistrictName() 轉換。
  window.HK_DISTRICT_EN_NAMES = {
    '中西區': 'Central and Western',
    '灣仔區': 'Wan Chai',
    '東區': 'Eastern',
    '南區': 'Southern',
    '油尖旺區': 'Yau Tsim Mong',
    '深水埗區': 'Sham Shui Po',
    '九龍城區': 'Kowloon City',
    '黃大仙區': 'Wong Tai Sin',
    '觀塘區': 'Kwun Tong',
    '葵青區': 'Kwai Tsing',
    '荃灣區': 'Tsuen Wan',
    '屯門區': 'Tuen Mun',
    '元朗區': 'Yuen Long',
    '北區': 'North',
    '大埔區': 'Tai Po',
    '沙田區': 'Sha Tin',
    '西貢區': 'Sai Kung',
    '離島區': 'Islands',
    // <optgroup> 分區標籤（香港島／九龍／新界）都用埋呢個函數轉，
    // 唔開多一份獨立對照表。
    '香港島': 'Hong Kong Island',
    '九龍': 'Kowloon',
    '新界': 'New Territories',
  };

  window.translateDistrictName = function (name) {
    if (window.getAppLanguage() === 'en' && window.HK_DISTRICT_EN_NAMES[name]) {
      return window.HK_DISTRICT_EN_NAMES[name];
    }
    return name;
  };

  // ── 翻譯字典（第一階段：淨係示範性咁做咗側邊選單／語言掣本身呢
  //    幾組，其餘留返第二／三階段陸續加）──
  window.I18N_DICT = {
    'nav.roomShort': { 'zh-Hant': '溫習室', 'en': 'Rooms', 'yue': '溫習室' },
    'nav.streamShort': { 'zh-Hant': '直播', 'en': 'Live', 'yue': '直播' },
    'nav.more': { 'zh-Hant': '更多', 'en': 'More', 'yue': '更多' },
    'nav.home': { 'zh-Hant': '主頁', 'en': 'Home', 'yue': '主頁' },
    'nav.room': { 'zh-Hant': '視訊溫習室', 'en': 'Study Rooms', 'yue': '視訊溫習室' },
    'nav.qa': { 'zh-Hant': '疑難解答區', 'en': 'Q&A', 'yue': '疑難解答區' },
    'nav.vip': { 'zh-Hant': '教材中心', 'en': 'Materials Hub', 'yue': '教材中心' },
    'nav.store': { 'zh-Hant': '時數扭蛋機', 'en': 'Gashapon', 'yue': '時數扭蛋機' },
    'nav.leaderboard': { 'zh-Hant': '溫習排行榜', 'en': 'Leaderboard', 'yue': '溫習排行榜' },
    'nav.social': { 'zh-Hant': '書伴廣場', 'en': 'Buddy Plaza', 'yue': '書伴廣場' },
    'nav.diary': { 'zh-Hant': '溫習日記', 'en': 'Study Diary', 'yue': '溫習日記' },
    'nav.verification': { 'zh-Hant': '學生身份驗證', 'en': 'Verification', 'yue': '學生身份驗證' },
    'nav.tutorMaterials': { 'zh-Hant': '管理教材', 'en': 'Manage Materials', 'yue': '管理教材' },
    'err.wrongCredential': { 'zh-Hant': '帳號 ID 或密碼不正確，請再試一次', 'en': 'Incorrect account ID or password. Please try again.', 'yue': '帳號 ID 或者密碼唔啱，請再試一次' },
    'err.tooManyRequests': { 'zh-Hant': '嘗試次數太多，請稍後再試', 'en': 'Too many attempts. Please try again later.', 'yue': '試咗太多次，請遲啲再試' },
    'err.network': { 'zh-Hant': '網絡連線出現問題，請檢查網絡後再試', 'en': 'Network problem. Please check your connection and try again.', 'yue': '網絡連線有問題，請檢查網絡再試' },
    'err.weakPassword': { 'zh-Hant': '密碼強度不足，請使用至少 8 個字元，並混合英文字母和數字', 'en': 'Password is too weak. Use at least 8 characters with letters and numbers.', 'yue': '密碼太弱，請用最少 8 個字元，夾埋英文字母同數字' },
    'err.idTaken': { 'zh-Hant': '這個帳號 ID 已經有人使用，請更換一個', 'en': 'This account ID is already taken. Please choose another.', 'yue': '呢個帳號 ID 已經有人用咗，請換過第個' },
    'err.userDisabled': { 'zh-Hant': '此帳戶已被停用，如有疑問請聯絡管理員', 'en': 'This account has been disabled. Please contact the administrator.', 'yue': '呢個帳戶已經停用，有疑問請聯絡管理員' },
    'err.recentLogin': { 'zh-Hant': '為保障帳戶安全，請先登出再重新登入，然後再試', 'en': 'For your security, please log out, log in again and retry.', 'yue': '為咗保障帳戶安全，請登出再重新登入，之後再試' },
    'err.permission': { 'zh-Hant': '沒有權限進行此操作，請重新登入後再試', 'en': 'You do not have permission to do this. Please log in again and retry.', 'yue': '冇權限做呢個操作，請重新登入再試' },
    'err.unknown': { 'zh-Hant': '系統暫時未能處理你的要求，請稍後再試', 'en': 'Something went wrong. Please try again later.', 'yue': '系統暫時處理唔到，請遲啲再試' },
    'nav.offTag': { 'zh-Hant': '已關閉', 'en': 'Off', 'yue': '已關閉' },
    'nav.featureOff': { 'zh-Hant': '此功能暫時關閉', 'en': 'This feature is temporarily unavailable', 'yue': '呢個功能暫時關閉咗' },
    'lang.switcher.title': { 'zh-Hant': '選擇語言', 'en': 'Choose Language', 'yue': '揀語言' },

    // ── 通用字眼（好多分頁都會用到，一次搬好，之後其他分頁轉換嗰陣
    //    可以直接重用返呢批 key，唔使逐頁重複做） ──
    'stream.fullscreen': { 'zh-Hant': '全螢幕', 'en': 'Full screen', 'yue': '全螢幕' },
    'stream.busyRoom': { 'zh-Hant': '你正在直播或觀看直播，請先離開直播再使用視訊溫習室', 'en': 'You are streaming or watching a stream. Please leave it before using the study room.', 'yue': '你而家直播緊或者睇緊直播，請先離開直播再用視訊溫習室' },
    'stream.busyStream': { 'zh-Hant': '你正在視訊溫習室，請先退出溫習室再使用直播', 'en': 'You are in a study room. Please leave it before using live streaming.', 'yue': '你而家喺視訊溫習室，請先退出溫習室再用直播' },
    'nav.stream': { 'zh-Hant': 'Study with me', 'en': 'Study with me', 'yue': 'Study with me' },
    'stream.ageTemplate': { 'zh-Hant': '年滿 {age} 歲方可開始直播。', 'en': 'You must be at least {age} to start a live stream.', 'yue': '要滿 {age} 歲先可以開直播。' },
    'stream.ageUnknownTemplate': { 'zh-Hant': '年滿 {age} 歲方可開始直播。你的帳戶未有出生年月資料，請電郵 support@concenmate.com 聯絡我們補填。', 'en': 'You must be at least {age} to start a live stream. Your account has no date of birth on record; please email support@concenmate.com to add it.', 'yue': '要滿 {age} 歲先可以開直播。你個帳戶未有出生年月，請電郵 support@concenmate.com 搵我哋補填。' },
    'stream.notOpen': { 'zh-Hant': '直播功能暫未開放', 'en': 'Study with me is not open yet', 'yue': '直播功能暫時未開放' },
    'common.cancel': { 'zh-Hant': '取消', 'en': 'Cancel', 'yue': '取消' },
    'common.confirm': { 'zh-Hant': '確定', 'en': 'OK', 'yue': '確定' },
    'common.save': { 'zh-Hant': '儲存', 'en': 'Save', 'yue': '儲存' },
    'common.close': { 'zh-Hant': '關閉', 'en': 'Close', 'yue': '閂返' },
    'common.loginFirst': { 'zh-Hant': '請先登入', 'en': 'Please log in first', 'yue': '要登入先得㗎' },
    'common.deleteFailed': { 'zh-Hant': '刪除失敗', 'en': 'Delete failed', 'yue': '刪除唔到' },
    'common.saveFailed': { 'zh-Hant': '儲存失敗', 'en': 'Save failed', 'yue': '儲存唔到' },
    'unit.minutes': { 'zh-Hant': '分鐘', 'en': ' min', 'yue': '分鐘' },
    'unit.hours': { 'zh-Hant': '小時', 'en': 'h ', 'yue': '小時' },
    'unit.goalDone': { 'zh-Hant': '（已完成）', 'en': ' (Done)', 'yue': '（已完成）' },

    // ── 主頁（第二／三階段：English 由 Claude 翻譯、廣東話口語由
    //    Claude 起草，兩者都仲要 Alvis 過目先算數，未過目之前先當
    //    草稿睇待） ──
    'home.greeting': { 'zh-Hant': '你好，', 'en': 'Hi, ', 'yue': '你好啊，' },
    'home.startStudyBtn': { 'zh-Hant': '開始溫習', 'en': 'Start studying', 'yue': '開始溫書' },
    'home.goalDoneSub': { 'zh-Hant': '今日目標已完成，做得好！', 'en': "Today's goal is done — well done!", 'yue': '今日目標完成咗，好叻！' },
    'home.goalLeftSubTemplate': { 'zh-Hant': '今日還差 {n} 分鐘達到目標', 'en': '{n} more minutes to reach today\'s goal', 'yue': '今日仲差 {n} 分鐘就達標' },
    'home.readyToStudy': { 'zh-Hant': '今日準備好溫習了嗎？', 'en': 'Ready to study today?', 'yue': '今日準備好未？可以開始溫書喇！' },
    'home.statHours': { 'zh-Hant': '本日時數', 'en': "Today's Time", 'yue': '今日溫咗幾耐' },
    'home.statPoints': { 'zh-Hant': '積分', 'en': 'Points', 'yue': '積分' },
    'home.statMaterials': { 'zh-Hant': '已上架教材', 'en': 'Materials Published', 'yue': '已上架教材' },
    'home.statStreak': { 'zh-Hant': '連續天', 'en': 'Day Streak', 'yue': '連續天數' },
    'home.statFollowers': { 'zh-Hant': '粉絲', 'en': 'Followers', 'yue': '粉絲' },
    'home.statFollowing': { 'zh-Hant': '追蹤中', 'en': 'Following', 'yue': '追蹤中' },
    'home.otterRenameTitle': { 'zh-Hant': '自訂我的水獺', 'en': 'Customize My Otter', 'yue': '自己整靚隻水獺' },
    'home.otterRenamePlaceholder': { 'zh-Hant': '輸入新名稱（最多 12 個字）', 'en': 'Enter a new name (up to 12 characters)', 'yue': '打個新名（最多12個字）' },
    'home.otterAvatarLabel': { 'zh-Hant': 'Ottie 貼圖（可選擇已收集的貼圖）', 'en': "Ottie's Sticker (choose from your collection)", 'yue': 'Ottie 貼圖（可以揀已經儲到嘅貼圖）' },
    'otter.stat.level': { 'zh-Hant': '等級', 'en': 'Level', 'yue': '等級' },
    'otter.stat.expRemaining': { 'zh-Hant': '升級所需 EXP', 'en': 'EXP to Level Up', 'yue': '升級所需 EXP' },
    'otter.stat.hours': { 'zh-Hant': '已累計時數', 'en': 'Total Hours', 'yue': '已累計時數' },
    'otter.stat.streak': { 'zh-Hant': '連續天數', 'en': 'Day Streak', 'yue': '連續天數' },
    'otter.stat.stickers': { 'zh-Hant': '圖鑑完成度', 'en': 'Collection', 'yue': '圖鑑完成度' },
    'home.primaryDesc': { 'zh-Hant': '與同學一起開鏡頭專注溫習賺積分', 'en': 'Study together on camera with classmates and earn points', 'yue': '同同學一齊開鏡頭專心溫書賺積分' },
    'home.joinNow': { 'zh-Hant': '立即加入', 'en': 'Join Now', 'yue': '即刻加入' },
    'home.todayGoal': { 'zh-Hant': '今日目標', 'en': "Today's Goal", 'yue': '今日目標' },
    'home.studyCalendar': { 'zh-Hant': '溫習日曆', 'en': 'Study Calendar', 'yue': '溫書日曆' },
    // {n} 係佔位符，實際數字由 renderStudyCalendar()（app-features.js）
    // 用 String.replace('{n}', ...) 塞入去；廣東話「總共」要擺喺數字
    // 前面（同繁體中文／English 慣常擺後面唔同），所以呢兩句改用完整
    // 樣板，唔再淨係換一個固定字尾。
    'home.streakTemplate': { 'zh-Hant': '{n} 連續', 'en': '{n} day streak', 'yue': '{n} 日連續' },
    'home.totalDaysTemplate': { 'zh-Hant': '{n} 總日數', 'en': '{n} total days', 'yue': '總共 {n} 日' },

    // ── 視訊溫習室（第三階段：English 由 Claude 翻譯、廣東話口語由
    //    Claude 起草，兩者都仲要 Alvis 過目先算數，未過目之前先當
    //    草稿睇待）。呢個分頁淨係轉咗頁面本身嘅固定文字／狀態標籤，
    //    邀請朋友／建立房間／舉報等彈出視窗仲未轉，留返下一階段。 ──
    'room.lobbyTitle': { 'zh-Hant': '公開溫習大廳', 'en': 'Public Study Lobby', 'yue': '公開溫習大廳' },
    'room.togglePool': { 'zh-Hant': '轉換溫習室', 'en': 'Switch Room Pool', 'yue': '轉換溫習室' },
    'room.createRoom': { 'zh-Hant': '+ 建立新溫習房', 'en': '+ Create New Room', 'yue': '+ 開間新溫習房' },
    'room.filterAll': { 'zh-Hant': '全部', 'en': 'All', 'yue': '全部' },
    'room.filterCore': { 'zh-Hant': '必修科目', 'en': 'Core Subjects', 'yue': '必修科目' },
    'room.filterElective': { 'zh-Hant': '選修科目', 'en': 'Elective Subjects', 'yue': '選修科目' },
    'room.filterOther': { 'zh-Hant': '其他', 'en': 'Other', 'yue': '其他' },
    'room.loadingRooms': { 'zh-Hant': '正在載入公開溫習室列表...', 'en': 'Loading public study rooms...', 'yue': '正在載入公開溫習室...' },
    'room.cameraOn': { 'zh-Hant': '開啟鏡頭', 'en': 'Turn On Camera', 'yue': '開鏡頭' },
    'room.cameraOff': { 'zh-Hant': '關閉鏡頭', 'en': 'Turn Off Camera', 'yue': '閂鏡頭' },
    'room.cameraStarting': { 'zh-Hant': '鏡頭啟動中...', 'en': 'Starting Camera...', 'yue': '開緊鏡頭...' },
    'room.micMuted': { 'zh-Hant': '已靜音', 'en': 'Muted', 'yue': '已靜音' },
    'room.bgNoise': { 'zh-Hant': '背景音', 'en': 'Ambient Sound', 'yue': '背景音' },
    'room.bgNoiseOff': { 'zh-Hant': '背景音：關閉', 'en': 'Ambient Sound: Off', 'yue': '背景音：關閉' },
    'room.whiteNoise': { 'zh-Hant': '白噪音', 'en': 'White Noise', 'yue': '白噪音' },
    'room.rain1': { 'zh-Hant': '雨聲 1', 'en': 'Rain 1', 'yue': '落雨聲 1' },
    'room.rain2': { 'zh-Hant': '雨聲 2', 'en': 'Rain 2', 'yue': '落雨聲 2' },
    'room.cafe1': { 'zh-Hant': '咖啡室環境聲 1', 'en': 'Cafe Ambience 1', 'yue': '咖啡室環境聲 1' },
    'room.cafe2': { 'zh-Hant': '咖啡室環境聲 2', 'en': 'Cafe Ambience 2', 'yue': '咖啡室環境聲 2' },
    'room.train1': { 'zh-Hant': '火車聲 1', 'en': 'Train 1', 'yue': '火車聲 1' },
    'room.train2': { 'zh-Hant': '火車聲 2', 'en': 'Train 2', 'yue': '火車聲 2' },
    'room.fullscreen': { 'zh-Hant': '全螢幕', 'en': 'Fullscreen', 'yue': '全螢幕' },
    'room.exitFullscreen': { 'zh-Hant': '退出全螢幕', 'en': 'Exit Fullscreen', 'yue': '退出全螢幕' },
    'room.leaveRoom': { 'zh-Hant': '退出房間', 'en': 'Leave Room', 'yue': '離開房間' },
    'room.studiedTime': { 'zh-Hant': '已溫習', 'en': 'Studied', 'yue': '溫咗' },
    'room.readyMsg': { 'zh-Hant': '溫習房已就緒！', 'en': 'Study room ready!', 'yue': '房間準備好喇！' },
    'room.clickToJoin': { 'zh-Hant': '請點擊上方「開啟鏡頭」加入 P2P 視訊互聯', 'en': 'Click "Turn On Camera" above to join the video call', 'yue': '撳返上面個「開鏡頭」，就可以加入視訊喇' },
    'room.hostFocusing': { 'zh-Hant': '房主專注中', 'en': 'Host Focusing', 'yue': '房主專注中' },
    'room.youAreHost': { 'zh-Hant': '你是房主', 'en': "You're the Host", 'yue': '你係房主' },
    'room.cameraLive': { 'zh-Hant': '鏡頭即時串流中', 'en': 'Camera Streaming Live', 'yue': '鏡頭直播緊' },
    'room.micOn': { 'zh-Hant': '已開啟麥克風', 'en': 'Microphone On', 'yue': '咪開咗' },
    'room.emojiReaction': { 'zh-Hant': '表情反應', 'en': 'Reactions', 'yue': '表情反應' },
    'room.waitingUser': { 'zh-Hant': '等待用家加入...', 'en': 'Waiting for someone to join...', 'yue': '等緊人加入...' },
    'room.inviteFriend': { 'zh-Hant': '邀請朋友', 'en': 'Invite Friend', 'yue': '叫朋友嚟' },
    'room.remoteWaitStream': { 'zh-Hant': '連線中...', 'en': 'Connecting...', 'yue': '連緊線...' },
    'room.remoteConnected': { 'zh-Hant': '已連線', 'en': 'Connected', 'yue': '連咗線' },
    'room.remoteLiveStream': { 'zh-Hant': '即時串流', 'en': 'Live', 'yue': '直播緊' },
    'room.remoteCameraOff': { 'zh-Hant': '對方鏡頭已關閉', 'en': "Their camera is off", 'yue': '對方閂咗鏡頭' },
    'room.otherUser': { 'zh-Hant': '其他用家', 'en': 'Other User', 'yue': '其他用家' },
    'room.hostBadge': { 'zh-Hant': '房主', 'en': 'Host', 'yue': '房主' },
    'room.viewProfile': { 'zh-Hant': '點擊查看資料／加好友', 'en': 'Click to view profile / add friend', 'yue': '撳吓睇資料／加好友' },
    'room.moreOptions': { 'zh-Hant': '更多選項', 'en': 'More Options', 'yue': '更多選項' },
    'room.transferHost': { 'zh-Hant': '轉移房主給他', 'en': 'Transfer Host To Them', 'yue': '轉個房主俾佢' },
    'room.kickUser': { 'zh-Hant': '將這位同學移出房間', 'en': 'Remove This Student', 'yue': '踢走呢位同學' },
    'room.reportUser': { 'zh-Hant': '舉報這位同學', 'en': 'Report This Student', 'yue': '舉報呢位同學' },
    // 咪掣／咪標籤嘅倒數狀態：{n} 係佔位符，實際倒數數字由
    // updateMicButtonUI()（room-video.js）用 String.replace('{n}', ...) 塞入去。
    'room.micCooldownBtn': { 'zh-Hant': '冷卻中 {n}', 'en': 'Cooling Down {n}', 'yue': '冷卻緊 {n}' },
    'room.micCooldownTag': { 'zh-Hant': '咪冷卻中 {n}', 'en': 'Mic Cooling Down {n}', 'yue': 'Mic 冷卻緊 {n}' },
    'room.micOnBtn': { 'zh-Hant': '已開咪{n}', 'en': 'Mic On{n}', 'yue': '開咗Mic{n}' },
    'room.micOnTag': { 'zh-Hant': '已開啟麥克風{n}', 'en': 'Microphone On{n}', 'yue': '開咗Mic{n}' },

    // ── 視訊溫習室內幾個彈窗／提示（第二階段補鑊：舉報、定時確認仍在
    // 學習、咪高風時限提示、房主退出選擇、溫習室密碼鎖、踢走／轉移
    // 房主嘅confirm()／toast()提示字，之前一直維持繁體中文寫死，而家
    // 一次過納入翻譯系統）。confirm()／toast()嗰幾個因為要塞人名／
    // 錯誤訊息，跟返其他地方嘅做法用「...Template」key＋{name}／
    // {error}佔位符，靠.replace()塞返實際值。 ──
    'room.reportTitle': { 'zh-Hant': '舉報用家', 'en': 'Report User', 'yue': '舉報用家' },
    'room.reportDesc': { 'zh-Hant': '舉報內容連同截圖只有管理員先看到，會用來審核是否需要停權處理。惡意亂舉報都會被追究。', 'en': 'Your report and screenshot are only visible to admins, and will be reviewed to decide if a suspension is needed. Malicious false reports will also be investigated.', 'yue': '舉報內容同截圖淨係管理員先睇到，會用嚟審核駛唔駛停權。亂咁舉報都會被追究㗎' },
    'room.reportTargetLabel': { 'zh-Hant': '被舉報用家：', 'en': 'Reported User: ', 'yue': '被舉報嘅用家：' },
    'room.reportScreenshotLabel': { 'zh-Hant': '已自動截取證據截圖（會一齊交給管理員）', 'en': 'Evidence screenshot auto-captured (will be sent to admins too)', 'yue': '自動截咗張證據截圖（會一齊交畀管理員）' },
    'room.reportScreenshotMissing': { 'zh-Hant': '目前無法取得對方畫面（可能對方鏡頭已關閉），舉報仍然會照常送出，管理員會依其他資料處理。', 'en': "Couldn't capture their camera right now (their camera may be off) — your report will still be submitted, and admins will review it using other information.", 'yue': '而家攞唔到對方畫面（可能對方閂咗鏡頭），舉報照樣會送出，管理員會用其他資料處理' },
    'room.reportReasonLabel': { 'zh-Hant': '舉報原因 *', 'en': 'Reason for Report *', 'yue': '舉報原因 *' },
    'room.reportReasonInappropriate': { 'zh-Hant': '不當／不雅行為', 'en': 'Inappropriate behaviour', 'yue': '不當／不雅行為' },
    'room.reportReasonHarassment': { 'zh-Hant': '言語騷擾／欺凌', 'en': 'Verbal harassment / bullying', 'yue': '言語騷擾／欺凌' },
    'room.reportReasonPrivateContact': { 'zh-Hant': '要求私下聯絡／索取個人資料', 'en': 'Asking to contact privately / requesting personal info', 'yue': '要求私下聯絡／攞個人資料' },
    'room.reportReasonOther': { 'zh-Hant': '其他', 'en': 'Other', 'yue': '其他' },
    'room.reportNotesLabel': { 'zh-Hant': '補充說明（選填）', 'en': 'Additional Notes (optional)', 'yue': '補充說明（唔填都得）' },
    'room.reportNotesPlaceholder': { 'zh-Hant': '想同管理員講的其他細節...', 'en': 'Any other details you want to tell the admins...', 'yue': '想同管理員講嘅其他細節...' },
    'room.reportSubmitBtn': { 'zh-Hant': '確認送出舉報', 'en': 'Submit Report', 'yue': '確認送出舉報' },
    'room.presenceCheckTitle': { 'zh-Hant': '你仍在學習嗎？', 'en': 'Are you still studying?', 'yue': '你仲係咪喺度溫緊書？' },
    'room.presenceCheckDesc': { 'zh-Hant': '為了確保積分／經驗值只會給予真正專注的同學，請在 5 分鐘內按一下確認。逾時未確認會暫停計分，直至你返回為止。', 'en': 'To make sure PTS and EXP only go to students who are genuinely focused, please confirm within 5 minutes. If you miss it, scoring will pause until you return.', 'yue': '為咗確保PTS同EXP淨係畀真係專注緊嘅同學，要喺5分鐘內撳一下確認。過咗時仲未確認就會暫停計分，直到你返返嚟為止' },
    'room.presenceCheckConfirmBtn': { 'zh-Hant': '是，我仍在學習', 'en': "Yes, I'm still studying", 'yue': '係呀，我仲喺度溫緊書' },
    'room.micLimitTitle': { 'zh-Hant': '麥克風已自動關閉', 'en': 'Microphone Automatically Turned Off', 'yue': '咪自動閂咗' },
    'room.micLimitDesc': { 'zh-Hant': '開咪時間已達上限，系統已自動關閉麥克風。請勿再繼續交談，宜盡快回到溫習狀態，繼續努力，加油！', 'en': "You've reached the mic time limit, so the system has automatically turned it off. Please stop chatting and get back to studying — keep it up!", 'yue': '開咪時間到咗上限，系統自動幫你閂咗咪。唔好再傾偈喇，快啲返去溫書，加油！' },
    'room.micLimitAckBtn': { 'zh-Hant': '知道了，繼續溫習', 'en': 'Got it, back to studying', 'yue': '知道喇，返去溫書' },
    'room.hostLeaveTitle': { 'zh-Hant': '你是房主，想點處理這個房間？', 'en': "You're the host — what would you like to do with this room?", 'yue': '你係房主，想點處理呢間房？' },
    'room.hostLeaveDesc': { 'zh-Hant': '其他成員仍然在，你可以選擇保留房間讓他們繼續使用，或者直接關閉整個房間。', 'en': 'Other members are still here. You can keep the room open for them, or close the whole room.', 'yue': '仲有其他人喺房入面，你可以保留間房俾佢哋繼續用，或者直接閂埋成間房' },
    'room.hostLeaveKeepBtn': { 'zh-Hant': '保留房間，自己退出', 'en': 'Keep room, just leave', 'yue': '保留間房，自己走先' },
    'room.hostLeaveDeleteBtn': { 'zh-Hant': '關閉房間，所有人踢走', 'en': 'Close room, remove everyone', 'yue': '閂埋間房，全部人踢走' },
    'room.passwordLockedTitle': { 'zh-Hant': '這個溫習室已上鎖', 'en': 'This Study Room Is Locked', 'yue': '呢個溫習室鎖咗' },
    'room.passwordLockedDesc': { 'zh-Hant': '請向房主查詢密碼，並輸入 4 位數字密碼先可以加入。', 'en': 'Please ask the host for the password and enter the 4-digit code to join.', 'yue': '要問返房主拎密碼，打返4位數字密碼先可以加入' },
    'room.passwordConfirmBtn': { 'zh-Hant': '確認加入', 'en': 'Confirm & Join', 'yue': '確認加入' },
    'room.transferHostConfirmTemplate': { 'zh-Hant': '確定要將房主身份轉移給「{name}」？轉移之後你會變回普通成員，不會再有踢人／轉移房主的權限。', 'en': 'Transfer host to "{name}"? After transferring, you\'ll become a regular member and lose the ability to remove members or transfer host.', 'yue': '確定要將房主身份轉俾「{name}」？轉咗之後你會變返普通成員，唔會再有踢人／轉房主嘅權限' },
    'room.transferHostSuccessTemplate': { 'zh-Hant': '已將房主身份轉移給「{name}」', 'en': 'Host transferred to "{name}"', 'yue': '已經將房主身份轉咗俾「{name}」' },
    'room.transferHostFailedTemplate': { 'zh-Hant': '轉移房主失敗：{error}', 'en': 'Failed to transfer host: {error}', 'yue': '轉房主失敗：{error}' },
    'room.kickConfirmTemplate': { 'zh-Hant': '確定要將「{name}」移出這個溫習房？他之後都不可以再加入這間房。', 'en': 'Remove "{name}" from this study room? They won\'t be able to rejoin this room afterwards.', 'yue': '確定要將「{name}」踢出呢間溫習房？佢之後都唔可以再加入呢間房' },
    'room.kickSuccessTemplate': { 'zh-Hant': '已將「{name}」移出房間，他不可以再加入這間房', 'en': '"{name}" has been removed from the room and cannot rejoin', 'yue': '已經將「{name}」踢咗出房，佢唔可以再加入呢間房' },
    'room.kickFailedTemplate': { 'zh-Hant': '踢走失敗：{error}', 'en': 'Failed to remove: {error}', 'yue': '踢走唔到：{error}' },

    // ── 邀請朋友入房／收到邀請提示卡／PDF預覽／等級詳情／頭像裁剪（第三
    // 階段補鑊：Alvis截圖發現「邀請朋友加入溫習室」完全未翻譯，順便查
    // 埋成個網站搵到呢幾個都係100%未翻譯嘅學生日常彈窗，一次過補晒）──
    'room.inviteFriendTitle': { 'zh-Hant': '邀請朋友加入溫習室', 'en': 'Invite Friends to the Study Room', 'yue': '邀請朋友加入溫習室' },
    'room.inviteByLinkHeading': { 'zh-Hant': '以連結方式邀請（WhatsApp、Instagram 等社交媒體均適用）', 'en': 'Invite with a Link (works with WhatsApp, Instagram, etc.)', 'yue': '用連結邀請（WhatsApp、Instagram 呢啲都用得）' },
    'room.inviteByLinkDesc': { 'zh-Hant': '對方無須為閣下於本平台之朋友，按一下即可將連結傳送予任何人士', 'en': "They don't need to be your friend on this platform — just tap to send the link to anyone", 'yue': '對方唔使係你喺呢個平台嘅朋友，撳一下就可以將連結send俾任何人' },
    'room.shareLinkBtn': { 'zh-Hant': '分享連結', 'en': 'Share Link', 'yue': '分享連結' },
    'room.copyLinkBtn': { 'zh-Hant': '複製連結', 'en': 'Copy Link', 'yue': '複製連結' },
    'room.inviteFriendsHeading': { 'zh-Hant': '或邀請已加為朋友之同學：', 'en': 'Or invite students who are already your friends:', 'yue': '或者邀請已經加咗做朋友嘅同學：' },
    'room.inviteExpiryHint': { 'zh-Hant': '邀請將於五分鐘內有效，逾時即告失效', 'en': 'Invites are valid for 5 minutes and will expire after that', 'yue': '邀請5分鐘內有效，過咗時就會失效' },
    'room.inviteFriendCloseBtn': { 'zh-Hant': '關閉', 'en': 'Close', 'yue': '閂返' },
    'room.inviteReceivedDefaultText': { 'zh-Hant': '朋友邀請你加入溫習房', 'en': 'A friend has invited you to a study room', 'yue': '朋友邀請你加入溫習房' },
    'room.inviteReceivedTemplate': { 'zh-Hant': '{from} 邀請你加入「{room}」', 'en': '{from} invited you to join "{room}"', 'yue': '{from} 邀請你加入「{room}」' },
    'room.inviteFromFallback': { 'zh-Hant': '朋友', 'en': 'A friend', 'yue': '朋友' },
    'room.inviteRoomFallback': { 'zh-Hant': '溫習房', 'en': 'study room', 'yue': '溫習房' },
    'room.inviteDeclineBtn': { 'zh-Hant': '拒絕', 'en': 'Decline', 'yue': '唔去住' },
    'room.inviteJoinBtn': { 'zh-Hant': '加入', 'en': 'Join', 'yue': '加入' },
    'room.inviteLaterBtn': { 'zh-Hant': '遲些先想', 'en': 'Maybe later', 'yue': '遲啲先諗' },
    'room.pdfPreviewDefaultTitle': { 'zh-Hant': '預覽', 'en': 'Preview', 'yue': '預覽' },
    'room.pdfPreviewCloseBtn': { 'zh-Hant': '關閉', 'en': 'Close', 'yue': '閂返' },
    'room.pdfPreviewPrevPage': { 'zh-Hant': '‹ 上一頁', 'en': '‹ Previous Page', 'yue': '‹ 上一頁' },
    'room.pdfPreviewNextPage': { 'zh-Hant': '下一頁 ›', 'en': 'Next Page ›', 'yue': '下一頁 ›' },
    'level.infoTitle': { 'zh-Hant': '等級與段位詳情', 'en': 'Level & Tier Details', 'yue': '等級與段位詳情' },
    'level.infoCloseBtn': { 'zh-Hant': '關閉', 'en': 'Close', 'yue': '閂返' },

    // ── EXP／升級進度文字（app-features.js嘅updateLevelDisplay()、
    // openLevelInfoModal()、「我的帳戶」彈窗——全部都係JS直接組template
    // literal，之前一直漏咗冇入翻譯系統）──
    'level.currentTag': { 'zh-Hant': '（目前）', 'en': '(current)', 'yue': '（而家）' },
    'level.expShortTemplate': { 'zh-Hant': '{into} / {needed} EXP · 仍欠 {remaining} EXP 升級', 'en': '{into} / {needed} EXP · {remaining} EXP to go until you level up', 'yue': '{into} / {needed} EXP · 重差 {remaining} EXP 就升級' },
    'level.expWithNextLvTemplate': { 'zh-Hant': '{into} / {needed} EXP · 仍欠 {remaining} EXP 就升到 Lv.{nextLevel}', 'en': '{into} / {needed} EXP · {remaining} EXP to go until Lv.{nextLevel}', 'yue': '{into} / {needed} EXP · 重差 {remaining} EXP 就到 Lv.{nextLevel}' },
    'level.expWithNextLvTotalTemplate': { 'zh-Hant': '{into} / {needed} EXP · 仍欠 {remaining} EXP 就升到 Lv.{nextLevel}（總計 {total} EXP）', 'en': '{into} / {needed} EXP · {remaining} EXP to go until Lv.{nextLevel} (total {total} EXP)', 'yue': '{into} / {needed} EXP · 重差 {remaining} EXP 就到 Lv.{nextLevel}（總共 {total} EXP）' },
    'level.headerBadgeTooltipTemplate': { 'zh-Hant': '{title}（{titleEn}）｜仍欠 {remaining} EXP 就升到 Lv.{nextLevel}', 'en': '{title} ({titleEn}) | {remaining} EXP to go until Lv.{nextLevel}', 'yue': '{title}（{titleEn}）｜重差 {remaining} EXP 就到 Lv.{nextLevel}' },
    'avatar.cropTitle': { 'zh-Hant': '調整頭像位置', 'en': 'Adjust Avatar Position', 'yue': '調整頭像位置' },
    'avatar.cropHint': { 'zh-Hant': '拖曳相片調整位置，並使用滑桿調整縮放', 'en': 'Drag the photo to reposition it, and use the slider to zoom', 'yue': '拖吓張相調位置，再用滑桿調縮放' },
    'avatar.cropConfirmBtn': { 'zh-Hant': '確認上傳', 'en': 'Confirm Upload', 'yue': '確認上傳' },

    // ── 「邀請朋友入房」彈窗嘅好友列表（app-features.js
    // renderInviteFriendListUI／openInviteFriendModal）：呢幾句之前
    // 漏咗，Alvis截圖發現English／廣東話版仍然顯示緊繁體中文嘅
    // 「目前並無可邀請之朋友」。另外房間入面個科目標籤（room-video.js
    // 嘅#active-room-subject）之前冇跟window.translateSubjectName，
    // 同一輪一齊補鑊。 ──
    'room.inviteNoFriendsAvailable': { 'zh-Hant': '目前並無可邀請之朋友（可能對方已在房內，或閣下尚未加入任何朋友）', 'en': 'No friends available to invite right now (they may already be in the room, or you have no friends added yet)', 'yue': '而家冇朋友可以邀請（可能佢哋已經喺房入面，或者你仲未加任何朋友）' },
    'room.onlineIndicator': { 'zh-Hant': '● 在線', 'en': '● Online', 'yue': '● 在線' },
    'room.inviteBtnShort': { 'zh-Hant': '邀請', 'en': 'Invite', 'yue': '邀請' },
    'room.loadingFriendList': { 'zh-Hant': '載入中好友名單...', 'en': 'Loading friend list...', 'yue': 'Load緊好友名單...' },
    'room.loadFriendListFailed': { 'zh-Hant': '載入失敗，請再試一次', 'en': 'Failed to load, please try again', 'yue': 'Load唔到，試多次啦' },
    'room.needLoginToInvite': { 'zh-Hant': '請先登入', 'en': 'Please log in first', 'yue': '要登入先得㗎' },
    'room.needInRoomToInvite': { 'zh-Hant': '要在房間入面先可以邀請朋友', 'en': 'You need to be in a room to invite friends', 'yue': '要喺房入面先可以邀請朋友' },
    'room.copyLinkSuccess': { 'zh-Hant': '連結已複製，請貼上 WhatsApp、Instagram 等傳送予朋友', 'en': 'Link copied — paste it into WhatsApp, Instagram, etc. to send to friends', 'yue': '連結已複製，貼去WhatsApp、Instagram呢啲send俾朋友啦' },
    'room.copyLinkFailedTemplate': { 'zh-Hant': '複製失敗，連結：{link}', 'en': 'Copy failed. Link: {link}', 'yue': '複製唔到，連結：{link}' },
    'room.hostClosedRoomToast': { 'zh-Hant': '房主已關閉房間，你已被移至大廳', 'en': "The host has closed the room — you've been moved back to the lobby", 'yue': '房主閂咗間房，你已經返咗去大廳' },
    'room.kickedOutToast': { 'zh-Hant': '你已被房主移出這個溫習房，之後都不可以再加入', 'en': "You've been removed from this study room by the host and can't rejoin it", 'yue': '你已經俾房主踢咗出呢間溫習房，之後都唔可以再加入' },

    // ── 視訊溫習室內其餘toast提示／按鈕loading字（第四階段深度補鑊：
    // Alvis喺Staging實測English版，發現「房主已關閉房間」toast都未
    // 翻譯，查一查發現room-video.js仲有成30幾句短提示未跟翻譯系統，
    // 一次過補晒，唔再等用家一個個截圖）──
    'room.debugLogCopied': { 'zh-Hant': '已複製除錯記錄', 'en': 'Debug log copied', 'yue': '已複製除錯記錄' },
    'room.debugLogCopyFailed': { 'zh-Hant': '複製失敗，請長按選取文字手動複製', 'en': 'Copy failed — press and hold to select text and copy manually', 'yue': '複製唔到，長按揀文字自己複製啦' },
    'room.cannotReportSelf': { 'zh-Hant': '不可以舉報自己', 'en': "You can't report yourself", 'yue': '唔可以舉報自己' },
    'room.reportTargetFallback': { 'zh-Hant': '這位同學', 'en': 'This student', 'yue': '呢位同學' },
    'room.reportDataError': { 'zh-Hant': '舉報資料有錯，請重新再試', 'en': 'Something went wrong with the report data — please try again', 'yue': '舉報資料有錯，再試多次啦' },
    'room.reportSendingBtn': { 'zh-Hant': '傳送中...', 'en': 'Sending...', 'yue': '傳緊...' },
    'room.reportTooManyAttempts': { 'zh-Hant': '舉報次數過多，請稍後再試', 'en': 'Too many reports submitted — please try again later', 'yue': '舉報次數太多，遲啲再試' },
    'room.reportSubmitFailedTemplate': { 'zh-Hant': '送出舉報失敗：{error}', 'en': 'Failed to submit report: {error}', 'yue': '送唔到舉報：{error}' },
    'room.reportSubmitSuccess': { 'zh-Hant': '已送出舉報，管理員會盡快跟進，多謝你保障大家的安全', 'en': "Report submitted — an admin will follow up soon. Thanks for helping keep everyone safe", 'yue': '已經送咗舉報，管理員會盡快跟進，多謝你保障大家安全' },
    'room.reportSubmitFailedTemplate2': { 'zh-Hant': '舉報送出失敗：{error}', 'en': 'Report failed to send: {error}', 'yue': '舉報send唔到：{error}' },
    'room.readPasswordFailedTemplate': { 'zh-Hant': '讀取密碼失敗：{error}', 'en': 'Failed to read password: {error}', 'yue': '讀唔到密碼：{error}' },
    'room.readPasswordFailedRetry': { 'zh-Hant': '讀取密碼失敗，請再試一次', 'en': 'Failed to read password — please try again', 'yue': '讀唔到密碼，試多次啦' },
    'room.needLoginMember': { 'zh-Hant': '請先登入', 'en': 'Please log in first', 'yue': '要登入會員先得㗎' },
    'room.passwordMustBe4Digits': { 'zh-Hant': '密碼鎖必須是 4 位數字，或者留空代表不設密碼', 'en': 'The password lock must be a 4-digit number, or leave it blank for no password', 'yue': '密碼要係4位數字，唔設密碼就留空' },
    'room.creatingRoomBtn': { 'zh-Hant': '建立中…', 'en': 'Creating...', 'yue': '開緊房…' },
    'room.createRoomSuccess': { 'zh-Hant': '溫習房建立成功並已廣播至公開大廳！', 'en': 'Study room created and broadcast to the public lobby!', 'yue': '溫習房開好晒，已經廣播去公開大廳！' },
    'room.createRoomFailedTemplate': { 'zh-Hant': '建立房間失敗: {error}', 'en': 'Failed to create room: {error}', 'yue': '開房失敗：{error}' },
    'room.joiningRoomBtn': { 'zh-Hant': '加入緊…', 'en': 'Joining...', 'yue': '加入緊…' },
    'room.joinRoomSuccessTemplate': { 'zh-Hant': '成功加入「{room}」！', 'en': 'Joined "{room}"!', 'yue': '成功加入「{room}」！' },
    'room.preparingRoom': { 'zh-Hant': '正在準備溫習房，請稍等…', 'en': 'Preparing study room, please wait…', 'yue': '準備緊溫習房，等陣…' },
    'room.tooManyAttempts': { 'zh-Hant': '嘗試次數過多，請稍後再試', 'en': 'Too many attempts — please try again later', 'yue': '試得太多次，遲啲再試' },
    'room.alreadyRemovedCannotRejoin': { 'zh-Hant': '你已經被移出這間房，不可以再加入', 'en': "You've already been removed from this room and can't rejoin", 'yue': '你已經俾人移出咗呢間房，唔可以再加入' },
    'room.verifyEntryFailed': { 'zh-Hant': '驗證入房資格失敗，請檢查網絡連線後再試', 'en': 'Failed to verify entry — please check your network connection and try again', 'yue': '驗證入房資格失敗，check吓網絡再試' },
    'room.wrongPasswordCannotJoin': { 'zh-Hant': '密碼錯誤，未能加入這個溫習室', 'en': "Wrong password — couldn't join this study room", 'yue': '密碼錯晒，入唔到呢個溫習室' },
    'room.entryVerifyFailed': { 'zh-Hant': '入房驗證失敗，請檢查網絡連線後再試', 'en': 'Entry verification failed — please check your network connection and try again', 'yue': '入房驗證失敗，check吓網絡再試' },
    'room.roomFullTemplate': { 'zh-Hant': '房間已滿（{count}/{max}），暫時無法加入', 'en': 'Room is full ({count}/{max}) — unable to join right now', 'yue': '間房爆咗（{count}/{max}），而家入唔到' },
    'room.deleteRoomSuccess': { 'zh-Hant': '已刪除該溫習房', 'en': 'Study room deleted', 'yue': '已經刪除咗間溫習房' },
    'room.bgNoisePlayFailed': { 'zh-Hant': '背景音播放失敗，請再揀一次', 'en': 'Failed to play background sound — please select again', 'yue': '背景音播唔到，再揀多次啦' },
    'room.levelUpTemplate': { 'zh-Hant': '升級了！現在是 Lv.{level} {title}！', 'en': "Level up! You're now Lv.{level} {title}!", 'yue': '升級喇！而家係 Lv.{level} {title}！' },
    'level.rewardPrefix': { 'zh-Hant': '獎勵：', 'en': 'Reward: ', 'yue': '獎勵：' },
    'level.rewardTicketsTemplate': { 'zh-Hant': '免費扭蛋券 {n} 張', 'en': '{n} free gacha ticket(s)', 'yue': '免費扭蛋券 {n} 張' },
    'level.rewardFragmentsTemplate': { 'zh-Hant': '碎片 {n} 個', 'en': '{n} fragment(s)', 'yue': '碎片 {n} 個' },
    'level.rewardRuleTitle': { 'zh-Hant': '升級獎勵', 'en': 'Level-up rewards', 'yue': '升級獎勵' },
    'level.rewardRuleTicketsTemplate': { 'zh-Hant': '每升一級送免費扭蛋券 {n} 張', 'en': '{n} free gacha ticket(s) every level', 'yue': '每升一級送免費扭蛋券 {n} 張' },
    'level.rewardRuleFragmentsTemplate': { 'zh-Hant': '每 {every} 級額外送碎片 {n} 個', 'en': '{n} bonus fragments every {every} levels', 'yue': '每 {every} 級額外送碎片 {n} 個' },
    'level.ticketsHaveTemplate': { 'zh-Hant': '你目前有免費扭蛋券 {n} 張', 'en': 'You have {n} free gacha ticket(s)', 'yue': '你而家有免費扭蛋券 {n} 張' },
    'gacha.drawTicketBtn': { 'zh-Hant': '用免費扭蛋券抽一次', 'en': 'Draw once with a free ticket', 'yue': '用免費扭蛋券抽一次' },
    'gacha.ticketLeft': { 'zh-Hant': '剩', 'en': 'left:', 'yue': '剩' },
    'otter.stat.stones': { 'zh-Hant': '累積石頭', 'en': 'Stones', 'yue': '累積石頭' },
    'stone.totalCountTemplate': { 'zh-Hant': 'Ottie 累積磨好 {n} 粒，再溫 {m} 分鐘就磨好下一粒。', 'en': 'Ottie has polished {n} in total. {m} more minutes for the next one.', 'yue': 'Ottie 累積磨好咗 {n} 粒，再溫 {m} 分鐘就磨好下一粒。' },
    'stone.infoTitle': { 'zh-Hant': 'Ottie 的石頭', 'en': "Ottie's stones", 'yue': 'Ottie 嘅石頭' },
    'stone.infoDesc': { 'zh-Hant': '你每專心溫習 15 分鐘，Ottie 就在你身邊磨好一粒石頭。', 'en': 'For every 15 minutes you focus, Ottie polishes one stone beside you.', 'yue': '你每專心溫 15 分鐘，Ottie 就喺你隔籬磨好一粒石頭。' },
    'stone.todayCountTemplate': { 'zh-Hant': '今日 Ottie 已磨好 {n} 粒，再溫 {m} 分鐘就磨好下一粒。', 'en': 'Ottie has polished {n} today. {m} more minutes for the next one.', 'yue': '今日 Ottie 已經磨好 {n} 粒，再溫 {m} 分鐘就磨好下一粒。' },
    'stone.roomCountTemplate': { 'zh-Hant': '今次溫習，Ottie 已磨好 {n} 粒。', 'en': 'Ottie has polished {n} this session.', 'yue': '今次溫習，Ottie 已經磨好 {n} 粒。' },
    'stone.otherCountTemplate': { 'zh-Hant': '{name} 今次溫習，Ottie 已磨好 {n} 粒。', 'en': "In {name}'s session, Ottie has polished {n}.", 'yue': '{name} 今次溫習，Ottie 已經磨好 {n} 粒。' },
    'stone.unlockAtTemplate': { 'zh-Hant': 'Lv.{n} 解鎖', 'en': 'Unlocks at Lv.{n}', 'yue': 'Lv.{n} 解鎖' },
    'stone.chooseHint': { 'zh-Hant': '段位越高，解鎖越珍貴的石頭。點擊已解鎖的石頭，就可以選擇 Ottie 接下來磨哪一款。', 'en': 'Higher ranks unlock more precious stones. Tap an unlocked stone to choose which one Ottie polishes next.', 'yue': '段位越高，解鎖越矜貴嘅石頭。撳已解鎖嘅石頭，就可以揀 Ottie 之後磨邊款。' },
    'golden.defaultTitle': { 'zh-Hant': '書伴自習時段', 'en': 'ConcenMate Study Hours', 'yue': '書伴自習時段' },
    'golden.barTemplate': { 'zh-Hant': '{title}進行中（{start}–{end}）：{bonus}', 'en': '{title} now on ({start}–{end}): {bonus}', 'yue': '{title}進行緊（{start}–{end}）：{bonus}' },
    'golden.exp': { 'zh-Hant': 'EXP', 'en': 'EXP', 'yue': 'EXP' },
    'golden.stone': { 'zh-Hant': '石頭', 'en': 'Stones', 'yue': '石頭' },
    'golden.noBonus': { 'zh-Hant': '一起專心溫習', 'en': 'study together', 'yue': '一齊專心溫書' },
    'stone.upgradeHint': { 'zh-Hant': '段位越高，Ottie 磨的石頭越珍貴。', 'en': 'The higher your rank, the more precious the stone.', 'yue': '段位越高，Ottie 磨嘅石頭越矜貴。' },
    'otter.stonesTodayTemplate': { 'zh-Hant': 'Ottie 今日磨好 {n} 粒{stone}', 'en': 'Ottie polished {n} × {stone} today', 'yue': 'Ottie 今日磨好咗 {n} 粒{stone}' },
    'otter.stoneNextTemplate': { 'zh-Hant': '再溫 {m} 分鐘磨好下一粒', 'en': '{m} more min for the next one', 'yue': '再溫 {m} 分鐘磨好下一粒' },
    'room.presenceAutoSuspended': { 'zh-Hant': '偵測到你可能不在，已暫停計分。按「是，我仍在學習」即可恢復', 'en': 'We noticed you might be away, so scoring has been paused. Tap "Yes, I\'m still studying" to resume', 'yue': '偵測到你可能唔喺度，計分已經暫停。撳「係呀，我仲喺度溫緊書」就可以恢復' },
    'room.presenceBonusTemplate': { 'zh-Hant': '讚！繼續加油溫習，額外送你 +{bonus} PTS', 'en': 'Nice! Keep up the great study session — here\'s an extra +{bonus} PTS', 'yue': '叻仔叻女！繼續加油溫書，額外送你 +{bonus} PTS' },
    'room.hostTransferredAutoTemplate': { 'zh-Hant': '房主已移交給 {name}，房間繼續開放', 'en': 'Host transferred to {name} — the room stays open', 'yue': '房主已經轉咗俾 {name}，間房繼續開放' },
    'room.micAccessFailedCameraOnly': { 'zh-Hant': '未能存取麥克風，僅開啟鏡頭畫面', 'en': "Couldn't access the microphone — camera only", 'yue': '攞唔到麥克風權限，淨係開咗鏡頭' },
    'room.gettingMicBtn': { 'zh-Hant': '取得麥克風中...', 'en': 'Getting microphone...', 'yue': '攞緊咪...' },
    'room.micCoolingDownTemplate': { 'zh-Hant': '麥克風仍在冷卻中，大約 {mins} 分鐘後才可以再開啟', 'en': 'Microphone is still cooling down — you can turn it on again in about {mins} minutes', 'yue': '咪仲喺度冷卻緊，大約 {mins} 分鐘後先可以再開' },
    'room.micAutoOffAfter3Min': { 'zh-Hant': '開啟麥克風已滿 3 分鐘，已為你自動關閉，請專心繼續溫習！麥克風按鈕進入 5 分鐘冷卻', 'en': "You've had your mic on for 3 minutes, so it's been automatically turned off. Stay focused and keep studying! The mic button will cool down for 5 minutes", 'yue': '開咪已經滿3分鐘，自動幫你閂咗，專心返去溫書喇！咪掣而家開始5分鐘冷卻' },
    'room.micCooldownDone': { 'zh-Hant': '麥克風冷卻完成，可以重新開啟', 'en': 'Microphone cooldown complete — you can turn it on again', 'yue': '咪冷卻完成，可以重新開返' },
    'room.mediaPermissionDenied': { 'zh-Hant': '權限被拒絕。請到瀏覽器／系統設定允許這個網站使用鏡頭與麥克風後再試一次。', 'en': 'Permission denied. Please allow this site to use your camera and microphone in your browser/system settings, then try again.', 'yue': '權限俾人拒絕咗。要去瀏覽器／系統設定度允許呢個網站用鏡頭同麥克風，先再試多次' },
    'room.mediaDeviceNotFound': { 'zh-Hant': '未偵測到鏡頭或麥克風裝置。', 'en': 'No camera or microphone device detected.', 'yue': '偵測唔到鏡頭或者麥克風裝置' },
    'room.mediaDeviceBusy': { 'zh-Hant': '鏡頭或麥克風正被其他 App／分頁佔用，請關閉後再試一次（或重新整理網頁）。', 'en': 'Your camera or microphone is being used by another app/tab. Please close it and try again (or refresh the page).', 'yue': '鏡頭或者麥克風俾第啲App／分頁用緊，閂咗佢再試（或者重新整理網頁）' },
    'room.mediaAccessFailedGeneric': { 'zh-Hant': '無法存取鏡頭／麥克風，請檢查瀏覽器權限設定。', 'en': 'Unable to access camera/microphone — please check your browser permission settings.', 'yue': '攞唔到鏡頭／麥克風，check吓瀏覽器權限設定' },

    // ── 疑難解答區（第四階段：English 由 Claude 翻譯、廣東話口語由
    //    Claude 起草，兩者都仲要 Alvis 過目先算數，未過目之前先當
    //    草稿睇待）。分類 Tab（全部／必修科目／選修科目／其他）重用
    //    咗上面視訊溫習室嗰批 room.filter* key，因為兩邊文字一樣。 ──
    'qa.askQuestion': { 'zh-Hant': '發起提問', 'en': 'Ask a Question', 'yue': '問問題' },
    'qa.loading': { 'zh-Hant': '載入中…', 'en': 'Loading…', 'yue': 'Load緊…' },
    'qa.loadingComments': { 'zh-Hant': '載入留言中…', 'en': 'Loading comments…', 'yue': 'Load緊啲留言…' },
    'qa.subjectLabel': { 'zh-Hant': '學科 *', 'en': 'Subject *', 'yue': '科目 *' },
    'qa.titleLabel': { 'zh-Hant': '問題標題', 'en': 'Question Title', 'yue': '問題標題' },
    'qa.titlePlaceholder': { 'zh-Hant': '例：DSE 數學 2024 Paper 1 Q18 為什麼？', 'en': 'e.g. DSE Maths 2024 Paper 1 Q18, why?', 'yue': '例：DSE 數學 2024 Paper 1 Q18 唔識？' },
    'qa.descLabel': { 'zh-Hant': '詳細描述', 'en': 'Details', 'yue': '詳細講吓' },
    'qa.descPlaceholder': { 'zh-Hant': '描述你的問題，或補充更多資料…', 'en': 'Describe your question, or add more details…', 'yue': '講吓你嘅問題，或者補充多啲資料…' },
    'qa.uploadPhotoLabel': { 'zh-Hant': '上傳圖片（最多 3 張）', 'en': 'Upload Photos (up to 3)', 'yue': '上傳相片（最多3張）' },
    'qa.submitPost': { 'zh-Hant': '發布提問', 'en': 'Post Question', 'yue': '發布問題' },
    'qa.commentLabel': { 'zh-Hant': '留言回答', 'en': 'Your Answer', 'yue': '留言答佢' },
    'qa.commentPlaceholder': { 'zh-Hant': '分享你的解題方法…', 'en': 'Share how you would solve it…', 'yue': 'Share吓你點樣解…' },
    'qa.commentPhotoLabel': { 'zh-Hant': '附上圖片（最多 3 張）', 'en': 'Attach Photos (up to 3)', 'yue': '上傳啲相（最多3張）' },
    'qa.submitComment': { 'zh-Hant': '送出回答', 'en': 'Submit Answer', 'yue': '交低個答案' },
    'qa.noPosts': { 'zh-Hant': '這個學科暫時未有提問，你先來發起第一題！', 'en': 'No questions in this subject yet — be the first to ask!', 'yue': '呢科暫時未有人問，你嚟開頭一條啦！' },
    'qa.delete': { 'zh-Hant': '刪除', 'en': 'Delete', 'yue': '刪除' },
    'qa.edit': { 'zh-Hant': '編輯', 'en': 'Edit', 'yue': '編輯' },
    'qa.anonymous': { 'zh-Hant': '匿名', 'en': 'Anonymous', 'yue': '匿名' },
    'qa.anonymousStudent': { 'zh-Hant': '匿名同學', 'en': 'Anonymous Student', 'yue': '匿名同學' },
    // {n} 係佔位符，實際數字由 renderQAPostsList()（app-features.js）
    // 用 String.replace('{n}', ...) 塞入去。
    'qa.answersCountTemplate': { 'zh-Hant': '{n} 個回答', 'en': '{n} answers', 'yue': '{n} 個回答' },
    // {time} 係佔位符，實際時間字串由 formatTime() 塞入去。
    'qa.editedAtTemplate': { 'zh-Hant': '已編輯 {time}', 'en': 'Edited {time}', 'yue': '改過 {time}' },
    'qa.publishing': { 'zh-Hant': '發布中…', 'en': 'Posting…', 'yue': '發布緊…' },
    'qa.sending': { 'zh-Hant': '送出中…', 'en': 'Sending…', 'yue': '送緊出去…' },
    'qa.selectSubject': { 'zh-Hant': '請選擇學科', 'en': 'Please select a subject', 'yue': '要揀返學科先得㗎' },
    'qa.fillTitle': { 'zh-Hant': '請填寫問題標題', 'en': 'Please fill in the question title', 'yue': '要填返問題標題先得㗎' },
    'qa.postPublished': { 'zh-Hant': '提問已發布！', 'en': 'Question posted!', 'yue': '條問題發布左喇！' },
    // {msg} 係佔位符，塞入 e.message（攞唔到就用 qa.tryAgainLater 頂住）。
    'qa.publishFailedTemplate': { 'zh-Hant': '發布失敗：{msg}', 'en': 'Failed to post: {msg}', 'yue': '發布唔到：{msg}' },
    'qa.tryAgainLater': { 'zh-Hant': '請稍後再試', 'en': 'Please try again later', 'yue': '遲啲再試多次' },
    'qa.confirmDeletePost': { 'zh-Hant': '確定刪除這個提問嗎？', 'en': 'Delete this question?', 'yue': '真係要刪除呢條問題？' },
    'qa.postDeleted': { 'zh-Hant': '提問已刪除', 'en': 'Question deleted', 'yue': '條問題刪咗喇' },
    'qa.noAnswersYet': { 'zh-Hant': '未有回答，你是第一個！', 'en': 'No answers yet — be the first!', 'yue': '未有人答，你係第一個！' },
    'qa.fillAnswer': { 'zh-Hant': '請填寫回答內容', 'en': 'Please write your answer', 'yue': '要打返啲內容先得㗎' },
    'qa.answerSent': { 'zh-Hant': '回答已送出！', 'en': 'Answer submitted!', 'yue': '個答案送咗出去喇！' },
    'qa.sendFailed': { 'zh-Hant': '送出失敗，請稍後再試', 'en': 'Failed to send, please try again later', 'yue': '送唔到，遲啲再試多次' },
    'qa.confirmDeleteComment': { 'zh-Hant': '確定刪除這個留言？', 'en': 'Delete this comment?', 'yue': '真係要刪除呢個留言？' },
    'qa.commentDeleted': { 'zh-Hant': '留言已刪除', 'en': 'Comment deleted', 'yue': '留言刪咗喇' },
    'qa.emptyContent': { 'zh-Hant': '內容不可以是空白', 'en': 'Content cannot be empty', 'yue': '唔可以留空㗎' },
    'qa.commentUpdated': { 'zh-Hant': '留言已更新', 'en': 'Comment updated', 'yue': '留言改好喇' },
    // {cat} 係佔位符，塞入已經譯好嘅分類名（必修科目／選修科目）。
    'qa.allOfCategoryTemplate': { 'zh-Hant': '全部{cat}', 'en': 'All {cat}', 'yue': '全部{cat}' },

    // ── 溫習資源（第五階段：English 由 Claude 翻譯、廣東話口語由
    //    Claude 起草，兩者都仲要 Alvis 過目先算數，未過目之前先當
    //    草稿睇待）。包括導師名錄（tab-vip）同導師專頁（tab-tutor-view）
    //    呢兩個分頁——淨係學生瀏覽導師嘅呢一邊，導師自己嘅「管理教材」
    //    後台（tab-tutor-materials）未轉，留返下一階段。 ──
    'vip.heading': { 'zh-Hant': '教材中心', 'en': 'Materials Hub', 'yue': '教材中心' },
    'vip.subheading': { 'zh-Hant': '瀏覽已上架的導師，點擊卡片可以查看資料並追蹤，接收最新消息', 'en': 'Browse listed tutors — tap a card to view their profile, follow them, and get updates', 'yue': '睇吓有邊啲導師，撳張卡可以睇資料同追蹤，第一時間收到最新消息' },
    'vip.loadingDirectory': { 'zh-Hant': '載入導師名錄中…', 'en': 'Loading tutor directory…', 'yue': 'Load緊導師名單…' },
    // {msg} 係佔位符，塞入錯誤訊息本身。
    'vip.loadDirectoryFailedTemplate': { 'zh-Hant': '載入導師名錄失敗：{msg}', 'en': 'Failed to load tutor directory: {msg}', 'yue': 'Load唔到導師名單：{msg}' },
    'vip.noTutorsForSubjectTemplate': { 'zh-Hant': '暫時未有教授「{subject}」的已上架導師', 'en': 'No listed tutors teaching "{subject}" yet', 'yue': '暫時未有導師教緊「{subject}」' },
    'vip.noTutorsYet': { 'zh-Hant': '目前尚未有已上架的導師', 'en': 'No listed tutors yet', 'yue': '而家仲未有已上架嘅導師' },
    'vip.viewLabel': { 'zh-Hant': '查看 ›', 'en': 'View ›', 'yue': '睇吓 ›' },
    'tutorview.backButton': { 'zh-Hant': '← 返回教材中心', 'en': '← Back to Materials Hub', 'yue': '← 返去教材中心' },
    'tutorview.followers': { 'zh-Hant': '粉絲', 'en': 'Followers', 'yue': '粉絲' },
    'tutorview.materialsHeading': { 'zh-Hant': '已上架教材', 'en': 'Published Materials', 'yue': '已上架教材' },
    'tutorview.defaultName': { 'zh-Hant': '導師', 'en': 'Tutor', 'yue': '導師' },
    'tutorview.notFound': { 'zh-Hant': '找不到這位導師', 'en': 'Tutor not found', 'yue': '搵唔到呢位導師' },
    'tutorview.loadFailed': { 'zh-Hant': '載入失敗', 'en': 'Failed to load', 'yue': 'Load 唔到' },
    'tutorview.avatarAlt': { 'zh-Hant': '導師頭像', 'en': "Tutor's avatar", 'yue': '導師頭像' },
    'tutorview.noMaterialsYet': { 'zh-Hant': '這位導師暫時未有已上架的教材', 'en': 'This tutor has no published materials yet', 'yue': '呢位導師暫時未上架教材' },
    'tutorview.preview': { 'zh-Hant': '預覽', 'en': 'Preview', 'yue': '預覽' },
    'tutorview.buy': { 'zh-Hant': '購買', 'en': 'Buy', 'yue': '購買' },
    'tutorview.buyComingSoon': { 'zh-Hant': '購買功能仍在開發中，敬請期待', 'en': 'Purchasing is still in development, stay tuned', 'yue': '購買功能仲開發緊，敬請期待' },
    // {msg} 係佔位符，塞入錯誤訊息本身。
    'tutorview.loadMaterialsFailedTemplate': { 'zh-Hant': '載入教材失敗：{msg}', 'en': 'Failed to load materials: {msg}', 'yue': 'Load唔到教材：{msg}' },
    'tutorview.noteNotFound': { 'zh-Hant': '找不到這份教材', 'en': 'Material not found', 'yue': '搵唔到呢份教材' },
    'tutorview.noPreviewSet': { 'zh-Hant': '這份教材尚未設定預覽頁', 'en': 'No preview page set for this material yet', 'yue': '呢份教材未設定預覽頁' },
    'tutorview.previewTitlePrefix': { 'zh-Hant': '預覽：', 'en': 'Preview: ', 'yue': '預覽：' },
    // {msg} 係佔位符，塞入錯誤訊息本身。
    'tutorview.openFileFailedTemplate': { 'zh-Hant': '開啟檔案失敗：{msg}', 'en': 'Failed to open file: {msg}', 'yue': '開唔到個檔案：{msg}' },

    // ── 時數扭蛋機（第六階段：English 由 Claude 翻譯、廣東話口語由
    //    Claude 起草，交 Alvis 覆核／修正）──
    'gacha.rarity.common': { 'zh-Hant': '普通', 'en': 'Common', 'yue': '普通' },
    'gacha.rarity.rare': { 'zh-Hant': '稀有', 'en': 'Rare', 'yue': '稀有' },
    'gacha.rarity.limited': { 'zh-Hant': '限定', 'en': 'Limited', 'yue': '限定' },
    'gacha.chooseSeries': { 'zh-Hant': '選擇扭蛋系列', 'en': 'Choose a Series', 'yue': '揀扭蛋系列' },
    'gacha.allSeries': { 'zh-Hant': '全部貼圖', 'en': 'All Stickers', 'yue': '全部貼圖' },
    'gacha.seriesRetired': { 'zh-Hant': '已停售', 'en': 'Retired', 'yue': '已停售' },
    'gacha.seriesProgressTemplate': { 'zh-Hant': '{series} 收集進度：{a}/{b}', 'en': '{series} progress: {a}/{b}', 'yue': '{series} 儲齊進度：{a}/{b}' },
    'gacha.rareToastTemplate': { 'zh-Hant': '抽中稀有貼圖「{name}」！', 'en': 'You got a Rare sticker: "{name}"!', 'yue': '抽中稀有貼圖「{name}」！' },
    'gacha.limitedToastTemplate': { 'zh-Hant': '太幸運了！抽中限定貼圖「{name}」！', 'en': 'Super lucky! You got a Limited sticker: "{name}"!', 'yue': '好好彩！抽中限定貼圖「{name}」！' },
    'home.changeLookBtn': { 'zh-Hant': '更換貼圖', 'en': 'Change Sticker', 'yue': '換貼圖' },
    'home.otterDefaultLook': { 'zh-Hant': '預設 Ottie', 'en': 'Default', 'yue': '預設 Ottie' },
    'home.otterSeriesOther': { 'zh-Hant': '其他貼圖', 'en': 'Other Looks', 'yue': '其他貼圖' },
    'gacha.pageTitle': { 'zh-Hant': 'Ottiee 時數幸運扭蛋機', 'en': "Ottiee's Lucky Gacha Machine", 'yue': 'Ottiee 幸運扭蛋機' },
    'gacha.yourPoints': { 'zh-Hant': '你的積分：', 'en': 'Your points: ', 'yue': '你嘅積分：' },
    'gacha.batchResultTitle': { 'zh-Hant': '連續抽十次結果', 'en': '10x Draw Results', 'yue': '十連抽結果' },
    'gacha.drawNormalBtn': { 'zh-Hant': '抽一次', 'en': 'Draw Once', 'yue': '抽一次' },
    'gacha.drawLuckyBtn': { 'zh-Hant': '連續抽十次', 'en': 'Draw 10x', 'yue': '十連抽' },
    'gacha.stickerBookTitle': { 'zh-Hant': 'Ottie 貼圖圖鑑', 'en': "Ottie's Sticker Collection", 'yue': 'Ottie 貼圖圖鑑' },
    'gacha.stickerBookDesc': { 'zh-Hant': '扭蛋可抽到 Ottie 的貼圖，集齊整個系列吧！', 'en': 'Every capsule holds a sticker for Ottie — collect the whole series!', 'yue': '扭蛋可以抽到 Ottie 嘅貼圖，儲齊成個系列啦！' },
    'gacha.collectedLabel': { 'zh-Hant': '已收集', 'en': 'Collected', 'yue': '已儲齊' },
    'gacha.openStickerBookBtn': { 'zh-Hant': '開啟我的貼圖圖鑑', 'en': 'Open My Sticker Collection', 'yue': '打開我嘅貼圖圖鑑' },
    'gacha.historyTitle': { 'zh-Hant': '最近抽獎記錄', 'en': 'Recent Draw History', 'yue': '最近扭蛋記錄' },
    'gacha.showMoreBtn': { 'zh-Hant': '顯示更多', 'en': 'Show More', 'yue': '顯示多啲' },
    'gacha.myStickerBookTitle': { 'zh-Hant': '我的貼圖圖鑑', 'en': 'My Sticker Collection', 'yue': '我嘅貼圖圖鑑' },
    'gacha.notCollected': { 'zh-Hant': '未收集', 'en': 'Not Collected', 'yue': '未儲到' },
    'gacha.profileHistoryEmpty': { 'zh-Hant': '你尚未扭過蛋，請到「時數扭蛋機」試試手氣！', 'en': 'You haven’t drawn yet — try your luck at the Gacha Machine!', 'yue': '你仲未扭過蛋，去「時數扭蛋機」度試吓手氣啦！' },
    // {name} 係佔位符，塞入貼紙名稱。
    'gacha.clickToEnlargeTemplate': { 'zh-Hant': '點擊放大查看：{name}', 'en': 'Click to enlarge: {name}', 'yue': '撳大啲睇：{name}' },
    // {n} 係佔位符，塞入擁有數量。
    'gacha.collectedCountTemplate': { 'zh-Hant': '已收集 ×{n}', 'en': 'Collected ×{n}', 'yue': '已儲 ×{n}' },
    // {a}/{b} 係佔位符，分別塞入已收集款數／總款數。
    'gacha.collectionProgressTemplate': { 'zh-Hant': '貼圖圖鑑收集進度：{a}/{b}', 'en': 'Sticker collection progress: {a}/{b}', 'yue': '貼圖圖鑑儲齊進度：{a}/{b}' },
    'gacha.drawingInProgress': { 'zh-Hant': '扭蛋中…', 'en': 'Drawing…', 'yue': '扭蛋中…' },
    // {msg} 係佔位符，塞入錯誤訊息本身。
    'gacha.deductFailedTemplate': { 'zh-Hant': '扣分失敗：{msg}', 'en': 'Failed to deduct points: {msg}', 'yue': '扣分失敗：{msg}' },
    'gacha.newStickerLabel': { 'zh-Hant': '新貼圖！', 'en': 'New Sticker!', 'yue': '新貼圖呀！' },
    // {n} 係佔位符，塞入擁有數量。
    'gacha.alreadyOwnedTemplate': { 'zh-Hant': '已擁有 ×{n}', 'en': 'Already owned ×{n}', 'yue': '已經有 ×{n}' },
    // {name} 係佔位符，塞入貼紙名稱。
    'gacha.newStickerToastTemplate': { 'zh-Hant': '恭喜！抽到新貼圖「{name}」！', 'en': 'Congrats! You got a new sticker: "{name}"!', 'yue': '恭喜！抽到新貼圖「{name}」！' },
    'gacha.newStickerShort': { 'zh-Hant': '新貼圖', 'en': 'New', 'yue': '新貼圖' },
    'gacha.duplicateShort': { 'zh-Hant': '重複', 'en': 'Duplicate', 'yue': '重複' },
    // {n} 係佔位符，塞入呢次十連抽入面攞到嘅新貼紙張數。
    'gacha.batchNewStickersToastTemplate': { 'zh-Hant': '十連抽獲得 {n} 個新貼圖！', 'en': 'You got {n} new stickers from this 10x draw!', 'yue': '十連抽攞到 {n} 個新貼圖！' },
    'gacha.fragmentLabel': { 'zh-Hant': '我的碎片', 'en': 'My fragments', 'yue': '我嘅碎片' },
    'gacha.fragmentRuleTemplate': { 'zh-Hant': '重複扭到的貼圖會自動轉為碎片：普通 +{c}、稀有 +{r}、限定 +{l}', 'en': 'Duplicate stickers turn into fragments automatically: Common +{c}, Rare +{r}, Limited +{l}', 'yue': '扭到重複嘅貼圖會自動變碎片：普通 +{c}、稀有 +{r}、限定 +{l}' },
    'gacha.fragmentShopBtn': { 'zh-Hant': '用碎片兌換貼圖', 'en': 'Exchange fragments', 'yue': '用碎片換貼圖' },
    'gacha.fragmentShopTitle': { 'zh-Hant': '碎片兌換', 'en': 'Fragment exchange', 'yue': '碎片兌換' },
    'gacha.fragmentShopDesc': { 'zh-Hant': '選擇一張未擁有的貼圖，以碎片兌換。稀有度越高，所需碎片越多。', 'en': 'Pick a sticker you do not own yet and exchange fragments for it. Rarer stickers cost more fragments.', 'yue': '揀一張未有嘅貼圖，用碎片換。越稀有就要越多碎片。' },
    'gacha.fragmentShopAllOwned': { 'zh-Hant': '你已收集所有可兌換的貼圖！', 'en': 'You have collected every sticker available for exchange!', 'yue': '你已經儲齊晒所有可以換嘅貼圖！' },
    'gacha.fragmentExchangeBtnTemplate': { 'zh-Hant': '{n} 碎片兌換', 'en': 'Exchange for {n}', 'yue': '{n} 碎片換' },
    'gacha.fragmentConfirmBtn': { 'zh-Hant': '確定兌換？', 'en': 'Confirm?', 'yue': '確定換？' },
    'gacha.fragmentExchanging': { 'zh-Hant': '兌換中…', 'en': 'Exchanging…', 'yue': '換緊…' },
    'gacha.fragmentExchangedTemplate': { 'zh-Hant': '已兌換貼圖「{name}」！', 'en': 'You got "{name}"!', 'yue': '換咗貼圖「{name}」！' },
    'gacha.duplicateToFragmentTemplate': { 'zh-Hant': '已擁有，轉為碎片 +{n}', 'en': 'Already owned, +{n} fragments', 'yue': '已經有，變咗碎片 +{n}' },
    'gacha.fragmentPlusTemplate': { 'zh-Hant': '碎片 +{n}', 'en': '+{n} fragments', 'yue': '碎片 +{n}' },
    'gacha.batchAllDuplicateFragmentTemplate': { 'zh-Hant': '十連抽完成，重複的貼圖已轉為 {n} 個碎片', 'en': 'Draw complete — duplicates turned into {n} fragments', 'yue': '十連抽完成，重複嘅貼圖變咗 {n} 個碎片' },
    'gacha.legacyFragmentToastTemplate': { 'zh-Hant': '之前重複的貼圖已轉為 {n} 個碎片', 'en': 'Your earlier duplicate stickers turned into {n} fragments', 'yue': '之前重複嘅貼圖已經變咗 {n} 個碎片' },
    'gacha.collectedLabelShort': { 'zh-Hant': '已收集', 'en': 'Collected', 'yue': '已收集' },
    'features.saveFailedGeneric': { 'zh-Hant': '儲存失敗，請再試', 'en': 'Could not save, please try again', 'yue': '儲存唔到，請再試' },
    'gacha.fragmentShopShortBtn': { 'zh-Hant': '碎片兌換', 'en': 'Fragment exchange', 'yue': '碎片兌換' },
    'gacha.batchSummaryTemplate': { 'zh-Hant': '新貼圖 {a} 張 · 碎片 +{b}', 'en': '{a} new stickers · +{b} fragments', 'yue': '新貼圖 {a} 張 · 碎片 +{b}' },
    'gacha.tapToExchange': { 'zh-Hant': '點擊以碎片兌換', 'en': 'Tap to exchange with fragments', 'yue': '撳一下用碎片換' },
    'gacha.fragmentCostShortTemplate': { 'zh-Hant': '{n} 碎片', 'en': '{n} fragments', 'yue': '{n} 碎片' },
    'gacha.fragmentSeriesRetired': { 'zh-Hant': '此系列已停售，未能兌換', 'en': 'This series is retired and cannot be exchanged', 'yue': '呢個系列已經停售，換唔到' },
    'gacha.exchangeSuccessLabel': { 'zh-Hant': '獲得新貼圖！', 'en': 'New sticker!', 'yue': '攞到新貼圖！' },
    'gacha.equipNowBtn': { 'zh-Hant': '立即使用', 'en': 'Use now', 'yue': '即刻用' },
    'gacha.equippedLabel': { 'zh-Hant': '使用中', 'en': 'In use', 'yue': '用緊' },
    'gacha.equippedToast': { 'zh-Hant': '已更換為新貼圖！', 'en': 'Your sticker has been updated!', 'yue': '已經換咗新貼圖！' },
    'gacha.exchangeTypeShort': { 'zh-Hant': '碎片兌換', 'en': 'Fragment exchange', 'yue': '碎片兌換' },
    'gacha.exchangeShort': { 'zh-Hant': '兌換', 'en': 'Exchanged', 'yue': '兌換' },
    'gacha.fragmentUnit': { 'zh-Hant': '碎片', 'en': 'fragments', 'yue': '碎片' },
    'gacha.batchAllDuplicateToast': { 'zh-Hant': '十連抽完成，這次全部都是已擁有的貼圖。', 'en': 'Draw complete — all stickers this time were ones you already have.', 'yue': '十連抽完成，今次全部都係儲咗嘅貼圖～' },
    'gacha.loadingHistory': { 'zh-Hant': '載入中獎記錄...', 'en': 'Loading draw history...', 'yue': 'Load 緊中獎記錄...' },
    'gacha.loadHistoryFailed': { 'zh-Hant': '載入中獎記錄失敗，請稍後再試', 'en': 'Failed to load draw history, please try again later', 'yue': 'Load 唔到中獎記錄，遲啲再試吓' },
    'gacha.batchTypeShort': { 'zh-Hant': '十連抽', 'en': '10x Draw', 'yue': '十連抽' },

    // ── 溫習排行榜（第七階段：English 由 Claude 翻譯、廣東話口語由
    //    Claude 起草，交 Alvis 覆核／修正）──
    'lb.pageTitle': { 'zh-Hant': '溫習排行榜（僅中學適用）', 'en': 'Leaderboard (Secondary School Only)', 'yue': '溫習排行榜（淨係中學生適用）' },
    'lb.pageDesc': { 'zh-Hant': '可切換「本月」或「累積」時數排名，只顯示首 50 名，你的名次會在清單最底另外顯示；每個月 1 號「本月排行榜」會自動重新計算', 'en': 'Switch between "This Month" and "All-Time" rankings — only the top 50 are shown, with your own rank shown separately at the bottom of the list; the "This Month" ranking resets automatically on the 1st of every month', 'yue': '可以切換睇「本月」定「累積」時數排名，淨係顯示頭 50 名，你自己嘅名次會喺清單最底獨立顯示；每個月 1 號「本月排行榜」會自動重新計過' },
    'lb.periodMonthBtn': { 'zh-Hant': '本月排行榜', 'en': 'This Month', 'yue': '本月排行榜' },
    'lb.periodAlltimeBtn': { 'zh-Hant': '累積排行榜', 'en': 'All-Time', 'yue': '累積排行榜' },
    'lb.modeDistrictBtn': { 'zh-Hant': '分區個人排行榜', 'en': 'By District (Individual)', 'yue': '分區個人排行榜' },
    'lb.modeSchoolInternalBtn': { 'zh-Hant': '校內排行榜', 'en': 'Within School', 'yue': '校內排行榜' },
    'lb.modeSchoolBtn': { 'zh-Hant': '學校總排行榜', 'en': 'By School (Total)', 'yue': '學校總排行榜' },
    'lb.districtLabel': { 'zh-Hant': '地區：', 'en': 'District: ', 'yue': '地區：' },
    'lb.yourSchoolLabel': { 'zh-Hant': '你的學校：', 'en': 'Your school: ', 'yue': '你間學校：' },
    'lb.notSet': { 'zh-Hant': '未設定', 'en': 'Not set', 'yue': '未設定' },
    'lb.loading': { 'zh-Hant': '載入排行榜中…', 'en': 'Loading leaderboard…', 'yue': 'Load 緊排行榜…' },
    'lb.defaultUsername': { 'zh-Hant': '同學', 'en': 'Student', 'yue': '同學' },
    'lb.avatarAlt': { 'zh-Hant': '頭像', 'en': 'Avatar', 'yue': '頭像' },
    'lb.youSuffix': { 'zh-Hant': '（你）', 'en': ' (You)', 'yue': '（你）' },
    'lb.notApplicable': { 'zh-Hant': '不適用', 'en': 'N/A', 'yue': '不適用' },
    'lb.emptyDistrict': { 'zh-Hant': '這個地區暫時未有同學上榜，開始溫習就可以成為第一位！', 'en': 'No one from this district has made the leaderboard yet — start studying and be the first!', 'yue': '呢個地區暫時未有同學上榜，開始溫習就可以做第一位！' },
    // {msg} 係佔位符，塞入錯誤訊息本身。
    'lb.loadFailedTemplate': { 'zh-Hant': '載入排行榜失敗：{msg}', 'en': 'Failed to load leaderboard: {msg}', 'yue': 'Load 唔到排行榜：{msg}' },
    'lb.schoolNotSetMsg': { 'zh-Hant': '你的帳戶未設定學校名稱，請先到「我的帳戶」填寫學校，先可以睇到校內排行榜', 'en': 'Your account has no school set — please fill in your school under "My Account" first to see the within-school leaderboard', 'yue': '你個帳戶未填學校名，去「我的帳戶」填返先，先睇得到校內排行榜' },
    'lb.emptySchoolInternal': { 'zh-Hant': '你的學校暫時未有同學上榜，開始溫習就可以成為第一位！', 'en': 'No one from your school has made the leaderboard yet — start studying and be the first!', 'yue': '你間學校暫時未有同學上榜，開始溫習就可以做第一位！' },
    'lb.emptySchoolTotal': { 'zh-Hant': '暫時未有學校上榜，開始溫習就可以幫你的學校爭取第一！', 'en': 'No schools on the leaderboard yet — start studying and help your school claim first place!', 'yue': '暫時未有學校上榜，開始溫習幫你間學校爭第一啦！' },
    'lb.unnamedSchool': { 'zh-Hant': '未命名學校', 'en': 'Unnamed School', 'yue': '未命名學校' },

    // ── 書伴廣場（第八階段：English 由 Claude 翻譯、廣東話口語由
    //    Claude 起草，交 Alvis 覆核／修正）──
    'social.friendsTabBtn': { 'zh-Hant': '我的好友', 'en': 'My Friends', 'yue': '我嘅朋友' },
    'social.wallTabBtn': { 'zh-Hant': '尋找書伴留言牆', 'en': 'Find a Study Buddy', 'yue': '搵書伴留言牆' },
    'social.searchTitle': { 'zh-Hant': '用公開 ID 搜尋朋友', 'en': 'Search Friends by Public ID', 'yue': '用公開 ID 搵朋友' },
    'social.searchPlaceholder': { 'zh-Hant': '輸入 6 位公開 ID，例如：K7P2QX', 'en': 'Enter the 6-character public ID, e.g. K7P2QX', 'yue': '輸入 6 位公開 ID，例如：K7P2QX' },
    'social.searchBtn': { 'zh-Hant': '搜尋', 'en': 'Search', 'yue': '搜尋' },
    'social.requestsTitle': { 'zh-Hant': '收到的好友邀請', 'en': 'Friend Requests Received', 'yue': '收到嘅好友邀請' },
    'social.friendsCountPrefix': { 'zh-Hant': '我的好友（', 'en': 'My Friends (', 'yue': '我嘅好友（' },
    'social.friendsCountSuffix': { 'zh-Hant': '）', 'en': ')', 'yue': '）' },
    'social.loadingFriendsList': { 'zh-Hant': '載入中好友名單...', 'en': 'Loading friend list...', 'yue': 'Load 緊好友名單...' },
    'social.postBtn': { 'zh-Hant': '發佈徵求書伴貼文', 'en': 'Post a Study Buddy Request', 'yue': '出個搵書伴帖文' },
    'social.wallPrivacyNotice': { 'zh-Hant': '請注意：所有已登入用戶都可以看到你的貼文及留言，請勿透露個人聯絡方式或其他敏感資料。', 'en': 'Please note: all logged-in users can see your posts and comments — do not share personal contact details or other sensitive information.', 'yue': '請留意：所有已登入用戶都睇到你嘅帖文同留言，唔好透露個人聯絡方法或者其他敏感資料。' },
    'social.moreSubjectsBtn': { 'zh-Hant': '其他科目 ▾', 'en': 'Other Subjects ▾', 'yue': '其他科目 ▾' },
    'social.roleWantTaught': { 'zh-Hant': '想找人教我', 'en': 'Looking to be taught', 'yue': '想搵人教我' },
    'social.roleCanTeach': { 'zh-Hant': '我可以教人', 'en': 'I can teach', 'yue': '我可以教人' },
    'social.roleTogether': { 'zh-Hant': '想找人一齊溫書', 'en': 'Looking to study together', 'yue': '想搵人一齊溫書' },
    'social.roleLabel': { 'zh-Hant': '身份標籤 *', 'en': 'Role Tag *', 'yue': '身份標籤 *' },
    'social.subjectLabel': { 'zh-Hant': '科目標籤（可選多科，最多 3 科）', 'en': 'Subject Tags (optional, up to 3)', 'yue': '科目標籤（可以揀多科，最多 3 科）' },
    'social.contentLabel': { 'zh-Hant': '內容 *', 'en': 'Content *', 'yue': '內容 *' },
    'social.contentPlaceholder': { 'zh-Hant': '例如：DSE 數學卷一經常不及格，想找一位成績較好的同學一齊溫習，互相督促！', 'en': 'e.g. I keep failing DSE Maths Paper 1 — looking for a strong student to study with and keep each other on track!', 'yue': '例如：DSE 數學卷一成日唔合格，想搵個成績好啲嘅同學一齊溫，互相督促吓！' },
    'social.postSubmitBtn': { 'zh-Hant': '發佈', 'en': 'Post', 'yue': '發佈' },
    'social.otherSubjectsModalTitle': { 'zh-Hant': '選擇其他科目', 'en': 'Choose Another Subject', 'yue': '揀其他科目' },
    'social.loadingWall': { 'zh-Hant': '載入中...', 'en': 'Loading...', 'yue': 'Load 緊...' },
    'social.loadWallFailed': { 'zh-Hant': '載入失敗，請稍後再試', 'en': 'Failed to load, please try again later', 'yue': 'Load 唔到，遲啲再試吓' },
    // {subject} 係佔位符，塞入而家篩選緊嘅科目名（或者「全部」）。
    'social.emptyWallTemplate': { 'zh-Hant': '目前「{subject}」分類沒有貼文，換個分類看看，或者做第一個發帖的人！', 'en': 'No posts under "{subject}" yet — try another category, or be the first to post!', 'yue': '而家「{subject}」呢類冇帖文，轉個分類睇吓，或者做第一個出帖嘅人啦！' },
    'social.roleDefaultLabel': { 'zh-Hant': '書伴', 'en': 'Study Buddy', 'yue': '書伴' },
    // {n} 係佔位符，塞入留言數目。
    'social.commentsBtnTemplate': { 'zh-Hant': '留言（{n}）', 'en': 'Comments ({n})', 'yue': '留言（{n}）' },
    'social.deleteBtn': { 'zh-Hant': '刪除', 'en': 'Delete', 'yue': '刪除' },
    'social.addFriendBtn': { 'zh-Hant': '加好友', 'en': 'Add Friend', 'yue': '加好友' },
    'social.commentPlaceholder': { 'zh-Hant': '回覆這則貼文…', 'en': 'Reply to this post…', 'yue': '回覆呢個帖文…' },
    'social.sendBtn': { 'zh-Hant': '傳送', 'en': 'Send', 'yue': '傳送' },
    'social.noCommentsYet': { 'zh-Hant': '尚未有留言，做第一個留言的人吧！', 'en': 'No comments yet — be the first to comment!', 'yue': '仲未有留言，做第一個留言嘅人啦！' },
    'social.loadingComments': { 'zh-Hant': '載入留言中…', 'en': 'Loading comments…', 'yue': 'Load 緊留言…' },
    'social.loadCommentsFailed': { 'zh-Hant': '讀取留言失敗，請稍後再試', 'en': 'Failed to load comments, please try again later', 'yue': '睇唔到留言，遲啲再試吓' },
    'social.commentFailedToast': { 'zh-Hant': '留言失敗，請稍後再試', 'en': 'Failed to comment, please try again later', 'yue': '留唔到言，遲啲再試吓' },
    'social.deleteConfirm': { 'zh-Hant': '確定刪除這則貼文？', 'en': 'Delete this post?', 'yue': '真係要刪除呢個帖文？' },
    'social.postDeletedToast': { 'zh-Hant': '貼文已刪除', 'en': 'Post deleted', 'yue': '帖文刪除咗喇' },
    'social.deleteFailedToast': { 'zh-Hant': '刪除失敗，請稍後再試', 'en': 'Failed to delete, please try again later', 'yue': '刪除唔到，遲啲再試吓' },
    'social.cannotAddSelfToast': { 'zh-Hant': '不可以將自己加為好友', 'en': "You can't add yourself as a friend", 'yue': '唔可以加自己做好友' },
    'social.postingBtn': { 'zh-Hant': '發佈中…', 'en': 'Posting…', 'yue': '發佈緊…' },
    'social.selectRoleFirstToast': { 'zh-Hant': '請先揀一個身份標籤', 'en': 'Please choose a role tag first', 'yue': '揀返個身份標籤先' },
    'social.enterContentToast': { 'zh-Hant': '請輸入貼文內容', 'en': 'Please enter your post content', 'yue': '要打返啲內容先得' },
    'social.postPublishedToast': { 'zh-Hant': '貼文已發佈！', 'en': 'Post published!', 'yue': '帖文出咗喇！' },
    'social.postFailedToast': { 'zh-Hant': '發佈失敗，請稍後再試', 'en': 'Failed to post, please try again later', 'yue': '出唔到帖，遲啲再試吓' },
    'social.searchingText': { 'zh-Hant': '搜尋中...', 'en': 'Searching...', 'yue': '搵緊...' },
    'social.accountNotFoundText': { 'zh-Hant': '找不到這個公開 ID，請檢查有沒有打錯', 'en': 'Public ID not found — please check for typos', 'yue': '搵唔到呢個公開 ID，請檢查有冇打錯' },
    'social.thisIsYourOwnAccount': { 'zh-Hant': '這個是你自己的公開 ID', 'en': 'This is your own public ID', 'yue': '呢個係你自己嘅公開 ID' },
    'social.userDataNotFoundText': { 'zh-Hant': '找不到這位使用者的資料', 'en': "Couldn't find this user's data", 'yue': '搵唔到呢個用戶嘅資料' },
    'social.viewProfileAddFriendBtn': { 'zh-Hant': '看資料 / 加好友', 'en': 'View Profile / Add Friend', 'yue': '睇資料 / 加好友' },
    'social.searchFailedText': { 'zh-Hant': '搜尋失敗，請再試一次', 'en': 'Search failed, please try again', 'yue': '搵唔到，再試多次' },
    'social.noFriendsYet': { 'zh-Hant': '尚未有好友，請使用上方的公開 ID 搜尋並新增幾位！', 'en': 'No friends yet — use the public ID search above to add some!', 'yue': '未有好友，用上面嘅公開 ID 搜尋加幾位啦！' },
    'social.onlineLabel': { 'zh-Hant': '● 在線', 'en': '● Online', 'yue': '● 在線' },
    'social.sendMessageTitle': { 'zh-Hant': '傳送訊息', 'en': 'Send Message', 'yue': '傳送訊息' },
    'social.viewProfileLink': { 'zh-Hant': '看資料 ›', 'en': 'View Profile ›', 'yue': '睇資料 ›' },
    'social.acceptBtn': { 'zh-Hant': '接受', 'en': 'Accept', 'yue': '接受' },
    'social.declineBtn': { 'zh-Hant': '拒絕', 'en': 'Decline', 'yue': '拒絕' },
    'social.alreadyFriendsTag': { 'zh-Hant': '已經是好友', 'en': 'Already Friends', 'yue': '已經係好友' },
    'social.removeFriendBtn': { 'zh-Hant': '移除好友', 'en': 'Remove Friend', 'yue': '移除好友' },
    'social.theyWantToAddYou': { 'zh-Hant': '對方想加你做好友', 'en': 'This person wants to add you as a friend', 'yue': '對方想加你做好友' },
    'social.requestSentWaiting': { 'zh-Hant': '邀請已送出，等待回覆', 'en': 'Request sent, awaiting reply', 'yue': '邀請送咗喇，等緊回覆' },
    'social.loadingFriendStatus': { 'zh-Hant': '載入中好友狀態...', 'en': 'Loading friend status...', 'yue': 'Load 緊好友狀態...' },
    'social.loadFriendStatusFailed': { 'zh-Hant': '讀取好友狀態失敗', 'en': 'Failed to load friend status', 'yue': '睇唔到好友狀態' },
    'social.requestAlreadySentToast': { 'zh-Hant': '已經送了邀請，等待對方回覆', 'en': 'Request already sent, awaiting reply', 'yue': '已經送咗邀請，等緊對方回覆' },
    'social.alreadyFriendsToast': { 'zh-Hant': '你們已經是好友', 'en': "You're already friends", 'yue': '你哋已經係好友喇' },
    'social.requestSentToast': { 'zh-Hant': '好友邀請已送出，等對方接受', 'en': 'Friend request sent, waiting for them to accept', 'yue': '好友邀請送咗喇，等對方接受' },
    // {msg} 係佔位符，塞入錯誤訊息本身。
    'social.sendRequestFailedTemplate': { 'zh-Hant': '送出邀請失敗：{msg}', 'en': 'Failed to send request: {msg}', 'yue': '送唔到邀請：{msg}' },
    'social.becameFriendsToast': { 'zh-Hant': '已成為好友！', 'en': 'You are now friends!', 'yue': '而家係好友喇！' },
    'social.requestDeclinedToast': { 'zh-Hant': '已拒絕邀請', 'en': 'Request declined', 'yue': '拒絕咗邀請' },
    // {msg} 係佔位符，塞入錯誤訊息本身。
    'social.respondFailedTemplate': { 'zh-Hant': '操作失敗：{msg}', 'en': 'Action failed: {msg}', 'yue': '操作失敗：{msg}' },
    'social.removeFriendConfirm': { 'zh-Hant': '確定要移除這位好友嗎？', 'en': 'Remove this friend?', 'yue': '真係要移除呢個好友？' },
    'social.friendRemovedToast': { 'zh-Hant': '已移除好友', 'en': 'Friend removed', 'yue': '移除咗好友喇' },
    // {msg} 係佔位符，塞入錯誤訊息本身。
    'social.removeFriendFailedTemplate': { 'zh-Hant': '移除失敗：{msg}', 'en': 'Failed to remove: {msg}', 'yue': '移除唔到：{msg}' },

    // ── 即時對話浮動視窗（右下角圓形掣）──
    'chatdock.title': { 'zh-Hant': '即時對話', 'en': 'Chat', 'yue': '即時對話' },
    'chatdock.noFriendsEmpty': { 'zh-Hant': '尚未有好友，請先到「書伴廣場」新增幾位！', 'en': 'No friends yet — go to "Study Buddy Plaza" to add some!', 'yue': '仲未有好友，去「書伴廣場」加幾個先啦！' },
    'chatdock.noConversationsEmpty': { 'zh-Hant': '尚未有任何對話紀錄，請到「書伴廣場」找一位好友，按「聊天」開始對話！', 'en': 'No conversations yet — go to "Study Buddy Plaza" and tap "💬" on a friend to start chatting!', 'yue': '仲未有對話記錄，去「書伴廣場」揾個好友撳「💬」開始傾偈啦！' },

    // ── 溫習日記（第九階段：English 由 Claude 翻譯、廣東話口語由
    //    Claude 起草，交 Alvis 覆核／修正）──
    'diary.backButton': { 'zh-Hant': '← 返回我的溫習日記', 'en': '← Back to My Study Diary', 'yue': '← 返去我嘅溫習日記' },
    'diary.photosLabel': { 'zh-Hant': '相片', 'en': 'Photos', 'yue': '相片' },
    'diary.followingLabel': { 'zh-Hant': '追蹤中', 'en': 'Following', 'yue': '追蹤緊' },
    'diary.postPhotoBtn': { 'zh-Hant': '發佈今日溫習相片', 'en': "Post Today's Study Photo", 'yue': 'Post 返張今日溫習相' },
    'diary.postPhotoBtnLocked': { 'zh-Hant': '發佈今日溫習相片', 'en': "Post Today's Study Photo", 'yue': 'Post 返張今日溫習相' },
    'diary.uploadingBtn': { 'zh-Hant': '上傳中…', 'en': 'Uploading…', 'yue': '上傳緊…' },
    'diary.postPhotoHint': { 'zh-Hant': '每日限發佈一張，需條件：在視訊溫習室累積溫習滿 15 分鐘', 'en': 'Limited to one photo per day, and requires 15 minutes of accumulated study time in the Video Study Room', 'yue': '每日淨係可以出一張，條件：喺視訊溫習室溫夠 15 分鐘先得' },
    'diary.myPhotosHeading': { 'zh-Hant': '我的溫習相片', 'en': 'My Study Photos', 'yue': '我嘅溫習相片' },
    'diary.photosHeadingGeneric': { 'zh-Hant': '溫習相片', 'en': 'Study Photos', 'yue': '溫習相片' },
    'diary.noPhotosYet': { 'zh-Hant': '仲未發佈過溫習相片', 'en': 'No study photos posted yet', 'yue': '仲未 Post 過溫習相片' },
    'diary.moreBtn': { 'zh-Hant': '更多', 'en': 'More', 'yue': '更多' },
    'diary.loginFirstMember': { 'zh-Hant': '請先登入', 'en': 'Please log in first', 'yue': '要登入會員先得' },
    'diary.alreadyPostedToday': { 'zh-Hant': '今日已經發佈過一張溫習相片，請明天再發佈', 'en': "You've already posted a study photo today — please come back tomorrow", 'yue': '今日已經 Post 咗張溫習相喇，聽日先再 Post 啦' },
    // {min} 係佔位符，塞入所需分鐘數；{cur} 係佔位符，塞入現時已累積分鐘數。
    'diary.needMoreMinutesTemplate': { 'zh-Hant': '需要在視訊溫習室累積溫習滿 {min} 分鐘，先可以發佈當日溫習相片（現時：{cur} 分鐘）', 'en': 'You need {min} minutes of accumulated study time in the Video Study Room to post today’s study photo (currently: {cur} minutes)', 'yue': '要喺視訊溫習室溫夠 {min} 分鐘，先可以 Post 返張當日溫習相（而家：{cur} 分鐘）' },
    'diary.imageLoadFailed': { 'zh-Hant': '圖片載入失敗，請更換其他相片', 'en': 'Failed to load the image, please choose another photo', 'yue': 'Load 唔到張相，換第張啦' },
    'diary.photoPostedToast': { 'zh-Hant': '溫習相片已成功發佈！', 'en': 'Study photo posted!', 'yue': '溫習相 Post 咗喇！' },
    'diary.notEligibleFallback': { 'zh-Hant': '尚未符合發佈條件', 'en': 'You do not meet the posting conditions yet', 'yue': '仲未夠條件 Post 相' },
    'diary.tooManyRequestsFallback': { 'zh-Hant': '操作次數過多，請稍後再試', 'en': 'Too many attempts, please try again later', 'yue': '搞得太密，遲啲再試吓' },
    'diary.photoRejectedFallback': { 'zh-Hant': '相片不符合要求，請更換其他相片', 'en': 'This photo does not meet the requirements, please choose another one', 'yue': '呢張相唔啱要求，換第張啦' },
    // {msg} 係佔位符，塞入錯誤訊息本身。
    'diary.postFailedTemplate': { 'zh-Hant': '發佈失敗：{msg}', 'en': 'Failed to post: {msg}', 'yue': 'Post 唔到：{msg}' },
    'diary.userNotFound': { 'zh-Hant': '找不到這位使用者', 'en': 'User not found', 'yue': '搵唔到呢個用戶' },
    'diary.photoAlt': { 'zh-Hant': '溫習相片', 'en': 'Study photo', 'yue': '溫習相片' },

    // ── 追蹤書伴（Follow） ──
    'follow.alreadyFollowingBtn': { 'zh-Hant': '已追蹤（點擊取消）', 'en': 'Following (tap to unfollow)', 'yue': '已追蹤緊（撳一下取消）' },
    'follow.verbTutor': { 'zh-Hant': '導師', 'en': 'Tutor', 'yue': '導師' },
    'follow.verbBuddy': { 'zh-Hant': '書伴', 'en': 'Study Buddy', 'yue': '書伴' },
    // {verb} 係佔位符，塞入上面 follow.verbTutor／follow.verbBuddy 其中一個。
    'follow.followBtnTemplate': { 'zh-Hant': '追蹤{verb}', 'en': 'Follow {verb}', 'yue': '追蹤{verb}' },
    'follow.followedToast': { 'zh-Hant': '已追蹤這位書伴！', 'en': 'You are now following this study buddy!', 'yue': '追蹤咗呢位書伴喇！' },
    // {msg} 係佔位符，塞入錯誤訊息本身。
    'follow.followFailedTemplate': { 'zh-Hant': '追蹤失敗：{msg}', 'en': 'Failed to follow: {msg}', 'yue': '追蹤唔到：{msg}' },
    'follow.unfollowedToast': { 'zh-Hant': '已取消追蹤', 'en': 'Unfollowed', 'yue': '取消咗追蹤' },
    // {msg} 係佔位符，塞入錯誤訊息本身。
    'follow.unfollowFailedTemplate': { 'zh-Hant': '取消追蹤失敗：{msg}', 'en': 'Failed to unfollow: {msg}', 'yue': '取消唔到追蹤：{msg}' },
    'follow.followingListTitle': { 'zh-Hant': '追蹤中名單', 'en': 'Following List', 'yue': '追蹤緊名單' },
    'follow.followersListTitle': { 'zh-Hant': '粉絲名單', 'en': 'Followers List', 'yue': '粉絲名單' },
    'follow.loadingList': { 'zh-Hant': '載入中...', 'en': 'Loading...', 'yue': 'Load 緊...' },
    'follow.noFollowingYet': { 'zh-Hant': '未有追蹤緊任何書伴', 'en': 'Not following any study buddies yet', 'yue': '未追蹤緊任何書伴' },
    'follow.noFollowersYet': { 'zh-Hant': '仲未有粉絲', 'en': 'No followers yet', 'yue': '仲未有粉絲' },
    'follow.noUserDataFound': { 'zh-Hant': '找不到相關用戶資料', 'en': "Couldn't find the related user data", 'yue': '搵唔到相關用戶資料' },
    'follow.loadListFailed': { 'zh-Hant': '讀取名單失敗，請稍後再試', 'en': 'Failed to load the list, please try again later', 'yue': '睇唔到名單，遲啲再試吓' },

    // ── 科目剔選器共用文字（第十階段：English 由 Claude 翻譯、廣東話
    //    口語由 Claude 起草，等 Alvis 覆核） ──
    'subject.customPlaceholderAdd': { 'zh-Hant': '其他科目（自行輸入，按 Enter 新增）', 'en': 'Other subject (type your own, press Enter to add)', 'yue': '其他科目（自己打，撳 Enter 加）' },
    'subject.customPlaceholderSelect': { 'zh-Hant': '其他科目（自行輸入，按 Enter 選定）', 'en': 'Other subject (type your own, press Enter to select)', 'yue': '其他科目（自己打，撳 Enter 揀）' },
    // {max} 係佔位符，塞入上限數字。
    'subject.maxReachedPlaceholderTemplate': { 'zh-Hant': '最多可揀 {max} 科', 'en': 'You can choose up to {max} subjects', 'yue': '最多可以揀 {max} 科' },
    // {n}／{max} 係佔位符，分別塞入已選數量／上限數字。
    'subject.selectedCountTemplate': { 'zh-Hant': '已選 {n} / {max} 科', 'en': '{n} / {max} selected', 'yue': '揀咗 {n} / {max} 科' },
    // {max} 係佔位符，塞入上限數字。
    'subject.maxFavToastTemplate': { 'zh-Hant': '最多只可以揀 {max} 個喜愛學科', 'en': 'You can only choose up to {max} favourite subjects', 'yue': '最多淨係揀得 {max} 個心水學科' },

    // ── 視訊溫習室：大廳空狀態／房卡／載入錯誤／分類彈窗／建房表格 ──
    'room.emptyLobbyAll': { 'zh-Hant': '目前大廳沒有公開的溫習房', 'en': 'There are currently no public study rooms in the lobby', 'yue': '而家大廳未有公開溫習房' },
    // {category} 係佔位符，塞入分類名稱（已翻譯）。
    'room.emptyLobbyCategoryTemplate': { 'zh-Hant': '目前「{category}」分類沒有公開的溫習房', 'en': 'There are currently no public study rooms in the "{category}" category', 'yue': '而家「{category}」呢個分類未有公開溫習房' },
    'room.emptyLobbyHint': { 'zh-Hant': '點擊上方「+ 建立新溫習房」來開立第一個房間吧！', 'en': 'Tap "+ Create New Room" above to open the first room!', 'yue': '撳上面「+ 建立新溫習房」開第一間房啦！' },
    'room.liveNow': { 'zh-Hant': '直播中', 'en': 'Live now', 'yue': '直播緊' },
    'room.hostPrefix': { 'zh-Hant': '房主：', 'en': 'Host: ', 'yue': '房主：' },
    'room.anonymousStudent': { 'zh-Hant': '匿名同學', 'en': 'Anonymous student', 'yue': '匿名同學仔' },
    // {count}／{max}／{duration} 係佔位符。
    'room.capacityInfoTemplate': { 'zh-Hant': '{count}/{max} 人 · 每輪專注：{duration} 分鐘', 'en': '{count}/{max} people · Focus round: {duration} min', 'yue': '{count}/{max} 人 · 每輪專注：{duration} 分鐘' },
    'room.joinRoom': { 'zh-Hant': '加入房間', 'en': 'Join Room', 'yue': '加入房間' },
    'room.deleteRoom': { 'zh-Hant': '刪除', 'en': 'Delete', 'yue': '刪除' },
    'room.loadErrorTitle': { 'zh-Hant': '暫時未能載入公開溫習房列表', 'en': 'Unable to load the public study room list right now', 'yue': '暫時 Load 唔到公開溫習房列表' },
    'room.loadErrorHint': { 'zh-Hant': '請檢查網絡連線，或稍後再試。', 'en': 'Please check your network connection, or try again later.', 'yue': '睇下網絡得唔得，或者遲啲再試吓' },
    'room.reload': { 'zh-Hant': '重新載入', 'en': 'Reload', 'yue': '重新 Load 過' },
    'room.lobbyTitleSecondary': { 'zh-Hant': '公開溫習大廳（中學生專用）', 'en': 'Public Study Lobby (Secondary Students Only)', 'yue': '公開溫習大廳（中學生專用）' },
    'room.lobbyTitlePublic': { 'zh-Hant': '公開溫習大廳（公開溫習室）', 'en': 'Public Study Lobby (Public Room)', 'yue': '公開溫習大廳（公開溫習室）' },
    'room.poolPillSecondary': { 'zh-Hant': '中學生溫習室', 'en': 'Secondary', 'yue': '中學生溫習室' },
    'room.poolPillPublic': { 'zh-Hant': '公開溫習室', 'en': 'Public', 'yue': '公開溫習室' },
    'room.poolPillAdminSwitch': { 'zh-Hant': '切換檢視此溫習室', 'en': 'Switch to view this lobby', 'yue': '轉去睇呢個溫習室' },
    'room.poolPillLockedTip': { 'zh-Hant': '你的帳戶不屬於這個溫習室，點擊了解原因', 'en': 'Your account is not in this lobby. Tap to learn why.', 'yue': '你個帳戶唔屬於呢個溫習室，撳嚟睇吓點解' },
    'room.poolHintSecondary': { 'zh-Hant': '你在「中學生溫習室」：只會看到中學生開的公開房間。想和非中學生的朋友一起溫習，可用好友邀請或密碼房。', 'en': 'You are in the Secondary lobby: only public rooms opened by secondary students show here. To study with non-secondary friends, use a friend invite or a password room.', 'yue': '你喺「中學生溫習室」：淨係會見到中學生開嘅公開房。想同唔係中學生嘅朋友一齊溫，可以用好友邀請或者密碼房。' },
    'room.poolHintPublic': { 'zh-Hant': '你在「公開溫習室」：中學生的公開房間不會在這裏顯示。想和中學生朋友一起溫習，可用好友邀請或密碼房。', 'en': 'You are in the Public lobby: public rooms opened by secondary students do not show here. To study with secondary-student friends, use a friend invite or a password room.', 'yue': '你喺「公開溫習室」：中學生開嘅公開房唔會喺度顯示。想同中學生朋友一齊溫，可以用好友邀請或者密碼房。' },
    'room.adminViewSuffix': { 'zh-Hant': '（管理員檢視）', 'en': ' (Admin View)', 'yue': '（管理員檢視）' },
    'room.youAreInSecondary': { 'zh-Hant': '你目前屬於：中學溫習室', 'en': 'You currently belong to: Secondary School Room', 'yue': '你而家屬於：中學溫習室' },
    'room.youAreInPublic': { 'zh-Hant': '你目前屬於：公開溫習室', 'en': 'You currently belong to: Public Room', 'yue': '你而家屬於：公開溫習室' },
    'room.poolInfoTitle': { 'zh-Hant': '公開溫習大廳的分類方式', 'en': 'How the Public Study Lobby is grouped', 'yue': '公開溫習大廳點樣分類' },
    'room.poolInfoIntro': { 'zh-Hant': '為保障未成年使用者的安全，「公開溫習大廳」會根據帳戶類型，分成以下兩個獨立顯示的部分：', 'en': 'To help protect younger users, the Public Study Lobby is split into two separately-shown sections based on account type:', 'yue': '為咗保障未成年用戶嘅安全，「公開溫習大廳」會跟帳戶類型，分開以下兩個獨立顯示嘅部分：' },
    'room.poolInfoSecondaryLabel': { 'zh-Hant': '中學溫習室：', 'en': 'Secondary School Room: ', 'yue': '中學溫習室：' },
    'room.poolInfoSecondaryDesc': { 'zh-Hant': '供已完成學生身份驗證的中學生（中一至中六）瀏覽及建立房間。', 'en': 'For verified secondary students (S1–S6) to browse and create rooms.', 'yue': '畀已完成學生身份驗證嘅中學生（中一至中六）瀏覽同開房。' },
    'room.poolInfoPublicLabel': { 'zh-Hant': '公開溫習室：', 'en': 'Public Room: ', 'yue': '公開溫習室：' },
    'room.poolInfoPublicDesc': { 'zh-Hant': '供中四或以上的同學及其他使用者（包括大專生、自修生、成年人等）瀏覽及建立房間；中一至中三同學不可使用。', 'en': 'For S4 or above and other users (including tertiary students, self-study learners and adults) to browse and create rooms; S1–S3 students cannot use it.', 'yue': '畀中四或以上同學同其他用戶（包括大專生、自修生、成年人等）瀏覽同開房；中一至中三同學唔可以用。' },
    'room.poolInfoBullet1': { 'zh-Hant': '中四至中六同學可自由切換兩個溫習室，在哪一個溫習室建立房間，房間就只會在該溫習室顯示；其他使用者只能瀏覽及加入自己可使用的溫習室。', 'en': 'S4–S6 students can switch between both study rooms; a room only appears in the study room it was created in. Other users can only browse and join the study rooms available to them.', 'yue': '中四至中六同學可以自由轉兩個溫習室，喺邊個溫習室開房，間房就只會喺嗰邊顯示；其他用戶只可以瀏覽同加入自己用得嘅溫習室。' },
    'room.poolInfoBullet2': { 'zh-Hant': '設有密碼鎖的房間，或透過好友邀請加入的房間，均不受此分類限制。', 'en': 'Rooms with a password lock, or rooms joined through a friend invite, are not affected by this grouping.', 'yue': '有密碼鎖嘅房間，或者透過好友邀請加入嘅房間，都唔受呢個分類限制。' },
    'room.poolInfoBullet3': { 'zh-Hant': '此分類以帳戶填寫的年級及學生身份驗證結果為依據。年級屬使用者自行申報，如發現虛報，帳戶可能會被暫停或終止使用資格。', 'en': 'This classification is based on the grade on your account and your student verification result. Grade is self-declared; false declarations may lead to suspension or termination of your account.', 'yue': '呢個分類根據帳戶填寫嘅年級同學生身份驗證結果。年級係用戶自己申報，如果發現虛報，帳戶可能會被暫停或者終止使用資格。' },
    'room.gotIt': { 'zh-Hant': '知道了', 'en': 'Got it', 'yue': '知道喇' },
    'room.createModalTitle': { 'zh-Hant': '建立公開溫習房', 'en': 'Create a Public Study Room', 'yue': '開間公開溫習房' },
    'room.createModalSubtitle': { 'zh-Hant': '讓其他同學在公開大廳看到並加入你的房間', 'en': 'Let other students see and join your room in the public lobby', 'yue': '等其他同學喺公開大廳見到同加入你間房' },
    'room.roomNameLabel': { 'zh-Hant': '溫習房間名稱 *', 'en': 'Room Name *', 'yue': '溫習房間名稱 *' },
    'room.roomSubjectLabel': { 'zh-Hant': '溫習學科 *', 'en': 'Subject *', 'yue': '溫習學科 *' },
    'room.subjectOther': { 'zh-Hant': '其他', 'en': 'Other', 'yue': '其他' },
    'room.capacityLabel': { 'zh-Hant': '房間人數上限', 'en': 'Room Capacity', 'yue': '房間人數上限' },
    'room.capacity2': { 'zh-Hant': '2 人房', 'en': '2 people', 'yue': '2 人房' },
    'room.capacity4': { 'zh-Hant': '4 人房', 'en': '4 people', 'yue': '4 人房' },
    'room.capacityHint': { 'zh-Hant': '建立之後就不能在房間中更改，適合想與少數朋友獨用一間房的情況', 'en': 'This cannot be changed after the room is created — good for a small room shared with a few friends', 'yue': '開咗房之後就唔改得，啱想同少數朋友獨用一間房嘅情況' },
    'room.durationLabel': { 'zh-Hant': '預計溫習時間 (分鐘)', 'en': 'Planned Study Duration (minutes)', 'yue': '預計溫習時間 (分鐘)' },
    'room.duration15': { 'zh-Hant': '15 分鐘', 'en': '15 minutes', 'yue': '15 分鐘' },
    'room.duration30': { 'zh-Hant': '30 分鐘', 'en': '30 minutes', 'yue': '30 分鐘' },
    'room.duration40': { 'zh-Hant': '40 分鐘', 'en': '40 minutes', 'yue': '40 分鐘' },
    'room.duration45': { 'zh-Hant': '45 分鐘', 'en': '45 minutes', 'yue': '45 分鐘' },
    'room.duration60': { 'zh-Hant': '60 分鐘', 'en': '60 minutes', 'yue': '60 分鐘' },
    'room.durationHint': { 'zh-Hant': '這個時間只會顯示在公開大廳的房間列表，讓其他同學參考；房間不會因為時間到而自動結束，你可以隨時繼續溫習或退出房間', 'en': "This is only shown in the public lobby's room list for reference — the room won't automatically end when time is up; you can keep studying or leave anytime", 'yue': '呢個時間淨係擺喺公開大廳嘅房間列表俾其他同學參考；時間到咗房都唔會自動完，你隨時可以繼續溫習或者退房' },
    'room.passwordLabel': { 'zh-Hant': '房間密碼鎖（4 位數字，留空則不設密碼）', 'en': 'Room Password (4 digits, leave blank for no password)', 'yue': '房間密碼鎖（4 位數字，留空即係唔設密碼）' },
    'room.passwordPlaceholder': { 'zh-Hant': '例如 1234', 'en': 'e.g. 1234', 'yue': '例如 1234' },
    'room.passwordHint': { 'zh-Hant': '設定之後，只有輸入正確密碼的同學才可以加入這個溫習室，適合想與指定朋友私下溫習的情況；房間在公開大廳依然看得到，但會加上鎖頭標示。', 'en': 'Once set, only students who enter the correct password can join this room — good for studying privately with specific friends; the room is still visible in the public lobby but shown with a 🔒 mark.', 'yue': '設定咗之後，淨係打啱密碼嘅同學先入得嚟，啱想同指定朋友私下溫習嘅情況；間房喺公開大廳都仲係見到，不過會加個 🔒 標示。' },
    'room.createSubmit': { 'zh-Hant': '立即建立並廣播', 'en': 'Create & Broadcast Now', 'yue': '即刻開房廣播' },

    // ── 會員個人資料／帳戶設定 ──
    'profile.heading': { 'zh-Hant': '我的帳戶', 'en': 'My Account', 'yue': '我的帳戶' },
    'profile.logout': { 'zh-Hant': '登出帳號', 'en': 'Log Out', 'yue': '登出帳號' },
    'profile.tabInfo': { 'zh-Hant': '個人資料', 'en': 'Profile', 'yue': '個人資料' },
    'profile.tabPassword': { 'zh-Hant': '更改登入密碼', 'en': 'Change Password', 'yue': '改登入密碼' },
    'profile.tabNotify': { 'zh-Hant': '通知', 'en': 'Notifications', 'yue': '通知' },
    'auth.googleLoginBtn': { 'zh-Hant': '使用 Google 帳戶登入', 'en': 'Sign in with Google', 'yue': '用 Google 帳戶登入' },
    'auth.googleRegisterBtn': { 'zh-Hant': '使用 Google 帳戶註冊', 'en': 'Sign up with Google', 'yue': '用 Google 帳戶註冊' },
    'auth.orUseAccountId': { 'zh-Hant': '或使用帳號 ID', 'en': 'or use an account ID', 'yue': '或者用帳號 ID' },
    'auth.googleNotInApp': { 'zh-Hant': 'App 暫未支援 Google 登入，請使用帳號 ID 登入', 'en': 'Google sign-in is not yet available in the app. Please sign in with your account ID.', 'yue': 'App 暫時未支援 Google 登入，請用帳號 ID 登入' },
    'auth.googlePopupBlocked': { 'zh-Hant': '瀏覽器擋住了 Google 登入視窗，請容許彈出視窗後再試', 'en': 'The Google sign-in window was blocked. Please allow pop-ups and try again.', 'yue': '瀏覽器擋咗 Google 登入視窗，請容許彈出視窗再試' },
    'auth.googleLoginFailedTemplate': { 'zh-Hant': 'Google 登入失敗：{error}', 'en': 'Google sign-in failed: {error}', 'yue': 'Google 登入失敗：{error}' },
    'auth.googleCompleteBannerTemplate': { 'zh-Hant': '你正以 Google 帳戶（{email}）註冊。請填寫以下資料完成註冊；之後按「使用 Google 帳戶登入」即可登入。', 'en': 'You are signing up with your Google account ({email}). Fill in the details below to finish; afterwards, use "Sign in with Google" to sign in.', 'yue': '你用緊 Google 帳戶（{email}）註冊。填好以下資料就完成；之後撳「用 Google 帳戶登入」就可以登入。' },
    'auth.useGoogleForThisAccount': { 'zh-Hant': '這個帳戶使用 Google 註冊，請按「使用 Google 帳戶登入」', 'en': 'This account uses Google. Please choose "Sign in with Google".', 'yue': '呢個帳戶用 Google 註冊，請撳「用 Google 帳戶登入」' },
    'core.registerSuccessGoogleTemplate': { 'zh-Hant': '註冊成功！你的帳號 ID 是「{id}」，之後按「使用 Google 帳戶登入」即可登入', 'en': 'Signed up! Your account ID is "{id}". Use "Sign in with Google" to sign in next time.', 'yue': '註冊成功！你嘅帳號 ID 係「{id}」，之後撳「用 Google 帳戶登入」就得' },
    'profile.googleNoPassword': { 'zh-Hant': '你的帳戶使用 Google 登入，毋須設定密碼。如要更改密碼，請到 Google 帳戶設定。', 'en': 'Your account uses Google sign-in, so no password is needed here. To change your password, go to your Google account settings.', 'yue': '你個帳戶用 Google 登入，唔使設定密碼。要改密碼，請去 Google 帳戶設定。' },
    'native.offlineTitle': { 'zh-Hant': '未能連線', 'en': 'No connection', 'yue': '連唔到網絡' },
    'native.offlineDesc': { 'zh-Hant': '請檢查 Wi-Fi 或流動數據。連線恢復後會自動繼續。', 'en': 'Please check your Wi-Fi or mobile data. The app will continue automatically once you are back online.', 'yue': '請檢查 Wi-Fi 或者流動數據。網絡返咗之後會自動繼續。' },
    'native.offlineRetry': { 'zh-Hant': '重試', 'en': 'Retry', 'yue': '再試' },
    'native.forceUpdateTitle': { 'zh-Hant': '請更新書伴 App', 'en': 'Please update ConcenMate', 'yue': '請更新書伴 App' },
    'native.forceUpdateDesc': { 'zh-Hant': '這個版本已經不再支援，請到 Google Play 更新至最新版本後再使用。', 'en': 'This version is no longer supported. Please update to the latest version on Google Play.', 'yue': '呢個版本已經唔再支援，請去 Google Play 更新到最新版本先再用。' },
    'native.forceUpdateBtn': { 'zh-Hant': '前往 Google Play', 'en': 'Open Google Play', 'yue': '去 Google Play' },
    'push.channelName': { 'zh-Hant': '一般通知', 'en': 'General', 'yue': '一般通知' },
    'push.askConfirm': { 'zh-Hant': '開啟通知後，好友邀請、私訊及你追蹤的主播開始直播時，書伴會通知你。香港時間晚上 11 時至早上 7 時不會發出通知。要開啟通知嗎？', 'en': 'Turn on notifications to hear about friend requests, messages and when streamers you follow go live. No notifications are sent from 11pm to 7am (Hong Kong time). Turn on notifications?', 'yue': '開咗通知之後，有好友邀請、私訊同埋你追蹤嘅主播開始直播，書伴都會通知你。香港時間夜晚 11 點至朝早 7 點唔會發通知。要開通知嗎？' },
    'push.permOn': { 'zh-Hant': '此裝置已開啟通知', 'en': 'Notifications are on for this device', 'yue': '呢部裝置已經開咗通知' },
    'push.permOff': { 'zh-Hant': '此裝置未開啟通知', 'en': 'Notifications are off for this device', 'yue': '呢部裝置未開通知' },
    'push.enableBtn': { 'zh-Hant': '開啟通知', 'en': 'Turn on notifications', 'yue': '開通知' },
    'push.enableHint': { 'zh-Hant': '如按下後沒有反應，請到手機「設定」→「應用程式」→「書伴 ConcenMate」→「通知」開啟。', 'en': 'If nothing happens, open your phone Settings → Apps → 書伴 ConcenMate → Notifications.', 'yue': '如果撳完冇反應，請去手機「設定」→「應用程式」→「書伴 ConcenMate」→「通知」開返。' },
    'push.typeRoomInvite': { 'zh-Hant': '好友邀請你進入溫習室', 'en': 'Friend invites you to a study room', 'yue': '好友邀請你入溫習室' },
    'push.typeFriend': { 'zh-Hant': '新好友邀請／對方接受邀請', 'en': 'Friend requests and acceptances', 'yue': '新好友邀請／對方接受邀請' },
    'push.typeDm': { 'zh-Hant': '新私訊（不顯示訊息內容）', 'en': 'New messages (content not shown)', 'yue': '新私訊（唔會顯示內容）' },
    'push.typeLive': { 'zh-Hant': '你追蹤的主播開始直播', 'en': 'Streamers you follow go live', 'yue': '你追蹤嘅主播開始直播' },
    'push.typeDaily': { 'zh-Hant': '每日溫習提醒', 'en': 'Daily study reminder', 'yue': '每日溫習提醒' },
    'push.typeStreak': { 'zh-Hant': '連續溫習日數快將中斷（晚上 8 時）', 'en': 'Study streak about to break (8pm)', 'yue': '連續溫習日數就快斷（夜晚 8 點）' },
    'push.reminderTimeLabel': { 'zh-Hant': '每日提醒時間', 'en': 'Daily reminder time', 'yue': '每日提醒時間' },
    'push.quietHint': { 'zh-Hant': '香港時間晚上 11 時至早上 7 時為寧靜時間，期間不會發出任何通知。書伴不會發送宣傳或廣告通知。', 'en': 'Quiet hours are 11pm to 7am (Hong Kong time); no notifications are sent then. ConcenMate never sends promotional notifications.', 'yue': '香港時間夜晚 11 點至朝早 7 點係寧靜時間，期間唔會發任何通知。書伴唔會發宣傳或者廣告通知。' },
    'push.saveBtn': { 'zh-Hant': '儲存通知設定', 'en': 'Save notification settings', 'yue': '儲存通知設定' },
    'push.savedToast': { 'zh-Hant': '已儲存通知設定', 'en': 'Notification settings saved', 'yue': '已經儲存通知設定' },
    'push.testBtn': { 'zh-Hant': '發送測試通知', 'en': 'Send a test notification', 'yue': '發送測試通知' },
    'push.testSentToast': { 'zh-Hant': '已發送測試通知。請先返回手機主畫面，數秒後應會收到。', 'en': 'Test notification sent. Go to your home screen; it should arrive in a few seconds.', 'yue': '已經發送測試通知。請返去手機主畫面，等幾秒應該會收到。' },
    'profile.changeAvatar': { 'zh-Hant': '更換頭像', 'en': 'Change Avatar', 'yue': '換頭像' },
    'profile.avatarHint': { 'zh-Hant': '上傳後會經系統自動檢測，如相片含有不當內容將會被拒絕。', 'en': 'Uploaded photos are automatically checked by the system — photos with inappropriate content will be rejected.', 'yue': '上傳咗之後系統會自動檢查，如果張相有唔妥當內容會俾拒絕' },
    'profile.usernameLabel': { 'zh-Hant': '暱稱（顯示名稱）', 'en': 'Nickname (display name)', 'yue': '暱稱（顯示名稱）' },
    'profile.usernamePlaceholder': { 'zh-Hant': '例如：Alex Wong', 'en': 'e.g. Alex Wong', 'yue': '例如：Alex Wong' },
    'profile.contactEmailLabel': { 'zh-Hant': '聯絡電郵 (用於驗證身份 / 日後接收通知)', 'en': 'Contact Email (used for identity verification / future notifications)', 'yue': '聯絡電郵（用嚟驗證身份／日後收通知）' },
    'profile.contactEmailPlaceholder': { 'zh-Hant': '例如：abc@gmail.com', 'en': 'e.g. abc@gmail.com', 'yue': '例如：abc@gmail.com' },
    'profile.resendVerifyBtn': { 'zh-Hant': '重新發送驗證電郵', 'en': 'Resend Verification Email', 'yue': '再 send 多次驗證電郵' },
    'profile.schoolLabel': { 'zh-Hant': '學校名稱', 'en': 'School Name', 'yue': '學校名稱' },
    'profile.gradeLabel': { 'zh-Hant': '現時年級', 'en': 'Current Grade', 'yue': '現時年級' },
    'profile.gradeS1': { 'zh-Hant': '中一 (S1)', 'en': 'Secondary 1 (S1)', 'yue': '中一 (S1)' },
    'profile.gradeS2': { 'zh-Hant': '中二 (S2)', 'en': 'Secondary 2 (S2)', 'yue': '中二 (S2)' },
    'profile.gradeS3': { 'zh-Hant': '中三 (S3)', 'en': 'Secondary 3 (S3)', 'yue': '中三 (S3)' },
    'profile.gradeS4': { 'zh-Hant': '中四 (S4)', 'en': 'Secondary 4 (S4)', 'yue': '中四 (S4)' },
    'profile.gradeS5': { 'zh-Hant': '中五 (S5)', 'en': 'Secondary 5 (S5)', 'yue': '中五 (S5)' },
    'profile.gradeS6': { 'zh-Hant': '中六 (S6 DSE)', 'en': 'Secondary 6 (S6 DSE)', 'yue': '中六 (S6 DSE)' },
    'profile.gradeTertiary': { 'zh-Hant': '大專 / 大學', 'en': 'Post-secondary / University', 'yue': '大專 / 大學' },
    'profile.gradeOther': { 'zh-Hant': '其他 / 自修生', 'en': 'Other / Self-studying', 'yue': '其他 / 自修生' },
    'profile.readonlyNoticeBefore': { 'zh-Hant': 'ⓘ 為保障帳戶資料之準確性及安全性，聯絡電郵、學校名稱及現時年級三項資料現為唯讀，用戶未能自行修改。如需更改上述資料，敬請透過電郵', 'en': 'ⓘ To protect the accuracy and security of account data, the contact email, school name and current grade are now read-only and cannot be edited by users. To change any of these, please contact us by email at', 'yue': 'ⓘ 為咗保障帳戶資料嘅準確性同安全性，聯絡電郵、學校名稱同現時年級呢三項而家係唯讀，用戶自己改唔到。如果想改呢啲資料，麻煩電郵去' },
    'profile.readonlyNoticeAfter': { 'zh-Hant': '與本公司聯絡，本公司將協助處理用戶之更改申請。', 'en': ', and we will help process your change request.', 'yue': '，我哋會幫手處理你嘅更改申請' },
    'profile.isSecondaryLabel': { 'zh-Hant': '本人現時是否中學生？', 'en': 'Are you currently a secondary school student?', 'yue': '你而家係唔係中學生？' },
    'profile.isSecondaryYes': { 'zh-Hant': '是，我是中學生', 'en': 'Yes, I am a secondary school student', 'yue': '係，我係中學生' },
    'profile.isSecondaryNo': { 'zh-Hant': '否', 'en': 'No', 'yue': '唔係' },
    'profile.isSecondaryHint': { 'zh-Hant': '請如實選擇。選擇「是」後，需要在「學生身份驗證」以學校電郵（.edu.hk）驗證，才會成為中學生帳戶；如發現虛報，帳戶可能會被暫停或終止。', 'en': 'Please answer truthfully. If you choose "Yes", you need to verify your school email (.edu.hk) under "Student Verification" to become a secondary student account. False declarations may lead to suspension or termination.', 'yue': '請老實揀。揀「是」之後，要喺「學生身份驗證」用學校電郵（.edu.hk）驗證，先會成為中學生帳戶；如果發現講大話，帳戶可能會被暫停或者終止。' },
    'auth.accountTypeTitle': { 'zh-Hant': '兩種帳戶的分別', 'en': 'Two types of account', 'yue': '兩種帳戶有咩分別' },
    'auth.accountTypeSecondary': { 'zh-Hant': '中學生帳戶：未滿 20 歲的中學生，註冊後以學校電郵驗證。可以進入「中學生溫習室」，日後亦可參加溫習比賽及獲取導師教學資源。', 'en': 'Secondary student account: for secondary students under 20, verified with a school email after registering. Can use the Secondary Study Rooms, and later join study competitions and get tutor resources.', 'yue': '中學生帳戶：未滿 20 歲嘅中學生，註冊後用學校電郵驗證。可以入「中學生溫習室」，日後仲可以參加溫習比賽同攞導師教學資源。' },
    'auth.accountTypeGeneral': { 'zh-Hant': '一般帳戶：大專生、大學生、自修生及其他用戶。可以使用「公開溫習室」、Study with me 及其他功能。', 'en': 'General account: tertiary and university students, private candidates and others. Can use the Public Study Rooms, Study with me and other features.', 'yue': '一般帳戶：大專生、大學生、自修生同其他用戶。可以用「公開溫習室」、Study with me 同其他功能。' },
    'auth.accountTypeYearly': { 'zh-Hant': '每年 9 月 1 日後第一次登入時，需要確認一次最新學歷。', 'en': 'After 1 September each year, you will be asked to confirm your current education level when you first log in.', 'yue': '每年 9 月 1 日之後第一次登入，要確認一次最新學歷。' },
    'profile.isSecondaryAgeHint': { 'zh-Hant': '根據帳戶已登記的出生年月，此項現時不可以選擇「是」。', 'en': 'Based on the birth date on file for this account, "Yes" cannot currently be selected.', 'yue': '根據帳戶登記咗嘅出生年月，呢項而家揀唔到「係」' },
    'profile.favSubjectLabel': { 'zh-Hant': '喜愛學科 (可留白)', 'en': 'Favourite Subjects (optional)', 'yue': '心水學科（可以留空）' },
    'profile.favSubjectPlaceholder': { 'zh-Hant': '例如：數學, 物理, M2', 'en': 'e.g. Maths, Physics, M2', 'yue': '例如：數學, 物理, M2' },
    'profile.dislikeSubjectLabel': { 'zh-Hant': '討厭學科 (可留白)', 'en': 'Least Favourite Subjects (optional)', 'yue': '唔鍾意嘅學科（可以留空）' },
    'profile.dislikeSubjectPlaceholder': { 'zh-Hant': '例如：中文背誦', 'en': 'e.g. Chinese recitation', 'yue': '例如：中文背誦' },
    'profile.saveBtn': { 'zh-Hant': '儲存修改資料', 'en': 'Save Changes', 'yue': '儲存修改資料' },
    'profile.currentPasswordLabel': { 'zh-Hant': '目前密碼', 'en': 'Current Password', 'yue': '而家嘅密碼' },
    'profile.currentPasswordPlaceholder': { 'zh-Hant': '輸入目前登入密碼', 'en': 'Enter your current password', 'yue': '打返而家嘅登入密碼' },
    'profile.newPasswordLabel': { 'zh-Hant': '新密碼（最少 8 個字元）', 'en': 'New Password (at least 8 characters)', 'yue': '新密碼（最少 8 個字）' },
    'profile.newPasswordPlaceholder': { 'zh-Hant': '輸入新密碼', 'en': 'Enter new password', 'yue': '打新密碼' },
    'profile.confirmPasswordLabel': { 'zh-Hant': '確認新密碼', 'en': 'Confirm New Password', 'yue': '確認新密碼' },
    'profile.confirmPasswordPlaceholder': { 'zh-Hant': '再打一次新密碼', 'en': 'Re-enter new password', 'yue': '再打多次新密碼' },
    'profile.changePasswordBtn': { 'zh-Hant': '更改密碼', 'en': 'Change Password', 'yue': '更改密碼' },
    'profile.levelCardTitle': { 'zh-Hant': '溫習等級', 'en': 'Study Level', 'yue': '溫習等級' },
    'profile.expHint': { 'zh-Hant': '每溫習 1 分鐘就會獲得 1 點 EXP，EXP 只升不跌，記錄你的總溫習成就；PTS 則用作扭蛋。', 'en': 'You earn 1 EXP for every minute you study. EXP only goes up and records your total study achievement; PTS is used for the gacha machine.', 'yue': '每溫習 1 分鐘就攞多 1 點 EXP，EXP 淨係升唔跌，記錄晒你總溫習成就；PTS 就用嚟扭蛋' },
    'profile.gachaHistoryCardTitle': { 'zh-Hant': '我的中獎記錄', 'en': 'My Draw History', 'yue': '我嘅中獎記錄' },

    // ── 「我的帳號」資料卡（撳自己個名彈出嗰個） ──
    'myacc.following': { 'zh-Hant': '追蹤中', 'en': 'Following', 'yue': '追蹤緊' },
    'myacc.photoCountLabel': { 'zh-Hant': '相片', 'en': 'Photos', 'yue': '相片' },
    'myacc.schoolLabel': { 'zh-Hant': '就讀學校：', 'en': 'School: ', 'yue': '就讀學校：' },
    'myacc.gradeLabel': { 'zh-Hant': '現時年級：', 'en': 'Current Grade: ', 'yue': '現時年級：' },
    'myacc.favLabel': { 'zh-Hant': '喜愛學科：', 'en': 'Favourite Subjects: ', 'yue': '心水學科：' },
    'myacc.dislikeLabel': { 'zh-Hant': '討厭學科：', 'en': 'Least Favourite Subjects: ', 'yue': '唔鍾意嘅學科：' },
    'myacc.hoursLabel': { 'zh-Hant': '累積時數：', 'en': 'Total Hours: ', 'yue': '累積時數：' },
    'myacc.pointsLabel': { 'zh-Hant': '積分：', 'en': 'Points: ', 'yue': '積分：' },
    'myacc.editProfile': { 'zh-Hant': '編輯個人資料', 'en': 'Edit Profile', 'yue': '編輯個人資料' },

    // ── 通用：未填寫欄位嘅預設字 ──
    'common.notFilled': { 'zh-Hant': '未填寫', 'en': 'Not filled in', 'yue': '未填' },
    // 註冊嗰陣「喜愛學科」／「討厭學科」留白嘅話，app-core.js會存落
    // 資料庫做「無」呢個字（唔係空字串），所以顯示嗰陣淨係靠
    // `u.favSubjects || fallback`判斷唔到要唔要轉用common.notFilled，
    // 要額外識別「無」呢個值先得。
    'common.noneValue': { 'zh-Hant': '無', 'en': 'None', 'yue': '無' },

    // ── 「編輯個人資料」聯絡電郵嗰行嘅已驗證／未驗證徽章（app-core.js
    // 嘅 updateProfileEmailVerifyUI()）──
    'profile.emailVerifiedBadge': { 'zh-Hant': '已驗證', 'en': 'Verified', 'yue': '已驗證' },
    'profile.emailNotVerifiedBadge': { 'zh-Hant': '未驗證', 'en': 'Not Verified', 'yue': '未驗證' },

    // ── 註冊表格：分區選單預設提示字 ──
    'reg.chooseDistrictFirst': { 'zh-Hant': '請先選擇地區', 'en': 'Please choose a district first', 'yue': '請先揀地區' },

    // ── 通用：頭像 alt 文字 ──
    'common.avatarAlt': { 'zh-Hant': '會員頭像', 'en': 'Member avatar', 'yue': '會員頭像' },

    // ── 「查看朋友資料卡」彈窗（modal-view-profile） ──
    'viewprofile.hoursLabel': { 'zh-Hant': '累積溫習：', 'en': 'Total Study Time: ', 'yue': '累積溫習：' },
    'viewprofile.closeCard': { 'zh-Hant': '關閉資料卡', 'en': 'Close Profile Card', 'yue': '閂返資料卡' },
    'viewprofile.userNotFound': { 'zh-Hant': '找不到這位使用者', 'en': "Couldn't find this user", 'yue': '搵唔到呢位用戶' },
    'viewprofile.viewDiaryBtn': { 'zh-Hant': '查看溫習日記', 'en': 'View Study Diary', 'yue': '睇下溫習日記' },

    // ── 學生身份驗證（未上線分頁） ──
    'verify.heading': { 'zh-Hant': '學生身份驗證', 'en': 'Student Verification', 'yue': '學生身份驗證' },
    'verify.comingSoon': { 'zh-Hant': '期待日後更新', 'en': 'Coming in a future update', 'yue': '期待日後更新' },
    'verify.inDevelopment': { 'zh-Hant': '功能仍在開發中，敬請期待！', 'en': "This feature is still in development — stay tuned!", 'yue': '功能開發緊，敬請期待！' },
    'verify.notSecondary': { 'zh-Hant': '你的學歷不是中學生，屬「一般帳戶」，可以使用公開溫習室及其他功能。如你現時是中學生，請先在「我的帳戶」把學歷改為中學生。', 'en': 'Your education level is not secondary school, so this is a general account. If you are a secondary student, change your education level in "My Account" first.', 'yue': '你嘅學歷唔係中學生，屬「一般帳戶」，可以用公開溫習室同其他功能。如果你而家係中學生，請先喺「我的帳戶」將學歷改做中學生。' },
    'verify.noBirth': { 'zh-Hant': '你的帳戶未有出生年月資料，請電郵 support@concenmate.com 聯絡我們補填。', 'en': 'Your account has no date of birth on record. Please email support@concenmate.com to add it.', 'yue': '你個帳戶未有出生年月，請電郵 support@concenmate.com 搵我哋補填。' },
    'verify.over20': { 'zh-Hant': '中學生帳戶只適用於未滿 20 歲的用戶。', 'en': 'Secondary student accounts are only for users under 20.', 'yue': '中學生帳戶只適用於未滿 20 歲嘅用戶。' },
    'verify.emailDone': { 'zh-Hant': '已驗證學校電郵：', 'en': 'Verified school email: ', 'yue': '已驗證學校電郵：' },
    'verify.emailPendingDomain': { 'zh-Hant': '你的學校電郵已確認收到，由於這是我們第一次收到這間學校的電郵，管理員需要核實一次，一般需時一至兩個工作天，完成後會自動生效。', 'en': 'Your school email has been received. As this is the first email we have received from this school, an administrator needs to check it once. This usually takes one to two working days and will take effect automatically.', 'yue': '已經收到你嘅學校電郵。因為係第一次收到呢間學校嘅電郵，管理員要核實一次，一般要一至兩個工作天，搞掂之後會自動生效。' },
    'verify.sentTemplate': { 'zh-Hant': '驗證連結已寄到 {email}，請在 24 小時內打開電郵並點擊連結。', 'en': 'A verification link has been sent to {email}. Please open it within 24 hours.', 'yue': '驗證連結已經寄咗去 {email}，請喺 24 小時內打開電郵撳連結。' },
    'verify.rejected': { 'zh-Hant': '你之前提交的電郵不屬於中學，請使用學校派發的學生電郵。', 'en': 'The email you submitted does not belong to a secondary school. Please use the student email issued by your school.', 'yue': '你之前交嘅電郵唔係中學電郵，請用學校派嘅學生電郵。' },
    'verify.emailLabel': { 'zh-Hant': '學校電郵', 'en': 'School email', 'yue': '學校電郵' },
    'verify.emailPlaceholder': { 'zh-Hant': '例如 s1234567@school.edu.hk', 'en': 'e.g. s1234567@school.edu.hk', 'yue': '例如 s1234567@school.edu.hk' },
    'verify.sendBtn': { 'zh-Hant': '寄出驗證連結', 'en': 'Send link', 'yue': '寄出驗證連結' },
    'verify.emailHint': { 'zh-Hant': '只接受學校派發、以 .edu.hk 結尾的中學電郵。學校電郵只用作核實身份，不會公開。', 'en': 'Only secondary school emails ending in .edu.hk are accepted. Your school email is only used for verification and is never shown publicly.', 'yue': '只接受學校派、以 .edu.hk 結尾嘅中學電郵。學校電郵只會用嚟核實身份，唔會公開。' },
    'verify.currentType': { 'zh-Hant': '你現時的帳戶類型：', 'en': 'Your current account type: ', 'yue': '你而家嘅帳戶類型：' },
    'verify.typeSecondary': { 'zh-Hant': '中學生帳戶', 'en': 'Secondary student account', 'yue': '中學生帳戶' },
    'verify.typeGeneral': { 'zh-Hant': '一般帳戶', 'en': 'General account', 'yue': '一般帳戶' },
    'verify.reqTitle': { 'zh-Hant': '成為中學生帳戶需要', 'en': 'To become a secondary student account', 'yue': '成為中學生帳戶要' },
    'verify.reqDeclared': { 'zh-Hant': '學歷為中學生', 'en': 'Education level: secondary school', 'yue': '學歷係中學生' },
    'verify.reqAge': { 'zh-Hant': '未滿 20 歲（按註冊時填寫的出生年月計算）', 'en': 'Under 20 (based on the date of birth given at registration)', 'yue': '未滿 20 歲（按註冊時填嘅出生年月計）' },
    'verify.reqEmail': { 'zh-Hant': '已驗證學校電郵', 'en': 'School email verified', 'yue': '已驗證學校電郵' },
    'verify.reqYear': { 'zh-Hant': '已確認本學年學歷（每年 9 月 1 日後確認一次）', 'en': 'Education level confirmed for this school year (once after 1 September each year)', 'yue': '已確認今個學年嘅學歷（每年 9 月 1 日後確認一次）' },
    'verify.diffTitle': { 'zh-Hant': '兩種帳戶的分別', 'en': 'Two types of account', 'yue': '兩種帳戶有咩分別' },
    'verify.diffSecondary': { 'zh-Hant': '中學生帳戶：可以進入「中學生溫習室」，日後亦可參加溫習比賽及獲取導師教學資源。', 'en': 'Secondary student account: can use the Secondary Study Rooms, and later join study competitions and get tutor resources.', 'yue': '中學生帳戶：可以入「中學生溫習室」，日後仲可以參加溫習比賽同攞導師教學資源。' },
    'verify.diffGeneral': { 'zh-Hant': '一般帳戶：可以使用「公開溫習室」、Study with me 及其他功能。', 'en': 'General account: can use the Public Study Rooms, Study with me and other features.', 'yue': '一般帳戶：可以用「公開溫習室」、Study with me 同其他功能。' },
    'acct.f.secondaryRoom': { 'zh-Hant': '中學生溫習室', 'en': 'Secondary Study Rooms', 'yue': '中學生溫習室' },
    'acct.f.publicRoom': { 'zh-Hant': '公開溫習室', 'en': 'Public Study Rooms', 'yue': '公開溫習室' },
    'acct.f.privateRoom': { 'zh-Hant': '好友邀請／密碼溫習房', 'en': 'Invite-only / password rooms', 'yue': '好友邀請／密碼溫習房' },
    'acct.f.streamWatch': { 'zh-Hant': 'Study with me 觀看及留言', 'en': 'Watch and comment on Study with me', 'yue': 'Study with me 睇直播同留言' },
    'acct.f.streamHost': { 'zh-Hant': 'Study with me 開播（年滿 16 歲）', 'en': 'Host Study with me (aged 16+)', 'yue': 'Study with me 開直播（滿 16 歲）' },
    'acct.f.others': { 'zh-Hant': '扭蛋、排行榜、書伴廣場、溫習日記', 'en': 'Gacha, leaderboards, Study Buddies, Study Diary', 'yue': '扭蛋、排行榜、書伴廣場、溫習日記' },
    'acct.f.contest': { 'zh-Hant': '溫習比賽（日後推出）', 'en': 'Study competitions (coming soon)', 'yue': '溫習比賽（日後推出）' },
    'acct.f.tutor': { 'zh-Hant': '導師教學資源（日後推出）', 'en': 'Tutor resources (coming soon)', 'yue': '導師教學資源（日後推出）' },
    'acct.yes': { 'zh-Hant': '有', 'en': 'Yes', 'yue': '有' },
    'acct.no': { 'zh-Hant': '沒有', 'en': 'No', 'yue': '冇' },
    'acct.note': { 'zh-Hant': '中學生帳戶：未滿 20 歲、學歷為中學生，並以學校電郵驗證。每年 9 月 1 日後第一次登入時，需要確認一次最新學歷。', 'en': 'Secondary student account: under 20, education level secondary school, and verified with a school email. After 1 September each year, you will be asked to confirm your education level when you first log in.', 'yue': '中學生帳戶：未滿 20 歲、學歷係中學生，仲要用學校電郵驗證。每年 9 月 1 日之後第一次登入，要確認一次最新學歷。' },
    'stream.stillStudying': { 'zh-Hant': '仍在溫習嗎？按「確定」繼續計算溫習時間及分數。', 'en': 'Still studying? Press OK to keep earning study time and points.', 'yue': '仲溫緊書嗎？撳「確定」繼續計溫習時間同分數。' },
    'stream.endedBudget': { 'zh-Hant': '直播功能暫停中，直播已結束', 'en': 'Live streaming is temporarily paused. The stream has ended.', 'yue': '直播功能暫停緊，直播已經結束' },
    'profile.deleteTitle': { 'zh-Hant': '刪除帳戶', 'en': 'Delete account', 'yue': '刪除帳戶' },
    'profile.deleteDesc': { 'zh-Hant': '刪除後，你的個人資料、溫習紀錄、貼圖、好友、私訊、溫習日記相片、貼文及留言將會永久刪除，不能復原。帳號 ID 可以再被其他人註冊。如帳戶有違規紀錄，本公司會按私隱政策保留有關紀錄。', 'en': 'Your profile, study records, stickers, friends, messages, diary photos, posts and comments will be permanently deleted and cannot be restored. Your login ID may be registered by someone else. If the account has violation records, we will keep them as stated in our Privacy Policy.', 'yue': '刪除之後，你嘅個人資料、溫習紀錄、貼圖、好友、私訊、溫習日記相片、貼文同留言會永久刪除，冇得復原。帳號 ID 可以再俾其他人註冊。如果帳戶有違規紀錄，我哋會按私隱政策保留。' },
    'profile.deletePasswordPlaceholder': { 'zh-Hant': '輸入目前登入密碼以確認', 'en': 'Enter your current password to confirm', 'yue': '輸入而家嘅登入密碼確認' },
    'profile.deleteBtn': { 'zh-Hant': '永久刪除我的帳戶', 'en': 'Permanently delete my account', 'yue': '永久刪除我嘅帳戶' },
    'profile.deleteNeedPassword': { 'zh-Hant': '請先輸入目前登入密碼', 'en': 'Please enter your current password first', 'yue': '請先輸入而家嘅登入密碼' },
    'profile.deleteConfirm1': { 'zh-Hant': '確定永久刪除你的帳戶？所有資料將會刪除，不能復原。', 'en': 'Permanently delete your account? All data will be deleted and cannot be restored.', 'yue': '確定永久刪除你個帳戶？所有資料會刪除，冇得復原。' },
    'profile.deleteConfirm2': { 'zh-Hant': '請輸入你的帳號 ID 以確認刪除：', 'en': 'Type your login ID to confirm:', 'yue': '請輸入你嘅帳號 ID 確認刪除：' },
    'profile.deleteIdMismatch': { 'zh-Hant': '帳號 ID 不正確，已取消刪除', 'en': 'Login ID does not match. Deletion cancelled.', 'yue': '帳號 ID 唔啱，已取消刪除' },
    'profile.deleting': { 'zh-Hant': '正在刪除…', 'en': 'Deleting…', 'yue': '刪除緊…' },
    'profile.deleted': { 'zh-Hant': '帳戶已刪除，多謝你使用 ConcenMate', 'en': 'Your account has been deleted. Thank you for using ConcenMate.', 'yue': '帳戶已經刪除，多謝你用 ConcenMate' },
    'verify.confirmNow': { 'zh-Hant': '確認本學年學歷', 'en': 'Confirm education level', 'yue': '確認今個學年學歷' },
    'verify.badEmail': { 'zh-Hant': '請輸入以 .edu.hk 結尾的學校電郵', 'en': 'Please enter a school email ending in .edu.hk', 'yue': '請輸入 .edu.hk 結尾嘅學校電郵' },
    'verify.sending': { 'zh-Hant': '寄出中…', 'en': 'Sending…', 'yue': '寄緊…' },
    'verify.sentToast': { 'zh-Hant': '已寄出驗證連結，請到學校電郵信箱查收', 'en': 'Link sent. Please check your school email.', 'yue': '已經寄出驗證連結，請去學校電郵信箱睇吓' },
    'verify.doneToast': { 'zh-Hant': '學校電郵驗證成功', 'en': 'School email verified', 'yue': '學校電郵驗證成功' },
    'verify.pendingToast': { 'zh-Hant': '已收到你的學校電郵，管理員核實學校後會自動生效', 'en': 'School email received. It will take effect once an administrator has checked the school.', 'yue': '已經收到你嘅學校電郵，管理員核實學校之後會自動生效' },
    'edu.title': { 'zh-Hant': '確認本學年學歷', 'en': 'Confirm your education level', 'yue': '確認今個學年學歷' },
    'edu.body': { 'zh-Hant': '新學年（{y}/{y2}）開始，請確認你現時的學歷。', 'en': 'A new school year ({y}/{y2}) has started. Please confirm your current education level.', 'yue': '新學年（{y}/{y2}）開始，請確認你而家嘅學歷。' },
    'edu.secondary': { 'zh-Hant': '現時為中學生', 'en': 'Currently a secondary school student', 'yue': '而家係中學生' },
    'edu.notSecondary': { 'zh-Hant': '現時為大專 / 大學 / 在職或其他（並非中學生）', 'en': 'Currently tertiary / university / working or other (not a secondary student)', 'yue': '而家係大專 / 大學 / 返工或其他（唔係中學生）' },
    'edu.noBirth': { 'zh-Hant': '帳戶未有出生年月資料，暫時只可選擇「並非中學生」；如需補填，請電郵 support@concenmate.com。', 'en': 'Your account has no date of birth on record, so you can only choose "not a secondary student" for now. To add it, email support@concenmate.com.', 'yue': '帳戶未有出生年月，暫時只可以揀「唔係中學生」；想補填請電郵 support@concenmate.com。' },
    'edu.over20': { 'zh-Hant': '根據出生年月，你已滿 20 歲，屬一般帳戶。', 'en': 'Based on your date of birth, you are 20 or over, so this is a general account.', 'yue': '根據出生年月，你已經滿 20 歲，屬一般帳戶。' },
    'edu.needEmail': { 'zh-Hant': '請到「學生身份驗證」驗證學校電郵，才可進入中學生溫習室', 'en': 'Please verify your school email under "Student Verification" to use the Secondary Study Rooms', 'yue': '請去「學生身份驗證」驗證學校電郵，先可以入中學生溫習室' },
    'edu.saved': { 'zh-Hant': '已確認本學年學歷', 'en': 'Education level confirmed', 'yue': '已確認今個學年學歷' },

    // ── PTS／EXP 獲得方式說明視窗 ──
    'ptsExp.title': { 'zh-Hant': 'PTS 及 EXP 如何獲得？', 'en': 'How do I earn PTS and EXP?', 'yue': 'PTS 同 EXP 點樣攞？' },
    'ptsExp.ptsHeading': { 'zh-Hant': 'PTS（積分）', 'en': 'PTS (Points)', 'yue': 'PTS（積分）' },
    'ptsExp.ptsBullet1': { 'zh-Hant': '視訊溫習室內每專注溫習 1 分鐘：+1 PTS', 'en': 'Every 1 minute of focused study in the Video Study Room: +1 PTS', 'yue': '喺視訊溫習室度每專注溫習 1 分鐘：+1 PTS' },
    'ptsExp.ptsBullet2': { 'zh-Hant': '視訊溫習室確認「你仍在學習嗎？」：+2 PTS', 'en': 'Confirming "Are you still studying?" in the Video Study Room: +2 PTS', 'yue': '喺視訊溫習室度確認「你仍在學習嗎？」：+2 PTS' },
    'ptsExp.ptsUsage': { 'zh-Hant': 'PTS 可用於「時數扭蛋機」抽獎。', 'en': 'PTS can be used to draw at the Gacha Machine.', 'yue': 'PTS 可以用嚟玩「時數扭蛋機」' },
    'ptsExp.expHeading': { 'zh-Hant': 'EXP（經驗值）', 'en': 'EXP (Experience)', 'yue': 'EXP（經驗值）' },
    'ptsExp.expBullet1': { 'zh-Hant': '每次獲得 PTS，都會同時獲得同等數量的 EXP', 'en': 'Every time you earn PTS, you earn the same amount of EXP too', 'yue': '每次攞到 PTS，都會同時攞埋同等數量嘅 EXP' },
    'ptsExp.expBullet2': { 'zh-Hant': 'EXP 只升不跌，記錄你的總溫習成就', 'en': 'EXP only goes up, and records your total study achievement', 'yue': 'EXP 淨係升唔跌，記錄晒你總溫習成就' },
    'ptsExp.expBullet3': { 'zh-Hant': '累積足夠即可升級', 'en': 'Level up once you have enough', 'yue': '儲夠就會升級' },

    // ── 溫習室合照（v1.204.0）──
    'room.snapshotBtn': { 'zh-Hant': '合照', 'en': 'Snapshot', 'yue': '合照' },
    'snapshot.title': { 'zh-Hant': '溫習室合照', 'en': 'Study Room Snapshot', 'yue': '溫習室合照' },
    'snapshot.diaryBtn': { 'zh-Hant': '發佈到溫習日記', 'en': 'Post to Study Diary', 'yue': '發佈去溫習日記' },
    'snapshot.diaryPosted': { 'zh-Hant': '已發佈到溫習日記', 'en': 'Posted to your Study Diary', 'yue': '已發佈去溫習日記' },
    'snapshot.diaryFailed': { 'zh-Hant': '發佈失敗，請稍後再試', 'en': 'Could not post, please try again', 'yue': '發佈唔到，請遲啲再試' },
    'diary.editBtn': { 'zh-Hant': '編輯', 'en': 'Edit', 'yue': '編輯' },
    'diary.editDoneBtn': { 'zh-Hant': '完成', 'en': 'Done', 'yue': '完成' },
    'diary.deletePhotoBtn': { 'zh-Hant': '刪除', 'en': 'Delete', 'yue': '刪除' },
    'diary.deletePhotoConfirm': { 'zh-Hant': '確定刪除這張溫習相片？刪除後不能復原。如刪除的是今日的相片，今日可以重新發佈一張。', 'en': 'Delete this study photo? This cannot be undone. If it is today\'s photo, you can post a new one today.', 'yue': '確定刪除呢張溫習相？刪咗就搵唔返。如果刪嘅係今日嗰張，今日可以再發佈一張。' },
    'diary.photoDeleted': { 'zh-Hant': '已刪除相片', 'en': 'Photo deleted', 'yue': '已刪除相片' },
    'diary.photoDeletedToday': { 'zh-Hant': '已刪除，今日可以重新發佈一張溫習相片', 'en': 'Deleted. You can post a new study photo today.', 'yue': '已刪除，今日可以再發佈一張溫習相' },
    'diary.deleteFailedTemplate': { 'zh-Hant': '刪除失敗：{msg}', 'en': 'Could not delete: {msg}', 'yue': '刪除失敗：{msg}' },
    'snapshot.studiedLine': { 'zh-Hant': '今日溫習 {t}', 'en': 'Studied {t} today', 'yue': '今日溫咗 {t}' },
    'snapshot.todayStudied': { 'zh-Hant': '今日溫習', 'en': 'Studied today', 'yue': '今日溫咗' },
    'snapshot.saveBtn': { 'zh-Hant': '儲存圖片', 'en': 'Save image', 'yue': '儲存圖片' },
    'snapshot.shareBtn': { 'zh-Hant': '分享', 'en': 'Share', 'yue': '分享' },
    'snapshot.retakeBtn': { 'zh-Hant': '重新拍攝', 'en': 'Retake', 'yue': '再影一張' },
    'snapshot.closeBtn': { 'zh-Hant': '關閉', 'en': 'Close', 'yue': '關閉' },
    'snapshot.hint': { 'zh-Hant': '未勾選「容許合照」的同學會以馬賽克遮蓋。手機亦可長按圖片儲存。', 'en': 'Classmates who have not ticked "Allow snapshots" are pixelated. On phones you can also long-press the image to save it.', 'yue': '未剔「容許合照」嘅同學會打格仔。手機都可以長按圖片儲存。' },
    'snapshot.allowLabel': { 'zh-Hant': '容許其他同學拍攝合照時清楚顯示我的鏡頭（未勾選時會以馬賽克遮蓋）', 'en': 'Show my camera clearly when classmates take a snapshot (pixelated if unchecked)', 'yue': '容許其他同學影合照時清楚顯示我嘅鏡頭（唔剔就會打格仔）' },
    'snapshot.allowOnToast': { 'zh-Hant': '其他同學拍攝合照時，會清楚顯示你的鏡頭', 'en': 'Your camera will be shown clearly in classmates\' snapshots', 'yue': '其他同學影合照時，會清楚見到你嘅鏡頭' },
    'snapshot.allowOffToast': { 'zh-Hant': '其他同學拍攝合照時，你的鏡頭會以馬賽克遮蓋', 'en': 'Your camera will be pixelated in classmates\' snapshots', 'yue': '其他同學影合照時，你嘅鏡頭會打格仔' },
    'snapshot.settingFailed': { 'zh-Hant': '設定未能儲存，請稍後再試', 'en': 'Could not save the setting, please try again', 'yue': '設定儲存唔到，請遲啲再試' },
    'snapshot.making': { 'zh-Hant': '正在製作合照…', 'en': 'Creating snapshot…', 'yue': '整緊合照…' },
    'snapshot.failed': { 'zh-Hant': '未能製作合照，請稍後再試', 'en': 'Could not create the snapshot, please try again', 'yue': '整唔到合照，請遲啲再試' },
    'snapshot.saved': { 'zh-Hant': '已儲存圖片', 'en': 'Image saved', 'yue': '已儲存圖片' },
    'snapshot.shareText': { 'zh-Hant': '與書伴一起溫習 concenmate.com', 'en': 'Studying together with my study mates concenmate.com', 'yue': '同書伴一齊溫書 concenmate.com' },

    'profile.allowPhotoTitle': { 'zh-Hant': '容許合照', 'en': 'Allow snapshots', 'yue': '容許合照' },
    'profile.allowPhotoHint': { 'zh-Hant': '其他同學在溫習室拍攝合照時，清楚顯示我的鏡頭畫面。未勾選時，我的鏡頭會以馬賽克遮蓋。此設定即時生效。', 'en': 'Show my camera clearly when classmates take a study room snapshot. If unchecked, my camera is pixelated. Takes effect immediately.', 'yue': '其他同學喺溫習室影合照時，清楚顯示我嘅鏡頭。唔剔就會打格仔。即時生效。' },

    'room.allowPhotoShort': { 'zh-Hant': '容許合照', 'en': 'Allow snapshots', 'yue': '容許合照' },

    // ── 載入中提示（v1.203.0）──
    'loading.default': { 'zh-Hant': '處理中，請稍候…', 'en': 'Working on it…', 'yue': '處理緊，請等等…' },
    'pwa.title': { 'zh-Hant': '將書伴加至主畫面', 'en': 'Add ConcenMate to your Home Screen', 'yue': '將書伴加到主畫面' },
    'pwa.iosHint': { 'zh-Hant': '點擊瀏覽器的「分享」按鈕 {icon}，再選擇「加至主畫面」', 'en': 'Tap the Share button {icon}, then choose "Add to Home Screen"', 'yue': '撳瀏覽器嘅「分享」掣 {icon}，再揀「加至主畫面」' },
    'pwa.iosChromeHint': { 'zh-Hant': '點擊網址列右邊的「分享」按鈕 {icon}，再選擇「加至主畫面」', 'en': 'Tap the Share button {icon} in the address bar, then choose "Add to Home Screen"', 'yue': '撳網址列右邊嘅「分享」掣 {icon}，再揀「加至主畫面」' },
    'pwa.androidHint': { 'zh-Hant': '安裝後可從主畫面直接開啟，使用更方便', 'en': 'Install it to open straight from your home screen', 'yue': '裝咗之後可以喺主畫面直接開，方便啲' },
    'pwa.install': { 'zh-Hant': '安裝', 'en': 'Install', 'yue': '安裝' },
    'pwa.close': { 'zh-Hant': '關閉', 'en': 'Close', 'yue': '關閉' },
    'onboard.s1t': { 'zh-Hant': '歡迎來到書伴', 'en': 'Welcome to ConcenMate', 'yue': '歡迎嚟到書伴' },
    'onboard.s1d': { 'zh-Hant': '研究發現，有人在旁陪伴，更容易專注。書伴讓你隨時找到一起溫習的同伴，溫習不再孤軍作戰。', 'en': 'Studies show it is easier to focus when someone is studying alongside you. ConcenMate helps you find study mates anytime, so you never study alone.', 'yue': '研究發現，有人喺隔離陪住，會更容易專心。書伴等你隨時搵到人一齊溫書，唔再孤軍作戰。' },
    'onboard.s2t': { 'zh-Hant': '開鏡頭，一起溫習', 'en': 'Turn on your camera and study together', 'yue': '開鏡頭，一齊溫書' },
    'onboard.s2d': { 'zh-Hant': '在「視訊溫習室」加入公開房間或建立自己的房間。房間會限制開咪時間，讓大家專心溫習。', 'en': 'Join a public room or create your own in the Video Study Room. Mic time is limited so everyone stays focused.', 'yue': '喺「視訊溫習室」加入公開房間，或者開自己間房。房間會限制開咪時間，等大家專心溫書。' },
    'onboard.s3t': { 'zh-Hant': '溫習時數扭蛋收集貼圖', 'en': 'Turn study time into Ottie stickers', 'yue': '溫習時數扭蛋儲貼圖' },
    'onboard.s3d': { 'zh-Hant': '每溫習一分鐘都會累積積分，可以在「時數扭蛋機」扭蛋，收集 Ottie 的可愛貼圖。', 'en': 'Every minute you study earns points. Spend them at the Gashapon to collect cute stickers for Ottie.', 'yue': '每溫習一分鐘都會儲積分，可以喺「時數扭蛋機」扭蛋，儲 Ottie 嘅可愛貼圖。' },
    'onboard.s4t': { 'zh-Hant': '認識你的書伴', 'en': 'Meet your study mates', 'yue': '認識你嘅書伴' },
    'onboard.s4d': { 'zh-Hant': '在「書伴廣場」加好友、互相鼓勵，並在「溫習日記」記錄每天的努力。', 'en': 'Add friends and cheer each other on in the Study Buddy Plaza, and record your daily effort in the Study Diary.', 'yue': '喺「書伴廣場」加朋友、互相打氣，再喺「溫習日記」記低每日嘅努力。' },
    'onboard.skip': { 'zh-Hant': '略過', 'en': 'Skip', 'yue': '略過' },
    'onboard.later': { 'zh-Hant': '稍後再看', 'en': 'Maybe later', 'yue': '遲啲先' },
    'onboard.next': { 'zh-Hant': '下一步', 'en': 'Next', 'yue': '下一步' },
    'onboard.start': { 'zh-Hant': '開始溫習', 'en': 'Start studying', 'yue': '開始溫書' },
    'update.available': { 'zh-Hant': '書伴有新版本', 'en': 'A new version is available', 'yue': '書伴有新版本' },
    'update.reload': { 'zh-Hant': '立即更新', 'en': 'Update now', 'yue': '即刻更新' },
    'loading.login': { 'zh-Hant': '正在登入…', 'en': 'Logging in…', 'yue': '登入緊…' },
    'loading.register': { 'zh-Hant': '正在建立帳戶…', 'en': 'Creating your account…', 'yue': '建立緊帳戶…' },
    'loading.createRoom': { 'zh-Hant': '正在建立溫習室…', 'en': 'Creating study room…', 'yue': '開緊溫習室…' },
    'loading.joinRoom': { 'zh-Hant': '正在進入溫習室…', 'en': 'Joining study room…', 'yue': '入緊溫習室…' },
    'loading.uploadAvatar': { 'zh-Hant': '正在上載頭像…', 'en': 'Uploading profile photo…', 'yue': '上載緊頭像…' },
    'loading.postPhoto': { 'zh-Hant': '正在發佈溫習相片…', 'en': 'Posting study photo…', 'yue': '發佈緊溫習相…' },
    'loading.slow': { 'zh-Hant': '網絡較慢，請稍候…', 'en': 'The network is slow, please wait…', 'yue': '網絡慢咗少少，請等等…' },
    'loading.stuck': { 'zh-Hant': '仍未完成？可以先關閉此提示，稍後再試。', 'en': 'Still not done? You can close this and try again later.', 'yue': '仲未搞掂？可以先閂咗呢個提示，遲啲再試。' },
    'loading.close': { 'zh-Hant': '關閉', 'en': 'Close', 'yue': '關閉' },

    // ── Landing page（未登入主頁）──
    'landing.navLogin': { 'zh-Hant': '登入', 'en': 'Log In', 'yue': '登入' },
    'landing.registerBtn': { 'zh-Hant': '註冊帳號', 'en': 'Sign Up', 'yue': '註冊帳號' },
    'landing.heroH1Line1': { 'zh-Hant': '相遇你的書伴，陪你走過', 'en': 'Meet your study companion, by your side through', 'yue': '遇到你嘅書伴，陪你行過' },
    'landing.heroH1Line2': { 'zh-Hant': '每一段溫習時光', 'en': 'every moment of studying', 'yue': '每一段溫書時光' },
    'landing.heroSub': { 'zh-Hant': 'ConcenMate 書伴是專為學生設計的線上溫習室，讓你尋找志同道合的夥伴，結合專注力計時、溫習社群與成長獎勵機制，陪伴你建立持續而穩定的學習習慣。', 'en': 'ConcenMate is an online study room designed for students, helping you find like-minded study partners. It combines focus timers, a study community, and a growth reward system to help you build a consistent study habit.', 'yue': 'ConcenMate 書伴係專為學生設計嘅線上溫習室，等你搵到志同道合嘅夥伴，結合專注力計時、溫習社群同成長獎勵機制，陪你養成持續而穩定嘅學習習慣。' },
    'landing.subjectChinese': { 'zh-Hant': '中文', 'en': 'Chinese', 'yue': '中文' },
    'landing.subjectEnglish': { 'zh-Hant': '英文', 'en': 'English', 'yue': '英文' },
    'landing.subjectMath': { 'zh-Hant': '數學', 'en': 'Math', 'yue': '數學' },
    'landing.stepsEyebrow': { 'zh-Hant': '書伴的溫習方式', 'en': 'How ConcenMate Works', 'yue': '書伴嘅溫書方式' },
    'landing.stepsH2': { 'zh-Hant': '三個核心，陪你溫習', 'en': 'Three pillars to study with you', 'yue': '三個核心，陪你溫書' },
    'landing.stepsSub': { 'zh-Hant': '註冊帳戶即可開始使用。', 'en': 'Sign up to get started.', 'yue': '註冊帳戶就可以開始用。' },
    'landing.step1Title': { 'zh-Hant': '建立帳戶', 'en': 'Create an Account', 'yue': '開個帳戶' },
    'landing.step1Desc': { 'zh-Hant': '只需一分鐘完成註冊，即可解鎖專注溫習室、Ottie 貼圖圖鑑及全部功能。', 'en': 'Sign up in just a minute to unlock focus study rooms, the Ottie sticker collection, and every feature.', 'yue': '一分鐘就搞完註冊，即刻解鎖專注溫習室、Ottie 貼圖圖鑑同所有功能。' },
    'landing.step2Title': { 'zh-Hant': '專注溫習室', 'en': 'Focus Study Rooms', 'yue': '專注溫習室' },
    'landing.step2Desc': { 'zh-Hant': '與其他學生一同在鏡頭前互相督促專注溫習，同時累積積分與經驗值。', 'en': 'Study alongside other students on camera, keeping each other focused while earning points and experience.', 'yue': '同其他同學一齊開住鏡頭互相督促專注溫書，仲可以賺積分同經驗值。' },
    'landing.step3Title': { 'zh-Hant': '成長與獎勵', 'en': 'Growth & Rewards', 'yue': '成長與獎勵' },
    'landing.step3Desc': { 'zh-Hant': '累積的溫習時數與積分可兌換獎品，並提升等級，見證自己一步步累積的溫習成果。', 'en': 'Redeem your accumulated study hours and points for prizes, level up, and watch your study progress build step by step.', 'yue': '累積嘅溫習時數同積分可以換獎品，仲可以升級，見證自己一步步嘅溫書成果。' },
    'landing.ctaH2': { 'zh-Hant': '由今天開始，讓書伴陪你溫習', 'en': 'Start today, let ConcenMate study with you', 'yue': '由今日開始，等書伴陪你溫書' },
    'landing.ctaSub': { 'zh-Hant': '免費註冊帳戶，開始你的專注溫習旅程。', 'en': 'Sign up for free and start your focused study journey.', 'yue': '免費註冊帳戶，開始你嘅專注溫書之旅。' },
    'landing.footerCopyright': { 'zh-Hant': '© 2026 ConcenMate 書伴', 'en': '© 2026 ConcenMate 書伴', 'yue': '© 2026 ConcenMate 書伴' },
    'landing.footerTerms': { 'zh-Hant': '服務條款', 'en': 'Terms of Service', 'yue': '服務條款' },
    'landing.footerPrivacy': { 'zh-Hant': '私隱政策', 'en': 'Privacy Policy', 'yue': '私隱政策' },

    // ── 帳戶登入／註冊／忘記密碼／重設密碼（補鑊：呢幾個彈窗之前未納入
    // 翻譯系統，English／廣東話由Claude起草，交Alvis把關）。部分文字
    // 同「個人資料」分頁嘅對應欄位字面一樣（例如年級選項），直接重用
    // 咗profile.*嗰幾個key，冇重複開新key。 ──
    'auth.loginTitle': { 'zh-Hant': '會員登入', 'en': 'Member Login', 'yue': '會員登入' },
    'auth.accountIdLabel': { 'zh-Hant': '帳號 ID', 'en': 'Account ID', 'yue': '帳號 ID' },
    'auth.accountIdPlaceholder': { 'zh-Hant': '例如：student001', 'en': 'e.g. student001', 'yue': '例如：student001' },
    'auth.passwordLabel': { 'zh-Hant': '密碼 (Password)', 'en': 'Password', 'yue': '密碼 (Password)' },
    'auth.passwordPlaceholder': { 'zh-Hant': '請輸入密碼', 'en': 'Enter your password', 'yue': '打你個密碼' },
    'auth.forgotPasswordLink': { 'zh-Hant': '忘記密碼？', 'en': 'Forgot password?', 'yue': '唔記得密碼？' },
    'auth.noAccountLink': { 'zh-Hant': '還沒有帳號？點此註冊', 'en': "Don't have an account? Sign up here", 'yue': '仲未有帳號？撳呢度註冊' },
    'auth.loginSubmitBtn': { 'zh-Hant': '登入', 'en': 'Log In', 'yue': '登入' },
    'auth.forgotTitle': { 'zh-Hant': '忘記密碼', 'en': 'Forgot Password', 'yue': '唔記得密碼' },
    'auth.forgotDesc': { 'zh-Hant': '輸入你的帳號 ID，如果此帳戶已經登記電郵，我們會寄出 6 位數字驗證碼至該電郵信箱。電郵不會包含任何連結。', 'en': 'Enter your account ID. If the account has a registered email, we will send a 6-digit code to it. The email will not contain any links.', 'yue': '輸入你嘅帳號 ID，如果呢個帳戶已經登記電郵，我哋會寄 6 位數字驗證碼去個電郵信箱。電郵唔會有任何連結。' },
    'auth.forgotSubmitBtn': { 'zh-Hant': '寄出驗證碼', 'en': 'Send code', 'yue': '寄出驗證碼' },
    'auth.resetTitle': { 'zh-Hant': '設定新密碼', 'en': 'Set New Password', 'yue': '設定新密碼' },
    'auth.newPasswordSimpleLabel': { 'zh-Hant': '新密碼', 'en': 'New Password', 'yue': '新密碼' },
    'auth.newPasswordSimplePlaceholder': { 'zh-Hant': '請輸入 8 位或以上的新密碼', 'en': 'Enter a new password (8+ characters)', 'yue': '打新密碼（最少 8 位）' },
    'auth.confirmNewPasswordPlaceholder': { 'zh-Hant': '再次輸入新密碼', 'en': 'Re-enter new password', 'yue': '再打一次新密碼' },
    'auth.resetSubmitBtn': { 'zh-Hant': '確認重設密碼', 'en': 'Confirm Reset', 'yue': '確認重設密碼' },
    'auth.registerTitle': { 'zh-Hant': '註冊 ConcenMate 會員', 'en': 'Sign Up for ConcenMate', 'yue': '註冊 ConcenMate 會員' },
    'auth.iAmStudentBtn': { 'zh-Hant': '我是學生', 'en': "I'm a Student", 'yue': '我係學生' },
    'auth.iAmTutorBtn': { 'zh-Hant': '我是導師', 'en': "I'm a Tutor", 'yue': '我係導師' },
    'auth.tutorPendingHint': { 'zh-Hant': '導師帳號需要管理員審批，通過之前可以正常以學生身份使用平台其他功能，審批結果會在「我的帳戶」顯示。', 'en': 'Tutor accounts require admin approval. Before approval, you can use the platform normally as a student. The approval result will be shown in "My Account".', 'yue': '導師帳號要等管理員批先，未批之前你可以照常以學生身份用返平台其他功能，審批結果會喺「我的帳戶」度顯示' },
    'auth.nicknameLabel': { 'zh-Hant': '暱稱（顯示用）*', 'en': 'Nickname (display name) *', 'yue': '暱稱（顯示用）*' },
    'auth.regAccountIdLabel': { 'zh-Hant': '帳號 ID（登入用）*', 'en': 'Account ID (for login) *', 'yue': '帳號 ID（登入用）*' },
    'auth.regAccountIdPlaceholder': { 'zh-Hant': '例如：alex_wong2026', 'en': 'e.g. alex_wong2026', 'yue': '例如：alex_wong2026' },
    'auth.setPasswordLabel': { 'zh-Hant': '設定密碼 *', 'en': 'Set Password *', 'yue': '設定密碼 *' },
    'auth.atLeast6CharsHint': { 'zh-Hant': '（至少 8 位）', 'en': ' (at least 8 characters)', 'yue': '（至少 8 位）' },
    'auth.confirmPasswordRegLabel': { 'zh-Hant': '確認密碼 *', 'en': 'Confirm Password *', 'yue': '確認密碼 *' },
    'auth.confirmPasswordRegPlaceholder': { 'zh-Hant': '請再次輸入相同的密碼', 'en': 'Re-enter the same password', 'yue': '再打一次同一個密碼' },
    'auth.passwordMismatchHint': { 'zh-Hant': '兩次輸入的密碼不一致，請重新確認', 'en': "The two passwords don't match. Please check again.", 'yue': '兩次打嘅密碼唔一樣，覆核一下' },
    'auth.birthDateLabel': { 'zh-Hant': '出生年月 *', 'en': 'Date of Birth *', 'yue': '出生年月 *' },
    'auth.yearOption': { 'zh-Hant': '年', 'en': 'Year', 'yue': '年' },
    'auth.monthOption': { 'zh-Hant': '月', 'en': 'Month', 'yue': '月' },
    'auth.gradeLabelRequired': { 'zh-Hant': '現時年級 *', 'en': 'Current Grade *', 'yue': '現時年級 *' },
    'auth.selectGradePlaceholder': { 'zh-Hant': '請選擇年級', 'en': 'Please select your grade', 'yue': '揀返你而家嘅年級' },
    'auth.gradeAgeHint': { 'zh-Hant': '根據所填出生年月，中一至中六已不可選擇。', 'en': 'Based on the date of birth entered, S1–S6 can no longer be selected.', 'yue': '根據你打嘅出生年月，中一至中六而家揀唔到' },
    'auth.isSecondaryLabelRequired': { 'zh-Hant': '本人現時是否中學生？ *', 'en': 'Are you currently a secondary school student? *', 'yue': '你而家係唔係中學生？ *' },
    'auth.isSecondaryAgeHintReg': { 'zh-Hant': '根據所填出生年月，此項現時不可以選擇「是」。', 'en': 'Based on the date of birth entered, "Yes" cannot currently be selected.', 'yue': '根據你打嘅出生年月，而家揀唔到「係」' },
    'auth.schoolDistrictLabel': { 'zh-Hant': '學校所在地區 *', 'en': 'School District *', 'yue': '學校所在地區 *' },
    'auth.selectGradeFirstOption': { 'zh-Hant': '請先選擇現時年級', 'en': 'Please select your grade first', 'yue': '要先揀現時年級' },
    'auth.schoolNameLabel': { 'zh-Hant': '學校名稱 *', 'en': 'School Name *', 'yue': '學校名稱 *' },
    'auth.schoolNameCustomPlaceholder': { 'zh-Hant': '請輸入學校名稱', 'en': 'Enter your school name', 'yue': '打返你間學校個名' },
    'auth.favSubjectsLabel': { 'zh-Hant': '喜愛學科（可留白，最多揀 4 科）', 'en': 'Favourite Subjects (optional, up to 4)', 'yue': '心水學科（可以留空，最多揀 4 科）' },
    'auth.dislikeSubjectsLabel': { 'zh-Hant': '討厭學科（可留白，最多揀 4 科）', 'en': 'Least Favourite Subjects (optional, up to 4)', 'yue': '唔鍾意嘅學科（可以留空，最多揀 4 科）' },
    'auth.tutorBioLabel': { 'zh-Hant': '自我介紹', 'en': 'Self-Introduction', 'yue': '自我介紹' },
    'auth.tutorBioPlaceholder': { 'zh-Hant': '簡單介紹自己的教學背景、經驗', 'en': 'Briefly introduce your teaching background and experience', 'yue': '簡單講下你嘅教學背景、經驗' },
    'auth.tutorSubjectsLabel': { 'zh-Hant': '想教的科目 *（可選多科，亦可自行輸入）', 'en': "Subjects You'd Like to Teach * (multiple allowed, or type your own)", 'yue': '想教嘅科目 *（可以揀多科，都可以自己打）' },
    'auth.contactEmailLabel': { 'zh-Hant': '電郵地址 *', 'en': 'Email Address *', 'yue': '電郵地址 *' },
    'auth.contactEmailPlaceholder': { 'zh-Hant': 'example@school.edu.hk', 'en': 'example@school.edu.hk', 'yue': 'example@school.edu.hk' },
    'auth.contactEmailHint': { 'zh-Hant': '不會用作登入，但需要進行電郵驗證：提交表格後會收到一封驗證電郵，請點擊當中的連結確認', 'en': "Won't be used for login, but email verification is required: after submitting, you'll receive a verification email — please click the link inside to confirm.", 'yue': '唔會用嚟登入，但要做電郵驗證：交表之後會收到封驗證電郵，撳入面個連結確認返就得' },
    'auth.agreeTermsPrefix': { 'zh-Hant': '我已閱讀並同意', 'en': 'I have read and agree to the', 'yue': '我睇咗同埋同意' },
    'auth.termsLinkText': { 'zh-Hant': '《服務條款》', 'en': 'Terms of Service', 'yue': '《服務條款》' },
    'auth.andConnector': { 'zh-Hant': '及', 'en': 'and the', 'yue': '同埋' },
    'auth.privacyLinkText': { 'zh-Hant': '《私隱政策》', 'en': 'Privacy Policy', 'yue': '《私隱政策》' },
    'auth.alreadyHaveAccountLink': { 'zh-Hant': '已有帳號？點此登入', 'en': 'Already have an account? Log in here', 'yue': '已經有帳號？撳呢度登入' },
    'auth.registerSubmitBtn': { 'zh-Hant': '完成註冊並登入', 'en': 'Complete Sign Up & Log In', 'yue': '完成註冊並登入' },

    // ── app-core.js 登入／註冊／忘記密碼／改密碼／加入房間等核心流程
    // 嘅 showToast() 提示訊息（一直以嚟呢個檔案最高流量嘅部分之一，但
    // 之前從未入翻譯系統，54個提示全部寫死繁體中文）──
    'core.accountSuspendedUntilTemplate': { 'zh-Hant': '你的帳戶因違反使用守則被暫停使用，直至 {date}。如有疑問請聯絡管理員。', 'en': 'Your account has been suspended for breaking the community rules until {date}. Please contact the administrator if you have questions.', 'yue': '你個帳戶因為違反使用守則被暫停使用，直至 {date}。有疑問請聯絡管理員。' },
    'core.accountSuspendedContactAdmin': { 'zh-Hant': '你的帳戶已被管理員停權，如有疑問請聯絡管理員', 'en': 'Your account has been suspended by an admin. Please contact us if you have questions.', 'yue': '你個帳戶已經俾管理員停咗權，有疑問可以聯絡我哋' },
    'core.accountSuspendedLoggingOut': { 'zh-Hant': '你的帳戶已被管理員停權，即將登出', 'en': 'Your account has been suspended. You will be logged out shortly.', 'yue': '你個帳戶已經俾管理員停咗權，即刻會登出' },
    'core.emailAlreadyVerified': { 'zh-Hant': '這個電郵地址已經驗證過了', 'en': 'This email address has already been verified', 'yue': '呢個電郵已經驗證咗喇' },
    'core.emailVerifySuccess': { 'zh-Hant': '電郵驗證成功！', 'en': 'Email verified successfully!', 'yue': '電郵驗證成功！' },
    'core.verifyLinkExpiredResend': { 'zh-Hant': '這個驗證連結已經失效，可以在「編輯個人資料」中重新發送', 'en': 'This verification link has expired. You can resend it from "Edit Profile".', 'yue': '呢條驗證連結已經失效，可以喺「編輯個人資料」度再send多次' },
    'core.accountNotFoundMaybeDeleted': { 'zh-Hant': '找不到這個帳戶，可能已經被刪除', 'en': 'This account could not be found. It may have been deleted.', 'yue': '搵唔到呢個帳戶，可能已經俾人刪除咗' },
    'core.verifyFailedTemplate': { 'zh-Hant': '驗證失敗：{error}', 'en': 'Verification failed: {error}', 'yue': '驗證失敗：{error}' },
    'core.needLoginToJoinRoom': { 'zh-Hant': '請先登入或註冊帳戶，才可以加入這個溫習室', 'en': 'Please log in or register an account before joining this study room', 'yue': '要先登入或者註冊帳戶，先可以加入呢間溫習室' },
    'core.roomNoLongerExists': { 'zh-Hant': '這個溫習室已經不存在（可能已經解散或連結已經失效）', 'en': 'This study room no longer exists (it may have been closed, or the link has expired)', 'yue': '呢間溫習室已經唔存在（可能已經解散咗，或者連結已經失效）' },
    'core.joinRoomFailedGeneric': { 'zh-Hant': '加入房間失敗，請再試一次', 'en': 'Failed to join the room. Please try again.', 'yue': '加入唔到房間，試多次啦' },
    'core.resetPasswordEmailSentGeneric': { 'zh-Hant': '如果此帳號 ID 存在並已登記電郵，重設密碼連結已經寄至該電郵信箱，請查看垃圾郵件夾', 'en': 'If this account ID exists and has a registered email, a password reset link has been sent to that email address. Please check your spam folder too.', 'yue': '如果呢個帳號ID存在並已經登記電郵，重設密碼連結已經send咗去個email，記得check埋垃圾郵件夾' },
    'core.processFailedTemplate': { 'zh-Hant': '處理失敗：{error}', 'en': 'Processing failed: {error}', 'yue': '處理失敗：{error}' },
    'core.resetLinkExpiredReapply': { 'zh-Hant': '重設密碼連結已經失效，請重新申請', 'en': 'This password reset link has expired. Please request a new one.', 'yue': '重設密碼連結已經失效，要重新申請過' },
    'core.resetNewPasswordMin6': { 'zh-Hant': '新密碼最少需要 8 位', 'en': 'New password must be at least 8 characters', 'yue': '新密碼最少要 8 個字' },
    'core.resetPasswordMismatch': { 'zh-Hant': '兩次輸入的新密碼不一致', 'en': 'The two new passwords do not match', 'yue': '兩次新密碼唔一致' },
    'core.resetPasswordSuccess': { 'zh-Hant': '密碼已成功重設！現在可以使用新密碼登入', 'en': 'Password reset successful! You can now log in with your new password.', 'yue': '密碼重設成功！而家可以用新密碼登入' },
    'core.resetLinkUsedOrExpired': { 'zh-Hant': '連結已經失效或者已經用過，請重新申請一次', 'en': 'This link has expired or has already been used. Please request a new one.', 'yue': '條link已經失效或者用過喇，要重新申請過' },
    'core.resetLinkExpired30Min': { 'zh-Hant': '連結已經過期（30 分鐘內有效），請重新申請一次', 'en': 'This link has expired (valid for 30 minutes). Please request a new one.', 'yue': '條link已經過咗期（30分鐘內有效），要重新申請過' },
    'core.resetPasswordFailedTemplate': { 'zh-Hant': '重設密碼失敗：{error}', 'en': 'Password reset failed: {error}', 'yue': '重設密碼失敗：{error}' },
    'core.needFillEmailBeforeSave': { 'zh-Hant': '請先在上面填寫電郵地址，再按「儲存修改資料」', 'en': 'Please fill in the email address above first, then tap "Save Changes".', 'yue': '要先喺上面填返電郵地址，先撳「儲存修改資料」' },
    'core.resendVerifyEmailSuccess': { 'zh-Hant': '已重新發送驗證電郵，請查看你的信箱（包括垃圾郵件夾）', 'en': 'Verification email resent. Please check your inbox (including spam folder).', 'yue': '已經再send多次驗證電郵，記得check你個信箱（包括垃圾郵件夾）' },
    'core.sendFailedTemplate': { 'zh-Hant': '發送失敗：{error}', 'en': 'Failed to send: {error}', 'yue': 'Send唔到：{error}' },
    'core.emailVerifiedWelcome': { 'zh-Hant': '電郵已驗證，歡迎使用 ConcenMate！', 'en': 'Email verified — welcome to ConcenMate!', 'yue': '電郵已經驗證，歡迎使用 ConcenMate！' },
    'core.emailNotYetVerifiedCheckInbox': { 'zh-Hant': '尚未完成驗證，請檢查郵件並點擊當中的連結', 'en': 'Verification not yet complete. Please check your email and click the link inside.', 'yue': '仲未完成驗證，check吓封email撳埋入面條link' },
    'core.checkFailedTemplate': { 'zh-Hant': '檢查失敗：{error}', 'en': 'Check failed: {error}', 'yue': 'Check唔到：{error}' },
    'core.fillAllFields': { 'zh-Hant': '請填妥所有欄位', 'en': 'Please fill in all fields', 'yue': '要填晒所有欄位' },
    'core.changeNewPasswordMin6': { 'zh-Hant': '新密碼最少要 8 個字元', 'en': 'New password must be at least 8 characters', 'yue': '新密碼最少要 8 個字' },
    'core.changePasswordMismatchRecheck': { 'zh-Hant': '兩次輸入的新密碼不一致，請重新檢查', 'en': 'The two new passwords do not match. Please check again.', 'yue': '兩次新密碼唔一致，check清楚啲' },
    'core.newPasswordSameAsCurrent': { 'zh-Hant': '新密碼不可以與目前密碼相同', 'en': 'New password cannot be the same as your current password', 'yue': '新密碼唔可以同而家個密碼一樣' },
    'core.changePasswordSuccess': { 'zh-Hant': '密碼已成功更改！下次登入請使用新密碼', 'en': 'Password changed successfully! Use your new password next time you log in.', 'yue': '密碼改好喇！下次登入要用新密碼' },
    'core.currentPasswordWrong': { 'zh-Hant': '目前密碼輸入錯誤，請再試一次', 'en': 'Current password is incorrect. Please try again.', 'yue': '而家個密碼打錯咗，試多次啦' },
    'core.newPasswordTooWeak': { 'zh-Hant': '新密碼強度不足，請試下混合英文字母同數字', 'en': 'New password is too weak. Try mixing letters and numbers.', 'yue': '新密碼太弱，試吓夾埋英文字同數字' },
    'core.tooManyAttemptsRetryLater': { 'zh-Hant': '嘗試次數太多，請稍後再試', 'en': 'Too many attempts. Please try again later.', 'yue': '試得太多次喇，等陣先再試' },
    'core.changePasswordFailedTemplate': { 'zh-Hant': '更改密碼失敗：{error}', 'en': 'Failed to change password: {error}', 'yue': '改唔到密碼：{error}' },
    'core.checkAccountIdFailed': { 'zh-Hant': '檢查帳號 ID 失敗，請檢查網絡連線後再試', 'en': 'Failed to check account ID. Please check your network connection and try again.', 'yue': 'Check唔到帳號ID，check吓網絡再試' },
    'core.accountIdTaken': { 'zh-Hant': '這個帳號 ID 已經有人使用，請更換一個', 'en': 'This account ID is already taken. Please choose another one.', 'yue': '呢個帳號ID已經有人用緊，換過第個啦' },
    'core.registerFailedTemplate': { 'zh-Hant': '註冊失敗：{error}', 'en': 'Registration failed: {error}', 'yue': '註冊失敗：{error}' },
    'core.registerSuccessTutorAppliedTemplate': { 'zh-Hant': '註冊成功！您的帳號 ID 是「{id}」。導師身份申請已經一併送出，請等候管理員審批，審批結果會在「我的帳戶」顯示', 'en': 'Registration successful! Your account ID is "{id}". Your tutor application has been submitted — please wait for admin approval, which will show in "My Account".', 'yue': '註冊成功！你個帳戶ID係「{id}」。導師身份申請已經一齊send咗，等緊管理員審批，結果會喺「我的帳戶」度顯示' },
    'core.registerSuccessTutorApplyFailedTemplate': { 'zh-Hant': '註冊成功！您的帳號 ID 是「{id}」。不過導師申請未能送出，請登入後在「我的帳戶」重新申請', 'en': 'Registration successful! Your account ID is "{id}". However, your tutor application could not be submitted — please log in and reapply from "My Account".', 'yue': '註冊成功！你個帳戶ID係「{id}」。不過導師申請send唔到，登入之後可以喺「我的帳戶」再申請過' },
    'core.registerSuccessNeedVerifyTemplate': { 'zh-Hant': '註冊成功！你的帳號 ID 是「{id}」，請記住以用作登入。另外請點擊已寄至你電郵的驗證連結，才能正式開始使用', 'en': 'Registration successful! Your account ID is "{id}" — remember it for logging in. Please also click the verification link sent to your email to start using your account.', 'yue': '註冊成功！你個帳戶ID係「{id}」，記住嚟登入。另外要撳埋send咗去你電郵嗰條驗證link，先可以正式開始用' },
    'core.registerSuccessRememberIdTemplate': { 'zh-Hant': '註冊成功！你的帳號 ID 是「{id}」，記住他來登入', 'en': 'Registration successful! Your account ID is "{id}" — remember it for logging in.', 'yue': '註冊成功！你個帳戶ID係「{id}」，記住嚟登入' },
    'core.registerFailedIdTakenTemplate': { 'zh-Hant': '註冊失敗，帳號 ID 可能剛被使用，請換一個再試：{error}', 'en': 'Registration failed — the account ID may have just been taken. Please try a different one: {error}', 'yue': '註冊失敗，帳號ID可能啱啱俾人用咗，換過第個再試：{error}' },
    'core.useAccountIdNotEmail': { 'zh-Hant': '請使用「帳號 ID」登入，而非電郵地址', 'en': 'Please log in using your "Account ID", not your email address', 'yue': '要用「帳號ID」登入，唔係用電郵' },
    'core.accountIdNotFoundCheckTypo': { 'zh-Hant': '找不到這個帳號 ID，請檢查有沒有打錯', 'en': 'This account ID could not be found. Please check for typos.', 'yue': '搵唔到呢個帳號ID，check吓有冇打錯' },
    'core.accountSuspendedCannotLogin': { 'zh-Hant': '你的帳戶已被管理員停權，無法登入，如有疑問請聯絡管理員', 'en': 'Your account has been suspended by an admin and cannot log in. Please contact us if you have questions.', 'yue': '你個帳戶已經俾管理員停咗權，登入唔到，有疑問可以聯絡我哋' },
    'core.welcomeBack': { 'zh-Hant': '歡迎回來 ConcenMate！', 'en': 'Welcome back to ConcenMate!', 'yue': '歡迎返嚟 ConcenMate！' },
    'core.loginFailedTemplate': { 'zh-Hant': '登入失敗：{error}', 'en': 'Login failed: {error}', 'yue': '登入失敗：{error}' },
    'core.logoutSuccess': { 'zh-Hant': '已成功登出。', 'en': 'Successfully logged out.', 'yue': '已經成功登出。' },
    'core.registerPasswordMismatch': { 'zh-Hant': '兩次輸入的密碼不一致，請重新確認', 'en': 'The two passwords do not match. Please check again.', 'yue': '兩次密碼唔一致，check清楚啲' },
    'core.accountIdFormatInvalid': { 'zh-Hant': '帳號 ID 格式要是 3-20 個英文字母／數字／底線', 'en': 'Account ID must be 3-20 letters, numbers, or underscores', 'yue': '帳號ID要3-20個英文字、數字或底線' },
    'core.invalidEmailForVerify': { 'zh-Hant': '請輸入一個有效的電郵地址，用來做電郵驗證', 'en': 'Please enter a valid email address for email verification', 'yue': '要打一個有效嘅電郵做驗證' },
    'core.selectBirthYearMonth': { 'zh-Hant': '請選擇出生年份及月份', 'en': 'Please select your birth year and month', 'yue': '要揀返出生年月' },
    'core.selectIsSecondaryStudent': { 'zh-Hant': '請選擇你現時是否中學生', 'en': 'Please select whether you are currently a secondary school student', 'yue': '要揀返你而家係咪中學生' },
    'core.selectCurrentGrade': { 'zh-Hant': '請選擇現時年級', 'en': 'Please select your current grade', 'yue': '要揀返現時年級' },
    'core.enterInstitutionName': { 'zh-Hant': '請輸入院校名稱', 'en': 'Please enter the institution name', 'yue': '要打返院校名' },
    'core.enterSchoolNameReg': { 'zh-Hant': '請輸入學校名稱', 'en': 'Please enter the school name', 'yue': '要打返學校名' },
    'core.selectInstitutionName': { 'zh-Hant': '請選擇院校名稱', 'en': 'Please select the institution name', 'yue': '要揀返院校名' },
    'core.selectDistrictAndSchool': { 'zh-Hant': '請選擇學校所在地區同學校名稱', 'en': 'Please select the school district and school name', 'yue': '要揀返學校地區同校名' },
    'core.selectSchoolDistrict': { 'zh-Hant': '請選擇學校所在地區', 'en': 'Please select the school district', 'yue': '要揀返學校所在地區' },
    'core.selectAtLeastOneTeachSubject': { 'zh-Hant': '請至少填寫一個想教的科目', 'en': 'Please fill in at least one subject you want to teach', 'yue': '最少要填一個想教嘅科目' },
    'core.profileUpdatedWithVerifyEmail': { 'zh-Hant': '已更新資料，並寄出新的驗證電郵', 'en': 'Profile updated, and a new verification email has been sent', 'yue': '資料更新咗，仲send咗封新嘅驗證電郵' },
    'core.profileUpdatedSynced': { 'zh-Hant': '個人檔案已更新！', 'en': 'Profile synced and updated!', 'yue': '個人檔案已經同步更新好喇！' },
    'core.profileUpdateFailedTemplate': { 'zh-Hant': '更新失敗：{error}', 'en': 'Update failed: {error}', 'yue': '更新失敗：{error}' },

    // ── 「申請成為導師」彈窗（modal-tutor-apply，index.html）：學生
    // 用家都會見到嘅表格，之前一直0%翻譯覆蓋 ──
    'tutorapply.title': { 'zh-Hant': '申請成為導師', 'en': 'Apply to Become a Tutor', 'yue': '申請做導師' },
    'tutorapply.subtitle': { 'zh-Hant': '通過審批之後，您就可以在導師後台管理科目、上傳付費筆記給其他同學購買。請填好以下資料交給管理員審批。', 'en': 'Once approved, you can manage your subjects in the tutor dashboard and upload paid notes for other students to purchase. Please fill in the details below for admin review.', 'yue': '通過審批之後，你就可以喺導師後台管理科目、上傳收費筆記俾其他同學買。填好以下資料交俾管理員審批就得' },
    'tutorapply.displayNameLabel': { 'zh-Hant': '顯示名稱', 'en': 'Display Name', 'yue': '顯示名稱' },
    'tutorapply.displayNamePlaceholder': { 'zh-Hant': '學生會見到的導師名稱', 'en': 'The tutor name students will see', 'yue': '學生會見到嘅導師名' },
    'tutorapply.bioLabel': { 'zh-Hant': '自我介紹', 'en': 'Bio', 'yue': '自我介紹' },
    'tutorapply.bioPlaceholder': { 'zh-Hant': '簡單介紹自己的教學背景、經驗', 'en': 'Briefly introduce your teaching background and experience', 'yue': '簡單講下你嘅教學背景、經驗' },
    'tutorapply.subjectsLabel': { 'zh-Hant': '想教的科目（可選多科，亦可自行輸入）', 'en': "Subjects you'd like to teach (multiple allowed, or type your own)", 'yue': '想教嘅科目（可以揀多科，都可以自己打）' },
    'tutorapply.contactLabel': { 'zh-Hant': '聯絡方式（管理員審批用，不會公開）', 'en': 'Contact Info (for admin review only, not shown publicly)', 'yue': '聯絡方式（俾管理員審批用，唔會公開）' },
    'tutorapply.contactPlaceholder': { 'zh-Hant': '例如電郵或電話', 'en': 'e.g. email or phone number', 'yue': '例如電郵或者電話' },
    'tutorapply.submitBtn': { 'zh-Hant': '送出申請', 'en': 'Submit Application', 'yue': '送出申請' },

    // ── 導師「管理教材」入面嘅「新增科目」／「編輯教材」彈窗
    // （modal-tutor-add-subject、modal-tutor-edit-note，index.html）：
    // 之前一直0%翻譯覆蓋 ──
    'tutormat.addSubjectTitle': { 'zh-Hant': '新增科目', 'en': 'Add Subject', 'yue': '新增科目' },
    'tutormat.subjectNameLabel': { 'zh-Hant': '科目名稱', 'en': 'Subject Name', 'yue': '科目名稱' },
    'tutormat.customSubjectNameLabel': { 'zh-Hant': '自訂科目名稱', 'en': 'Custom Subject Name', 'yue': '自訂科目名' },
    'tutormat.customSubjectPlaceholder': { 'zh-Hant': '例如：法文', 'en': 'e.g. French', 'yue': '例如：法文' },
    'tutormat.addBtn': { 'zh-Hant': '新增', 'en': 'Add', 'yue': '新增' },
    'tutormat.editNoteTitle': { 'zh-Hant': '編輯教材', 'en': 'Edit Material', 'yue': '編輯教材' },
    'tutormat.noteTitleLabel': { 'zh-Hant': '標題 *', 'en': 'Title *', 'yue': '標題 *' },
    'tutormat.noteDescLabel': { 'zh-Hant': '簡介', 'en': 'Description', 'yue': '簡介' },
    'tutormat.notePriceLabel': { 'zh-Hant': '定價（港幣，最低 $10，只能為整數）*', 'en': 'Price (HKD, minimum $10, whole numbers only) *', 'yue': '定價（港幣，最低$10，淨係可以係整數）*' },

    // app-features.js 提示訊息（頭像／房間邀請／聊天記錄等功能相關 toast）
    'features.imageLoadFailedRetry': { 'zh-Hant': '圖片載入失敗，請更換其他相片', 'en': 'Failed to load image, please choose another photo', 'yue': '相片載入失敗，換過另一張啦' },
    'features.avatarUpdateSuccess': { 'zh-Hant': '頭像已成功更新！', 'en': 'Avatar updated successfully!', 'yue': '頭像更新成功！' },
    'features.uploadTooManyRetryLater': { 'zh-Hant': '上傳次數過多，請稍後再試', 'en': 'Too many uploads, please try again later', 'yue': '上傳太多次喇，遲啲先再試啦' },
    'features.photoInvalidRetry': { 'zh-Hant': '相片不符合要求，請更換其他相片', 'en': 'Photo does not meet requirements, please choose another photo', 'yue': '呢張相唔啱要求，換過另一張啦' },
    'features.avatarUploadFailedTemplate': { 'zh-Hant': '上傳頭像失敗：{msg}', 'en': 'Avatar upload failed: {msg}', 'yue': '上傳頭像失敗：{msg}' },
    'features.saveSuccessGeneric': { 'zh-Hant': '儲存成功！', 'en': 'Saved successfully!', 'yue': '儲存成功！' },
    'features.fillDisplayNameRequired': { 'zh-Hant': '請填寫顯示名稱', 'en': 'Please fill in a display name', 'yue': '要填返顯示名先得' },
    'features.tutorApplySubmittedSuccess': { 'zh-Hant': '已送出導師申請，請等候管理員審批', 'en': 'Tutor application submitted — please wait for admin approval', 'yue': '導師申請已經send咗，等緊管理員審批' },
    'features.tutorApplySubmitFailedTemplate': { 'zh-Hant': '送出申請失敗：{msg}', 'en': 'Failed to submit application: {msg}', 'yue': 'Send唔到申請：{msg}' },
    'features.chatListListenFailedTemplate': { 'zh-Hant': '對話清單監聽失敗：{msg}', 'en': 'Failed to listen for chat list updates: {msg}', 'yue': '聽唔到對話清單更新：{msg}' },
    'features.chatListForceRefreshFailedTemplate': { 'zh-Hant': '對話清單強制重整失敗：{msg}', 'en': 'Failed to force-refresh chat list: {msg}', 'yue': '強制重整對話清單失敗：{msg}' },
    'features.sendMessageFailedTemplate': { 'zh-Hant': '訊息傳送失敗：{msg}', 'en': 'Failed to send message: {msg}', 'yue': '訊息送唔到：{msg}' },
    'features.chatSummarySyncFailedTemplate': { 'zh-Hant': '對話摘要未同步給對方（{msg}），訊息本身已送出', 'en': 'Chat summary did not sync to the other person ({msg}), but the message itself was sent', 'yue': '對話摘要未同步到對方（{msg}），但訊息本身已經送咗' },
    'features.chatHistoryDeletedSuccess': { 'zh-Hant': '已清除對話記錄', 'en': 'Conversation cleared', 'yue': '對話記錄清咗喇' },
    'features.deleteFailedTemplate': { 'zh-Hant': '刪除失敗：{msg}', 'en': 'Delete failed: {msg}', 'yue': '刪除唔到：{msg}' },
    'features.needEnterRoomToShare': { 'zh-Hant': '請先進入溫習室，方可分享連結', 'en': 'Please enter the study room first before sharing the link', 'yue': '要先入到溫習室先可以分享連結' },
    'features.needEnterRoomToCopy': { 'zh-Hant': '請先進入溫習室，方可複製連結', 'en': 'Please enter the study room first before copying the link', 'yue': '要先入到溫習室先可以複製連結' },
    'features.roomNoLongerExistsShort': { 'zh-Hant': '房間已經不存在了', 'en': 'This room no longer exists', 'yue': '呢間房已經唔存在喇' },
    'features.roomFullCannotInviteTemplate': { 'zh-Hant': '房間已滿（{cap}/{cap}），暫時無法邀請', 'en': 'Room is full ({cap}/{cap}), cannot invite for now', 'yue': '房間爆咗（{cap}/{cap}），暫時唔可以邀請' },
    'features.invitedWaitingResponseTemplate': { 'zh-Hant': '已經邀請 {name} 入房，等待他回應', 'en': 'Invited {name} to the room, waiting for their response', 'yue': '已經邀請咗{name}入房，等緊佢回應' },
    'features.inviteFailedTemplate': { 'zh-Hant': '邀請失敗：{msg}', 'en': 'Invite failed: {msg}', 'yue': '邀請唔到：{msg}' },
    'features.inviteDeclinedSuccess': { 'zh-Hant': '已拒絕邀請', 'en': 'Invitation declined', 'yue': '已經拒絕咗邀請' },
    'features.inviteExpiredAskResend': { 'zh-Hant': '這個邀請已經過期，請朋友重新發送邀請', 'en': 'This invitation has expired, please ask your friend to send a new one', 'yue': '呢個邀請已經過期喇，叫朋友再send一次啦' },
    'features.roomNoLongerExistsAlt': { 'zh-Hant': '這個房間已經不存在了', 'en': 'This room no longer exists', 'yue': '呢間房已經唔存在喇' },
    'features.joinRoomFailedTemplate': { 'zh-Hant': '加入房間失敗：{msg}', 'en': 'Failed to join room: {msg}', 'yue': '入唔到房間：{msg}' },
    'features.confirmDeleteChatHistory': { 'zh-Hant': '確定要清除這個對話的訊息記錄？只會清除你這邊的顯示，對方仍然可以看到。', 'en': 'Clear this conversation? Messages will only be hidden on your side; the other person can still see them.', 'yue': '確定要清走呢個對話嘅訊息？只會喺你呢邊清走，對方仍然睇到。' },
    // v1.237.0：Study with me 直播（stream.js）
    'stream.testMode': { 'zh-Hant': '測試模式：直播功能尚未開放，只有管理員可以開播及觀看。', 'en': 'Test mode: live streaming is not open yet. Only admins can go live and watch.', 'yue': '測試模式：直播功能未開放，淨係管理員可以開播同睇。' },
    'stream.startBtn': { 'zh-Hant': '開始直播', 'en': 'Go Live', 'yue': '開始直播' },
    'stream.progressTemplate': { 'zh-Hant': '累積溫習 {need} 日即可開始直播（現時 {days} 日；每日溫習滿 {min} 分鐘計一日）。', 'en': 'Study on {need} days to unlock live streaming (now {days} days; a day counts once you study {min} minutes).', 'yue': '累積溫書 {need} 日就可以開始直播（而家 {days} 日；每日溫夠 {min} 分鐘計一日）。' },
    'stream.noLive': { 'zh-Hant': '暫時沒有直播', 'en': 'No live streams right now', 'yue': '暫時冇人直播' },
    'stream.viewersTemplate': { 'zh-Hant': '{n} 人觀看', 'en': '{n} watching', 'yue': '{n} 人睇緊' },
    'stream.elapsedTemplate': { 'zh-Hant': '已溫習 {t}', 'en': 'Studied {t}', 'yue': '溫咗 {t}' },
    'stream.plannedTemplate': { 'zh-Hant': '（預計 {t}）', 'en': '(planned {t})', 'yue': '（預計 {t}）' },
    'stream.createTitle': { 'zh-Hant': '開始 Study with me 直播', 'en': 'Start a Study with me stream', 'yue': '開始 Study with me 直播' },
    'stream.createSubtitle': { 'zh-Hant': '其他同學可以在大廳看到你的直播並留言', 'en': 'Other students can see your stream in the lobby and leave comments', 'yue': '其他同學可以喺大廳睇到你嘅直播同留言' },
    'stream.titleLabel': { 'zh-Hant': '直播標題 *', 'en': 'Stream title *', 'yue': '直播標題 *' },
    'stream.subjectLabel': { 'zh-Hant': '溫習學科 *', 'en': 'Subject *', 'yue': '溫緊咩科 *' },
    'stream.durationLabel': { 'zh-Hant': '預計直播時間', 'en': 'Planned duration', 'yue': '預計直播幾耐' },
    'stream.durationHint': { 'zh-Hant': '時間到會自動結束直播，你亦可以隨時提早結束。', 'en': 'The stream ends automatically when time is up. You can also end it early at any time.', 'yue': '夠鐘會自動結束直播，你都可以隨時提早結束。' },
    'stream.privacyTip': { 'zh-Hant': '開播前請留意：建議只拍攝書桌及雙手，避免拍到校服、校徽、住址等個人資料。咪高峰預設關閉。', 'en': 'Before going live: we suggest showing only your desk and hands. Avoid showing your school uniform, school badge, address or other personal details. The microphone is off by default.', 'yue': '開播前留意：最好淨係影書枱同雙手，唔好影到校服、校徽、住址呢啲個人資料。咪高峰預設係關咗嘅。' },
    'stream.consentLabel': { 'zh-Hant': '本人確認已取得父母或監護人同意使用直播功能。', 'en': 'I confirm I have my parent\'s or guardian\'s permission to use live streaming.', 'yue': '我確認已經問過爸媽或者監護人，佢哋同意我用直播功能。' },
    'stream.goLive': { 'zh-Hant': '開始直播', 'en': 'Go Live', 'yue': '開始直播' },
    'stream.needConsent': { 'zh-Hant': '請先確認已取得家長或監護人同意', 'en': 'Please confirm you have your parent\'s or guardian\'s permission first', 'yue': '請先確認已經得到家長或者監護人同意' },
    'stream.starting': { 'zh-Hant': '準備中…', 'en': 'Getting ready…', 'yue': '準備緊…' },
    'stream.disconnected': { 'zh-Hant': '直播連線已中斷，直播已結束', 'en': 'The connection was lost and the stream has ended', 'yue': '直播斷咗線，直播已經結束' },
    'stream.started': { 'zh-Hant': '已開始直播', 'en': 'You are live', 'yue': '已經開始直播' },
    'stream.startFailed': { 'zh-Hant': '未能開始直播：', 'en': 'Couldn\'t start the stream: ', 'yue': '開唔到直播：' },
    'stream.endedMax': { 'zh-Hant': '直播已結束', 'en': 'The stream has ended', 'yue': '直播已經結束' },
    'stream.micOff': { 'zh-Hant': '關閉咪高峰', 'en': 'Mute microphone', 'yue': '閂咪' },
    'stream.micOn': { 'zh-Hant': '開啟咪高峰', 'en': 'Unmute microphone', 'yue': '開咪' },
    'stream.confirmEnd': { 'zh-Hant': '確定結束直播？', 'en': 'End the stream?', 'yue': '確定要結束直播？' },
    'stream.ended': { 'zh-Hant': '已結束直播', 'en': 'Stream ended', 'yue': '已經結束直播' },
    'stream.viewerEnded': { 'zh-Hant': '直播已結束或你已離開', 'en': 'The stream has ended or you have left', 'yue': '直播完咗或者你已經離開咗' },
    'stream.hostLeft': { 'zh-Hant': '主播已離開直播', 'en': 'The streamer has left', 'yue': '主播已經走咗' },
    'stream.joinFailed': { 'zh-Hant': '未能觀看直播：', 'en': 'Couldn\'t watch the stream: ', 'yue': '睇唔到直播：' },
    'stream.blocked': { 'zh-Hant': '你已被主播移出這個直播', 'en': 'The streamer has removed you from this stream', 'yue': '主播已經將你移出呢個直播' },
    'stream.endedByAdmin': { 'zh-Hant': '直播已被結束', 'en': 'The stream has been ended', 'yue': '直播已經被結束' },
    'stream.connecting': { 'zh-Hant': '正在連接直播…', 'en': 'Connecting to the stream…', 'yue': '連接緊直播…' },
    'stream.endBtn': { 'zh-Hant': '結束直播', 'en': 'End Stream', 'yue': '結束直播' },
    'stream.enableAudio': { 'zh-Hant': '開啟聲音', 'en': 'Turn on sound', 'yue': '開聲' },
    'stream.reportHost': { 'zh-Hant': '舉報直播', 'en': 'Report stream', 'yue': '舉報直播' },
    'stream.adminEnd': { 'zh-Hant': '中止直播（管理員）', 'en': 'Stop stream (admin)', 'yue': '中止直播（管理員）' },
    'stream.leave': { 'zh-Hant': '離開', 'en': 'Leave', 'yue': '離開' },
    'stream.chat': { 'zh-Hant': '留言', 'en': 'Chat', 'yue': '留言' },
    'stream.chatPlaceholder': { 'zh-Hant': '輸入留言（請勿留下聯絡資料）', 'en': 'Type a message (don\'t share contact details)', 'yue': '打留言（唔好留聯絡資料）' },
    'stream.send': { 'zh-Hant': '發送', 'en': 'Send', 'yue': '發送' },
    'stream.pinnedLabel': { 'zh-Hant': '置頂', 'en': 'Pinned', 'yue': '置頂' },
    'stream.unpin': { 'zh-Hant': '取消置頂', 'en': 'Unpin', 'yue': '取消置頂' },
    'stream.pin': { 'zh-Hant': '置頂', 'en': 'Pin', 'yue': '置頂' },
    'stream.delete': { 'zh-Hant': '刪除', 'en': 'Delete', 'yue': '刪除' },
    'stream.block': { 'zh-Hant': '封鎖', 'en': 'Block', 'yue': '封鎖' },
    'stream.report': { 'zh-Hant': '舉報', 'en': 'Report', 'yue': '舉報' },
    'stream.sendFailed': { 'zh-Hant': '未能送出', 'en': 'Couldn\'t send', 'yue': '送唔到' },
    'stream.sending': { 'zh-Hant': '傳送中…', 'en': 'Sending…', 'yue': '傳送緊…' },
    'stream.filtered': { 'zh-Hant': '留言中的部分字詞或聯絡資料已被遮蓋', 'en': 'Some words or contact details in your message were hidden', 'yue': '留言入面有啲字或者聯絡資料已經遮咗' },
    'stream.confirmDelete': { 'zh-Hant': '確定刪除這則留言？', 'en': 'Delete this message?', 'yue': '確定刪除呢條留言？' },
    'stream.confirmBlock': { 'zh-Hant': '確定封鎖這位觀眾？對方將被移出直播，並不能再進入。', 'en': 'Block this viewer? They will be removed from the stream and can\'t rejoin.', 'yue': '確定封鎖呢位觀眾？佢會被移出直播，之後都入唔返嚟。' },
    'stream.blockedDone': { 'zh-Hant': '已封鎖', 'en': 'Blocked', 'yue': '封鎖咗' },
    'stream.confirmAdminEnd': { 'zh-Hant': '確定中止這個直播？', 'en': 'Stop this stream?', 'yue': '確定中止呢個直播？' },
    'stream.reportTitle': { 'zh-Hant': '舉報', 'en': 'Report', 'yue': '舉報' },
    'stream.reportNotes': { 'zh-Hant': '補充說明（可留空）', 'en': 'Additional details (optional)', 'yue': '補充說明（可以留空）' },
    'stream.reportSend': { 'zh-Hant': '送出舉報', 'en': 'Submit report', 'yue': '送出舉報' },
    'stream.reportDone': { 'zh-Hant': '已送出舉報，管理員會盡快處理', 'en': 'Report sent. An admin will look into it soon.', 'yue': '已經送出舉報，管理員會盡快處理' },
    'verify.manual': { 'zh-Hant': '已由管理員核實', 'en': 'Verified by admin', 'yue': '管理員已經核實' },
    // v1.237.0：搬入字典的網站文字（index.html、app-core、app-features、room-video、stream、tutor-panel）
    'common.processing': { 'zh-Hant': '處理中...', 'en': 'Processing...', 'yue': '處理緊...' },
    'common.changing': { 'zh-Hant': '更改中...', 'en': 'Updating...', 'yue': '改緊...' },
    'common.sendingDots': { 'zh-Hant': '發送中...', 'en': 'Sending...', 'yue': '發送緊...' },
    'auth.institutionNameLabel': { 'zh-Hant': '院校名稱 *', 'en': 'Institution name *', 'yue': '院校名稱 *' },
    'reg.chooseInstitution': { 'zh-Hant': '請選擇院校', 'en': 'Select an institution', 'yue': '揀院校' },
    'reg.otherInstitution': { 'zh-Hant': '其他（自行輸入院校名稱）', 'en': 'Other (type the institution name)', 'yue': '其他（自己打院校名稱）' },
    'reg.chooseSchool': { 'zh-Hant': '請選擇學校', 'en': 'Select a school', 'yue': '揀學校' },
    'reg.otherSchool': { 'zh-Hant': '其他（自行輸入學校名稱）', 'en': 'Other (type the school name)', 'yue': '其他（自己打學校名稱）' },
    'reg.monthTemplate': { 'zh-Hant': '{m} 月', 'en': '{m}', 'yue': '{m} 月' },
    'reg.ageApproxTemplate': { 'zh-Hant': '（現年約 {age} 歲）', 'en': '(about {age} years old)', 'yue': '（而家大約 {age} 歲）' },
    'auth.loggingIn': { 'zh-Hant': '登入中...', 'en': 'Logging in...', 'yue': '登入緊...' },
    'feat.s1': { 'zh-Hant': '名稱不可以是空白', 'en': 'Name can\'t be empty', 'yue': '名唔可以留空' },
    'feat.s2': { 'zh-Hant': '這個名稱可能包含不當字眼，請換一個名稱再試～', 'en': 'This name may contain inappropriate words. Please try another one~', 'yue': '呢個名可能有唔恰當嘅字，換個名再試吓～' },
    'feat.s3': { 'zh-Hant': '儲存失敗，請再試：', 'en': 'Couldn\'t save, please try again: ', 'yue': '儲存唔到，請再試：' },
    'feat.s4': { 'zh-Hant': '待驗證電郵', 'en': 'Email pending verification', 'yue': '電郵待驗證' },
    'feat.s5': { 'zh-Hant': ' (你)', 'en': ' (you)', 'yue': ' (你)' },
    'feat.s6': { 'zh-Hant': '登入 / 註冊', 'en': 'Log in / Sign up', 'yue': '登入 / 註冊' },
    'feat.s7': { 'zh-Hant': '🆔 未設定', 'en': '🆔 Not set', 'yue': '🆔 未設定' },
    'feat.s8': { 'zh-Hant': '您已經是 ConcenMate 認證導師。請在左側選單點選「管理教材」，即可上傳與管理您的科目、課題及教材。', 'en': 'You are a ConcenMate verified tutor. Tap "Manage Materials" in the left menu to upload and manage your subjects, topics and materials.', 'yue': '你已經係 ConcenMate 認證導師。喺左邊選單撳「管理教材」，就可以上載同管理你嘅科目、課題同教材。' },
    'feat.s9': { 'zh-Hant': '正在查詢導師身份狀態…', 'en': 'Checking your tutor status…', 'yue': '查緊導師身份狀態…' },
    'feat.s10': { 'zh-Hant': '您的導師申請正在審批中，請耐心等候管理員處理。', 'en': 'Your tutor application is being reviewed. Please wait for an admin to process it.', 'yue': '你嘅導師申請審批緊，請耐心等管理員處理。' },
    'feat.s11': { 'zh-Hant': '原因：', 'en': 'Reason: ', 'yue': '原因：' },
    'feat.s12': { 'zh-Hant': '重新申請', 'en': 'Apply again', 'yue': '重新申請' },
    'feat.s13': { 'zh-Hant': '您的導師申請已經批核，重新登入後即可生效。', 'en': 'Your tutor application has been approved. Log in again for it to take effect.', 'yue': '你嘅導師申請已經批咗，重新登入就生效。' },
    'feat.s14': { 'zh-Hant': '未有對話紀錄', 'en': 'No messages yet', 'yue': '未有對話紀錄' },
    'feat.s15': { 'zh-Hant': '對話清單畫面出錯，請截圖 console 錯誤訊息給開發者', 'en': 'The chat list failed to display. Please send a screenshot of the console error to the developer.', 'yue': '對話清單出錯，請截圖 console 錯誤訊息俾開發者' },
    'feat.s16': { 'zh-Hant': '清除對話記錄', 'en': 'Clear chat history', 'yue': '清除對話記錄' },
    'feat.s17': { 'zh-Hant': '關閉視窗', 'en': 'Close window', 'yue': '閂視窗' },
    'feat.s18': { 'zh-Hant': '打字傳送訊息...', 'en': 'Type a message...', 'yue': '打字傳送訊息...' },
    'feat.s19': { 'zh-Hant': '開始與這位朋友聊天，打個招呼吧！', 'en': 'Start chatting with this friend — say hi!', 'yue': '開始同呢位朋友傾偈，打個招呼啦！' },
    'tutor.s1': { 'zh-Hant': '正在查詢申請狀態…', 'en': 'Checking application status…', 'yue': '查緊申請狀態…' },
    'tutor.s2': { 'zh-Hant': '找不到導師申請紀錄，請重新提交申請。', 'en': 'No tutor application found. Please submit it again.', 'yue': '搵唔到導師申請紀錄，請重新提交申請。' },
    'tutor.s3': { 'zh-Hant': '重新申請', 'en': 'Apply again', 'yue': '重新申請' },
    'tutor.s4': { 'zh-Hant': '導師申請審批中', 'en': 'Tutor application under review', 'yue': '導師申請審批緊' },
    'tutor.s5': { 'zh-Hant': '您的導師申請已經收到，請耐心等候管理員審批。批核之後這裡就會變成完整的教材管理後台。', 'en': 'We have received your tutor application. Please wait for an admin to review it. Once approved, this page becomes your full materials dashboard.', 'yue': '我哋已經收到你嘅導師申請，請耐心等管理員審批。批咗之後呢度就會變成完整嘅教材管理後台。' },
    'tutor.s6': { 'zh-Hant': '導師申請未獲批准', 'en': 'Tutor application not approved', 'yue': '導師申請冇批到' },
    'tutor.s7': { 'zh-Hant': '您的導師申請已經批核，請重新登入以更新帳戶狀態。', 'en': 'Your tutor application has been approved. Please log in again to update your account.', 'yue': '你嘅導師申請已經批咗，請重新登入更新帳戶狀態。' },
    'tutor.s8': { 'zh-Hant': '還未有任何科目，點擊「＋ 新增科目」開始。', 'en': 'No subjects yet. Tap "+ Add Subject" to start.', 'yue': '仲未有科目，撳「＋ 新增科目」開始。' },
    'tutor.s9': { 'zh-Hant': '請填寫科目名稱', 'en': 'Please enter a subject name', 'yue': '請填科目名稱' },
    'tutor.s10': { 'zh-Hant': '已新增科目', 'en': 'Subject added', 'yue': '加咗科目' },
    'tutor.s11': { 'zh-Hant': '新增科目失敗：', 'en': 'Couldn\'t add subject: ', 'yue': '加唔到科目：' },
    'tutor.s12': { 'zh-Hant': '請先選擇一個科目', 'en': 'Please select a subject first', 'yue': '請先揀一個科目' },
    'tutor.s13': { 'zh-Hant': '這個科目底下還有課題，請先刪除全部課題', 'en': 'This subject still has topics. Please delete all its topics first.', 'yue': '呢個科目仲有課題，請先刪晒啲課題' },
    'tutor.s14': { 'zh-Hant': '已刪除科目', 'en': 'Subject deleted', 'yue': '刪咗科目' },
    'tutor.s15': { 'zh-Hant': '刪除失敗：', 'en': 'Delete failed: ', 'yue': '刪除唔到：' },
    'tutor.s16': { 'zh-Hant': '這個科目還未有任何課題，點擊「＋ 新增課題」開始。', 'en': 'This subject has no topics yet. Tap "+ Add Topic" to start.', 'yue': '呢個科目仲未有課題，撳「＋ 新增課題」開始。' },
    'tutor.s17': { 'zh-Hant': '已新增課題', 'en': 'Topic added', 'yue': '加咗課題' },
    'tutor.s18': { 'zh-Hant': '新增課題失敗：', 'en': 'Couldn\'t add topic: ', 'yue': '加唔到課題：' },
    'tutor.s19': { 'zh-Hant': '請先選擇一個課題', 'en': 'Please select a topic first', 'yue': '請先揀一個課題' },
    'tutor.s20': { 'zh-Hant': '這個課題底下還有教材，請先刪除全部教材', 'en': 'This topic still has materials. Please delete all its materials first.', 'yue': '呢個課題仲有教材，請先刪晒啲教材' },
    'tutor.s21': { 'zh-Hant': '已刪除課題', 'en': 'Topic deleted', 'yue': '刪咗課題' },
    'tutor.s22': { 'zh-Hant': '拖曳可調整排序', 'en': 'Drag to reorder', 'yue': '拖住可以調次序' },
    'tutor.s23': { 'zh-Hant': ' 頁', 'en': ' pages', 'yue': ' 頁' },
    'tutor.s24': { 'zh-Hant': '頁數計算中…', 'en': 'Counting pages…', 'yue': '計緊頁數…' },
    'tutor.s25': { 'zh-Hant': '　預覽頁：', 'en': '  Preview pages: ', 'yue': '　預覽頁：' },
    'tutor.s26': { 'zh-Hant': '預覽整份文件', 'en': 'Preview whole document', 'yue': '預覽成份文件' },
    'tutor.s27': { 'zh-Hant': '預覽（學生視角）', 'en': 'Preview (student view)', 'yue': '預覽（學生睇到嘅）' },
    'tutor.s28': { 'zh-Hant': '選擇預覽頁', 'en': 'Choose preview pages', 'yue': '揀預覽頁' },
    'tutor.s29': { 'zh-Hant': '重試讀取頁數', 'en': 'Retry page count', 'yue': '重新讀頁數' },
    'tutor.s30': { 'zh-Hant': '縮圖載入中…', 'en': 'Loading thumbnail…', 'yue': '縮圖載入緊…' },
    'tutor.s31': { 'zh-Hant': '儲存排序失敗：', 'en': 'Couldn\'t save the order: ', 'yue': '儲存唔到次序：' },
    'tutor.s32': { 'zh-Hant': '目前未能在頁面內預覽，已改用新分頁開啟檔案', 'en': 'Can\'t preview in the page right now, so the file opened in a new tab', 'yue': '暫時喺頁面入面預覽唔到，已經改用新分頁開檔案' },
    'tutor.s33': { 'zh-Hant': '找不到這份教材的檔案', 'en': 'File for this material not found', 'yue': '搵唔到呢份教材嘅檔案' },
    'tutor.s34': { 'zh-Hant': '開啟檔案失敗：', 'en': 'Couldn\'t open the file: ', 'yue': '開唔到檔案：' },
    'tutor.s35': { 'zh-Hant': '這個課題還未有任何教材，點擊「上傳教材」開始。', 'en': 'This topic has no materials yet. Tap "Upload Material" to start.', 'yue': '呢個課題仲未有教材，撳「上傳教材」開始。' },
    'tutor.s36': { 'zh-Hant': '上傳新教材', 'en': 'Upload new material', 'yue': '上傳新教材' },
    'tutor.s37': { 'zh-Hant': '例如：三角函數重點筆記', 'en': 'e.g. Trigonometry key notes', 'yue': '例如：三角函數重點筆記' },
    'tutor.s38': { 'zh-Hant': '簡單介紹這份筆記的內容', 'en': 'Briefly describe what these notes cover', 'yue': '簡單介紹吓呢份筆記講咩' },
    'tutor.s39': { 'zh-Hant': '例如：30', 'en': 'e.g. 30', 'yue': '例如：30' },
    'tutor.s40': { 'zh-Hant': 'PDF 檔案 *（上限 50MB）', 'en': 'PDF file * (max 50 MB)', 'yue': 'PDF 檔案 *（最多 50MB）' },
    'tutor.s41': { 'zh-Hant': '送出', 'en': 'Submit', 'yue': '送出' },
    'tutor.s42': { 'zh-Hant': '請填寫標題', 'en': 'Please enter a title', 'yue': '請填標題' },
    'tutor.s43': { 'zh-Hant': '定價必須為 $10 或以上的整數金額', 'en': 'Price must be a whole number of $10 or more', 'yue': '定價一定要係 $10 或以上嘅整數' },
    'tutor.s44': { 'zh-Hant': '請選擇 PDF 檔案', 'en': 'Please choose a PDF file', 'yue': '請揀 PDF 檔案' },
    'tutor.s45': { 'zh-Hant': '只可以上傳 PDF 檔案', 'en': 'Only PDF files can be uploaded', 'yue': '淨係可以上傳 PDF 檔案' },
    'tutor.s46': { 'zh-Hant': '檔案不可以超過 50MB', 'en': 'The file can\'t be larger than 50 MB', 'yue': '檔案唔可以大過 50MB' },
    'tutor.s47': { 'zh-Hant': '處理中…', 'en': 'Processing…', 'yue': '處理緊…' },
    'tutor.s48': { 'zh-Hant': '正在建立教材紀錄…', 'en': 'Creating the material record…', 'yue': '建立緊教材紀錄…' },
    'tutor.s49': { 'zh-Hant': '正在上傳 PDF 檔案…', 'en': 'Uploading the PDF…', 'yue': '上傳緊 PDF 檔案…' },
    'tutor.s50': { 'zh-Hant': '正在讀取頁數…', 'en': 'Reading page count…', 'yue': '讀緊頁數…' },
    'tutor.s51': { 'zh-Hant': '教材上傳成功！請選擇預覽頁', 'en': 'Material uploaded! Please choose preview pages', 'yue': '教材上傳成功！請揀預覽頁' },
    'tutor.s52': { 'zh-Hant': '上傳失敗：', 'en': 'Upload failed: ', 'yue': '上傳唔到：' },
    'tutor.s53': { 'zh-Hant': '正在重試讀取頁數…', 'en': 'Retrying page count…', 'yue': '重新讀緊頁數…' },
    'tutor.s54': { 'zh-Hant': '已成功讀取頁數，請選擇預覽頁', 'en': 'Page count read. Please choose preview pages', 'yue': '讀到頁數喇，請揀預覽頁' },
    'tutor.s55': { 'zh-Hant': '重試失敗：', 'en': 'Retry failed: ', 'yue': '重試唔成功：' },
    'tutor.s56': { 'zh-Hant': '這份教材還未完成頁數讀取，請稍後再試', 'en': 'This material hasn\'t finished reading its pages yet. Please try again later.', 'yue': '呢份教材仲未讀完頁數，請遲啲再試' },
    'tutor.s57': { 'zh-Hant': '學生在購買前可以看到這幾頁的內容，請選擇最能夠展示筆記質素的頁數。', 'en': 'Students can see these pages before buying. Choose the pages that best show the quality of your notes.', 'yue': '學生買之前可以睇到呢幾頁，請揀最能夠顯示筆記質素嘅頁數。' },
    'tutor.s58': { 'zh-Hant': '稍後再選', 'en': 'Choose later', 'yue': '遲啲先揀' },
    'tutor.s59': { 'zh-Hant': '確認並發佈', 'en': 'Confirm and publish', 'yue': '確認並發佈' },
    'tutor.s60': { 'zh-Hant': '預覽頁最多只能選擇 3 頁', 'en': 'You can choose at most 3 preview pages', 'yue': '預覽頁最多揀 3 頁' },
    'tutor.s61': { 'zh-Hant': '請至少選擇一頁作為預覽', 'en': 'Please choose at least one preview page', 'yue': '最少要揀一頁做預覽' },
    'tutor.s62': { 'zh-Hant': '教材已經發佈！', 'en': 'Material published!', 'yue': '教材已經發佈！' },
    'tutor.s63': { 'zh-Hant': '設定預覽頁失敗：', 'en': 'Couldn\'t set preview pages: ', 'yue': '設定唔到預覽頁：' },
    'tutor.s64': { 'zh-Hant': '請輸入標題', 'en': 'Please enter a title', 'yue': '請輸入標題' },
    'tutor.s65': { 'zh-Hant': '已更新教材資料', 'en': 'Material details updated', 'yue': '教材資料更新咗' },
    'tutor.s66': { 'zh-Hant': '更新失敗：', 'en': 'Update failed: ', 'yue': '更新唔到：' },
    'tutor.s67': { 'zh-Hant': '已刪除教材', 'en': 'Material deleted', 'yue': '刪咗教材' },
    'html.s1': { 'zh-Hant': '管理後台', 'en': 'Admin', 'yue': '管理後台' },
    'html.s2': { 'zh-Hant': '請先登入 ConcenMate 書伴', 'en': 'Please log in to ConcenMate', 'yue': '請先登入 ConcenMate 書伴' },
    'html.s3': { 'zh-Hant': '登入後即可暢玩公開溫習大廳、建立專屬房間、', 'en': 'After logging in, you can join the public study lobby, create your own rooms, ', 'yue': '登入之後就可以用公開溫習大廳、開自己嘅房、' },
    'html.s4': { 'zh-Hant': '開啟即時 Canvas 鏡頭直播與參與線上讀書會！', 'en': 'go live on camera and join online study groups!', 'yue': '開鏡頭直播同埋參加網上讀書會！' },
    'html.s5': { 'zh-Hant': '新用戶註冊', 'en': 'Sign Up', 'yue': '新用戶註冊' },
    'html.s6': { 'zh-Hant': '請先驗證你的電郵地址', 'en': 'Please verify your email address', 'yue': '請先驗證你嘅電郵地址' },
    'html.s7': { 'zh-Hant': '我們已經寄了一封驗證電郵去', 'en': 'We\'ve sent a verification email to', 'yue': '我哋已經寄咗封驗證電郵去' },
    'html.s8': { 'zh-Hant': '請點擊郵件內的連結完成驗證，方可開始使用 ConcenMate 書伴。', 'en': 'Click the link in the email to finish verifying, then you can start using ConcenMate.', 'yue': '撳郵件入面條連結完成驗證，就可以開始用 ConcenMate 書伴。' },
    'html.s9': { 'zh-Hant': '已經驗證了，重新整理', 'en': 'I\'ve verified — refresh', 'yue': '驗證咗喇，重新整理' },
    'html.s10': { 'zh-Hant': '登出', 'en': 'Log Out', 'yue': '登出' },
    'html.s11': { 'zh-Hant': '收不到郵件？請檢查垃圾郵件夾，或按「重新發送」。', 'en': 'Didn\'t get the email? Check your spam folder, or tap "Resend".', 'yue': '收唔到郵件？睇吓垃圾郵件夾，或者撳「重新發送」。' },
    'html.s12': { 'zh-Hant': '電子郵件 (Email)', 'en': 'Email', 'yue': '電子郵件 (Email)' },
    'html.s13': { 'zh-Hant': '管理您的科目、課題分類，以及上架給學生購買的 PDF 筆記', 'en': 'Manage your subjects, topic categories and the PDF notes you sell to students', 'yue': '管理你嘅科目、課題分類，同埋上架俾學生買嘅 PDF 筆記' },
    'html.s14': { 'zh-Hant': '我的科目', 'en': 'My Subjects', 'yue': '我嘅科目' },
    'html.s15': { 'zh-Hant': '刪除目前科目', 'en': 'Delete current subject', 'yue': '刪除而家呢個科目' },
    'html.s16': { 'zh-Hant': '＋ 新增科目', 'en': '+ Add Subject', 'yue': '＋ 新增科目' },
    'html.s17': { 'zh-Hant': '課題', 'en': 'Topics', 'yue': '課題' },
    'html.s18': { 'zh-Hant': '刪除目前課題', 'en': 'Delete current topic', 'yue': '刪除而家呢個課題' },
    'html.s19': { 'zh-Hant': '＋ 新增課題', 'en': '+ Add Topic', 'yue': '＋ 新增課題' },
    'html.s20': { 'zh-Hant': '教材', 'en': 'Materials', 'yue': '教材' },
    'html.s21': { 'zh-Hant': '上傳教材', 'en': 'Upload Material', 'yue': '上傳教材' },
    'html.s22': { 'zh-Hant': '生效日期：2026 年 9 月 1 日　最後更新日期：2026 年 11 月 11 日', 'en': 'Effective date: 1 September 2026   Last updated: 11 November 2026', 'yue': '生效日期：2026 年 9 月 1 日　最後更新日期：2026 年 11 月 11 日' },
    'html.s26': { 'zh-Hant': 'ConcenMate 管理後台', 'en': 'ConcenMate Admin', 'yue': 'ConcenMate 管理後台' },
    'html.s27': { 'zh-Hant': '總覽', 'en': 'Overview', 'yue': '總覽' },
    'html.s28': { 'zh-Hant': '營運開支', 'en': 'Operating Costs', 'yue': '營運開支' },
    'html.s29': { 'zh-Hant': '數據總覽', 'en': 'Data Overview', 'yue': '數據總覽' },
    'html.s30': { 'zh-Hant': '手機 App', 'en': 'Mobile App', 'yue': '手機 App' },
    'html.s31': { 'zh-Hant': '日常營運', 'en': 'Daily Operations', 'yue': '日常營運' },
    'html.s32': { 'zh-Hant': '用戶管理', 'en': 'Users', 'yue': '用戶管理' },
    'html.s33': { 'zh-Hant': '舉報處理', 'en': 'Reports', 'yue': '舉報處理' },
    'html.s34': { 'zh-Hant': '導師申請', 'en': 'Tutor Applications', 'yue': '導師申請' },
    'html.s35': { 'zh-Hant': '學校電郵審批', 'en': 'School Email Review', 'yue': '學校電郵審批' },
    'html.s36': { 'zh-Hant': '溫習室監察', 'en': 'Room Monitoring', 'yue': '溫習室監察' },
    'html.s37': { 'zh-Hant': '疑難解答區管理', 'en': 'Q&A Moderation', 'yue': '疑難解答區管理' },
    'html.s38': { 'zh-Hant': '溫習室及直播', 'en': 'Rooms & Streaming', 'yue': '溫習室同直播' },
    'html.s39': { 'zh-Hant': '溫習室設定', 'en': 'Room Settings', 'yue': '溫習室設定' },
    'html.s40': { 'zh-Hant': '中轉伺服器', 'en': 'Relay Servers', 'yue': '中轉伺服器' },
    'html.s41': { 'zh-Hant': '直播設定', 'en': 'Streaming Settings', 'yue': '直播設定' },
    'html.s42': { 'zh-Hant': '獎勵系統', 'en': 'Rewards', 'yue': '獎勵系統' },
    'html.s43': { 'zh-Hant': '等級系統', 'en': 'Level System', 'yue': '等級系統' },
    'html.s44': { 'zh-Hant': '扭蛋機貼圖', 'en': 'Gashapon Stickers', 'yue': '扭蛋機貼圖' },
    'html.s45': { 'zh-Hant': '網站內容', 'en': 'Site Content', 'yue': '網站內容' },
    'html.s46': { 'zh-Hant': '首頁介紹文案', 'en': 'Homepage Copy', 'yue': '首頁介紹文案' },
    'html.s47': { 'zh-Hant': '全站公告', 'en': 'Site Announcement', 'yue': '全站公告' },
    'html.s48': { 'zh-Hant': '條款內容', 'en': 'Terms Content', 'yue': '條款內容' },
    'html.s49': { 'zh-Hant': '功能表及圖示', 'en': 'Menu & Icons', 'yue': '功能表及圖示' },
    'html.s50': { 'zh-Hant': '合照背景', 'en': 'Group Photo Backgrounds', 'yue': '合照背景' },
    'html.s51': { 'zh-Hant': '選項清單', 'en': 'Option Lists', 'yue': '選項清單' },
    'html.s52': { 'zh-Hant': '科目、地區及學校', 'en': 'Subjects, Districts & Schools', 'yue': '科目、地區同學校' },
    'html.s53': { 'zh-Hant': '管治', 'en': 'Governance', 'yue': '管治' },
    'html.s54': { 'zh-Hant': '管理員名單', 'en': 'Admin List', 'yue': '管理員名單' },
    'html.s55': { 'zh-Hant': '操作紀錄', 'en': 'Activity Log', 'yue': '操作紀錄' },
    'html.s56': { 'zh-Hant': '沒有權限進入這個頁面', 'en': 'You don\'t have permission to view this page', 'yue': '你冇權限入呢版' },
    'html.s57': { 'zh-Hant': '這個是管理員專用頁面，如有需要請聯絡系統管理員。', 'en': 'This page is for admins only. Please contact the system admin if you need access.', 'yue': '呢版淨係管理員用，有需要請聯絡系統管理員。' },
    'html.s58': { 'zh-Hant': '返回主頁', 'en': 'Back to Home', 'yue': '返回主頁' },
    'html.s59': { 'zh-Hant': '關閉公告', 'en': 'Close announcement', 'yue': '閂公告' },
    'html.s61': { 'zh-Hant': 'ConcenMate 書伴 Logo', 'en': 'ConcenMate Logo', 'yue': 'ConcenMate 書伴 Logo' },
    'html.s62': { 'zh-Hant': '開啟選單', 'en': 'Open menu', 'yue': '打開選單' },
    'html.s63': { 'zh-Hant': '看升級詳情', 'en': 'See level details', 'yue': '睇升級詳情' },
    'html.s64': { 'zh-Hant': '查看粉絲名單', 'en': 'View followers', 'yue': '睇粉絲名單' },
    'html.s65': { 'zh-Hant': '查看追蹤中名單', 'en': 'View following', 'yue': '睇追蹤緊嘅名單' },
    'html.s66': { 'zh-Hant': '我的水獺', 'en': 'My otter', 'yue': '我嘅水獺' },
    'html.s67': { 'zh-Hant': '了解公開溫習大廳的分類方式', 'en': 'How the public study lobby is grouped', 'yue': '了解公開溫習大廳點分類' },
    'html.s68': { 'zh-Hant': '查看房間密碼', 'en': 'View room password', 'yue': '睇房間密碼' },
    'html.s69': { 'zh-Hant': '勾選後，其他同學拍攝合照時會清楚顯示你的鏡頭；未勾選時以馬賽克遮蓋', 'en': 'When ticked, your camera shows clearly in other students\' group photos; when unticked, it is pixelated', 'yue': '剔咗之後，其他同學影合照會清楚見到你個鏡頭；冇剔就會用馬賽克遮住' },
    'html.s70': { 'zh-Hant': '選擇背景音', 'en': 'Choose ambient sound', 'yue': '揀背景音' },
    'html.s71': { 'zh-Hant': '暫停／繼續背景音', 'en': 'Pause / resume ambient sound', 'yue': '暫停／繼續背景音' },
    'html.s72': { 'zh-Hant': '這次入房到現在的總溫習時間（正向計時，閒置暫停計分時會暫停累積）', 'en': 'Total study time since you entered this room (counts up; pauses while you\'re idle)', 'yue': '今次入房到而家嘅總溫書時間（正向計時，閒置停咗計分嗰陣會暫停）' },
    'html.s73': { 'zh-Hant': '專注背景音，建議戴耳機使用', 'en': 'Focus sounds — headphones recommended', 'yue': '專注背景音，建議戴耳筒' },
    'html.s74': { 'zh-Hant': '四格鏡頭放到全螢幕，一次過看清楚晒所有人', 'en': 'Show all cameras full screen to see everyone at once', 'yue': '四格鏡頭放到全螢幕，一次過睇晒所有人' },
    'html.s75': { 'zh-Hant': '收埋／顯示控制列', 'en': 'Hide / show control bar', 'yue': '收埋／顯示控制列' },
    'html.s76': { 'zh-Hant': '大笑', 'en': 'Laugh', 'yue': '大笑' },
    'html.s77': { 'zh-Hant': '喜歡', 'en': 'Like', 'yue': '鍾意' },
    'html.s78': { 'zh-Hant': '喊', 'en': 'Cry', 'yue': '喊' },
    'html.s79': { 'zh-Hant': '瞓覺', 'en': 'Sleepy', 'yue': '瞓覺' },
    'html.s80': { 'zh-Hant': '扭蛋機', 'en': 'Gashapon machine', 'yue': '扭蛋機' },
    'html.s81': { 'zh-Hant': '主要功能', 'en': 'Main menu', 'yue': '主要功能' },
    'room.s1': { 'zh-Hant': '此溫習室的密碼為', 'en': 'The password for this study room is', 'yue': '呢間溫習室嘅密碼係' },
    'err.idbLost': { 'zh-Hant': '與瀏覽器資料庫失去連線（部分 iOS 裝置已知問題），請重新整理頁面', 'en': 'Lost connection to the browser database (a known issue on some iOS devices). Please refresh the page.', 'yue': '同瀏覽器資料庫斷咗線（部分 iOS 裝置嘅已知問題），請重新整理頁面' },
    'common.you': { 'zh-Hant': '你', 'en': 'You', 'yue': '你' },
    'otter.nameMaxTemplate': { 'zh-Hant': '名稱最多 {n} 個字', 'en': 'Name can be at most {n} characters', 'yue': '名最多 {n} 個字' },
    'cal.studiedMark': { 'zh-Hant': '（有溫習）', 'en': ' (studied)', 'yue': '（有溫書）' },
    'common.user': { 'zh-Hant': '使用者', 'en': 'User', 'yue': '用戶' },
    'tutor.applyRejected': { 'zh-Hant': '上一次的導師申請未獲批准。', 'en': 'Your last tutor application was not approved. ', 'yue': '上次嘅導師申請冇批到。' },
    'tutor.statusQueryFailed': { 'zh-Hant': '查詢導師身份狀態失敗：', 'en': 'Couldn\'t check your tutor status: ', 'yue': '查唔到導師身份狀態：' },
    'social.totalHoursTemplate': { 'zh-Hant': '累積溫習 {h} 小時', 'en': 'Studied {h} hours in total', 'yue': '累積溫咗 {h} 個鐘' },
    'common.friend': { 'zh-Hant': '朋友', 'en': 'Friend', 'yue': '朋友' },
    'room.genericName': { 'zh-Hant': '溫習室', 'en': 'Study Room', 'yue': '溫習室' },
    'room.shareInviteTemplate': { 'zh-Hant': '誠邀閣下加入 ConcenMate 一同溫習，請按以下連結加入溫習室「{room}」：', 'en': 'You\'re invited to study together on ConcenMate. Use this link to join the study room "{room}":', 'yue': '邀請你嚟 ConcenMate 一齊溫書，撳以下連結入溫習室「{room}」：' },
    'room.shareInviteTitle': { 'zh-Hant': 'ConcenMate 書伴 · 溫習室邀請', 'en': 'ConcenMate · Study Room Invitation', 'yue': 'ConcenMate 書伴 · 溫習室邀請' },
    'room.capacityOptionTemplate': { 'zh-Hant': '{n} 人房', 'en': '{n}-person room', 'yue': '{n} 人房' },
    'room.durationOptionTemplate': { 'zh-Hant': '{n} 分鐘', 'en': '{n} min', 'yue': '{n} 分鐘' },
    'room.showControlBar': { 'zh-Hant': '顯示控制列', 'en': 'Show control bar', 'yue': '顯示控制列' },
    'room.hideControlBar': { 'zh-Hant': '收起控制列', 'en': 'Hide control bar', 'yue': '收埋控制列' },
    'room.thisStudent': { 'zh-Hant': '這位同學', 'en': 'this student', 'yue': '呢位同學' },
    'room.joinedTemplate': { 'zh-Hant': '{name} 進來了', 'en': '{name} joined', 'yue': '{name} 入嚟咗' },
    'room.createAndBroadcastBtn': { 'zh-Hant': '立即建立並廣播', 'en': 'Create and broadcast now', 'yue': '即刻建立同廣播' },
    'date.ymdTemplate': { 'zh-Hant': '{y} 年 {m} 月 {d} 日', 'en': '{d}/{m}/{y}', 'yue': '{y} 年 {m} 月 {d} 日' },
    'unit.hmTemplate': { 'zh-Hant': '{h} 小時 {m} 分鐘', 'en': '{h} h {m} min', 'yue': '{h} 個鐘 {m} 分鐘' },
    'unit.mTemplate': { 'zh-Hant': '{m} 分鐘', 'en': '{m} min', 'yue': '{m} 分鐘' },
    'unit.hTemplate': { 'zh-Hant': '{h} 小時', 'en': '{h} h', 'yue': '{h} 個鐘' },
    'tutor.applyStatusFailed': { 'zh-Hant': '查詢申請狀態失敗：', 'en': 'Couldn\'t check your application status: ', 'yue': '查唔到申請狀態：' },
    'tutor.loadSubjectsFailed': { 'zh-Hant': '載入科目失敗：', 'en': 'Couldn\'t load subjects: ', 'yue': '載入唔到科目：' },
    'tutor.confirmDeleteSubject': { 'zh-Hant': '確定刪除這個科目？', 'en': 'Delete this subject?', 'yue': '確定刪除呢個科目？' },
    'tutor.loadTopicsFailed': { 'zh-Hant': '載入課題失敗：', 'en': 'Couldn\'t load topics: ', 'yue': '載入唔到課題：' },
    'tutor.newTopicPrompt': { 'zh-Hant': '新課題名稱（例如：三角函數）：', 'en': 'New topic name (e.g. Trigonometry):', 'yue': '新課題名稱（例如：三角函數）：' },
    'tutor.confirmDeleteTopic': { 'zh-Hant': '確定刪除這個課題？', 'en': 'Delete this topic?', 'yue': '確定刪除呢個課題？' },
    'tutor.loadNotesFailed': { 'zh-Hant': '載入教材失敗：', 'en': 'Couldn\'t load materials: ', 'yue': '載入唔到教材：' },
    'tutor.previewWholeTitle': { 'zh-Hant': '預覽整份文件：', 'en': 'Preview whole document: ', 'yue': '預覽成份文件：' },
    'tutor.previewStudentTitle': { 'zh-Hant': '預覽（學生視角）：', 'en': 'Preview (student view): ', 'yue': '預覽（學生睇到嘅）：' },
    'tutor.pageNumTemplate': { 'zh-Hant': '第 {p} 頁', 'en': 'Page {p}', 'yue': '第 {p} 頁' },
    'tutor.choosePreviewTemplate': { 'zh-Hant': '選擇預覽頁（最多 3 頁，共 {n} 頁）', 'en': 'Choose preview pages (up to 3, {n} pages in total)', 'yue': '揀預覽頁（最多 3 頁，總共 {n} 頁）' },
    'tutor.confirmDeleteNote': { 'zh-Hant': '確定刪除這份教材？已上傳的 PDF 檔案會一併刪除，這個操作無法復原。', 'en': 'Delete this material? The uploaded PDF will be deleted too. This can\'t be undone.', 'yue': '確定刪除呢份教材？上載咗嘅 PDF 會一齊刪除，刪咗就救唔返。' },
    'stream.reasonAbuse': { 'zh-Hant': '不當言論', 'en': 'Inappropriate language', 'yue': '唔恰當嘅言論' },
    'stream.reasonHarass': { 'zh-Hant': '騷擾', 'en': 'Harassment', 'yue': '騷擾' },
    'stream.reasonSexual': { 'zh-Hant': '色情或不雅內容', 'en': 'Sexual or indecent content', 'yue': '色情或者唔雅嘅內容' },
    'stream.reasonContact': { 'zh-Hant': '索取聯絡資料', 'en': 'Asking for contact details', 'yue': '問人攞聯絡資料' },
    'stream.reasonContent': { 'zh-Hant': '直播內容不當', 'en': 'Inappropriate stream content', 'yue': '直播內容唔恰當' },
    'stream.reasonOther': { 'zh-Hant': '其他', 'en': 'Other', 'yue': '其他' },
    'gacha.stoneGrey': { 'zh-Hant': '灰石', 'en': 'Grey stone', 'yue': '灰石' },
    'gacha.stonePebble': { 'zh-Hant': '鵝卵石', 'en': 'Pebble', 'yue': '鵝卵石' },
    'gacha.stoneMarble': { 'zh-Hant': '雲石', 'en': 'Marble', 'yue': '雲石' },
    'gacha.stoneCrystal': { 'zh-Hant': '水晶', 'en': 'Crystal', 'yue': '水晶' },
    'gacha.stoneGem': { 'zh-Hant': '寶石', 'en': 'Gem', 'yue': '寶石' },
    'cal.dow0': { 'zh-Hant': '日', 'en': 'Sun', 'yue': '日' },
    'cal.dow1': { 'zh-Hant': '一', 'en': 'Mon', 'yue': '一' },
    'cal.dow2': { 'zh-Hant': '二', 'en': 'Tue', 'yue': '二' },
    'cal.dow3': { 'zh-Hant': '三', 'en': 'Wed', 'yue': '三' },
    'cal.dow4': { 'zh-Hant': '四', 'en': 'Thu', 'yue': '四' },
    'cal.dow5': { 'zh-Hant': '五', 'en': 'Fri', 'yue': '五' },
    'cal.dow6': { 'zh-Hant': '六', 'en': 'Sat', 'yue': '六' },
    // v1.238.0：伺服器（Cloud Functions）錯誤訊息，前端按原文對照翻譯（見 translateServerMessage）
    'srv.e0': { 'zh-Hant': '嘗試次數過多，請稍後再試', 'en': 'Too many attempts. Please try again later.', 'yue': '試得太多次，請遲啲再試' },
    'srv.e1': { 'zh-Hant': '請先登入會員', 'en': 'Please log in first', 'yue': '請先登入' },
    'srv.e2': { 'zh-Hant': '缺少 roomId', 'en': 'Missing roomId', 'yue': '缺少 roomId' },
    'srv.e3': { 'zh-Hant': '這個溫習室已經不存在', 'en': 'This study room no longer exists', 'yue': '呢間溫習室已經冇咗' },
    'srv.e4': { 'zh-Hant': '你的帳戶正被暫停使用，暫時不可以加入溫習室', 'en': 'Your account is suspended, so you can\'t join study rooms for now', 'yue': '你個帳戶暫停緊，暫時入唔到溫習室' },
    'srv.e5': { 'zh-Hant': '你已經被房主移出過這間房，不可以再加入', 'en': 'The host has removed you from this room, so you can\'t join again', 'yue': '你已經被房主移出過呢間房，唔可以再入' },
    'srv.e6': { 'zh-Hant': '這個溫習室只開放給同一類帳戶的用戶', 'en': 'This study room is only open to users with the same account type', 'yue': '呢間溫習室只開放俾同一類帳戶嘅用戶' },
    'srv.e7': { 'zh-Hant': '你不在這個溫習室內，無法查看密碼', 'en': 'You\'re not in this study room, so you can\'t see the password', 'yue': '你唔喺呢間溫習室，睇唔到密碼' },
    'srv.e8': { 'zh-Hant': '這個房間沒有設定密碼', 'en': 'This room has no password', 'yue': '呢間房冇設密碼' },
    'srv.e9': { 'zh-Hant': '缺少 uid 或 token', 'en': 'Missing uid or token', 'yue': '缺少 uid 或 token' },
    'srv.e10': { 'zh-Hant': '這個帳戶已經不存在', 'en': 'This account no longer exists', 'yue': '呢個帳戶已經唔存在' },
    'srv.e11': { 'zh-Hant': '驗證連結已經失效', 'en': 'The verification link has expired', 'yue': '驗證連結已經失效' },
    'srv.e12': { 'zh-Hant': '請先登入', 'en': 'Please log in first', 'yue': '請先登入' },
    'srv.e13': { 'zh-Hant': '找不到這個帳戶', 'en': 'Account not found', 'yue': '搵唔到呢個帳戶' },
    'srv.e14': { 'zh-Hant': '此帳戶未登記有效的電郵地址', 'en': 'This account has no valid email address registered', 'yue': '呢個帳戶未登記有效嘅電郵地址' },
    'srv.e15': { 'zh-Hant': '暫時未能寄出驗證電郵，請稍後再試', 'en': 'Couldn\'t send the verification email right now. Please try again later.', 'yue': '暫時寄唔到驗證電郵，請遲啲再試' },
    'srv.e16': { 'zh-Hant': '缺少帳號 ID', 'en': 'Missing account ID', 'yue': '缺少帳號 ID' },
    'srv.e17': { 'zh-Hant': '暫時未能寄出重設密碼電郵，請稍後再試', 'en': 'Couldn\'t send the password reset email right now. Please try again later.', 'yue': '暫時寄唔到重設密碼電郵，請遲啲再試' },
    'srv.e18': { 'zh-Hant': '缺少 token', 'en': 'Missing token', 'yue': '缺少 token' },
    'srv.e19': { 'zh-Hant': '新密碼最少要 8 位', 'en': 'The new password must be at least 8 characters', 'yue': '新密碼最少要 8 位' },
    'srv.e20': { 'zh-Hant': '連結已經失效或者已經用過，請重新申請一次', 'en': 'The link has expired or was already used. Please request a new one.', 'yue': '連結已經失效或者用咗，請重新申請' },
    'srv.e21': { 'zh-Hant': '連結已過期', 'en': 'The link has expired', 'yue': '連結已經過期' },
    'srv.e22': { 'zh-Hant': '無效的貼圖', 'en': 'Invalid sticker', 'yue': '貼圖無效' },
    'srv.e23': { 'zh-Hant': '找不到這張貼圖', 'en': 'Sticker not found', 'yue': '搵唔到呢張貼圖' },
    'srv.e24': { 'zh-Hant': '此系列已停售，未能兌換', 'en': 'This series is no longer available, so it can\'t be exchanged', 'yue': '呢個系列已經停售，換唔到' },
    'srv.e25': { 'zh-Hant': '你已擁有這張貼圖', 'en': 'You already have this sticker', 'yue': '你已經有呢張貼圖' },
    'srv.e26': { 'zh-Hant': '碎片不足，需要 {a} 個，目前只有 {b} 個', 'en': 'Not enough fragments: you need {a} but have {b}', 'yue': '碎片唔夠，要 {a} 個，而家得 {b} 個' },
    'srv.e27': { 'zh-Hant': '無效的扭蛋類型', 'en': 'Invalid gashapon type', 'yue': '扭蛋類型無效' },
    'srv.e28': { 'zh-Hant': '免費扭蛋券只可用於單抽', 'en': 'Free gashapon tickets can only be used for single draws', 'yue': '免費扭蛋券淨係用得喺單抽' },
    'srv.e29': { 'zh-Hant': '此系列暫時未能扭蛋，請選擇其他系列', 'en': 'This series can\'t be drawn right now. Please choose another series.', 'yue': '呢個系列暫時扭唔到，請揀其他系列' },
    'srv.e30': { 'zh-Hant': '此系列暫時未有可抽的貼圖', 'en': 'This series has no stickers to draw yet', 'yue': '呢個系列暫時未有貼圖可以抽' },
    'srv.e31': { 'zh-Hant': '你沒有免費扭蛋券', 'en': 'You have no free gashapon tickets', 'yue': '你冇免費扭蛋券' },
    'srv.e32': { 'zh-Hant': '積分不足，需要 {a} PTS，目前只有 {b} PTS', 'en': 'Not enough points: you need {a} PTS but have {b} PTS', 'yue': '積分唔夠，要 {a} PTS，而家得 {b} PTS' },
    'srv.e33': { 'zh-Hant': '無效的積分數量', 'en': 'Invalid points amount', 'yue': '積分數量無效' },
    'srv.e34': { 'zh-Hant': '無效的時數增量', 'en': 'Invalid hours increment', 'yue': '時數增量無效' },
    'srv.e35': { 'zh-Hant': '請先進入溫習室', 'en': 'Please join a study room first', 'yue': '請先入溫習室' },
    'srv.e36': { 'zh-Hant': '直播已經結束', 'en': 'The stream has ended', 'yue': '直播已經結束' },
    'srv.e37': { 'zh-Hant': '請先觀看直播', 'en': 'Please watch the stream first', 'yue': '請先睇直播' },
    'srv.e38': { 'zh-Hant': '請先確認仍在溫習', 'en': 'Please confirm you\'re still studying first', 'yue': '請先確認你仲溫緊書' },
    'srv.e39': { 'zh-Hant': '積分派發過於頻密', 'en': 'Points are being awarded too often', 'yue': '派積分太密' },
    'srv.e40': { 'zh-Hant': '你的帳戶正被暫停使用', 'en': 'Your account is suspended', 'yue': '你個帳戶暫停緊' },
    'srv.e41': { 'zh-Hant': '缺少用戶資料', 'en': 'Missing user data', 'yue': '缺少用戶資料' },
    'srv.e42': { 'zh-Hant': '不可以對自己的帳戶執行此操作', 'en': 'You can\'t do this to your own account', 'yue': '唔可以對自己個帳戶做呢個操作' },
    'srv.e43': { 'zh-Hant': '未知的操作', 'en': 'Unknown action', 'yue': '未知嘅操作' },
    'srv.e44': { 'zh-Hant': '缺少被舉報用戶', 'en': 'Missing reported user', 'yue': '缺少被舉報嘅用戶' },
    'srv.e45': { 'zh-Hant': '無效的圖片格式', 'en': 'Invalid image format', 'yue': '圖片格式無效' },
    'srv.e46': { 'zh-Hant': '圖片檔案過大，請使用較小的相片', 'en': 'The image file is too large. Please use a smaller photo.', 'yue': '圖片太大，請用細啲嘅相' },
    'srv.e47': { 'zh-Hant': '頭像檢測服務暫時無法使用，請稍後再試', 'en': 'The avatar check service is unavailable right now. Please try again later.', 'yue': '頭像檢測服務暫時用唔到，請遲啲再試' },
    'srv.e48': { 'zh-Hant': '偵測到相片可能含有不當內容，請更換其他相片作頭像', 'en': 'This photo may contain inappropriate content. Please choose another photo for your avatar.', 'yue': '呢張相可能有唔恰當嘅內容，請換過另一張相做頭像' },
    'srv.e49': { 'zh-Hant': '今日已經發佈過一張溫習相片，請明天再發佈', 'en': 'You\'ve already posted a study photo today. Please post again tomorrow.', 'yue': '今日已經發過一張溫習相，聽日再發啦' },
    'srv.e50': { 'zh-Hant': '需要在視訊溫習室累積溫習滿 {a} 分鐘，先可以發佈當日溫習相片（現時：{b} 分鐘）', 'en': 'You need {a} minutes of study in a video study room before you can post today\'s study photo (now: {b} minutes)', 'yue': '要喺視訊溫習室溫夠 {a} 分鐘，先可以發今日嘅溫習相（而家：{b} 分鐘）' },
    'srv.e51': { 'zh-Hant': '相片檢測服務暫時無法使用，請稍後再試', 'en': 'The photo check service is unavailable right now. Please try again later.', 'yue': '相片檢測服務暫時用唔到，請遲啲再試' },
    'srv.e52': { 'zh-Hant': '偵測到相片可能含有不當內容，請更換其他相片', 'en': 'This photo may contain inappropriate content. Please choose another photo.', 'yue': '呢張相可能有唔恰當嘅內容，請換過另一張相' },
    'srv.e53': { 'zh-Hant': '無效的相片', 'en': 'Invalid photo', 'yue': '相片無效' },
    'srv.e54': { 'zh-Hant': '相片已經不存在', 'en': 'The photo no longer exists', 'yue': '相片已經冇咗' },
    'srv.e55': { 'zh-Hant': '只可以刪除自己的相片', 'en': 'You can only delete your own photos', 'yue': '淨係可以刪除自己嘅相' },
    'srv.e56': { 'zh-Hant': '缺少 targetUid', 'en': 'Missing targetUid', 'yue': '缺少 targetUid' },
    'srv.e57': { 'zh-Hant': '不能追蹤自己', 'en': 'You can\'t follow yourself', 'yue': '唔可以追蹤自己' },
    'srv.e58': { 'zh-Hant': '只有管理員可以執行這個操作', 'en': 'Only admins can do this', 'yue': '淨係管理員可以做呢個操作' },
    'srv.e59': { 'zh-Hant': '請填寫顯示名稱', 'en': 'Please enter a display name', 'yue': '請填顯示名稱' },
    'srv.e60': { 'zh-Hant': '請至少填寫一個想教的科目', 'en': 'Please enter at least one subject you want to teach', 'yue': '最少要填一個想教嘅科目' },
    'srv.e61': { 'zh-Hant': '找不到你的帳戶資料', 'en': 'Your account details could not be found', 'yue': '搵唔到你嘅帳戶資料' },
    'srv.e62': { 'zh-Hant': '你已經是導師身份', 'en': 'You are already a tutor', 'yue': '你已經係導師' },
    'srv.e63': { 'zh-Hant': '你已經有一個申請正在審批中', 'en': 'You already have an application under review', 'yue': '你已經有一個申請審批緊' },
    'srv.e64': { 'zh-Hant': '找不到這個導師申請', 'en': 'Tutor application not found', 'yue': '搵唔到呢個導師申請' },
    'srv.e65': { 'zh-Hant': '這個申請已經處理過', 'en': 'This application has already been processed', 'yue': '呢個申請已經處理咗' },
    'srv.e66': { 'zh-Hant': '找不到這位用戶', 'en': 'User not found', 'yue': '搵唔到呢位用戶' },
    'srv.e67': { 'zh-Hant': '找不到這位導師', 'en': 'Tutor not found', 'yue': '搵唔到呢位導師' },
    'srv.e68': { 'zh-Hant': '只有正常狀態的導師可以執行這個操作', 'en': 'Only tutors in good standing can do this', 'yue': '淨係正常狀態嘅導師先可以做呢個操作' },
    'srv.e69': { 'zh-Hant': '缺少科目或課題', 'en': 'Missing subject or topic', 'yue': '缺少科目或者課題' },
    'srv.e70': { 'zh-Hant': '請填寫教材標題', 'en': 'Please enter a material title', 'yue': '請填教材標題' },
    'srv.e71': { 'zh-Hant': '定價必須為 HKD$10 或以上的整數金額', 'en': 'Price must be a whole number of HKD$10 or more', 'yue': '定價一定要係 HKD$10 或以上嘅整數' },
    'srv.e72': { 'zh-Hant': '找不到這個科目', 'en': 'Subject not found', 'yue': '搵唔到呢個科目' },
    'srv.e73': { 'zh-Hant': '找不到這個課題', 'en': 'Topic not found', 'yue': '搵唔到呢個課題' },
    'srv.e74': { 'zh-Hant': '缺少 noteId', 'en': 'Missing noteId', 'yue': '缺少 noteId' },
    'srv.e75': { 'zh-Hant': '找不到這份教材', 'en': 'Material not found', 'yue': '搵唔到呢份教材' },
    'srv.e76': { 'zh-Hant': '這份教材已經完成上傳登記', 'en': 'This material has already been registered as uploaded', 'yue': '呢份教材已經登記咗上傳' },
    'srv.e77': { 'zh-Hant': '找不到已上傳的 PDF 檔案，請先完成上傳再試', 'en': 'The uploaded PDF couldn\'t be found. Please finish uploading and try again.', 'yue': '搵唔到上傳咗嘅 PDF，請上傳完再試' },
    'srv.e78': { 'zh-Hant': '無法讀取這個 PDF 檔案，請確認檔案沒有損壞', 'en': 'This PDF couldn\'t be read. Please make sure the file isn\'t damaged.', 'yue': '讀唔到呢個 PDF，請確認個檔冇損壞' },
    'srv.e79': { 'zh-Hant': '這個 PDF 檔案沒有任何頁面', 'en': 'This PDF has no pages', 'yue': '呢個 PDF 冇任何頁' },
    'srv.e80': { 'zh-Hant': '請至少選擇一頁作為預覽', 'en': 'Please choose at least one preview page', 'yue': '最少要揀一頁做預覽' },
    'srv.e81': { 'zh-Hant': '預覽頁數最多只可以選 3 頁', 'en': 'You can choose at most 3 preview pages', 'yue': '預覽頁最多揀 3 頁' },
    'srv.e82': { 'zh-Hant': '這份教材目前的狀態不可以設定預覽頁', 'en': 'Preview pages can\'t be set for this material in its current status', 'yue': '呢份教材而家嘅狀態設定唔到預覽頁' },
    'srv.e83': { 'zh-Hant': '選擇的頁數超出了這份教材的實際頁數', 'en': 'The selected page is beyond the number of pages in this material', 'yue': '揀咗嘅頁數超出咗教材實際頁數' },
    'srv.e84': { 'zh-Hant': '資料格式不正確', 'en': 'Invalid data format', 'yue': '資料格式唔啱' },
    'srv.e85': { 'zh-Hant': '缺少直播資料', 'en': 'Missing stream data', 'yue': '缺少直播資料' },
    'srv.e86': { 'zh-Hant': '直播功能尚未開放', 'en': 'Live streaming isn\'t open yet', 'yue': '直播功能仲未開放' },
    'srv.e87': { 'zh-Hant': '直播功能暫停中，請稍後再試', 'en': 'Live streaming is paused. Please try again later.', 'yue': '直播功能暫停緊，請遲啲再試' },
    'srv.e88': { 'zh-Hant': '你的直播資格已被暫停', 'en': 'Your streaming access has been suspended', 'yue': '你嘅直播資格已經被暫停' },
    'srv.e89': { 'zh-Hant': '年滿 {a} 歲方可開始直播。你的帳戶未有出生年月資料，請電郵 support@concenmate.com 聯絡我們補填', 'en': 'You must be at least {a} to go live. Your account has no birth month on record — please email support@concenmate.com so we can add it.', 'yue': '要滿 {a} 歲先可以開直播。你個帳戶未有出生年月資料，請電郵 support@concenmate.com 搵我哋補返' },
    'srv.e90': { 'zh-Hant': '年滿 {a} 歲方可開始直播', 'en': 'You must be at least {a} to go live', 'yue': '要滿 {a} 歲先可以開直播' },
    'srv.e91': { 'zh-Hant': '需要累積溫習 {a} 日才可以開始直播（現時 {b} 日）', 'en': 'You need {a} study days to go live (now {b} days)', 'yue': '要累積溫書 {a} 日先可以開直播（而家 {b} 日）' },
    'srv.e92': { 'zh-Hant': '請先確認已取得家長或監護人同意', 'en': 'Please confirm you have your parent\'s or guardian\'s permission first', 'yue': '請先確認已經得到家長或者監護人同意' },
    'srv.e93': { 'zh-Hant': '同一時間的直播數目已滿，請稍後再試', 'en': 'The maximum number of live streams has been reached. Please try again later.', 'yue': '同一時間嘅直播數目已經滿咗，請遲啲再試' },
    'srv.e94': { 'zh-Hant': '這個直播已經結束', 'en': 'This stream has ended', 'yue': '呢個直播已經結束' },
    'srv.e95': { 'zh-Hant': '你已被主播移出這個直播', 'en': 'The streamer has removed you from this stream', 'yue': '主播已經將你移出呢個直播' },
    'srv.e96': { 'zh-Hant': '你正在主持這個直播，不可以同時觀看', 'en': 'You\'re hosting this stream, so you can\'t watch it at the same time', 'yue': '你主持緊呢個直播，唔可以同時睇' },
    'srv.e97': { 'zh-Hant': '只有主播可以執行這個操作', 'en': 'Only the streamer can do this', 'yue': '淨係主播可以做呢個操作' },
    'srv.e98': { 'zh-Hant': '只有主播或管理員可以結束直播', 'en': 'Only the streamer or an admin can end the stream', 'yue': '淨係主播或者管理員可以結束直播' },
    'srv.e99': { 'zh-Hant': '留言不可以空白', 'en': 'Message can\'t be empty', 'yue': '留言唔可以留空' },
    'srv.e100': { 'zh-Hant': '留言最多 200 字', 'en': 'Messages can be at most 200 characters', 'yue': '留言最多 200 字' },
    'srv.e101': { 'zh-Hant': '只有主播或管理員可以執行這個操作', 'en': 'Only the streamer or an admin can do this', 'yue': '淨係主播或者管理員可以做呢個操作' },
    'srv.e102': { 'zh-Hant': '缺少留言資料', 'en': 'Missing message data', 'yue': '缺少留言資料' },
    'srv.e103': { 'zh-Hant': '找不到這則留言', 'en': 'Message not found', 'yue': '搵唔到呢條留言' },
    'srv.e104': { 'zh-Hant': '只可以置頂主播自己的留言', 'en': 'You can only pin the streamer\'s own messages', 'yue': '淨係可以置頂主播自己嘅留言' },
    'srv.e105': { 'zh-Hant': '不可以封鎖主播', 'en': 'You can\'t block the streamer', 'yue': '唔可以封鎖主播' },
    'srv.e106': { 'zh-Hant': '只限超級管理員查看', 'en': 'Super admins only', 'yue': '淨係超級管理員可以睇' },
    'srv.e107': { 'zh-Hant': '只限超級管理員執行', 'en': 'Super admins only', 'yue': '淨係超級管理員可以做' },
    'srv.e108': { 'zh-Hant': '找不到扭蛋機設定', 'en': 'Gashapon settings not found', 'yue': '搵唔到扭蛋機設定' },
    'srv.e109': { 'zh-Hant': '只限超級管理員修改', 'en': 'Super admins only', 'yue': '淨係超級管理員可以改' },
    'srv.e110': { 'zh-Hant': '根據帳戶登記的出生年月，不可以選擇中學生', 'en': 'Based on the birth month on your account, you can\'t choose secondary student', 'yue': '根據帳戶登記嘅出生年月，唔可以揀中學生' },
    'srv.e111': { 'zh-Hant': '請輸入有效的電郵地址', 'en': 'Please enter a valid email address', 'yue': '請輸入有效嘅電郵地址' },
    'srv.e112': { 'zh-Hant': '請使用學校派發的中學電郵（以 .edu.hk 結尾；大專院校電郵不適用）', 'en': 'Please use the secondary school email your school gave you (ending in .edu.hk; university emails don\'t qualify)', 'yue': '請用學校派嘅中學電郵（.edu.hk 結尾；大專院校電郵唔適用）' },
    'srv.e113': { 'zh-Hant': '導師帳戶不適用', 'en': 'Not available for tutor accounts', 'yue': '導師帳戶唔適用' },
    'srv.e114': { 'zh-Hant': '請先在「我的帳戶」把學歷設為中學生', 'en': 'Please first set your education to secondary student in "My Account"', 'yue': '請先喺「我的帳戶」將學歷設做中學生' },
    'srv.e115': { 'zh-Hant': '根據帳戶登記的出生年月，不可以登記為中學生帳戶', 'en': 'Based on the birth month on your account, you can\'t register as a secondary student account', 'yue': '根據帳戶登記嘅出生年月，唔可以登記做中學生帳戶' },
    'srv.e116': { 'zh-Hant': '此電郵域名不屬於中學，請使用學校派發的學生電郵', 'en': 'This email domain isn\'t a secondary school. Please use the student email your school gave you.', 'yue': '呢個電郵域名唔屬於中學，請用學校派嘅學生電郵' },
    'srv.e117': { 'zh-Hant': '此學校電郵已用於另一個帳戶', 'en': 'This school email is already used by another account', 'yue': '呢個學校電郵已經用咗喺另一個帳戶' },
    'srv.e118': { 'zh-Hant': '驗證連結不正確', 'en': 'The verification link is incorrect', 'yue': '驗證連結唔啱' },
    'srv.e119': { 'zh-Hant': '這個驗證連結已經失效，請重新寄出', 'en': 'This verification link has expired. Please send a new one.', 'yue': '呢條驗證連結已經失效，請重新寄過' },
    'srv.e120': { 'zh-Hant': '缺少域名', 'en': 'Missing domain', 'yue': '缺少域名' },
    'srv.e121': { 'zh-Hant': '請填寫這個域名屬於哪間中學', 'en': 'Please enter which secondary school this domain belongs to', 'yue': '請填呢個域名屬於邊間中學' },
    'srv.e122': { 'zh-Hant': '為保障帳戶安全，請重新輸入密碼後再試', 'en': 'For your account\'s security, please enter your password again and retry', 'yue': '為咗保障帳戶安全，請重新輸入密碼再試' },
    'srv.e123': { 'zh-Hant': '缺少確認', 'en': 'Missing confirmation', 'yue': '缺少確認' },
    'srv.e124': { 'zh-Hant': '管理員帳戶不可以自行刪除，請先由其他管理員移除管理員身份', 'en': 'Admin accounts can\'t delete themselves. Please ask another admin to remove your admin role first.', 'yue': '管理員帳戶唔可以自己刪除，請先由其他管理員移除你嘅管理員身份' },
    'srv.e125': { 'zh-Hant': '通知登記資料無效', 'en': 'Invalid notification registration', 'yue': '通知登記資料無效' },
    'srv.e126': { 'zh-Hant': '這個帳戶未有已登記通知的裝置，請先在 App 內開啟通知', 'en': 'This account has no device registered for notifications. Please turn on notifications in the app first.', 'yue': '呢個帳戶未有登記通知嘅裝置，請先喺 App 入面開通知' },
    'srv.e127': { 'zh-Hant': '裝置資料無效', 'en': 'Invalid device data', 'yue': '裝置資料無效' },
    'srv.e128': { 'zh-Hant': '只限管理員', 'en': 'Admins only', 'yue': '淨係管理員' },
    // v1.238.0：管理後台（admin-panel.js）；廣東話沿用書面語
    'admin.s1': { 'zh-Hant': '登入身份：', 'en': 'Signed in as: ', 'yue': '登入身份：' },
    'admin.s2': { 'zh-Hant': '未知', 'en': 'Unknown', 'yue': '未知' },
    'admin.s3': { 'zh-Hant': '網站版本：', 'en': 'Site version: ', 'yue': '網站版本：' },
    'admin.s4': { 'zh-Hant': '載入時間：', 'en': 'Loaded at: ', 'yue': '載入時間：' },
    'admin.s5': { 'zh-Hant': '正式網站', 'en': 'Production site', 'yue': '正式網站' },
    'admin.s6': { 'zh-Hant': '測試環境', 'en': 'Test environment', 'yue': '測試環境' },
    'admin.s7': { 'zh-Hant': '環境：', 'en': 'Environment: ', 'yue': '環境：' },
    'admin.s100': { 'zh-Hant': '儲存全部改動', 'en': 'Save all changes', 'yue': '儲存全部改動' },
    'admin.s101': { 'zh-Hant': '壓縮現有圖片（加快載入）', 'en': 'Compress existing images (faster loading)', 'yue': '壓縮現有圖片（加快載入）' },
    'admin.s103': { 'zh-Hant': '動物連身衣', 'en': 'Animal Onesies', 'yue': '動物連身衣' },
    'admin.s104': { 'zh-Hant': '新系列', 'en': 'New series', 'yue': '新系列' },
    'admin.s115': { 'zh-Hant': '把現有的貼圖、扭蛋機圖及背景圖壓縮為 WebP？未儲存的改動將會被還原。', 'en': 'Compress existing stickers, machine images and backgrounds to WebP? Unsaved changes will be reverted.', 'yue': '把現有的貼圖、扭蛋機圖及背景圖壓縮為 WebP？未儲存的改動將會被還原。' },
    'admin.s116': { 'zh-Hant': '壓縮中，約需一分鐘…', 'en': 'Compressing, about a minute…', 'yue': '壓縮中，約需一分鐘…' },
    'admin.s117': { 'zh-Hant': '，失敗', 'en': ', failed ', 'yue': '，失敗' },
    'admin.s118': { 'zh-Hant': '張', 'en': ' ', 'yue': '張' },
    'admin.s119': { 'zh-Hant': '完成：已壓縮', 'en': 'Done: compressed ', 'yue': '完成：已壓縮' },
    'admin.s120': { 'zh-Hant': '張，略過', 'en': ', skipped ', 'yue': '張，略過' },
    'admin.s121': { 'zh-Hant': '，節省約', 'en': ', saved about ', 'yue': '，節省約' },
    'admin.s122': { 'zh-Hant': '壓縮失敗：', 'en': 'Compression failed: ', 'yue': '壓縮失敗：' },
    'admin.s127': { 'zh-Hant': '新貼圖 #', 'en': 'New sticker #', 'yue': '新貼圖 #' },
    'admin.s132': { 'zh-Hant': '最少要有一張貼圖才可以儲存', 'en': 'You need at least one sticker to save', 'yue': '最少要有一張貼圖才可以儲存' },
    'admin.s133': { 'zh-Hant': '最少要有一個「開放扭蛋」並且有貼圖的系列', 'en': 'You need at least one series that is open for draws and has stickers', 'yue': '最少要有一個「開放扭蛋」並且有貼圖的系列' },
    'admin.s134': { 'zh-Hant': '資料太大（約', 'en': 'Data too large (about ', 'yue': '資料太大（約' },
    'admin.s135': { 'zh-Hant': 'KB，Firestore 單一文件上限是 1024KB），請為較少貼紙更換圖片，或選擇較小的圖片', 'en': 'KB; Firestore\'s per-document limit is 1024KB). Change fewer sticker images or use smaller images.', 'yue': 'KB，Firestore 單一文件上限是 1024KB），請為較少貼紙更換圖片，或選擇較小的圖片' },
    'admin.s136': { 'zh-Hant': '儲存中…', 'en': 'Saving…', 'yue': '儲存中…' },
    'admin.s137': { 'zh-Hant': '扭蛋機設定已儲存，即時對所有用戶生效！', 'en': 'Gashapon settings saved and live for all users!', 'yue': '扭蛋機設定已儲存，即時對所有用戶生效！' },
    'admin.s138': { 'zh-Hant': '儲存失敗：', 'en': 'Save failed: ', 'yue': '儲存失敗：' },
    'admin.s139': { 'zh-Hant': '讀取扭蛋機設定失敗（可能是 Firestore 規則未生效）：', 'en': 'Couldn\'t load gashapon settings (Firestore rules may not be in effect): ', 'yue': '讀取扭蛋機設定失敗（可能是 Firestore 規則未生效）：' },
    'admin.s153': { 'zh-Hant': '每日溫 3 小時', 'en': '3 h a day', 'yue': '每日溫 3 小時' },
    'admin.s154': { 'zh-Hant': '每日溫 5 小時', 'en': '5 h a day', 'yue': '每日溫 5 小時' },
    'admin.s169': { 'zh-Hant': '約', 'en': 'About ', 'yue': '約' },
    'admin.s170': { 'zh-Hant': '起點', 'en': 'Start', 'yue': '起點' },
    'admin.s171': { 'zh-Hant': '累積 EXP', 'en': 'Total EXP', 'yue': '累積 EXP' },
    'admin.s172': { 'zh-Hant': '累積溫習時間', 'en': 'Total study time', 'yue': '累積溫習時間' },
    'admin.s173': { 'zh-Hant': '比上一行多', 'en': 'More than previous row', 'yue': '比上一行多' },
    'admin.s174': { 'zh-Hant': '再升一級要', 'en': 'To next level', 'yue': '再升一級要' },
    'admin.s175': { 'zh-Hant': '新段位', 'en': 'New rank', 'yue': '新段位' },
    'admin.s178': { 'zh-Hant': '最少要有一個段位', 'en': 'You need at least one rank', 'yue': '最少要有一個段位' },
    'admin.s179': { 'zh-Hant': 'KB，Firestore 單一文件上限是 1024KB），請為較少段位更換圖片，或選擇較小的圖片', 'en': 'KB; Firestore\'s per-document limit is 1024KB). Change fewer rank images or use smaller images.', 'yue': 'KB，Firestore 單一文件上限是 1024KB），請為較少段位更換圖片，或選擇較小的圖片' },
    'admin.s180': { 'zh-Hant': '已儲存等級系統設定', 'en': 'Level settings saved', 'yue': '已儲存等級系統設定' },
    'admin.s181': { 'zh-Hant': '讀取等級系統設定失敗（可能是 Firestore 規則未生效）：', 'en': 'Couldn\'t load level settings (Firestore rules may not be in effect): ', 'yue': '讀取等級系統設定失敗（可能是 Firestore 規則未生效）：' },
    'admin.s201': { 'zh-Hant': '從未登入', 'en': 'Never logged in', 'yue': '從未登入' },
    'admin.s307': { 'zh-Hant': '管理教材（導師）', 'en': 'Manage Materials (tutors)', 'yue': '管理教材（導師）' },
    'admin.s308': { 'zh-Hant': '房間密碼鎖（房內查看密碼按鈕）', 'en': 'Room password lock (view password button in room)', 'yue': '房間密碼鎖（房內查看密碼按鈕）' },
    'admin.s314': { 'zh-Hant': '圖示設定已儲存，全站即時生效', 'en': 'Icon settings saved and live across the site', 'yue': '圖示設定已儲存，全站即時生效' },
    'admin.s375': { 'zh-Hant': 'Landing page 設定已儲存，即時對所有訪客生效！', 'en': 'Landing page settings saved and live for all visitors!', 'yue': 'Landing page 設定已儲存，即時對所有訪客生效！' },
    'admin.s376': { 'zh-Hant': '讀取 Landing page 設定失敗（可能是 Firestore 規則未生效）：', 'en': 'Couldn\'t load landing page settings (Firestore rules may not be in effect): ', 'yue': '讀取 Landing page 設定失敗（可能是 Firestore 規則未生效）：' },
    'admin.s382': { 'zh-Hant': '儲存計分規則', 'en': 'Save points rules', 'yue': '儲存計分規則' },
    'admin.s383': { 'zh-Hant': '兩個數值都要大於 0', 'en': 'Both values must be greater than 0', 'yue': '兩個數值都要大於 0' },
    'admin.s384': { 'zh-Hant': '計分規則已儲存，即時對所有用戶生效！（伺服器端最多需要30秒追上最新設定）', 'en': 'Points rules saved and live for all users! (The server may take up to 30 seconds to pick up the new settings.)', 'yue': '計分規則已儲存，即時對所有用戶生效！（伺服器端最多需要30秒追上最新設定）' },
    'admin.s385': { 'zh-Hant': '讀取計分規則設定失敗（可能是 Firestore 規則未生效）：', 'en': 'Couldn\'t load points rules (Firestore rules may not be in effect): ', 'yue': '讀取計分規則設定失敗（可能是 Firestore 規則未生效）：' },
    'admin.s399': { 'zh-Hant': '「2 人房」和「4 人房」不可以同時關閉，最少要開放一個', 'en': '"2-person room" and "4-person room" can\'t both be off; enable at least one', 'yue': '「2 人房」和「4 人房」不可以同時關閉，最少要開放一個' },
    'admin.s400': { 'zh-Hant': '最少要有一個有效的溫習時間選項（正整數分鐘數）', 'en': 'You need at least one valid study time option (whole minutes)', 'yue': '最少要有一個有效的溫習時間選項（正整數分鐘數）' },
    'admin.s401': { 'zh-Hant': '房間設定已儲存，即時對所有用戶生效！', 'en': 'Room settings saved and live for all users!', 'yue': '房間設定已儲存，即時對所有用戶生效！' },
    'admin.s402': { 'zh-Hant': '讀取房間設定失敗（可能是 Firestore 規則未生效）：', 'en': 'Couldn\'t load room settings (Firestore rules may not be in effect): ', 'yue': '讀取房間設定失敗（可能是 Firestore 規則未生效）：' },
    'admin.s413': { 'zh-Hant': '讀取防掛機參數設定失敗（可能是 Firestore 規則未生效）：', 'en': 'Couldn\'t load anti-idle settings (Firestore rules may not be in effect): ', 'yue': '讀取防掛機參數設定失敗（可能是 Firestore 規則未生效）：' },
    'admin.s449': { 'zh-Hant': '開啟公告橫幅之前，最少要填寫繁體中文版本的內容', 'en': 'Fill in at least the Traditional Chinese version before turning on the banner', 'yue': '開啟公告橫幅之前，最少要填寫繁體中文版本的內容' },
    'admin.s450': { 'zh-Hant': '全站公告已儲存，即時對所有訪客生效！', 'en': 'Site announcement saved and live for all visitors!', 'yue': '全站公告已儲存，即時對所有訪客生效！' },
    // v1.239.0 完成個人資料／中學溫習室提示
    'profileDone.cardTitle': { 'zh-Hant': '完成個人資料，送你 1 張免費扭蛋券', 'en': 'Complete your profile and get 1 free gashapon ticket', 'yue': '完成個人資料，送你 1 張免費扭蛋券' },
    'profileDone.cardDesc': { 'zh-Hant': '只需填寫年級、是否中學生及學校，約一分鐘即可完成。', 'en': 'Just fill in your grade, whether you\'re a secondary student, and your school. It takes about a minute.', 'yue': '只需要填年級、係咪中學生同學校，大約一分鐘就搞掂。' },
    'profileDone.cardBtn': { 'zh-Hant': '立即填寫', 'en': 'Fill in now', 'yue': '即刻填' },
    'profileDone.laterBtn': { 'zh-Hant': '稍後再填', 'en': 'Later', 'yue': '遲啲先填' },
    'profileDone.submitBtn': { 'zh-Hant': '儲存並領取獎勵', 'en': 'Save and claim reward', 'yue': '儲存並領取獎勵' },
    'profileDone.rewardToast': { 'zh-Hant': '已完成個人資料！送你 1 張免費扭蛋券，可到「時數扭蛋機」使用。', 'en': 'Profile completed! You got 1 free gashapon ticket. Use it in the Gashapon Machine.', 'yue': '搞掂個人資料！送你 1 張免費扭蛋券，可以去「時數扭蛋機」用。' },
    'profileDone.savedToast': { 'zh-Hant': '已儲存個人資料', 'en': 'Profile saved', 'yue': '已經儲存個人資料' },
    'profileDone.saveFailed': { 'zh-Hant': '儲存失敗：', 'en': 'Save failed: ', 'yue': '儲存唔到：' },
    'profileDone.secondaryHint': { 'zh-Hant': '你暫時未可以進入中學溫習室。請先到「學生身份驗證」完成以下步驟：表明你是中學生、以學校電郵（.edu.hk）驗證，以及確認本學年的學歷。要現在前往嗎？', 'en': 'You can\'t enter the Secondary Study Room yet. Please go to Verification first: confirm you\'re a secondary student, verify with your school email (.edu.hk), and confirm your education for this school year. Go there now?', 'yue': '你暫時未入到中學溫習室。請先去「學生身份驗證」完成以下步驟：表明你係中學生、用學校電郵（.edu.hk）驗證，同埋確認今個學年嘅學歷。而家去唔去？' },
    'srv.e129': { 'zh-Hant': '請選擇現時年級', 'en': 'Please select your current grade', 'yue': '請揀現時年級' },
    'srv.e130': { 'zh-Hant': '請填寫學校名稱', 'en': 'Please enter your school name', 'yue': '請填學校名稱' },
    'srv.e131': { 'zh-Hant': '請選擇學校所在地區', 'en': 'Please select your school\'s district', 'yue': '請揀學校所在地區' },
    'profileDone.modalTitle': { 'zh-Hant': '完成個人資料', 'en': 'Complete your profile', 'yue': '完成個人資料' },
    'profileDone.modalDesc': { 'zh-Hant': '填寫後即送 1 張免費扭蛋券。年級及學校儲存後不可自行更改，請如實填寫。', 'en': 'Get 1 free gashapon ticket once done. Grade and school can\'t be changed by yourself after saving, so please fill them in truthfully.', 'yue': '填完即刻送 1 張免費扭蛋券。年級同學校儲存咗之後唔可以自己改，請如實填寫。' },
    // v1.239.2 扭蛋機頂部顯示免費扭蛋券
    'gacha.ticketTopLabel': { 'zh-Hant': '免費扭蛋券', 'en': 'Free tickets', 'yue': '免費扭蛋券' },
    // v1.240.0 溫習室分池：中四至中六可用兩邊、中一至中三不可用公開溫習室
    'room.poolPillSwitchTip': { 'zh-Hant': '點擊切換到這個溫習室', 'en': 'Click to switch to this study room', 'yue': '撳一下轉去呢個溫習室' },
    'room.poolHintNone': { 'zh-Hant': '你暫時未能使用溫習室：中一至中三同學需完成學生身份驗證後使用中學生溫習室；其他同學請先完成個人資料。', 'en': 'You can\'t use the study rooms yet: S1–S3 students need to complete student verification to use the Secondary Study Room; others please complete your profile first.', 'yue': '你暫時未用到溫習室：中一至中三同學要完成學生身份驗證先可以用中學生溫習室；其他同學請先完成個人資料。' },
    'room.poolHintSecondaryBoth': { 'zh-Hant': '你在「中學生溫習室」：在這裏建立的房間只供中學生加入。你亦可切換到「公開溫習室」。', 'en': 'You\'re in the Secondary Study Room: rooms created here are for secondary students only. You can also switch to the Public Study Room.', 'yue': '你喺「中學生溫習室」：喺度開嘅房只限中學生加入。你都可以轉去「公開溫習室」。' },
    'room.poolHintPublicBoth': { 'zh-Hant': '你在「公開溫習室」：在這裏建立的房間供中四或以上同學及其他用戶加入。你亦可切換到「中學生溫習室」。', 'en': 'You\'re in the Public Study Room: rooms created here are open to S4 or above and other users. You can also switch to the Secondary Study Room.', 'yue': '你喺「公開溫習室」：喺度開嘅房畀中四或以上同學同其他用戶加入。你都可以轉去「中學生溫習室」。' },
    'room.poolHintPublicV2': { 'zh-Hant': '你在「公開溫習室」：供中四或以上同學及其他用戶使用，中一至中三同學不會在這裏出現。想和初中朋友一起溫習，可用好友邀請或密碼房。', 'en': 'You\'re in the Public Study Room: for S4 or above and other users; S1–S3 students are not here. To study with junior friends, use friend invites or password rooms.', 'yue': '你喺「公開溫習室」：畀中四或以上同學同其他用戶用，中一至中三同學唔會喺度出現。想同初中朋友一齊溫，可以用好友邀請或者密碼房。' },
    'room.needProfileHint': { 'zh-Hant': '請先完成個人資料（年級及學校），才可以使用溫習室。要現在填寫嗎？', 'en': 'Please complete your profile (grade and school) before using the study rooms. Fill it in now?', 'yue': '請先完成個人資料（年級同學校），先可以用溫習室。而家填唔填？' },
    'room.publicJuniorHint': { 'zh-Hant': '公開溫習室只開放給中四或以上的同學及其他用戶。中一至中三同學請使用中學生溫習室。', 'en': 'The Public Study Room is only open to S4 or above and other users. S1–S3 students please use the Secondary Study Room.', 'yue': '公開溫習室只開放畀中四或以上同學同其他用戶。中一至中三同學請用中學生溫習室。' },
    'room.publicJuniorVerifyHint': { 'zh-Hant': '公開溫習室只開放給中四或以上的同學及其他用戶。中一至中三同學請先到「學生身份驗證」完成驗證，然後使用中學生溫習室。要現在前往嗎？', 'en': 'The Public Study Room is only open to S4 or above and other users. S1–S3 students please complete Verification first, then use the Secondary Study Room. Go there now?', 'yue': '公開溫習室只開放畀中四或以上同學同其他用戶。中一至中三同學請先去「學生身份驗證」完成驗證，然後用中學生溫習室。而家去唔去？' },
    'room.youCanUseBoth': { 'zh-Hant': '你可以使用：中學生溫習室及公開溫習室', 'en': 'You can use: the Secondary Study Room and the Public Study Room', 'yue': '你可以用：中學生溫習室同公開溫習室' },
    'room.youCanUseNone': { 'zh-Hant': '你暫時未能使用任何溫習室', 'en': 'You can\'t use any study room yet', 'yue': '你暫時未用到任何溫習室' },
    'room.noAccessTitle': { 'zh-Hant': '你暫時未能使用溫習室', 'en': 'You can\'t use the study rooms yet', 'yue': '你暫時未用到溫習室' },
    'room.noAccessBtn': { 'zh-Hant': '了解如何開始使用', 'en': 'How to get started', 'yue': '睇吓點樣開始用' },
    // v1.240.1 註冊／完成資料：核實學生身份提示
    'reg.studentVerifyNotice': { 'zh-Hant': '請注意：部分功能及活動（例如中學生溫習室）需要核實學生身份才可參與，溫習排行榜亦會按你的年級及學校分類。註冊後請如實填寫年級及學校，資料不正確可能無法使用這些功能。', 'en': 'Please note: some features and activities (such as the Secondary Study Room) require student verification, and the study leaderboards are grouped by your grade and school. After registering, please fill in your grade and school truthfully, or you may not be able to use these features.', 'yue': '請注意：部分功能同活動（例如中學生溫習室）要核實學生身份先可以參與，溫習排行榜亦會按你嘅年級同學校分類。註冊之後請如實填寫年級同學校，資料唔啱可能用唔到呢啲功能。' },
    'profileDone.verifyNotice': { 'zh-Hant': '部分功能及活動（例如中學生溫習室）需要核實學生身份才可參與，溫習排行榜亦會按你的年級及學校分類，請確保資料正確。', 'en': 'Some features and activities (such as the Secondary Study Room) require student verification, and the study leaderboards are grouped by your grade and school. Please make sure your details are correct.', 'yue': '部分功能同活動（例如中學生溫習室）要核實學生身份先可以參與，溫習排行榜亦會按你嘅年級同學校分類，請確保資料正確。' },
    // v1.242.0 公開 ID、學校只限好友、溫習相片私隱設定
    'myacc.publicIdLabel': { 'zh-Hant': '公開 ID：', 'en': 'Public ID: ', 'yue': '公開 ID：' },
    'myacc.publicIdPending': { 'zh-Hant': '產生中…', 'en': 'Generating…', 'yue': '產生緊…' },
    'myacc.loginIdLabel': { 'zh-Hant': '登入 ID（只有你看到）：', 'en': 'Login ID (only you can see this): ', 'yue': '登入 ID（只有你睇到）：' },
    'viewprofile.schoolFriendsOnly': { 'zh-Hant': '只限好友查看', 'en': 'Visible to friends only', 'yue': '只限好友睇' },
    'diary.photosPrivate': { 'zh-Hant': '這位同學的溫習相片只限好友查看。', 'en': 'This student\'s study photos are visible to friends only.', 'yue': '呢位同學嘅溫習相片只限好友睇。' },
    'profile.photosPublicTitle': { 'zh-Hant': '公開我的溫習相片', 'en': 'Make my study photos public', 'yue': '公開我嘅溫習相片' },
    'profile.photosPublicHint': { 'zh-Hant': '勾選後，所有用戶都可以查看你的溫習日記相片。未勾選時只限好友查看。此設定即時生效。', 'en': 'When checked, all users can see your study diary photos. When unchecked, only friends can see them. Takes effect immediately.', 'yue': '剔咗之後，所有用戶都可以睇你嘅溫習日記相片。唔剔就只限好友睇。即時生效。' },
    'profile.photosPublicOnToast': { 'zh-Hant': '溫習相片已設為公開，所有用戶都可以查看', 'en': 'Study photos are now public; all users can see them', 'yue': '溫習相片已經設為公開，所有用戶都睇到' },
    'profile.photosPublicOffToast': { 'zh-Hant': '溫習相片已設為私人，只限好友查看', 'en': 'Study photos are now private; only friends can see them', 'yue': '溫習相片已經設為私人，只限好友睇' },
    // v1.244.0 管理後台按需載入
    'admin.loadFailed': { 'zh-Hant': '管理後台載入失敗，請重新整理頁面', 'en': 'Failed to load the admin panel. Please refresh the page.', 'yue': '管理後台載入唔到，請重新整理頁面' },
    // v1.246.0 疑難解答區相片 AI 審查
    'qa.photoBlocked': { 'zh-Hant': '有相片可能含有不當內容，請更換相片後再發佈。', 'en': 'One or more photos may contain inappropriate content. Please replace them and try again.', 'yue': '有相片可能有唔適當內容，請換過相片再發佈。' },
    'qa.photosRemovedNote': { 'zh-Hant': '部分相片因可能含有不當內容，已被系統移除。', 'en': 'Some photos were removed by the system because they may contain inappropriate content.', 'yue': '部分相片可能有唔適當內容，已經俾系統移除。' },
    'srv.e132': { 'zh-Hant': '相片檢測服務暫時無法使用，請稍後再試', 'en': 'The photo check service is temporarily unavailable. Please try again later.', 'yue': '相片檢測服務暫時用唔到，請稍後再試' },
    // v1.247.0：私隱政策更新日期
    'legal.privacyDates': { 'zh-Hant': '生效日期：2026 年 9 月 1 日　最後更新日期：2026 年 12 月 1 日', 'en': 'Effective date: 1 September 2026   Last updated: 1 December 2026', 'yue': '生效日期：2026 年 9 月 1 日　最後更新日期：2026 年 12 月 1 日' },
    // v1.248.0：同意接收補習資訊
    'profile.tutorOptInTitle': { 'zh-Hant': '我願意接收補習導師及補習社的資訊', 'en': 'I\'d like to receive information about tutors and tutoring centres', 'yue': '我願意收補習導師同補習社嘅資訊' },
    'profile.tutorOptInHint': { 'zh-Hant': '勾選後，本平台日後或會按你的地區、年級及科目，在平台內向你提供經審核的補習導師、補習社及學習資源資訊。你的個人資料不會提供予導師或補習社。你可隨時取消勾選。此設定即時生效。', 'en': 'If ticked, we may in future show you information about vetted tutors, tutoring centres and learning resources on the platform, based on your district, grade and subjects. Your personal data will not be given to tutors or tutoring centres. You can untick this at any time. This setting takes effect immediately.', 'yue': '剔咗之後，平台日後可能會按你嘅地區、年級同科目，喺平台入面俾你睇經審核嘅補習導師、補習社同學習資源資訊。你嘅個人資料唔會俾導師或者補習社。你隨時都可以取消。呢個設定即時生效。' },
    'profile.tutorOptInOnToast': { 'zh-Hant': '已同意接收補習導師及補習社的資訊', 'en': 'You\'ll receive information about tutors and tutoring centres', 'yue': '已經同意收補習導師同補習社嘅資訊' },
    'profile.tutorOptInOffToast': { 'zh-Hant': '已取消接收補習導師及補習社的資訊', 'en': 'You\'ll no longer receive information about tutors and tutoring centres', 'yue': '已經取消收補習導師同補習社嘅資訊' },
    // v1.249.0：註冊時補習資訊同意提示
    'reg.tutorOptInShortHint': { 'zh-Hant': '日後可收到你所在地區的補習導師、補習社及學習資源資訊。可隨時在「我的帳戶」取消。', 'en': 'Get information about tutors, tutoring centres and learning resources in your district. You can cancel any time in "My Account".', 'yue': '日後可以收到你嗰區嘅補習導師、補習社同學習資源資訊。隨時可以喺「我的帳戶」取消。' },
    'reg.optInNudgeTitle': { 'zh-Hant': '想收到附近的補習資訊嗎？', 'en': 'Want to hear about tutoring near you?', 'yue': '想唔想收到附近嘅補習資訊？' },
    'reg.optInNudgeBody': { 'zh-Hant': '勾選後，日後可收到你所在地區經審核的補習導師、補習社及學習資源資訊，方便你找到合適的補習。你的個人資料不會提供予導師或補習社，亦可隨時在「我的帳戶」取消。', 'en': 'If you agree, you can get information about vetted tutors, tutoring centres and learning resources in your district, to help you find the right tutoring. Your personal data will not be given to tutors or tutoring centres, and you can cancel any time in "My Account".', 'yue': '剔咗之後，日後可以收到你嗰區經審核嘅補習導師、補習社同學習資源資訊，方便你搵啱嘅補習。你嘅個人資料唔會俾導師或者補習社，隨時都可以喺「我的帳戶」取消。' },
    'reg.optInNudgeYes': { 'zh-Hant': '好，我想收到', 'en': 'Yes, I\'d like that', 'yue': '好，我想收' },
    'reg.optInNudgeNo': { 'zh-Hant': '暫時不用，繼續註冊', 'en': 'Not now, continue', 'yue': '暫時唔使，繼續註冊' },
    // v1.250.0：地區補習廣告
    'ads.label': { 'zh-Hant': '廣告', 'en': 'Ad', 'yue': '廣告' },
    'ads.previewTag': { 'zh-Hant': '管理員預覽（未開放）', 'en': 'Admin preview (not live)', 'yue': '管理員預覽（未開放）' },
    'ads.learnMore': { 'zh-Hant': '了解更多', 'en': 'Learn more', 'yue': '了解多啲' },
    'ads.nudgeTitle': { 'zh-Hant': '想收到更多你地區的補習資訊嗎？', 'en': 'Want more tutoring news from your district?', 'yue': '想唔想收到更多你嗰區嘅補習資訊？' },
    'ads.nudgeBody': { 'zh-Hant': '同意後，日後有新的補習導師、補習社優惠或學習資源時，我們會在平台內通知你。你的個人資料不會提供予導師或補習社，亦可隨時在「我的帳戶」取消。', 'en': 'If you agree, we\'ll let you know on the platform when there are new tutors, tutoring centre offers or learning resources. Your personal data will not be given to tutors or tutoring centres, and you can cancel any time in "My Account".', 'yue': '同意之後，日後有新嘅補習導師、補習社優惠或者學習資源，我哋會喺平台入面通知你。你嘅個人資料唔會俾導師或者補習社，隨時都可以喺「我的帳戶」取消。' },
    'ads.nudgeNo': { 'zh-Hant': '暫時不用', 'en': 'Not now', 'yue': '暫時唔使' },
    // v1.251.0：分步驟註冊、學校電郵驗證碼
    'reg.step1Title': { 'zh-Hant': '選擇註冊方式', 'en': 'Choose how to sign up', 'yue': '揀註冊方式' },
    'reg.methodIdBtn': { 'zh-Hant': '用帳號 ID 及密碼註冊', 'en': 'Sign up with an account ID and password', 'yue': '用帳號 ID 同密碼註冊' },
    'reg.step2Title': { 'zh-Hant': '你是？', 'en': 'You are…', 'yue': '你係？' },
    'reg.idSecondary': { 'zh-Hant': '中學生', 'en': 'Secondary school student', 'yue': '中學生' },
    'reg.idSecondaryHint': { 'zh-Hant': '以學校電郵驗證，即可解鎖中學生專屬溫習室及功能', 'en': 'Verify with your school email to unlock study rooms and features just for secondary students', 'yue': '用學校電郵驗證，就可以解鎖中學生專屬溫習室同功能' },
    'reg.idOther': { 'zh-Hant': '大學生或其他', 'en': 'University student or other', 'yue': '大學生或者其他' },
    'reg.idOtherHint': { 'zh-Hant': '以一般電郵驗證即可', 'en': 'Just verify with any email address', 'yue': '用一般電郵驗證就得' },
    'auth.googleAlreadyRegistered': { 'zh-Hant': '此 Google 帳戶已經註冊，已為你直接登入', 'en': 'This Google account is already registered, so we\'ve signed you in', 'yue': '呢個 Google 帳戶已經註冊咗，已經幫你直接登入' },
    // v1.252.0：獨立導師註冊
    'landing.tutorRegisterBtn': { 'zh-Hant': '導師註冊', 'en': 'Tutor Sign Up', 'yue': '導師註冊' },
    'reg.tutorTitle': { 'zh-Hant': '導師註冊', 'en': 'Tutor Sign Up', 'yue': '導師註冊' },
    'reg.tutorStepTitle': { 'zh-Hant': '教學資料', 'en': 'Teaching details', 'yue': '教學資料' },
    'reg.tutorApprovalNote': { 'zh-Hant': '提交後由管理員審批，批准後即可使用導師功能。', 'en': 'An admin will review your application. Tutor features unlock once approved.', 'yue': '提交之後由管理員審批，批准咗就可以用導師功能。' },
    'reg.tutorSubmit': { 'zh-Hant': '提交導師申請', 'en': 'Submit tutor application', 'yue': '提交導師申請' },
    // v1.253.0：導師註冊資料、補習資訊提示改為重點
    'reg.optInNudgeB1': { 'zh-Hant': '你所在地區經審核的導師及補習社資訊', 'en': 'Info on vetted tutors and tutoring centres in your district', 'yue': '你嗰區經審核嘅導師同補習社資訊' },
    'reg.optInNudgeB2': { 'zh-Hant': '個人資料不會提供予導師或補習社', 'en': 'Your personal data is never given to tutors or centres', 'yue': '個人資料唔會俾導師或者補習社' },
    'reg.optInNudgeB3': { 'zh-Hant': '可隨時在「我的帳戶」取消', 'en': 'Cancel any time in "My Account"', 'yue': '隨時可以喺「我的帳戶」取消' },
    'reg.tutorNameLabel': { 'zh-Hant': '導師稱呼 *', 'en': 'How students address you *', 'yue': '導師稱呼 *' },
    'reg.tutorNamePlaceholder': { 'zh-Hant': '例如：陳老師', 'en': 'e.g. Mr Chan', 'yue': '例如：陳老師' },
    'reg.tutorGenderLabel': { 'zh-Hant': '性別 *', 'en': 'Gender *', 'yue': '性別 *' },
    'reg.pleaseSelect': { 'zh-Hant': '請選擇', 'en': 'Please select', 'yue': '請揀' },
    'reg.genderMale': { 'zh-Hant': '男', 'en': 'Male', 'yue': '男' },
    'reg.genderFemale': { 'zh-Hant': '女', 'en': 'Female', 'yue': '女' },
    'reg.tutorEduTitle': { 'zh-Hant': '學歷及身份', 'en': 'Education and identity', 'yue': '學歷同身份' },
    'reg.tutorEduStatusLabel': { 'zh-Hant': '現況 *', 'en': 'Status *', 'yue': '現況 *' },
    'reg.eduStudying': { 'zh-Hant': '就讀中', 'en': 'Currently studying', 'yue': '讀緊' },
    'reg.eduGraduated': { 'zh-Hant': '已畢業', 'en': 'Graduated', 'yue': '已經畢業' },
    'reg.tutorSchoolLabel': { 'zh-Hant': '就讀／畢業院校 *', 'en': 'School / university *', 'yue': '讀緊／畢業嘅院校 *' },
    'reg.tutorSchoolPlaceholder': { 'zh-Hant': '例如：香港大學', 'en': 'e.g. The University of Hong Kong', 'yue': '例如：香港大學' },
    'reg.tutorSchoolOther': { 'zh-Hant': '其他（自行輸入）', 'en': 'Other (type in)', 'yue': '其他（自己輸入）' },
    'reg.tutorSchoolOtherPlaceholder': { 'zh-Hant': '請輸入院校名稱', 'en': 'Enter the name of your school or university', 'yue': '請輸入院校名' },
    'reg.tutorMajorLabel': { 'zh-Hant': '主修學科 *', 'en': 'Major *', 'yue': '主修學科 *' },
    'reg.tutorMajorPlaceholder': { 'zh-Hant': '例如：數學', 'en': 'e.g. Mathematics', 'yue': '例如：數學' },
    'reg.tutorIgLabel': { 'zh-Hant': 'Instagram ID *', 'en': 'Instagram ID *', 'yue': 'Instagram ID *' },
    'reg.tutorIgPlaceholder': { 'zh-Hant': '例如：chan_tutor', 'en': 'e.g. chan_tutor', 'yue': '例如：chan_tutor' },
    'reg.tutorIgHint': { 'zh-Hant': '我們會傳送確認訊息到你的 Instagram 收件匣，以核實導師身份。', 'en': 'We will send a confirmation message to your Instagram inbox to verify your identity.', 'yue': '我哋會send確認訊息去你嘅 Instagram 收件匣，核實導師身份。' },
    'reg.tutorSubjectsLabel': { 'zh-Hant': '任教學科 *（最多 3 項）', 'en': 'Subjects you teach * (up to 3)', 'yue': '教邊啲科 *（最多 3 項）' },
    'reg.tutorDistrictsLabel': { 'zh-Hant': '任教區域（可選多區）', 'en': 'Districts you teach in (choose any)', 'yue': '教邊區（可以揀多區）' },
    'reg.tutorOnlineLabel': { 'zh-Hant': '會否教授網課 *', 'en': 'Do you teach online? *', 'yue': '會唔會教網課 *' },
    'reg.onlineYes': { 'zh-Hant': '會', 'en': 'Yes', 'yue': '會' },
    'reg.onlineNo': { 'zh-Hant': '不會', 'en': 'No', 'yue': '唔會' },
    'reg.needGender': { 'zh-Hant': '請選擇性別', 'en': 'Please choose your gender', 'yue': '請揀性別' },
    'reg.needEduStatus': { 'zh-Hant': '請選擇現況（就讀中／已畢業）', 'en': 'Please choose your status (studying / graduated)', 'yue': '請揀現況（讀緊／已經畢業）' },
    'reg.needTutorSchool': { 'zh-Hant': '請填寫就讀／畢業院校', 'en': 'Please enter your school or university', 'yue': '請填院校' },
    'reg.needTutorMajor': { 'zh-Hant': '請填寫主修學科', 'en': 'Please enter your major', 'yue': '請填主修學科' },
    'reg.needTutorIg': { 'zh-Hant': '請填寫正確的 Instagram ID（只可包含英文字母、數字、句號及底線）', 'en': 'Please enter a valid Instagram ID (letters, numbers, full stops and underscores only)', 'yue': '請填正確嘅 Instagram ID（只可以有英文字母、數字、句號同底線）' },
    'reg.needTutorOnline': { 'zh-Hant': '請選擇會否教授網課', 'en': 'Please choose whether you teach online', 'yue': '請揀會唔會教網課' },
    'reg.needTutorDistrict': { 'zh-Hant': '請至少選擇一個任教區域', 'en': 'Please choose at least one district', 'yue': '請最少揀一個任教區域' },
    'srv.e138': { 'zh-Hant': 'Instagram ID 格式不正確', 'en': 'The Instagram ID format is invalid', 'yue': 'Instagram ID 格式唔啱' },
    // v1.255.0：電郵驗證碼、導師導覽、導師檔案、審批進度
    'verify.emailCodeSentTo': { 'zh-Hant': '我們已將 6 位數字驗證碼寄到', 'en': 'We have sent a 6-digit code to', 'yue': '我哋已經將 6 位數字驗證碼寄咗去' },
    'verify.resendEmailCodeBtn': { 'zh-Hant': '重新寄出驗證碼', 'en': 'Resend code', 'yue': '再寄一次驗證碼' },
    'verify.emailCodeHint': { 'zh-Hant': '驗證碼 10 分鐘內有效。收不到？請檢查垃圾郵件夾，或按「重新寄出驗證碼」。', 'en': 'The code is valid for 10 minutes. Not received? Check your spam folder, or tap "Resend code".', 'yue': '驗證碼 10 分鐘內有效。收唔到？睇吓垃圾郵件夾，或者撳「再寄一次驗證碼」。' },
    'verify.emailCodeSentToast': { 'zh-Hant': '已寄出驗證碼，請查看你的信箱（包括垃圾郵件夾）', 'en': 'Code sent. Please check your inbox (and spam folder).', 'yue': '已經寄咗驗證碼，睇吓你個信箱（包括垃圾郵件夾）' },
    'core.registerSuccessNeedVerifyCodeTemplate': { 'zh-Hant': '註冊成功！你的帳號 ID 是「{id}」，請記住以用作登入。最後一步：輸入寄到你電郵的 6 位數字驗證碼', 'en': 'Registration successful! Your account ID is "{id}" — remember it for logging in. Last step: enter the 6-digit code sent to your email.', 'yue': '註冊成功！你個帳號 ID 係「{id}」，記住嚟登入。最後一步：輸入寄咗去你電郵嘅 6 位數字驗證碼' },
    'reg.needTutorIg3': { 'zh-Hant': '請填寫正確的 Instagram ID（最少 3 個字元，只可包含英文字母、數字、句號及底線）', 'en': 'Please enter a valid Instagram ID (at least 3 characters; letters, numbers, full stops and underscores only)', 'yue': '請填正確嘅 Instagram ID（最少 3 個字元，只可以有英文字母、數字、句號同底線）' },
    'onboardT.s1t': { 'zh-Hant': '歡迎加入書伴導師', 'en': 'Welcome to ConcenMate for tutors', 'yue': '歡迎加入書伴導師' },
    'onboardT.s1d': { 'zh-Hant': '申請批准後，學生便可在「導師名錄」找到你，查看你的導師檔案及教材。', 'en': 'Once approved, students can find you in the tutor directory and view your profile and materials.', 'yue': '申請批准之後，學生就可以喺「導師名錄」搵到你，睇你嘅導師檔案同教材。' },
    'onboardT.s2t': { 'zh-Hant': '管理教材', 'en': 'Manage materials', 'yue': '管理教材' },
    'onboardT.s2d': { 'zh-Hant': '在「管理教材」按科目及課題上載 PDF 筆記，並選擇學生可預覽的頁數。', 'en': 'In "Manage materials", upload PDF notes by subject and topic, and choose which pages students can preview.', 'yue': '喺「管理教材」按科目同課題上載 PDF 筆記，再揀學生可以預覽邊幾頁。' },
    'onboardT.s3t': { 'zh-Hant': '完善導師檔案', 'en': 'Complete your tutor profile', 'yue': '完善導師檔案' },
    'onboardT.s3d': { 'zh-Hant': '在「導師檔案」更新自我介紹、任教學科及區域，讓學生更了解你。', 'en': 'Update your introduction, subjects and districts in "Tutor profile" so students can get to know you.', 'yue': '喺「導師檔案」更新自我介紹、任教學科同區域，等學生更了解你。' },
    'onboardT.start': { 'zh-Hant': '開始使用', 'en': 'Get started', 'yue': '開始用' },
    'nav.tutorProfile': { 'zh-Hant': '導師檔案', 'en': 'Tutor profile', 'yue': '導師檔案' },
    'tutorProf.headerHint': { 'zh-Hant': '學生會在導師名錄看到這些資料', 'en': 'Students will see this information in the tutor directory', 'yue': '學生會喺導師名錄見到呢啲資料' },
    'tutorProf.notApproved': { 'zh-Hant': '導師申請批准後，即可在這裡編輯導師檔案。', 'en': 'You can edit your tutor profile here once your application is approved.', 'yue': '導師申請批准之後，就可以喺度改導師檔案。' },
    'tutorProf.viewProgress': { 'zh-Hant': '查看申請進度', 'en': 'View application progress', 'yue': '睇申請進度' },
    'tutorProf.loading': { 'zh-Hant': '載入中…', 'en': 'Loading…', 'yue': '載入緊…' },
    'tutorProf.loadFailed': { 'zh-Hant': '載入導師檔案失敗：', 'en': 'Failed to load tutor profile: ', 'yue': '載入導師檔案失敗：' },
    'tutorProf.bioLabel': { 'zh-Hant': '自我介紹', 'en': 'Introduction', 'yue': '自我介紹' },
    'tutorProf.bioPlaceholder': { 'zh-Hant': '簡單介紹你的教學經驗及風格（最多 300 字）', 'en': 'Briefly describe your teaching experience and style (up to 300 characters)', 'yue': '簡單介紹你嘅教學經驗同風格（最多 300 字）' },
    'tutorProf.igVerified': { 'zh-Hant': '已核實', 'en': 'Verified', 'yue': '已核實' },
    'tutorProf.igPending': { 'zh-Hant': '待核實', 'en': 'Pending', 'yue': '等緊核實' },
    'tutorProf.igHint': { 'zh-Hant': '更改 Instagram ID 後需要重新核實，核實前不會影響你的導師身份。Instagram ID 不會公開。', 'en': 'If you change your Instagram ID it will need to be verified again; this does not affect your tutor status. Your Instagram ID is never made public.', 'yue': '改咗 Instagram ID 就要重新核實，核實前唔會影響你嘅導師身份。Instagram ID 唔會公開。' },
    'tutorProf.fixedHint': { 'zh-Hant': '如需更改性別或學歷，請聯絡 support@concenmate.com', 'en': 'To change your gender or education, please contact support@concenmate.com', 'yue': '如果要改性別或者學歷，請聯絡 support@concenmate.com' },
    'tutorProf.save': { 'zh-Hant': '儲存導師檔案', 'en': 'Save tutor profile', 'yue': '儲存導師檔案' },
    'tutorProf.needName': { 'zh-Hant': '請填寫導師稱呼', 'en': 'Please enter how students should address you', 'yue': '請填導師稱呼' },
    'tutorProf.savedIgChanged': { 'zh-Hant': '已儲存。我們會經 Instagram 重新核實你的新帳戶。', 'en': 'Saved. We will verify your new Instagram account.', 'yue': '已經儲存。我哋會經 Instagram 重新核實你嘅新帳戶。' },
    'tutorProf.saved': { 'zh-Hant': '已儲存導師檔案', 'en': 'Tutor profile saved', 'yue': '已經儲存導師檔案' },
    'tutorPend.igDone': { 'zh-Hant': '已確認你的 Instagram 帳戶。', 'en': 'Your Instagram account has been confirmed.', 'yue': '已經確認咗你嘅 Instagram 帳戶。' },
    'tutorPend.igWaiting': { 'zh-Hant': '我們會經 Instagram 向 @{ig} 傳送確認訊息，請留意收件匣及「訊息請求」。', 'en': 'We will send a confirmation message to @{ig} on Instagram. Please check your inbox and message requests.', 'yue': '我哋會經 Instagram send 確認訊息俾 @{ig}，留意吓收件匣同「訊息請求」。' },
    'tutorPend.sub': { 'zh-Hant': '批准後，這裡會變成教材管理後台。', 'en': 'Once approved, this page becomes your materials dashboard.', 'yue': '批准之後，呢度會變成教材管理後台。' },
    'tutorPend.step1': { 'zh-Hant': '已提交申請', 'en': 'Application submitted', 'yue': '已經提交申請' },
    'tutorPend.step2': { 'zh-Hant': 'Instagram 身份核實', 'en': 'Instagram verification', 'yue': 'Instagram 身份核實' },
    'tutorPend.step3': { 'zh-Hant': '管理員批核', 'en': 'Admin approval', 'yue': '管理員批核' },
    'tutorPend.step3d': { 'zh-Hant': '批核結果會在這裡顯示。', 'en': 'The result will be shown here.', 'yue': '批核結果會喺度顯示。' },
    'tutor.allSubjectsAdded': { 'zh-Hant': '已新增全部任教學科。如要教其他科目，請先在「導師檔案」修改任教學科。', 'en': 'You have added all your subjects. To teach another subject, update your subjects in "Tutor profile" first.', 'yue': '已經加晒所有任教學科。想教其他科，請先喺「導師檔案」改任教學科。' },
    'srv.e139': { 'zh-Hant': '請稍等一分鐘再重新寄出驗證碼', 'en': 'Please wait a minute before requesting another code', 'yue': '等一分鐘先再寄驗證碼' },
    'srv.e140': { 'zh-Hant': '電郵地址已更改，請重新寄出驗證碼', 'en': 'Your email address has changed. Please request a new code.', 'yue': '電郵地址改咗，請再寄一次驗證碼' },
    'srv.e141': { 'zh-Hant': '只限已批准的導師修改導師檔案', 'en': 'Only approved tutors can edit a tutor profile', 'yue': '只有已批准嘅導師先可以改導師檔案' },
    'srv.e142': { 'zh-Hant': '請填寫導師稱呼', 'en': 'Please enter how students should address you', 'yue': '請填導師稱呼' },
    'srv.e143': { 'zh-Hant': '請至少選擇一個任教學科', 'en': 'Please choose at least one subject', 'yue': '請最少揀一個任教學科' },
    'srv.e144': { 'zh-Hant': '請至少選擇一個任教區域', 'en': 'Please choose at least one district', 'yue': '請最少揀一個任教區域' },
    // v1.256.0：導師公開頁預覽、導師主頁總覽
    'tutorview.backToProfile': { 'zh-Hant': '← 返回導師檔案', 'en': '← Back to tutor profile', 'yue': '← 返回導師檔案' },
    'tutorview.previewNote': { 'zh-Hant': '這是學生看到的導師頁面預覽', 'en': 'This is a preview of what students see', 'yue': '呢個係學生見到嘅導師頁面預覽' },
    'tutorview.online': { 'zh-Hant': '網課', 'en': 'Online', 'yue': '網課' },
    'tutorview.teachIn': { 'zh-Hant': '任教：', 'en': 'Teaches in: ', 'yue': '任教：' },
    'tutorProf.preview': { 'zh-Hant': '預覽公開頁', 'en': 'Preview public page', 'yue': '預覽公開頁' },
    'tutorHome.title': { 'zh-Hant': '導師總覽', 'en': 'Tutor overview', 'yue': '導師總覽' },
    'tutorHome.statusApproved': { 'zh-Hant': '已批准', 'en': 'Approved', 'yue': '已批准' },
    'tutorHome.statusSuspended': { 'zh-Hant': '已停權', 'en': 'Suspended', 'yue': '已停權' },
    'tutorHome.subjects': { 'zh-Hant': '科目', 'en': 'Subjects', 'yue': '科目' },
    'tutorHome.drafts': { 'zh-Hant': '未上架教材', 'en': 'Unpublished materials', 'yue': '未上架教材' },
    'tutorHome.todoTitle': { 'zh-Hant': '待辦事項', 'en': 'To-do', 'yue': '待辦事項' },
    'tutorHome.todoBio': { 'zh-Hant': '填寫自我介紹，讓學生更了解你', 'en': 'Add an introduction so students can get to know you', 'yue': '填自我介紹，等學生更了解你' },
    'tutorHome.todoIg': { 'zh-Hant': 'Instagram 待核實：請留意 Instagram 收件匣及「訊息請求」', 'en': 'Instagram pending verification: check your Instagram inbox and message requests', 'yue': 'Instagram 等緊核實：留意吓 Instagram 收件匣同「訊息請求」' },
    'tutorHome.todoSubject': { 'zh-Hant': '在「管理教材」新增第一個科目', 'en': 'Add your first subject in "Manage materials"', 'yue': '喺「管理教材」加第一個科目' },
    'tutorHome.todoNote': { 'zh-Hant': '上載第一份教材', 'en': 'Upload your first material', 'yue': '上載第一份教材' },
    'tutorHome.todoPending': { 'zh-Hant': '查看申請進度', 'en': 'View application progress', 'yue': '睇申請進度' },
    'tutorHome.allDone': { 'zh-Hant': '暫時沒有待辦事項。', 'en': 'Nothing to do for now.', 'yue': '暫時冇待辦事項。' },
    'tutor.previewFailed': { 'zh-Hant': '暫時未能預覽檔案，請稍後再試', 'en': 'Unable to preview the file right now. Please try again later.', 'yue': '暫時預覽唔到個檔案，遲啲再試吓' },
    // v1.257.0：教材數據、公開聯絡方式、導師廣告申請
    'tutorStats.notePreviews': { 'zh-Hant': '學生預覽 {n} 次', 'en': 'Previewed by students {n} times', 'yue': '學生預覽咗 {n} 次' },
    'tutorStats.profileViews': { 'zh-Hant': '導師頁瀏覽次數', 'en': 'Profile views', 'yue': '導師頁瀏覽次數' },
    'tutorStats.totalPreviews': { 'zh-Hant': '教材預覽次數', 'en': 'Material previews', 'yue': '教材預覽次數' },
    'tutorview.contactTitle': { 'zh-Hant': '聯絡導師', 'en': 'Contact the tutor', 'yue': '聯絡導師' },
    'tutorview.contactSafety': { 'zh-Hant': '未滿 18 歲的同學，請在家長或監護人同意下聯絡導師。補習安排及收費由導師與學生自行商討，書伴不參與。', 'en': 'If you are under 18, please contact tutors only with your parent or guardian\'s consent. Lesson arrangements and fees are agreed between the tutor and the student; ConcenMate is not involved.', 'yue': '未滿 18 歲嘅同學，請喺家長或者監護人同意之下聯絡導師。補習安排同收費由導師同學生自己傾，書伴唔參與。' },
    'tutorProf.contactLabel': { 'zh-Hant': '公開聯絡方式（可留空）', 'en': 'Public contact (optional)', 'yue': '公開聯絡方式（可以留空）' },
    'tutorProf.contactPlaceholder': { 'zh-Hant': '例如：WhatsApp 6123 4567／補習社電話', 'en': 'e.g. WhatsApp 6123 4567 / tutoring centre phone', 'yue': '例如：WhatsApp 6123 4567／補習社電話' },
    'tutorProf.contactHint': { 'zh-Hant': '會顯示在你的導師頁，學生可以直接聯絡你。請只填寫你願意公開的聯絡方式。', 'en': 'Shown on your tutor page so students can contact you directly. Only enter contact details you are happy to make public.', 'yue': '會喺你嘅導師頁顯示，學生可以直接聯絡你。請只填你願意公開嘅聯絡方式。' },
    'tutorAd.statusApproved': { 'zh-Hant': '已批准', 'en': 'Approved', 'yue': '已批准' },
    'tutorAd.statusRejected': { 'zh-Hant': '未獲批准', 'en': 'Not approved', 'yue': '唔獲批准' },
    'tutorAd.statusPending': { 'zh-Hant': '審批中', 'en': 'Pending', 'yue': '審批緊' },
    'tutorAd.title': { 'zh-Hant': '申請地區補習廣告', 'en': 'Apply for a district tutoring ad', 'yue': '申請地區補習廣告' },
    'tutorAd.adminPreview': { 'zh-Hant': '（管理員預覽，未對導師開放）', 'en': '(Admin preview, not yet open to tutors)', 'yue': '（管理員預覽，未開放俾導師）' },
    'tutorProf.secPublic': { 'zh-Hant': '公開資料', 'en': 'Public profile', 'yue': '公開資料' },
    'tutorProf.secPublicHint': { 'zh-Hant': '學生在導師名錄及導師頁會看到這些內容。', 'en': 'Students see this in the tutor directory and on your tutor page.', 'yue': '學生喺導師名錄同導師頁會見到呢啲內容。' },
    'tutorProf.secTeach': { 'zh-Hant': '任教資料', 'en': 'Teaching details', 'yue': '任教資料' },
    'tutorProf.secContact': { 'zh-Hant': '聯絡方式', 'en': 'Contact details', 'yue': '聯絡方式' },
    'tutorProf.secContactHint': { 'zh-Hant': '只會公開你選擇公開的資料。', 'en': 'Only the details you choose to share are made public.', 'yue': '只會公開你揀咗公開嘅資料。' },
    'tutorProf.previewTitle': { 'zh-Hant': '學生看到的樣子', 'en': 'What students see', 'yue': '學生見到嘅樣' },
    'tutorProf.previewNote': { 'zh-Hant': '預覽會隨你的修改即時更新，按「儲存導師檔案」後才會公開。', 'en': 'The preview updates as you edit. Changes go public only after you tap "Save tutor profile".', 'yue': '預覽會跟住你嘅修改即時更新，撳「儲存導師檔案」之後先會公開。' },
    'tutorProf.secAccount': { 'zh-Hant': '帳戶資料', 'en': 'Account details', 'yue': '帳戶資料' },
    'tutorProf.pvIgHidden': { 'zh-Hant': '不公開', 'en': 'Not shown', 'yue': '唔公開' },
    'tutorProf.pvIgAfterVerify': { 'zh-Hant': '核實後顯示', 'en': 'Shown after verification', 'yue': '核實之後顯示' },
    'tutorProf.pvNoBio': { 'zh-Hant': '未填寫自我介紹', 'en': 'No introduction yet', 'yue': '未填自我介紹' },
    // v1.259.0
    'tutorMat.deleteTopic': { 'zh-Hant': '刪除此課題', 'en': 'Delete this topic', 'yue': '刪除呢個課題' },
    'tutorMat.statPublished': { 'zh-Hant': '已上架教材', 'en': 'Published materials', 'yue': '已上架教材' },
    'tutorMat.noTopics': { 'zh-Hant': '未有課題', 'en': 'No topics yet', 'yue': '未有課題' },
    'tutorMat.notesCount': { 'zh-Hant': '共 {n} 份教材，{p} 份已上架', 'en': '{n} materials, {p} published', 'yue': '共 {n} 份教材，{p} 份已上架' },
    'tutorMat.status.draft': { 'zh-Hant': '上傳中', 'en': 'Uploading', 'yue': '上傳緊' },
    'tutorMat.status.awaiting_preview_selection': { 'zh-Hant': '待選擇預覽頁', 'en': 'Choose preview pages', 'yue': '等揀預覽頁' },
    'tutorMat.status.published': { 'zh-Hant': '已上架', 'en': 'Published', 'yue': '已上架' },
    'tutorMat.status.delisted': { 'zh-Hant': '已下架（導師停權）', 'en': 'Delisted (tutor suspended)', 'yue': '已下架（導師停權）' },
    'tutorMat.status.removed': { 'zh-Hant': '已下架', 'en': 'Removed', 'yue': '已下架' },
    'tutorAd.adOff': { 'zh-Hant': '已停用', 'en': 'Disabled', 'yue': '已停用' },
    'tutorAd.adEnded': { 'zh-Hant': '已完結', 'en': 'Ended', 'yue': '已完結' },
    'tutorAd.adScheduled': { 'zh-Hant': '未開始', 'en': 'Scheduled', 'yue': '未開始' },
    'tutorAd.adLive': { 'zh-Hant': '刊登中', 'en': 'Live', 'yue': '刊登緊' },
    'tutorAd.myAdsTitle': { 'zh-Hant': '我的廣告', 'en': 'My ads', 'yue': '我嘅廣告' },
    'tutorAd.views': { 'zh-Hant': '曝光次數', 'en': 'Impressions', 'yue': '曝光次數' },
    'tutorAd.clicks': { 'zh-Hant': '點擊次數', 'en': 'Clicks', 'yue': '點擊次數' },
    'tutorAd.ctr': { 'zh-Hant': '點擊率', 'en': 'Click-through rate', 'yue': '點擊率' },
    'ads.viewTutor': { 'zh-Hant': '查看導師', 'en': 'View tutor', 'yue': '睇導師' },
    'ads.roomCountdown': { 'zh-Hant': '{s} 秒後自動收起', 'en': 'Closes in {s}s', 'yue': '{s} 秒後自動收起' },
    'ads.close': { 'zh-Hant': '關閉', 'en': 'Close', 'yue': '關閉' },
    'tutorAd.stAge15to17': { 'zh-Hant': '15–17 歲', 'en': '15–17', 'yue': '15–17 歲' },
    'tutorAd.stAgeGe18': { 'zh-Hant': '18 歲或以上', 'en': '18 or over', 'yue': '18 歲或以上' },
    'tutorAd.stAgeLe14': { 'zh-Hant': '14 歲或以下', 'en': '14 or under', 'yue': '14 歲或以下' },
    'tutorAd.stByAge': { 'zh-Hant': '年齡層（觀看人數）', 'en': 'Age group (viewers)', 'yue': '年齡層（觀看人數）' },
    'tutorAd.stByDistrict': { 'zh-Hant': '學校地區（觀看人數）', 'en': 'School district (viewers)', 'yue': '學校地區（觀看人數）' },
    'tutorAd.stByGrade': { 'zh-Hant': '年級（觀看人數）', 'en': 'Grade (viewers)', 'yue': '年級（觀看人數）' },
    'tutorAd.stByPlacementViews': { 'zh-Hant': '各位置曝光', 'en': 'Impressions by placement', 'yue': '各位置曝光' },
    'tutorAd.stDailyTrend': { 'zh-Hant': '每日走勢', 'en': 'Daily trend', 'yue': '每日走勢' },
    'tutorAd.stKClicks': { 'zh-Hant': '點擊', 'en': 'Clicks', 'yue': '點擊' },
    'tutorAd.stKUniques': { 'zh-Hant': '觀看人數', 'en': 'Viewers', 'yue': '觀看人數' },
    'tutorAd.stKViews': { 'zh-Hant': '曝光', 'en': 'Impressions', 'yue': '曝光' },
    'tutorAd.stNoData': { 'zh-Hant': '暫時未有數據', 'en': 'No data yet', 'yue': '暫時未有數據' },
    'tutorAd.stOthers': { 'zh-Hant': '其他', 'en': 'Others', 'yue': '其他' },
    'tutorAd.stPlLeaderboard': { 'zh-Hant': '溫習排行榜', 'en': 'Study leaderboard', 'yue': '溫習排行榜' },
    'tutorAd.stPlRoomBanner': { 'zh-Hant': '溫習室內橫額', 'en': 'Banner inside study rooms', 'yue': '溫習室內橫額' },
    'tutorAd.stPlRoomLobby': { 'zh-Hant': '溫習室大廳', 'en': 'Study room lobby', 'yue': '溫習室大廳' },
    'tutorAd.stPlTutorDirectory': { 'zh-Hant': '教材中心', 'en': 'Materials centre', 'yue': '教材中心' },
    'tutorAd.stPlStreamBanner': { 'zh-Hant': 'Study with me 橫額', 'en': 'Study with me banner', 'yue': 'Study with me 橫額' },
    'nav.tutorAds': { 'zh-Hant': '廣告管理', 'en': 'Ads', 'yue': '廣告管理' },
    'tutorAd.pageHint': { 'zh-Hant': '申請地區補習廣告、查看審批進度及廣告成效', 'en': 'Apply for district tutoring ads, track approval and see how your ads perform', 'yue': '申請地區補習廣告、睇審批進度同廣告成效' },
    'tutorAd.imageHint': { 'zh-Hant': '廣告圖片（橫向 2:1，建議 1200 × 600 像素）請於我們聯絡你時提供。', 'en': 'Please provide the ad image (landscape 2:1, ideally 1200 × 600 pixels) when we contact you.', 'yue': '廣告圖片（橫向 2:1，建議 1200 × 600 像素）請喺我哋聯絡你時提供。' },
    'tutorAd.linkHint': { 'zh-Hant': '填寫連結後，廣告會顯示「了解更多」按鈕；廣告亦會顯示「查看導師」按鈕，直接打開你的導師頁面。', 'en': 'With a link, your ad shows a "Learn more" button; it also shows a "View tutor" button that opens your tutor page.', 'yue': '填咗連結，廣告就會顯示「了解更多」按鈕；廣告亦會顯示「查看導師」按鈕，直接打開你嘅導師頁面。' },
    'tutorAd.noAds': { 'zh-Hant': '你暫時未有刊登中的廣告。提交申請並獲批准後，廣告及成效數據會在這裏顯示。', 'en': 'You have no ads yet. Once an application is approved, your ads and their results will appear here.', 'yue': '你暫時未有刊登緊嘅廣告。申請獲批之後，廣告同成效數據會喺呢度顯示。' },
    'tutorAd.noReqs': { 'zh-Hant': '未有申請記錄', 'en': 'No applications yet', 'yue': '未有申請記錄' },
    'tutorAd.notOpen': { 'zh-Hant': '地區補習廣告暫未開放', 'en': 'District tutoring ads are not open yet', 'yue': '地區補習廣告暫時未開放' },
    'tutorAd.reqsTitle': { 'zh-Hant': '申請記錄', 'en': 'Applications', 'yue': '申請記錄' },
    'tutorAd.statsPrivacy': { 'zh-Hant': '觀看人數：同一部裝置每日只計一次。為保障學生私隱，少於 5 人的類別會合併為「其他」，只顯示百分比。', 'en': 'Viewers: each device counts once per day. To protect students\' privacy, groups with fewer than 5 people are merged into "Others", and only percentages are shown.', 'yue': '觀看人數：同一部裝置每日只計一次。為保障學生私隱，少過 5 人嘅類別會合併做「其他」，只顯示百分比。' },
    'tutorAd.viewStats': { 'zh-Hant': '查看詳細數據', 'en': 'View detailed stats', 'yue': '睇詳細數據' },
    'tutorAd.tabApply': { 'zh-Hant': '申請廣告', 'en': 'Apply for an ad', 'yue': '申請廣告' },
    'tutorAd.intro': { 'zh-Hant': '廣告會顯示在所選地區的溫習排行榜、教材中心、溫習室大廳、溫習室內及 Study with me 橫額，並標明「廣告」。提交後我們會聯絡你確認刊登日期及費用。', 'en': 'Your ad appears on the study leaderboard, in the materials centre, in the study room lobby, and as a banner inside study rooms and Study with me, for the districts you choose, marked "Ad". After you submit, we will contact you to confirm dates and fees.', 'yue': '廣告會喺所揀地區嘅溫習排行榜、教材中心、溫習室大廳、溫習室內同 Study with me 橫額顯示，並標明「廣告」。提交之後我哋會聯絡你確認刊登日期同費用。' },
    'tutorAd.withdraw': { 'zh-Hant': '撤回申請', 'en': 'Withdraw', 'yue': '撤回申請' },
    'tutorAd.onePending': { 'zh-Hant': '你已有一個審批中的申請，處理後才可以再提交。', 'en': 'You already have a pending application. You can submit another once it has been processed.', 'yue': '你已經有一個審批緊嘅申請，處理完先可以再提交。' },
    'tutorAd.fTitle': { 'zh-Hant': '廣告標題 *', 'en': 'Ad title *', 'yue': '廣告標題 *' },
    'tutorAd.fBody': { 'zh-Hant': '內容（最多 120 字）', 'en': 'Content (up to 120 characters)', 'yue': '內容（最多 120 字）' },
    'tutorAd.fContact': { 'zh-Hant': '聯絡方式 *', 'en': 'Contact *', 'yue': '聯絡方式 *' },
    'tutorAd.fLink': { 'zh-Hant': '連結（可留空，必須以 https:// 開頭）', 'en': 'Link (optional, must start with https://)', 'yue': '連結（可以留空，一定要 https:// 開頭）' },
    'tutorAd.fDistricts': { 'zh-Hant': '顯示地區 *', 'en': 'Districts to show in *', 'yue': '顯示地區 *' },
    'tutorAd.fMonths': { 'zh-Hant': '刊登月數 *', 'en': 'Number of months *', 'yue': '刊登幾多個月 *' },
    'tutorAd.monthsOpt': { 'zh-Hant': '{n} 個月', 'en': '{n} month(s)', 'yue': '{n} 個月' },
    'tutorAd.submit': { 'zh-Hant': '提交廣告申請', 'en': 'Submit ad application', 'yue': '提交廣告申請' },
    'tutorAd.needTitle': { 'zh-Hant': '請填寫廣告標題', 'en': 'Please enter an ad title', 'yue': '請填廣告標題' },
    'tutorAd.needContact': { 'zh-Hant': '請填寫聯絡方式', 'en': 'Please enter contact details', 'yue': '請填聯絡方式' },
    'tutorAd.badLink': { 'zh-Hant': '連結必須以 https:// 開頭', 'en': 'The link must start with https://', 'yue': '連結一定要 https:// 開頭' },
    'tutorAd.submitted': { 'zh-Hant': '已提交廣告申請，我們會盡快聯絡你', 'en': 'Ad application submitted. We will contact you soon.', 'yue': '已經提交廣告申請，我哋會盡快聯絡你' },
    'tutorAd.confirmWithdraw': { 'zh-Hant': '確定撤回這個廣告申請？', 'en': 'Withdraw this ad application?', 'yue': '確定撤回呢個廣告申請？' },
    // v1.257.1
    'tutor.previewLoading': { 'zh-Hant': '正在載入檔案…', 'en': 'Loading file…', 'yue': '載入緊檔案…' },
    'tutorview.igVerifiedBadge': { 'zh-Hant': '✓ 已核實導師身份', 'en': '✓ Verified tutor', 'yue': '✓ 已核實導師身份' },
    'tutorview.phoneTitle': { 'zh-Hant': '聯絡電話', 'en': 'Contact number', 'yue': '聯絡電話' },
    'tutorProf.phoneLabel': { 'zh-Hant': '公開聯絡電話（可留空）', 'en': 'Public contact number (optional)', 'yue': '公開聯絡電話（可以留空）' },
    'tutorProf.phonePlaceholder': { 'zh-Hant': '例如：61234567', 'en': 'e.g. 61234567', 'yue': '例如：61234567' },
    'tutorProf.phoneHint': { 'zh-Hant': '會顯示在你的導師頁，學生可以直接致電或 WhatsApp 聯絡你。請只填寫你願意公開的號碼。', 'en': 'Shown on your tutor page so students can call or WhatsApp you. Only enter a number you are happy to make public.', 'yue': '會喺你嘅導師頁顯示，學生可以直接打電話或者 WhatsApp 你。請只填你願意公開嘅號碼。' },
    'tutorProf.badPhone': { 'zh-Hant': '請輸入正確的電話號碼（最少 8 位數字）', 'en': 'Please enter a valid phone number (at least 8 digits)', 'yue': '請輸入正確嘅電話號碼（最少 8 位數字）' },
    'srv.e145': { 'zh-Hant': '請輸入正確的電話號碼', 'en': 'Please enter a valid phone number', 'yue': '請輸入正確嘅電話號碼' },
    'auth.resetCodeHint': { 'zh-Hant': '如果帳號 ID 存在並已登記電郵，我們已寄出 6 位數字驗證碼（15 分鐘內有效），請查看收件匣及垃圾郵件夾。', 'en': 'If the account ID exists and has a registered email, we have sent a 6-digit code (valid for 15 minutes). Please check your inbox and spam folder.', 'yue': '如果帳號 ID 存在又已經登記電郵，我哋已經寄出 6 位數字驗證碼（15 分鐘內有效），請睇吓收件匣同垃圾郵件夾。' },
    'auth.resetResend': { 'zh-Hant': '重新寄出驗證碼', 'en': 'Resend code', 'yue': '重新寄出驗證碼' },
    'core.resetLinkNowCode': { 'zh-Hant': '重設密碼已改用電郵驗證碼，請重新申請', 'en': 'Password reset now uses an email code. Please request a new one.', 'yue': '重設密碼已經改用電郵驗證碼，請重新申請' },
    'verify.codeSentShort': { 'zh-Hant': '驗證碼已重新寄出', 'en': 'Code sent again', 'yue': '驗證碼已經重新寄出' },
    'srv.e146': { 'zh-Hant': '請輸入帳號 ID', 'en': 'Please enter your account ID', 'yue': '請輸入帳號 ID' },
    'srv.e147': { 'zh-Hant': '學校電郵驗證已改用驗證碼，請重新整理頁面後再試', 'en': 'School email verification now uses a code. Please refresh the page and try again.', 'yue': '學校電郵驗證已經改用驗證碼，請重新整理頁面再試' },
    'tutorProf.igHint2': { 'zh-Hant': '更改 Instagram ID 後需要重新核實，核實前不會影響你的導師身份。', 'en': 'If you change your Instagram ID it will need to be verified again; this does not affect your tutor status.', 'yue': '改咗 Instagram ID 就要重新核實，核實前唔會影響你嘅導師身份。' },
    'tutorProf.showIg': { 'zh-Hant': '在導師頁公開我的 Instagram ID（核實後才會顯示）', 'en': 'Show my Instagram ID on my tutor page (shown only after verification)', 'yue': '喺導師頁公開我嘅 Instagram ID（核實之後先會顯示）' },
    'tutorview.cellDistricts': { 'zh-Hant': '任教區域', 'en': 'Districts', 'yue': '任教區域' },
    'tutorview.cellOnline': { 'zh-Hant': '網課', 'en': 'Online lessons', 'yue': '網課' },
    'reg.idTutor': { 'zh-Hant': '導師', 'en': 'Tutor', 'yue': '導師' },
    'reg.idTutorHint': { 'zh-Hant': '需要管理員審批', 'en': 'Needs admin approval', 'yue': '要管理員審批' },
    'reg.step3Title': { 'zh-Hant': '基本資料', 'en': 'Basic information', 'yue': '基本資料' },
    'reg.contactEmailPlaceholder': { 'zh-Hant': '例如 example@gmail.com', 'en': 'e.g. example@gmail.com', 'yue': '例如 example@gmail.com' },
    'reg.contactEmailShortHint': { 'zh-Hant': '註冊後會寄出驗證電郵', 'en': 'We\'ll send a verification email after you sign up', 'yue': '註冊後會寄驗證電郵俾你' },
    'reg.backBtn': { 'zh-Hant': '上一步', 'en': 'Back', 'yue': '上一步' },
    'reg.nextBtn': { 'zh-Hant': '下一步', 'en': 'Next', 'yue': '下一步' },
    'reg.progress': { 'zh-Hant': '第 {n} 步，共 {total} 步', 'en': 'Step {n} of {total}', 'yue': '第 {n} 步，共 {total} 步' },
    'reg.submitSecondary': { 'zh-Hant': '下一步：驗證學校電郵', 'en': 'Next: verify school email', 'yue': '下一步：驗證學校電郵' },
    'reg.passwordTooShort': { 'zh-Hant': '密碼最少要有 8 位', 'en': 'Your password must be at least 8 characters', 'yue': '密碼最少要有 8 位' },
    'reg.chooseIdentity': { 'zh-Hant': '請先選擇你的身份', 'en': 'Please choose who you are first', 'yue': '請先揀你嘅身份' },
    'reg.nicknameReserved': { 'zh-Hant': '暱稱不可以包含「管理員」、「官方」、「客服」、「系統」、「admin」或「ConcenMate」等字眼', 'en': 'Nicknames cannot contain words such as "管理員", "官方", "客服", "系統", "admin" or "ConcenMate"', 'yue': '暱稱唔可以包含「管理員」、「官方」、「客服」、「系統」、「admin」或者「ConcenMate」呢類字眼' },
    'reg.needNickname': { 'zh-Hant': '請填寫暱稱', 'en': 'Please enter a nickname', 'yue': '請填暱稱' },
    'reg.needAgree': { 'zh-Hant': '請先閱讀並同意服務條款及私隱政策', 'en': 'Please read and agree to the Terms of Service and Privacy Policy', 'yue': '請先睇咗同同意服務條款同私隱政策' },
    'reg.secondaryTooOld': { 'zh-Hant': '根據出生年月，不可以選擇中學生，請返回上一步改選其他身份', 'en': 'Based on your date of birth, you can\'t choose secondary student. Please go back and choose another option.', 'yue': '按你嘅出生年月，唔可以揀中學生，請返上一步揀其他身份' },
    'reg.secondaryNextToast': { 'zh-Hant': '帳戶已建立！最後一步：驗證學校電郵', 'en': 'Account created! Last step: verify your school email', 'yue': '帳戶開好咗！最後一步：驗證學校電郵' },
    'reg.step4Title': { 'zh-Hant': '驗證學校電郵', 'en': 'Verify your school email', 'yue': '驗證學校電郵' },
    'reg.step4Body': { 'zh-Hant': '驗證後即可使用中學生專屬溫習室，與同齡同學一起溫習。', 'en': 'Once verified, you can join study rooms just for secondary students and study with classmates your age.', 'yue': '驗證完就可以用中學生專屬溫習室，同同齡同學一齊溫習。' },
    'reg.notSecondaryLink': { 'zh-Hant': '我不是中學生', 'en': 'I\'m not a secondary student', 'yue': '我唔係中學生' },
    'reg.notSecondaryConfirm': { 'zh-Hant': '確定改為一般帳戶？一般帳戶不能使用中學生溫習室；未滿 16 歲亦不能使用公開溫習室。', 'en': 'Switch to a general account? General accounts can\'t use the secondary study rooms, and users under 16 can\'t use the public study rooms either.', 'yue': '確定改做一般帳戶？一般帳戶用唔到中學生溫習室；未滿 16 歲亦都用唔到公開溫習室。' },
    'reg.pendingSchoolVerify': { 'zh-Hant': '待驗證學校電郵', 'en': 'School email pending', 'yue': '待驗證學校電郵' },
    'verify.sendCodeBtn': { 'zh-Hant': '寄出驗證碼', 'en': 'Send code', 'yue': '寄驗證碼' },
    'verify.emailHintShort': { 'zh-Hant': '只接受以 .edu.hk 結尾的中學電郵，不會公開。', 'en': 'Only secondary school emails ending in .edu.hk are accepted. It won\'t be made public.', 'yue': '只接受 .edu.hk 結尾嘅中學電郵，唔會公開。' },
    'verify.codeLabel': { 'zh-Hant': '輸入 6 位數字驗證碼', 'en': 'Enter the 6-digit code', 'yue': '輸入 6 位數字驗證碼' },
    'verify.confirmCodeBtn': { 'zh-Hant': '確認', 'en': 'Confirm', 'yue': '確認' },
    'verify.codeHint': { 'zh-Hant': '驗證碼 10 分鐘內有效。收不到？請檢查垃圾郵件，或 60 秒後重新寄出。', 'en': 'The code is valid for 10 minutes. Didn\'t get it? Check your spam folder, or resend after 60 seconds.', 'yue': '驗證碼 10 分鐘內有效。收唔到？睇吓垃圾郵件，或者 60 秒後再寄。' },
    'verify.resendIn': { 'zh-Hant': '{s} 秒後可重寄', 'en': 'Resend in {s}s', 'yue': '{s} 秒後可以再寄' },
    'verify.resendCodeBtn': { 'zh-Hant': '重新寄出', 'en': 'Resend', 'yue': '再寄一次' },
    'verify.codeSentToast': { 'zh-Hant': '驗證碼已寄出，請到學校電郵信箱查收', 'en': 'Code sent. Please check your school email inbox.', 'yue': '驗證碼已經寄出，請去學校電郵信箱睇' },
    'verify.badCode': { 'zh-Hant': '請輸入 6 位數字驗證碼', 'en': 'Please enter the 6-digit code', 'yue': '請輸入 6 位數字驗證碼' },
    // v1.251.0：驗證碼伺服器訊息
    'srv.e133': { 'zh-Hant': '請等候 60 秒後再重新寄出驗證碼', 'en': 'Please wait 60 seconds before resending the code', 'yue': '請等 60 秒後再寄驗證碼' },
    'srv.e134': { 'zh-Hant': '暫時未能寄出驗證碼，請稍後再試', 'en': 'We couldn\'t send the code right now. Please try again later.', 'yue': '暫時寄唔到驗證碼，請稍後再試' },
    'srv.e135': { 'zh-Hant': '驗證碼已失效，請重新寄出', 'en': 'The code has expired. Please send a new one.', 'yue': '驗證碼已經失效，請重新寄過' },
    'srv.e136': { 'zh-Hant': '驗證碼不正確，請再試一次', 'en': 'Incorrect code. Please try again.', 'yue': '驗證碼唔啱，請再試一次' },
    'srv.e137': { 'zh-Hant': '請輸入 6 位數字驗證碼', 'en': 'Please enter the 6-digit code', 'yue': '請輸入 6 位數字驗證碼' },
    'mfa.promptTitle': { 'zh-Hant': '雙重驗證', 'en': 'Two-step verification', 'yue': '雙重驗證' },
    'mfa.promptDesc': { 'zh-Hant': '請打開手機的驗證器 App，輸入 ConcenMate 的 6 位數字驗證碼。', 'en': 'Open the authenticator app on your phone and enter the 6-digit code for ConcenMate.', 'yue': '請打開手機嘅驗證器 App，輸入 ConcenMate 嘅 6 位數字驗證碼。' },
    'mfa.wrongCode': { 'zh-Hant': '驗證碼不正確或已過期，請再試一次', 'en': 'The code is incorrect or has expired. Please try again.', 'yue': '驗證碼唔啱或者已經過期，請再試一次' },
    'mfa.verify': { 'zh-Hant': '驗證', 'en': 'Verify', 'yue': '驗證' },
    'mfa.cancelled': { 'zh-Hant': '已取消雙重驗證', 'en': 'Two-step verification was cancelled', 'yue': '已取消雙重驗證' },
    'mfa.reloginTitle': { 'zh-Hant': '請重新登入', 'en': 'Please sign in again', 'yue': '請重新登入' },
    'mfa.reloginDesc': { 'zh-Hant': '這個管理員帳戶已設定雙重驗證，但今次登入未經驗證。請登出，再登入一次，並輸入驗證器 App 的 6 位數字驗證碼。', 'en': 'Two-step verification is set up for this admin account, but this sign-in was not verified. Please sign out, sign in again and enter the 6-digit code from your authenticator app.', 'yue': '呢個管理員帳戶已經設定咗雙重驗證，但今次登入未經驗證。請登出，再登入一次，並輸入驗證器 App 嘅 6 位數字驗證碼。' },
    'mfa.logoutRelogin': { 'zh-Hant': '登出並重新登入', 'en': 'Sign out and sign in again', 'yue': '登出再重新登入' },
    'mfa.setupTitle': { 'zh-Hant': '設定雙重驗證', 'en': 'Set up two-step verification', 'yue': '設定雙重驗證' },
    'mfa.setupDesc': { 'zh-Hant': '為保障用戶資料，管理員帳戶必須設定雙重驗證，才可以使用管理後台。設定後，每次登入除了密碼，還要輸入驗證器 App 顯示的 6 位數字驗證碼。', 'en': 'To protect user data, admin accounts must set up two-step verification before using the admin panel. After that, each sign-in needs your password and the 6-digit code shown in your authenticator app.', 'yue': '為保障用戶資料，管理員帳戶一定要設定雙重驗證，先可以用管理後台。設定之後，每次登入除咗密碼，仲要輸入驗證器 App 顯示嘅 6 位數字驗證碼。' },
    'mfa.setupStep1': { 'zh-Hant': '第一步：在手機安裝驗證器 App，例如 Google Authenticator 或 Microsoft Authenticator。', 'en': 'Step 1: Install an authenticator app on your phone, such as Google Authenticator or Microsoft Authenticator.', 'yue': '第一步：喺手機安裝驗證器 App，例如 Google Authenticator 或者 Microsoft Authenticator。' },
    'mfa.start': { 'zh-Hant': '開始設定', 'en': 'Start set-up', 'yue': '開始設定' },
    'mfa.preparing': { 'zh-Hant': '準備中…', 'en': 'Preparing…', 'yue': '準備緊…' },
    'mfa.needRecentLogin': { 'zh-Hant': '為保障帳戶安全，請先登出再登入，然後在 5 分鐘內完成設定。', 'en': 'For security, please sign out and sign in again, then finish set-up within 5 minutes.', 'yue': '為保障帳戶安全，請先登出再登入，然後喺 5 分鐘內完成設定。' },
    'mfa.retry': { 'zh-Hant': '再試一次', 'en': 'Try again', 'yue': '再試一次' },
    'mfa.setupStep2': { 'zh-Hant': '第二步：用驗證器 App 掃描以下二維碼。如果正在用手機，可以按「在驗證器 App 開啟」，或者在 App 內選擇「輸入設定金鑰」再輸入金鑰。', 'en': 'Step 2: Scan the QR code below with your authenticator app. On a phone, tap "Open in authenticator app", or choose "Enter a setup key" in the app and type the key.', 'yue': '第二步：用驗證器 App 掃描下面個二維碼。如果用緊手機，可以撳「喺驗證器 App 開啟」，或者喺 App 入面揀「輸入設定金鑰」再輸入金鑰。' },
    'mfa.openApp': { 'zh-Hant': '在驗證器 App 開啟', 'en': 'Open in authenticator app', 'yue': '喺驗證器 App 開啟' },
    'mfa.keyLabel': { 'zh-Hant': '設定金鑰：', 'en': 'Setup key:', 'yue': '設定金鑰：' },
    'mfa.setupStep3': { 'zh-Hant': '第三步：輸入驗證器 App 顯示的 6 位數字驗證碼，完成設定。', 'en': 'Step 3: Enter the 6-digit code shown in your authenticator app to finish.', 'yue': '第三步：輸入驗證器 App 顯示嘅 6 位數字驗證碼，完成設定。' },
    'mfa.finish': { 'zh-Hant': '完成設定', 'en': 'Finish set-up', 'yue': '完成設定' },
    'mfa.factorName': { 'zh-Hant': '驗證器 App', 'en': 'Authenticator app', 'yue': '驗證器 App' },
    'mfa.enrolled': { 'zh-Hant': '雙重驗證已設定', 'en': 'Two-step verification is set up', 'yue': '雙重驗證已經設定好' },
    'srv.e138': { 'zh-Hant': '管理員帳戶必須先設定雙重驗證，請到管理後台完成設定', 'en': 'Admin accounts must set up two-step verification first. Please finish set-up in the admin panel.', 'yue': '管理員帳戶要先設定雙重驗證，請去管理後台完成設定' },
    'srv.e139': { 'zh-Hant': '未能開啟雙重驗證，請確認 Firebase 專案已升級至 Identity Platform', 'en': 'Couldn\'t turn on two-step verification. Please check the Firebase project has been upgraded to Identity Platform.', 'yue': '開唔到雙重驗證，請確認 Firebase 專案已經升級咗做 Identity Platform' },
  };

  // 目前語言：已登入用戶存喺 users/{uid} 文件嘅 language 欄位（跨裝置
  // 都記得，Alvis 揀咗呢個做法）；未登入（或者仲未讀到 currentUser）
  // 就暫時退而求其次用返 localStorage，等未登入嗰陣個介面都有得跟返
  // 個人揀開嗰種語言，登入之後就會覆蓋做帳戶入面存嗰個設定。
  window.getAppLanguage = function () {
    if (window.currentUser && window.currentUser.language && window.SUPPORTED_LANGUAGES.indexOf(window.currentUser.language) !== -1) {
      return window.currentUser.language;
    }
    try {
      const saved = localStorage.getItem('concenmate_lang');
      if (saved && window.SUPPORTED_LANGUAGES.indexOf(saved) !== -1) return saved;
    } catch (e) { /* 私隱模式等場合讀唔到 localStorage，忽略 */ }
    return 'zh-Hant';
  };

  // v1.247.0：日期／時間格式跟返介面語言（英文介面唔好再出「下午」）
  window.dateLocale = function () {
    return window.getAppLanguage() === 'en' ? 'en-GB' : 'zh-HK';
  };

  // key 查字典；查唔到（呢個階段絕大部分字都仲未搬入字典）就用返
  // fallbackText（通常即係嗰句原本寫死嘅中文），保證未轉換嘅文字唔會
  // 開天窗、都仲係見到返正常嘅中文，唔會因為切換語言而destroy咗成個
  // 介面。
  window.t = function (key, fallbackText) {
    const lang = window.getAppLanguage();
    const entry = window.I18N_DICT[key];
    if (entry && entry[lang]) return entry[lang];
    if (entry && entry['zh-Hant']) return entry['zh-Hant'];
    return fallbackText !== undefined ? fallbackText : key;
  };

  // 切換語言：存落 localStorage（即時、唔使等網絡）＋（已登入嘅話）
  // 寫返落 Firestore 用戶文件，等第日換裝置/換瀏覽器登入都跟返。
  window.setAppLanguage = async function (lang) {
    if (window.SUPPORTED_LANGUAGES.indexOf(lang) === -1) return;
    try { localStorage.setItem('concenmate_lang', lang); } catch (e) { /* 忽略 */ }
    if (window.currentUser && window.db && window.fs) {
      try {
        await window.fs.updateDoc(window.fs.doc(window.db, 'users', window.currentUser.uid), { language: lang });
        window.currentUser.language = lang;
      } catch (e) {
        console.error('儲存語言設定失敗:', e);
      }
    }
    window.applyAppLanguage();
    // applyAppLanguage() 淨係換得到帶 data-i18n 屬性嘅靜態文字；「本日
    // 時數」「今日目標」「水獺數據卡」呢幾個位嘅單位／文字係由 JS
    // 組出嚟先塞落去（formatHoursMinutes／updateGoalBarDisplay 等），
    // 要主動叫返呢幾個 function 重新畫一次，換完語言先即刻見到返呢
    // 幾個位一齊跟住變，唔使等到下次有數據變動先自然更新。
    if (typeof window.updateUserAuthUI === 'function') window.updateUserAuthUI();
    if (typeof window.updateGoalBarDisplay === 'function') window.updateGoalBarDisplay();
    if (typeof window.updateOtterStatsCard === 'function') window.updateOtterStatsCard();
    if (typeof window.renderStudyCalendar === 'function') window.renderStudyCalendar();
    if (typeof window.updateMicButtonUI === 'function') window.updateMicButtonUI();
    // v1.245.2：喺管理後台切換語言，重新畫一次後台（分類列、返回主頁掣、目前分頁內容）
    if (window.location.hash === '#admin' && typeof window.checkAdminHashRoute === 'function') window.checkAdminHashRoute();
    if (typeof window.closeModal === 'function') {
      window.closeModal('modal-language-switcher');
    } else {
      const modalEl = document.getElementById('modal-language-switcher');
      if (modalEl) modalEl.style.display = 'none';
    }
  };

  // 將目前語言套用去所有帶 data-i18n 屬性嘅元素度（見上面用法 a）），
  // 喺登入狀態改變／揀完新語言之後都要叫一次。
  window.applyAppLanguage = function () {
    const lang = window.getAppLanguage();
    // v1.203.1：記低而家嘅語言，等 CSS 可以按語言調整排版（例如英文標題要自動換行）
    document.documentElement.setAttribute('lang', lang === 'en' ? 'en' : (lang === 'yue' ? 'zh-HK' : 'zh-Hant'));
    if (typeof window.fillRegAccountTable === 'function') window.fillRegAccountTable();
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      el.textContent = window.t(key, el.textContent);
    });
    // data-i18n-placeholder：用喺 <input placeholder="...">呢類位置——
    // placeholder 唔算 textContent，要獨立處理先換得到。
    document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
      const key = el.getAttribute('data-i18n-placeholder');
      el.setAttribute('placeholder', window.t(key, el.getAttribute('placeholder')));
    });
    // data-i18n-title：用喺 title="..." 呢類 hover 提示文字（同樣唔算
    // textContent，要獨立處理先換得到）。
    document.querySelectorAll('[data-i18n-title]').forEach((el) => {
      const key = el.getAttribute('data-i18n-title');
      el.setAttribute('title', window.t(key, el.getAttribute('title')));
    });
    // v1.237.0：圖片 alt 及無障礙標籤（aria-label）都跟語言轉
    document.querySelectorAll('[data-i18n-alt]').forEach((el) => {
      el.setAttribute('alt', window.t(el.getAttribute('data-i18n-alt'), el.getAttribute('alt')));
    });
    document.querySelectorAll('[data-i18n-aria-label]').forEach((el) => {
      el.setAttribute('aria-label', window.t(el.getAttribute('data-i18n-aria-label'), el.getAttribute('aria-label')));
    });
    // 科目名按鈕（例如書伴留言牆常駐嘅 3 個科目分頁掣）：呢啲元素本身
    // 已經有 data-subject="中國語文" 呢類屬性做篩選用（唔可以改，改咗
    // 篩選邏輯會壞），淨係將顯示文字（textContent）按目前語言轉做官方
    // 英文名／原文——已經有 data-i18n 屬性嘅（例如「全部」呢粒掣）唔屬
    // 於呢度，跳過，避免同上面 data-i18n 嗰段打架。
    document.querySelectorAll('[data-subject]:not([data-i18n])').forEach((el) => {
      const subj = el.getAttribute('data-subject');
      if (subj) el.textContent = window.translateSubjectName(subj);
    });
    // 十八區名（分區揀選單嘅 <option>／<optgroup>）：同上面科目名做法
    // 一致，靠 data-district 屬性揸住原文值做篩選/儲存，顯示文字先按
    // 語言轉做官方英文區名。
    document.querySelectorAll('[data-district]:not([data-i18n])').forEach((el) => {
      const d = el.getAttribute('data-district');
      if (d) el.textContent = window.translateDistrictName(d);
    });
    // <optgroup> 冇 textContent 可以顯示（睇嘅係 label 屬性），分開處理。
    document.querySelectorAll('optgroup[data-district-label]').forEach((el) => {
      const d = el.getAttribute('data-district-label');
      if (d) el.setAttribute('label', window.translateDistrictName(d));
    });
    document.querySelectorAll('.lang-option-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.lang === lang);
    });
    const currentLabelEl = document.getElementById('current-lang-label');
    if (currentLabelEl) currentLabelEl.textContent = window.LANGUAGE_LABELS[lang] || '繁體中文';
    // Landing page（未登入主頁）頂部嘅語言切換掣，同 header 嗰個分開
    // 一個元素，要分開更新先會顯示返啱嘅語言名。
    const landingLabelEl = document.getElementById('landing-current-lang-label');
    if (landingLabelEl) landingLabelEl.textContent = window.LANGUAGE_LABELS[lang] || '繁體中文';
    // 全站公告橫幅（admin-panel.js 嘅 window.SITE_ANNOUNCEMENT_RAW）都要
    // 跟住轉語言即時換文字，唔使等落次 Firestore 有更新先變
    if (typeof window.refreshSiteAnnouncementLanguage === 'function') window.refreshSiteAnnouncementLanguage();
    // 服務條款／私隱政策內容（admin-panel.js 嘅 window.LEGAL_CONTENT_RAW）
    // 同樣要即時跟住轉語言換文字（第四階段後續第13項，管理員後台可編輯）
    if (typeof window.refreshLegalContentLanguage === 'function') window.refreshLegalContentLanguage();
    // 「編輯個人資料」聯絡電郵嗰行嘅「已驗證／未驗證」徽章（app-core.js）
    // 唔係靠data-i18n畫出嚟，而係JS直接set innerText，要喺度額外補一句
    // 先會即時跟住轉語言（唔使閂咗再開返個人資料頁先見到新語言）。
    if (typeof window.updateProfileEmailVerifyUI === 'function') window.updateProfileEmailVerifyUI();
    // v1.199.2：大廳標題（中學生專用／公開溫習室）跟語言即時轉；個 h2 已經
    // 冇再用 data-i18n，避免切換語言時被蓋返做冇後綴嘅「公開溫習大廳」
    if (typeof window.updateRoomLobbyTitle === 'function') window.updateRoomLobbyTitle();
    if (typeof window.refreshGoldenHourBar === 'function') window.refreshGoldenHourBar();
    // v1.198.2：段位名稱（溫習新手／Novice）跟語言即時轉
    if (typeof window.updateLevelDisplay === 'function' && window.currentUser) window.updateLevelDisplay();
  };

  // 一開波（未必已登入）都套用一次，等未登入嗰陣如果之前揀過語言，
  // 都即刻見到返（現時得返側邊選單呢批做咗，所以效果暫時有限，日後
  // 字典加多字，呢句已經寫定好，唔使再改）。
  // v1.238.0：伺服器（Cloud Functions）拋出嘅錯誤訊息一律係中文，前端喺
  // callCloudFunction 收到錯誤之後，用呢個函數按原文喺字典 srv.* 搵返對應翻譯。
  // 帶數字嘅句子（例如「積分不足，需要 {a} PTS…」）會用 {a}／{b} 做佔位符比對。
  let _srvExact = null, _srvTpl = null;
  function buildServerMessageIndex() {
    _srvExact = {}; _srvTpl = [];
    Object.keys(window.I18N_DICT).forEach((k) => {
      if (k.indexOf('srv.') !== 0) return;
      const zh = window.I18N_DICT[k]['zh-Hant'];
      if (!zh) return;
      if (/\{[a-z]\}/.test(zh)) {
        const names = [];
        const pattern = zh.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\\?\{([a-z])\\?\}/g, (m, n) => { names.push(n); return '(.+?)'; });
        _srvTpl.push({ key: k, re: new RegExp('^' + pattern + '$'), names });
      } else if (!_srvExact[zh]) {
        _srvExact[zh] = k;
      }
    });
  }
  window.translateServerMessage = function (msg) {
    if (!msg || typeof msg !== 'string') return msg;
    if (window.getAppLanguage() === 'zh-Hant') return msg;
    if (!_srvExact) buildServerMessageIndex();
    const text = msg.trim();
    if (_srvExact[text]) return window.t(_srvExact[text], msg);
    for (const tp of _srvTpl) {
      const m = text.match(tp.re);
      if (!m) continue;
      let out = window.t(tp.key, msg);
      tp.names.forEach((n, i) => { out = out.split('{' + n + '}').join(m[i + 1]); });
      return out;
    }
    return msg;
  };

  document.addEventListener('DOMContentLoaded', function () {
    if (typeof window.applyAppLanguage === 'function') window.applyAppLanguage();
  });
})();
