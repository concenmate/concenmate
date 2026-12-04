# 技術規格文件（TSD）
## ConcenMate（書伴）— 線上溫習平台

**狀態：** 依現有系統整理的技術規格，供審閱（正式站 `v1.230.3`，2026 年 11 月 12 日）  
**需求來源：** `UR-中文.md`、`FSD-中文.md`  
**程式碼：** GitHub `concenmate/concenmate`（正式站）、`concenmate/concenmate-staging`（Staging）  
**範圍：** 建於 Firebase 的無伺服器網頁應用程式，另加一部自建的直播伺服器。不設付款，不錄影。

---

## 1. 技術決定

| 範疇 | 決定 | 原因 |
|---|---|---|
| 前端 | 純 HTML／CSS／JavaScript，不用框架，不經建置工具 | 負責人以上載檔案方式部署，無須維護工具鏈 |
| 託管 | GitHub Pages，DNS 由 Cloudflare 管理 | 免費靜態託管，可用自訂網域 |
| 身份驗證 | Firebase Authentication，電郵／密碼（帳號 ID 對應內部電郵） | 免費額度，與 Firestore 規則配合 |
| 資料庫 | Cloud Firestore（native mode） | 溫習室、私訊、直播需要即時監聽；以規則保護 |
| 伺服器邏輯 | Cloud Functions 第二代，Node.js 22，`firebase-functions` v7，`firebase-admin` v12，地區 `asia-east1` | 接近香港；按用量收費 |
| 檔案 | Firebase Storage | 受規則保護；同一專案 |
| 溫習室影像 | 瀏覽器 WebRTC mesh（最多 4 人），以 Firestore 交換連線訊息，失敗時經 Cloudflare Realtime TURN | 溫習室不需媒體伺服器；直接連線免費 |
| 直播 | 自建 LiveKit SFU（Docker、Caddy TLS、Redis），Vultr 東京 `vc2-2c-4gb`，每月 US$20 包 3 TB 流量；`livekit-client` 2.22.4 經 jsDelivr 載入 | 固定月費，不用按分鐘收費的 SaaS |
| 圖片審查 | Google Cloud Vision SafeSearch（`@google-cloud/vision` v4） | 阻擋不當頭像及相片 |
| 電郵 | 由 Functions 呼叫 EmailJS REST API（私鑰存於 Secret Manager） | 每月 200 封免費 |
| 防濫用 | Firebase App Check（reCAPTCHA Enterprise） | 阻擋程式化濫用 API |
| PDF 處理 | `pdf-lib` | 導師筆記預覽頁 |
| Firebase JS SDK | v12.19.0，經 `gstatic.com` 以 ES module 載入 | 無須打包工具 |
| 密鑰 | Firebase Functions Secret Manager（`defineSecret`） | 不會出現在瀏覽器或程式庫 |
| 測試 | Playwright（端對端）、Firebase Emulator 及 `@firebase/rules-unit-testing`（規則） | 推出前在本機執行 |

## 2. 程式庫結構

```text
concenmate/                          # GitHub Pages 根目錄（正式站 repo）；v1.230.4 起的結構
├── index.html                       # HTML、CSS、少量內嵌 script、APP_VERSION、IS_PROD_SITE 判斷、
│                                    #   appConfirm／appPrompt 對話框、cmIcon／cmNavSvg 線條圖示
├── js/
│   ├── i18n.js                      # 翻譯字典（zh-Hant／en／yue）及 window.t()
│   ├── app-features.js              # 聊天視窗、扭蛋、圖鑑、疑難解答區、好友、日曆、日記、
│   │                                #   追蹤、頭像裁剪、等級、中學生帳戶介面、新用戶導覽、PWA
│   ├── app-core.js                  # ES module：Firebase 初始化、App Check、登入狀態、註冊、
│   │                                #   登入、更改密碼、刪除帳戶、溫習室大堂監聽
│   ├── room-video.js                # 溫習室：WebRTC、鏡頭／咪高峰、心跳、防掛機、計分、
│   │                                #   計分重試隊列、白噪音、合照、舉報
│   ├── stream.js                    # Study with me：大堂、主播、觀眾、留言、全螢幕、
│   │                                #   主播／觀眾計分計時器
│   ├── admin-panel.js               # 管理後台：兩層分頁、所有管理工具、營運開支
│   └── tutor-panel.js               # 導師功能表、筆記管理、教材中心
├── assets/
│   ├── images/                      # Logo、Ottie、表情、石頭、扭蛋機、社交分享預覽圖
│   ├── icons/                       # 瀏覽器及 PWA App 圖示
│   └── sounds/                      # 溫習室背景聲音
├── functions/
│   ├── index.js                     # 所有 Cloud Functions（約 3,700 行）
│   └── package.json                 # Node 22；vision、firebase-admin、firebase-functions、pdf-lib
├── firestore.rules                  # Firestore 安全規則（約 970 行）
├── firestore.indexes.json           # 複合索引及欄位設定
├── storage.rules                    # Storage 安全規則
├── firebase.json                    # 部署目標：firestore、storage、functions
├── manifest.webmanifest、sw.js      # PWA（service worker 必須放在根目錄）
├── favicon.ico、robots.txt、sitemap.xml、CNAME   # 必須放在根目錄
└── README.md

concenmate-app/（負責人電腦，不在 repo 內）
├── docs/                            # ARCHITECTURE.md、PROGRESS.md、legal/（法律文本）、specs/（本規格文件）
├── tests/
│   ├── e2e/                         # Playwright 測試（對 Staging 執行）
│   └── rules/                       # Firestore 規則測試（在 Emulator 執行）
├── design/                          # Ottie 美術及品牌原始檔
└── marketing/                       # 宣傳素材
```

規模約數：前端 8 個檔案約 26,000 行；Functions 約 3,700 行；規則約 1,100 行。

## 3. 環境及部署

### 3.1 環境

| | Staging | 正式站 |
|---|---|---|
| 網址 | `concenmate.github.io/concenmate-staging/` | `concenmate.com` |
| Firebase 專案 | `concenmate-dev` | `concenmate-app` |
| 收費 | Blaze，設預算提醒 | Blaze，設預算提醒；另有網站內的預算控制 |
| LiveKit | 共用 `live.concenmate.com` | 共用 `live.concenmate.com` |

網頁載入時選擇專案：

```js
window.IS_PROD_SITE = ['concenmate.com', 'www.concenmate.com'].includes(location.hostname);
// 正式站 → concenmate-app 設定；其他網址 → concenmate-dev 設定並顯示測試橫額
```

### 3.2 推出流程

1. 在本機修改檔案；更新 `window.APP_VERSION` 及每個 `<script src="...js?v=<版本號>">`（共 7 個）。
2. 以 `node --check` 檢查每個 JS 檔案及每段內嵌 script。
3. 後端（如有改動）：`firebase deploy --only firestore:rules,firestore:indexes,functions --project concenmate-dev`。
4. 經 GitHub 網頁把改動的前端檔案上載到 Staging repo，等候 Pages 建置完成。
5. 規則有改動時執行 `tests/rules`（`npm test`），並對 Staging 執行 `tests/e2e`（`npm test`）。
6. 在 Staging 人手測試改動的功能。
7. 部署正式站後端：同一指令，改用 `--project concenmate-app`。
8. 在正式站 repo 執行 `git add -A && git commit && git push`；重要版本加標籤（`git tag -a vX.Y.Z`）。

沒有 CI 流程，所有步驟都由負責人在 Mac 上人手執行。

### 3.3 密鑰

以 `firebase functions:secrets:set <名稱> --project <專案>` 按專案分別設定：

| 密鑰 | 使用者 |
|---|---|
| `EMAILJS_PRIVATE_KEY` | 電郵驗證、重設密碼、學校電郵 |
| `CF_TURN_KEY_ID`、`CF_TURN_API_TOKEN` | `getTurnCredentials` |
| `LIVEKIT_API_KEY`、`LIVEKIT_API_SECRET` | 直播通行證、查詢房間狀態、關閉房間、計分檢查、刪除帳戶 |
| `VULTR_API_KEY` | 營運開支（Vultr API Access Control 要開 Any IPv4 及 Any IPv6，因 Functions 出站 IP 不固定） |

## 4. 後端模組（`functions/index.js`）

檔案按功能分段。主要內部輔助函式：

| 範疇 | 輔助函式 |
|---|---|
| 頻率限制 | `checkRateLimit(key, max, windowMs)`——以 `rateLimits/{key}` 做固定時段計數；觸發函式用 `overRate()` 包裝 |
| 電郵 | `sendEmailJsServerSide`、`sendPasswordResetEmailServerSide`、`getSiteBaseUrl` |
| 扭蛋 | `loadGachaConfigData`、`rollGachaSticker`、`stickerRarityOf`、`collapseDuplicateStickers`、`readFragmentRules` |
| 計分及等級 | `getScoringRules`（快取 30 秒）、`getPresenceCheckIntervalMin`、`getLevelRewardRules`、`goldenHourNow`、`levelFromExp`、`stoneTypeAtLevel`、`unlockedStoneTypes`、`backfillStones` |
| 時間 | `getHongKongDateStr`、`getServerMonthStr`、`hkMinuteOfDay`、`currentSchoolYearHK` |
| 處分 | `getModerationRules`、`isUserSuspendedNow`、`filterStreamText`、`moderateTextDoc` |
| 身份 | `isAdminUserData`、`isSuperAdminUserData`、`assertIsAdmin`、`isMinorUser`、`userAgeYears`、`isSecondaryEligible` |
| 中學生帳戶 | `schoolEmailDomainOk`、`hashEmail`（SHA-256）、`domainDocId` |
| 排行榜／資料卡 | `adjustSchoolLeaderboard`、`adjustSchoolLeaderboardMonthly`、`buildPublicProfile` |
| 直播 | `livekitToken`（簽發 JWT）、`livekitRoomService`（Twirp API）、`livekitRoomStatus`、`streamIsLive`、`getStreamingFullRules`、`loadStreamActor` |
| 營運開支 | `gcpAccessToken`（metadata 伺服器）、`monitoringDaily`、`vultrGet`、`computeCostDashboard`、`applyBudgetGuard`、`isStreamingBudgetPaused`（快取 60 秒） |
| 中轉 | `readTurnSettings`、`rtcMonthKey` |

各設定文件在每個函式實例的記憶體中快取 30 至 60 秒，以減少讀取次數。

### 4.1 外部服務

| 服務 | 呼叫 | 失敗處理 |
|---|---|---|
| Cloud Vision | 對上載圖片執行 `safeSearchDetection` | 出錯或結果不當即拒絕上載 |
| EmailJS | 以私鑰 HTTPS POST | 顯示書面語錯誤；計算已寄電郵數目（成本用） |
| Cloudflare TURN | 產生 6 小時有效的臨時密碼 | 瀏覽器改用公開 STUN |
| LiveKit | JWT 通行證（10 分鐘有效）；`ListParticipants`、`DeleteRoom` | 狀態不明時沿用之前狀態；API 出錯不會結束直播 |
| Vultr API | `/account/bandwidth`、`/account`、`/instances/{id}/bandwidth` | 改用系統內部的觀看分鐘估算 |
| Cloud Monitoring | Firestore 讀／寫／刪次數、Run 請求次數、Storage 容量及下載量 | 顯示「未能取得」及錯誤原因 |

## 5. 資料設計

### 5.1 慣例

- 文件 ID：Firebase 自動 ID；需要唯一性時改用自然鍵（`usernames/{loginId}`、`follows/{a}_{b}`、`streamWatch/{uid}`、`schoolEmailIndex/{sha256}`）。
- 時間：毫秒時間戳記（`Date.now()`）；日期字串 `YYYY-MM-DD` 及月份字串 `YYYY-MM` 以香港時間計算。
- 小數獎勵：`points`／`exp` 為整數，另以 `pointsFrac`／`expFrac`（0 ≤ x < 1，3 位小數）累積。
- 計數器（`participantCount`、`commentCount`、`followerCount`）以 transaction 或 `increment()` 更新。
- 伺服器專用 collection 設 `allow read, write: if false`（或只限管理員讀取）；Functions 使用 Admin SDK。

### 5.2 Firestore 規則設計

`firestore.rules` 的主要輔助函式：

| 函式 | 用途 |
|---|---|
| `isAdmin(database)`／`isSuperAdmin(database)` | 讀取 `admin_config/adminIds` |
| `isSecondaryEligibleData(data)` | 以 `request.time` 判斷四項中學生條件 |
| `currentSchoolYear()` | 由 `request.time`（香港時差）計算學年 |
| `viewerRoomPool(database)` | 請求者屬 `secondary` 或 `public` |
| `isRoomParticipant(database, roomId)` | 以 `exists()` 檢查成員文件 |
| `hasValidRoomEntryTicket(...)` | 建立成員文件前，必須持有伺服器簽發且未過期的入場證 |
| `roomCounterUpdateOk(...)` | 只容許加入／離開的用戶本人把人數加減一 |

規則例子：

```js
match /users/{uid} {
  allow read: if request.auth.uid == uid || isAdmin(database);
  // update：只限白名單個人資料欄位；points／exp／hours／strikes 只限伺服器
}

match /rooms/{roomId}/participants/{uid} {
  allow read: if request.auth != null &&
    (request.auth.uid == uid || isRoomParticipant(database, roomId) || isAdmin(database));
  allow create: if request.auth.uid == uid && hasValidRoomEntryTicket(database, roomId);
}

match /adminCost/{docId} {
  allow read: if isSuperAdmin(database);
  allow write: if false;
}
```

### 5.3 索引

`firestore.indexes.json` 包括複合索引（例如 `studyPhotos(uid ASC, createdAt DESC)`、`streams(hostUid, status)`），以及刪除帳戶時用到的 `comments.authorUid`、`comments.uid` collection group 欄位設定。

### 5.4 Transaction 規則

- `awardStudyPoints`、`spendGachaPoints`、`followUser`／`unfollowUser` 及入房均以 Firestore transaction 執行。
- 計分 transaction 讀取用戶文件及額度桶文件，檢查停權，然後一併寫入兩份文件。
- 入房：transaction 讀取房間、檢查人數上限，然後寫入成員文件及 `participantCount + 1`。
- 離開：以 batch 刪除成員文件並寫入 `participantCount - 1`。

## 6. 計分引擎

`awardStudyPoints` 是積分、EXP、時數、每日／每月分鐘、石頭、合資格溫習日數及升級獎勵的唯一寫入者。

```js
// 檢查
if (points !== ptsPerMinute && points !== presenceCheckBonus) reject();
if (![0, 1/60].includes(hoursIncrement)) reject();

// 情境：必須是以下其中之一
//   溫習室：rooms/{roomId}/participants/{uid} 存在
//   主播：  streams/{id}.hostUid == uid、直播進行中、noVideoCount == 0
//   觀眾：  streams/{id} 進行中、streamWatch/{uid}.streamId == id、
//           now - confirmedAt <= 30 分鐘、未被封鎖、在 LiveKit 連線中
const rate = isViewer ? 0.5 : 1;

// 額度桶（rateLimits/studyAwardBucket_{uid}）
credit = min(5, prevCredit + (now - prevAt) / 60_000);
if (credit < 1) reject('過於頻密');

// 小數累積
ptsTotal = points * rate + pointsFrac;   ptsGain = floor(ptsTotal);
expTotal = points * goldenExp * rate + expFrac;   expGain = floor(expTotal);
stoneMinutes += goldenStone * rate;   while (stoneMinutes >= 15) awardStone();
```

今日、本月及合資格溫習日數（`minMinutesPerDay`，預設 15）一律以伺服器時間判斷。

## 7. 即時影音

### 7.1 視訊溫習室（WebRTC mesh）

- 經 `rooms/{id}/signals` 及 `candidates` 以 Firestore 監聽交換連線訊息。
- Perfect negotiation：UID 較細的一方讓步；以 `_makingOffer` 標記避免同時發出 offer 撞車。
- 影像上限 500 kbps、每秒 15 格、640×480（`degradationPreference: maintain-resolution`）。
- ICE 伺服器：由 `getTurnCredentials` 取得的 Cloudflare TURN 密碼（6 小時有效），失敗則用公開 STUN。
- 連線方式（直接／中轉／失敗）及中轉分鐘經 `reportRtcResult` 寫入 `admin_config/rtcStats_YYYYMM`；中轉用量每 5 分鐘回報一次。

### 7.2 直播（LiveKit SFU）

- 伺服器：Ubuntu 24.04，Docker Compose 運行 LiveKit Server、Caddy（自動 TLS）、Redis；DNS 子網域 `live` 及 `turn`（DNS only，不經 Cloudflare proxy）。
- 主播以 480p、每秒 15 格上傳，附 h180 及 h360 兩層 simulcast；開啟 adaptive stream 及 dynacast。
- 通行證：主播 `canPublish`，觀眾只有 `canSubscribe`；10 分鐘有效；身份 = Firebase UID。
- 心跳：主播每 60 秒呼叫 `streamHeartbeat`；伺服器呼叫 `ListParticipants`、更新 `viewerCount`、累加 `liveViewerMinutes`（成本用），主播連續 2 次沒有畫面即結束直播。
- 清理：`cleanupStaleStreams` 每 10 分鐘結束 3 分鐘沒有心跳的直播並呼叫 `DeleteRoom`；以 `recursiveDelete` 刪除結束超過 90 日的直播（連子集合），每次最多 10 個。

## 8. 客戶端實作

### 8.1 Script 載入次序

`index.html` 的載入次序：

```html
<script src="js/i18n.js?v=1.230.4"></script>
<script src="js/app-features.js?v=1.230.4"></script>
<script type="module" src="js/app-core.js?v=1.230.4"></script>
<script src="js/room-video.js?v=1.230.4"></script>
<script src="js/stream.js?v=1.230.4"></script>
<script src="js/admin-panel.js?v=1.230.4"></script>
<script src="js/tutor-panel.js?v=1.230.4"></script>
```

一般 script 共用全域 scope；`app-core.js` 是 module，經 `window` 對外提供函式。一般 script 頂層宣告的 function 會自動成為 `window` 的屬性；如果再以同一名稱指派包裝函式（例如 `window.awardStudyPoint = (p,h) => awardStudyPoint(p,h)`），就會無限自己呼叫自己。v1.230.0 曾因此出錯，已於 v1.230.2 修正。

### 8.2 資料讀取方式

- 登入後只對自己的用戶文件設一個 `onSnapshot`；其他畫面重用 `window.currentUser`。
- 大堂、聊天視窗、在線狀態、直播大堂及直播留言使用有範圍的即時監聽，離開畫面即取消。
- 後台用戶清單以游標分頁（每頁 50 個，`orderBy(documentId())`、`startAfter`），以 `getCountFromServer` 取得總數；搜尋在伺服器以帳號 ID、用戶名、聯絡電郵開頭比對，另支援完整 UID。
- Callable 函式經 `window.callCloudFunction(name, data)` 呼叫，錯誤經 `window.friendlyErrorText` 轉為易明文字。

### 8.3 多語言

- `i18n.js` 字典以字串 ID 為鍵，各有 `zh-Hant`、`en`、`yue` 值（約 960 個鍵）。
- `window.t(key, fallback)` 回傳目前語言；`applyAppLanguage()` 套用 `data-i18n` 及 `data-i18n-placeholder` 屬性。
- 管理後台及部分導師畫面只有中文。

### 8.4 介面元件

- `window.appConfirm(message)`／`window.appPrompt(message, default)` 回傳 Promise；z-index 高於全螢幕畫面。
- `window.cmIcon(key, size)` 及 `window.cmNavSvg(key)` 輸出內嵌 SVG 線條圖示（Lucide，MIT 授權）；不使用 emoji。
- `window.showToast(message, icon)` 會過濾任何 「Firebase:」 技術字眼。

## 9. 背景工作

| 工作 | 類型 | 時間 | 備註 |
|---|---|---|---|
| `cleanupStaleStreams` | `onSchedule` | 每 10 分鐘 | 需要 LiveKit 密鑰 |
| `recordCostDaily` | `onSchedule` | `17 */3 * * *`（Asia/Hong_Kong） | 需要 Vultr 密鑰；逾時 120 秒；執行預算控制 |
| 排行榜／公開資料卡同步 | `users/{uid}` 的 `onDocumentWritten` | 寫入時 | 讀取寫入後的完整文件 |
| 文字過濾 | `onDocumentCreated`／`onDocumentWritten` | 寫入時 | 刪除超出頻率的內容，改寫已過濾的文字 |
| 清理房間 | 瀏覽器（`gcStaleRooms`） | 大堂更新時 | 刪除 5 分鐘沒有心跳的房間（規則容許） |
| 計分重試 | 瀏覽器 | 每 20 秒 | 按次序重送排隊中的計分 |

## 10. 保安及營運

### 10.1 控制措施

- 網頁載入時為所有 Firebase 服務初始化 App Check（reCAPTCHA Enterprise）。
- 所有 callable 函式檢查 `request.auth`，並設每位用戶的頻率限制。
- 管理員函式在伺服器再次核對管理員名單。
- `deleteMyAccount` 要求 `auth_time` 在 5 分鐘內及 `confirm === "DELETE"`。
- 用戶輸入的文字在顯示前先經 HTML 跳脫處理（`window.escapeHtml`）。
- 聯絡資料過濾涵蓋網址、網域名稱、@帳戶名稱及 8 位或以上數字；直播留言及貼文另過濾通訊軟件名稱及「加我」等字眼；好友私訊只用前五條規則。直播另有管理員可修改的禁用字詞清單。
- 由於按網址選擇專案，Staging 永遠不會寫入正式站資料。

### 10.2 成本模式（正式站現時估算）

| 項目 | 免費額度 | 現時開支 |
|---|---|---|
| Vultr LiveKit 伺服器 | 每月包 3 TB | 每月 US$20 固定 |
| 網域 | — | 約每月 US$0.87 |
| Firestore | 每日 5 萬次讀取、2 萬次寫入 | US$0 |
| Cloud Functions | 每月 200 萬次 | US$0 |
| Storage | 5 GB | US$0 |
| Cloudflare TURN | 每月 1,000 GB | US$0（上限 900 GB） |
| EmailJS | 每月 200 封 | US$0 |
| Firebase Auth | 每月 5 萬名活躍用戶 | US$0 |

預算控制預設關閉，直至設定預算；正式站預算已設為每月 US$30。

### 10.3 紀錄

- Functions 使用 `console.warn`／`console.error`（Cloud Logging）。
- 管理員操作 → `adminAuditLog`；系統操作（預算暫停／恢復、刪除帳戶）→ `adminLogs`。
- 不記錄密鑰、密碼或通行證。

## 11. 測試策略

### 11.1 規則測試（`tests/rules/`）

使用 Firebase Emulator、`node:test`、`@firebase/rules-unit-testing` v4。8 組共 66 項：

1. 私人資料：用戶只可讀取自己的文件。
2. 防作弊：用戶不可修改積分、時數、EXP、違規次數或出生年月。
3. 註冊：容許的欄位、學年、學校電郵欄位。
4. 伺服器專用 collection 不可讀寫。
5. 後台設定：只限超級管理員寫入。
6. 在線狀態。
7. 好友及私訊：成為好友前不可寫入；訊息不可修改；不可冒認他人。
8. 溫習室：只限房主改房名、保護人數計數器、必須持入場證、只限成員讀取成員名單、只限成員讀取連線訊息。

### 11.2 端對端測試（`tests/e2e/`）

以 Playwright 對 Staging 執行，使用專用測試帳戶（登入資料存於本機 `.env`，不會上傳）。共 26 項：

- 帳戶及扭蛋流程。
- 細 Android、iPhone SE、iPhone 15、Pixel、iPad、電腦 Chrome 及 Safari 的版面，中英文各一次。
- 私隱：其他用戶不能讀取私人資料，但可以讀取公開資料卡。
- 溫習室：兩個瀏覽器入房、連線、開鏡頭、離開、重新入房。
- 社交：好友邀請、接受、私訊、移除。

### 11.3 未有的測試

- Cloud Functions 邏輯（計分、直播、刪除帳戶）未有自動測試，只在 Staging 人手測試。
- 直播未有自動測試（需要真實 LiveKit 伺服器及鏡頭）。
- 未有負載測試。

## 12. 已知技術債及風險

| 項目 | 影響 | 建議處理 |
|---|---|---|
| `functions/index.js` 單一檔案約 3,700 行 | 難以審閱及測試 | 按功能拆分為模組 |
| 沒有建置工具；大型全域 scope script | 名稱衝突（見 8.1）、無法刪除未用程式碼 | 逐步改用 ES module |
| 後台「數據總覽」讀取所有用戶 | 讀取成本隨用戶增加 | 改用統計計數器 |
| 頭像以 base64 存於用戶文件 | 文件變大、讀取量增加 | 改存 Storage 網址 |
| 沒有 CI；人手部署 | 容易人為出錯 | 以 GitHub Actions 執行檢查及測試 |
| 註冊時未檢查 `moderationArchive` | 被停權用戶自行刪除帳戶後可重新註冊 | 按帳號 ID／電郵檢查封存紀錄 |
| 出生年月由用戶自行填寫 | 虛報年齡可繞過年齡限制 | 接受此風險；管理員可更正 |
| Staging 與正式站共用 LiveKit 伺服器 | Staging 測試佔用正式站容量 | 以現時規模可以接受 |

## 13. 完成定義

一項改動只有在以下各項都完成後才算完成：

- 已更新 `APP_VERSION` 及全部 7 個 `?v=`。
- 所有 JS 檔案及內嵌 script 通過 `node --check`。
- 新增的用戶可見文字使用中文書面語，並已在 `i18n.js` 加入 English 及廣東話。
- 規則改動有對應的規則測試，而且 `tests/rules` 全部通過。
- 後端先部署到 `concenmate-dev`，並已在 Staging 測試功能。
- 對 Staging 執行的 `tests/e2e` 全部通過。
- 已部署正式站後端及前端，重要版本已加標籤。
- 已更新 `PROGRESS.md`（以及有需要時更新 `ARCHITECTURE.md` 及法律文本）。
