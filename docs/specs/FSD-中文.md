# 功能規格文件（FSD）
## ConcenMate（書伴）— 線上溫習平台

**狀態：** 依現有系統整理的規格，供審閱（正式站 `v1.230.3`，2026 年 11 月 12 日）  
**需求來源：** `UR-中文.md`  
**技術細節：** `TSD-中文.md`  
**範圍：** 香港中學生及一般學習者；網頁應用程式（PWA）；不設付款。

---

## 1. 產品定義

ConcenMate 是一個網頁應用程式。學生可以與同學一同開鏡頭溫習，持續溫習可以獲得獎勵，並與朋友分享進度。共有三種溫習模式：

1. **視訊溫習室**——2 人或 4 人、點對點連線的鏡頭溫習房。
2. **Study with me 直播**——一位主播開鏡頭，多位觀眾觀看及留言。
3. **個人推動工具**——今日目標、溫習日曆、溫習日記、寵物 Ottie、排行榜。

系統必須保障未成年人安全及維持低成本：

- 計分、獎勵、發佈及處分一律由伺服器決定，不由瀏覽器決定。
- 中學生溫習室分隔中學生與成年人。
- 不錄影、不錄音、不儲存影像。
- 營運開支向管理員公開，並設自動上限。

## 2. 實作基礎

| 層面 | 技術 | 負責 |
|---|---|---|
| 靜態前端 | 純 HTML／CSS／JavaScript（不經建置工具），託管於 GitHub Pages | 所有畫面、瀏覽器端 WebRTC 及直播客戶端 |
| 身份驗證 | Firebase Authentication（電郵／密碼） | 登入、登入狀態、重新驗證 |
| 資料庫 | Cloud Firestore | 所有應用資料、即時監聽 |
| 檔案儲存 | Firebase Storage | 貼圖圖片、溫習相片、導師 PDF |
| 伺服器邏輯 | Firebase Cloud Functions 第二代（Node.js 22，地區 `asia-east1`） | 計分、獎勵、發佈、處分、驗證、成本控制 |
| 防濫用 | Firebase App Check（reCAPTCHA Enterprise） | 阻擋並非來自正式網站的請求 |
| 圖片審查 | Google Cloud Vision SafeSearch | 頭像及溫習相片檢查 |
| 電郵 | EmailJS（由伺服器寄出） | 電郵驗證、重設密碼、學校電郵連結 |
| 溫習室中轉 | Cloudflare Realtime TURN | 直接連線失敗時中轉影像 |
| 直播 | 自建 LiveKit SFU，Vultr 東京（`live.concenmate.com`） | 把主播畫面轉送給觀眾 |
| 網域 | Cloudflare | `concenmate.com`、`live`、`turn` 子網域 |

## 3. 系統架構

```text
瀏覽器（學生／管理員）
  ├─ 靜態網站（GitHub Pages：concenmate.com）
  ├─ Firebase Auth ── 登入狀態
  ├─ Firestore ───── 讀取資料及即時監聽（受規則保護）
  ├─ Callable Cloud Functions ── 所有有實際後果的操作
  ├─ WebRTC 點對點（溫習室）── 失敗時經 Cloudflare TURN 中轉
  └─ LiveKit 客戶端（直播）── Vultr LiveKit SFU

Cloud Functions（asia-east1）
  ├─ Callable functions（onCall）  — 計分、獎勵、發佈、處分……
  ├─ Firestore 觸發函式            — 排行榜同步、公開資料卡同步、內容過濾
  ├─ 定時工作                      — 清理殘留直播、計算開支及預算控制
  └─ 外部服務                      — Vision、EmailJS、Cloudflare TURN、LiveKit、Vultr、Cloud Monitoring
```

### 3.1 環境

| 環境 | 網址 | Firebase 專案 | 資料 |
|---|---|---|---|
| Staging（測試） | `concenmate.github.io/concenmate-staging` | `concenmate-dev` | 只有測試資料 |
| 正式站 | `concenmate.com` | `concenmate-app` | 真實用戶 |

網頁按網址選擇 Firebase 專案（`window.IS_PROD_SITE`）。`concenmate.com` 以外的網址一律使用測試專案，並顯示測試環境橫額。兩個環境共用同一部 LiveKit 伺服器。

### 3.2 設計限制

- 時間以毫秒時間戳記儲存；「今日」、「本月」及「學年」一律由伺服器以香港時間計算。
- 不信任瀏覽器傳來的任何數值；伺服器重新核對資格及重新計算數量。
- 用戶只可讀取自己的私人文件；其他用戶只讀取公開副本。
- 所有改變狀態的函式都要求登入，並設每位用戶的頻率限制。
- 優先使用計數器、快取及分頁載入，避免讀取整個 collection（成本考慮）。

## 4. 角色及權限

| 角色 | 權限 |
|---|---|
| 訪客 | 主頁、法律條款、註冊、登入 |
| 一般帳戶 | 所有一般功能；公開溫習室；觀看及（如合資格）主持直播 |
| 中學生帳戶 | 一般帳戶權限，加上中學生溫習室及日後的中學生專屬功能 |
| 導師 | 導師功能表、上載及管理 PDF 筆記、公開導師主頁；不可主持直播 |
| 一般支援管理員 | 日常營運類後台分頁 |
| 超級管理員 | 所有後台分頁、網站設定、營運開支、管理員名單、操作紀錄 |
| 伺服器（Cloud Functions） | 寫入受保護欄位、計數器及衍生資料；沒有用戶身份 |

管理員名單存放於一份文件（`admin_config/adminIds`），前端、Firestore 規則及 Storage 規則共同讀取。

## 5. 資料模型

### 5.1 主要實體（Firestore collections）

| 實體 | 路徑 | 主要欄位 | 寫入者 |
|---|---|---|---|
| 用戶 | `users/{uid}` | loginId、username、contactEmail、birthYear／Month、school、grade、isSecondaryStudent、schoolEmailStatus、educationConfirmedYear、points、pointsFrac、exp、expFrac、hours、monthlyHours、todayMinutes、qualifiedDays、stones、strikeCount、suspendedUntil | 用戶（只限白名單欄位）及伺服器 |
| 公開資料卡 | `publicProfiles/{uid}` | username、頭像、等級、學校 | 伺服器觸發函式 |
| 帳號 ID 索引 | `usernames/{loginId}` | uid | 註冊時 |
| 溫習室 | `rooms/{roomId}` | name、subject、hostUid、capacity、roomPool（`secondary`／`public`）、hasPassword、participantCount、lastActiveAt | 房主／受規則檢查的計數器 |
| 房間成員 | `rooms/{id}/participants/{uid}` | joinedAt、allowPhoto | 持有效入場證的用戶 |
| 連線協調 | `rooms/{id}/signals`、`candidates` | WebRTC offer／answer／ICE | 房內成員 |
| 直播 | `streams/{id}` | hostUid、title、subject、status（`live`／`ended`）、lastActiveAt、viewerCount、noVideoCount、maxEndAt、endReason | 只限伺服器 |
| 直播留言 | `streams/{id}/messages/{id}` | uid、text、createdAt | 只限伺服器 |
| 觀看紀錄 | `streamWatch/{uid}` | streamId、joinedAt、confirmedAt | 只限伺服器 |
| 好友 | `users/{uid}/friends/{friendUid}` | since | 受規則檢查 |
| 好友邀請 | `friendRequests/{id}` | from、to、status | 受規則檢查 |
| 私訊 | `directChats/{chatId}/messages/{id}` | from、text、createdAt | 只限好友 |
| 追蹤 | `follows/{follower}_{followed}` | createdAt | 只限伺服器 |
| 溫習相片 | `studyPhotos/{id}` | uid、photoUrl、dateStr | 只限伺服器 |
| 留言牆貼文／留言 | `buddyPosts/{id}`、`/comments` | authorUid、subject、body、commentCount | 用戶寫入，再由觸發函式過濾 |
| 疑難解答貼文／留言 | `qa_posts/{id}`、`/comments` | uid、subject、body、photos | 用戶寫入，再由觸發函式過濾 |
| 排行榜 | `leaderboardEntries/{uid}`、`schoolLeaderboard*` | hours、monthlyHours、school、district | 伺服器觸發函式 |
| 舉報 | `reports/{id}` | reporterUid、targetUid、reason、截圖、status | 伺服器 |
| 違規紀錄 | `users/{uid}/strikes/{id}` | reason、days、createdAt | 伺服器 |
| 違規紀錄封存 | `moderationArchive/{uid}` | loginId、strikeCount、停權資料 | 伺服器（用戶自行刪除帳戶時） |
| 導師申請／導師／筆記 | `tutorApplications`、`tutors`、`tutorNotes` | 狀態（`pending`／`approved`／`rejected`／`suspended`）；筆記狀態（`draft`／`published`／`delisted`） | 伺服器 |
| 學校電郵 | `schoolEmailDomains`、`schoolEmailTokens`、`schoolEmailIndex` | 域名狀態、token、電郵雜湊值 | 伺服器 |
| 網站設定 | `admin_config/*` | scoringRules、antiIdleRules、levelSystem、gacha、streaming、moderation、navVisibility、legalContent…… | 超級管理員 |
| 營運開支 | `adminCost/*` | settings、stats_YYYYMM、dashboardCache、budgetGuard | 伺服器 |
| 操作紀錄 | `adminAuditLog/{id}`、`adminLogs/{id}` | actor、action、target、at | 管理員／伺服器，只可新增 |
| 頻率限制 | `rateLimits/{key}` | 時段計數、額度桶 | 伺服器 |

### 5.2 列舉值

```ts
type RoomPool = 'secondary' | 'public';

type SchoolEmailStatus = undefined /* 未開始 */ | 'pendingDomain' | 'verified' | 'rejected';
// 已寄出但未點擊的連結另記於 schoolEmailPending

type StreamStatus = 'live' | 'ended';

type StreamEndReason =
  | 'host' | 'admin' | 'maxDuration' | 'noVideo' | 'suspended'
  | 'stale' | 'restart' | 'budget' | 'accountDeleted';

type TutorStatus = 'pending' | 'approved' | 'rejected' | 'suspended';

type TutorNoteStatus = 'draft' | 'published' | 'delisted' | 'deleted';

type ReportStatus = 'pending' | 'reviewed';

type AccountKind = 'secondary' | 'general' | 'tutor';
```

### 5.3 資料保留

- 直播紀錄及留言：直播結束 90 日後刪除。
- 溫習室文件：沒有人時刪除，或 5 分鐘沒有心跳後刪除。
- 自行刪除的帳戶：刪除所有個人資料；如曾有違規或停權，只保留最少量的違規紀錄。
- 永久停權帳戶：保留違規紀錄，以處理覆核申請及防止重新註冊。
- 管理員操作紀錄：只可新增，不可修改。

## 6. 功能流程

### 6.1 註冊及驗證

1. 訪客填寫帳號 ID、密碼、聯絡電郵、出生年月、地區、學校、年級、學歷及科目。
2. 瀏覽器建立 Firebase Auth 用戶，以及 `users/{uid}` 和 `usernames/{loginId}` 文件。規則只接受白名單欄位，並把 `educationConfirmedYear` 設為本學年。
3. `sendVerificationEmail` 寄出一次性連結；`verifyEmailToken` 標記電郵已驗證。
4. 首次登入顯示新用戶導覽卡片。

**檢查：** 帳號 ID 不可重複；用戶日後不可自行修改出生年月；登入錯誤訊息不透露帳號 ID 是否存在。

### 6.2 中學生帳戶判斷

同時符合以下各項，才是中學生帳戶：

```text
isSecondaryStudent == true
AND schoolEmailStatus == 'verified'
AND educationConfirmedYear >= 本學年（香港時間，9 月 1 日開始）
AND 按 birthYear、birthMonth 計算的年齡 < 20      // 沒有出生年月 = 不合資格
```

同一條件在三處實作：瀏覽器（`isSecondaryEligible`）、Firestore 規則（`isSecondaryEligibleData`）、伺服器（`isSecondaryEligible`）。

**學校電郵流程：**

1. 用戶輸入 `.edu.hk` 電郵（大學域名會被拒絕）。
2. `requestSchoolEmailVerification` 確認該電郵未被其他帳戶使用，然後寄出 24 小時有效的連結（每日最多 5 封）。
3. `verifySchoolEmailToken`：如域名已獲批准，設為 `verified`；如屬新域名，設為 `pendingDomain`。
4. 管理員在 `reviewSchoolEmailDomain` 確認新域名一次；該域名所有待審批用戶隨即通過。

**每年確認：** 9 月 1 日之後首次登入會彈出視窗，用戶揀選後按「確定」，`confirmEducation` 寫入一次年份。

### 6.3 視訊溫習室

1. 大堂列出用戶所屬區域（中學生或公開）的房間。
2. 用戶建立或選擇房間。`verifyRoomPassword` 核對密碼、踢出名單、區域資格及停權狀態，然後簽發短時效入場證。
3. 瀏覽器寫入自己的成員文件（必須持有效入場證），並在同一個 transaction 內把 `participantCount` 加一。
4. 瀏覽器取得 TURN 中轉密碼（`getTurnCredentials`），再經 Firestore 交換 WebRTC offer。
5. 瀏覽器每分鐘呼叫 `awardStudyPoints`。伺服器核對是否在房內、額度桶及停權狀態，然後在同一個 transaction 內更新積分、EXP、時數、今日／本月分鐘、石頭及合資格溫習日數。
6. 到達防掛機時間（預設 30 分鐘）彈出「你仍在學習嗎？」；確認可獲額外獎勵；5 分鐘內未確認則暫停計分。
7. 離開時，瀏覽器刪除自己的成員文件並把人數減一；最後一位離開者刪除房間。

### 6.4 Study with me 直播

**主播：**

1. `startStream` 核對：總開關、停權、直播封禁、年滿 16 歲、合資格溫習日數、未成年人的家長同意、同時直播上限、預算暫停。建立 `streams/{id}`，並發出 10 分鐘有效的主播通行證。
2. 瀏覽器以 480p、每秒 15 格、多層畫質（simulcast）上傳鏡頭畫面。
3. `streamHeartbeat` 每分鐘向 LiveKit 查詢在場人數，更新觀看人數、記錄觀看分鐘（成本用），主播連續 2 次沒有畫面或到達最長時限即結束直播。
4. 瀏覽器每分鐘以直播 ID 呼叫 `awardStudyPoints`。伺服器要求直播進行中、呼叫者是主播及鏡頭有畫面。
5. `endStream` 結束直播；主播斷線亦會結束。

**觀眾：**

1. `joinStream` 核對總開關、預算暫停、封鎖名單及並非主播本人；記錄 `streamWatch/{uid}`；發出只可觀看的通行證。
2. 瀏覽器每分鐘以直播 ID 呼叫 `awardStudyPoints`。伺服器要求：直播進行中、`streamWatch.streamId` 相符、30 分鐘內確認過、未被封鎖，以及在 LiveKit 確實連線中。積分、EXP 及石頭進度乘以 0.5；時數及今日分鐘照計足。
3. 瀏覽器每 25 分鐘詢問「仍在溫習嗎？」，確認時呼叫 `confirmStreamWatching`。

**留言：** `sendStreamMessage` 過濾禁用字詞及聯絡資料，每句最多 200 字，每 10 秒最多 3 句。`moderateStream` 讓主播或管理員刪除、置頂、封鎖或結束直播。

### 6.5 計分及獎勵

```text
積分增加   = floor(ptsPerMinute × 比率 + pointsFrac)        // 比率 = 1（溫習室／主播）或 0.5（觀眾）
EXP 增加   = floor(ptsPerMinute × 黃金時段倍數 × 比率 + expFrac)
石頭分鐘   += 黃金時段石頭倍數 × 比率；每 15 石頭分鐘 → 1 粒石頭
今日分鐘 += 1；累積時數 += 1/60；本月時數 += 1/60
今日分鐘達到 minMinutesPerDay 時，合資格溫習日數 += 1（每個香港日只計一次）
升級 → 免費扭蛋券；每 N 級 → 貼圖碎片
```

額度桶限制每分鐘最多派一次分（斷線重連後最多連續補派 5 次）。

### 6.6 發佈內容及過濾

| 內容 | 門檻 | 過濾 |
|---|---|---|
| 溫習相片 | 當日溫習滿 15 分鐘、每日一張、24 小時內最多 6 次 | 儲存前經 Vision SafeSearch |
| 頭像 | 每小時 10 次 | Vision SafeSearch |
| 留言牆貼文／留言 | 每小時 5 篇貼文、30 則留言 | 觸發函式移除聯絡資料及禁用字詞；超出頻率即刪除 |
| 疑難解答貼文／留言 | 每小時 10 篇貼文、30 則留言；內文最多 2000 字；最多 6 張相 | 同上 |
| 私訊 | 只限好友；每分鐘 40 條 | 觸發函式過濾；對話預覽亦過濾 |
| 直播留言 | 每 10 秒 3 句；最多 200 字 | 儲存前過濾 |

### 6.7 處分

1. 用戶提交舉報（`submitReport`，每 10 分鐘 5 次），可附截圖。
2. 管理員審閱後呼叫 `moderateUser`：記錄違規並停權（3 日、14 日、永久）、解除，或重設違規次數。
3. 永久停權同時停用 Firebase 登入。停權用戶不可入房、開直播或計分。

### 6.8 自行刪除帳戶

1. 用戶輸入現時密碼並按刪除，再確認兩次，並輸入帳號 ID。
2. 瀏覽器重新驗證身份，然後呼叫 `deleteMyAccount`（`confirm: "DELETE"`、5 分鐘內登入過、每小時最多 3 次；管理員會被拒絕）。
3. 伺服器：如有違規紀錄先封存；結束進行中的直播；刪除好友（雙方）、邀請、私訊、追蹤（同時調整數目）、相片及檔案、貼文及留言、導師資料、學校電郵索引、帳號 ID、在線狀態、公開資料卡、排行榜紀錄及觀看紀錄；最後刪除整個用戶文件及 Auth 帳戶，並寫入操作紀錄。

### 6.9 成本控制及預算控制

1. `getCostDashboard`（超級管理員）匯總 Google Cloud Monitoring（Firestore 讀寫、函式呼叫次數、儲存量）、Vultr 流量及帳單，以及系統內部計數（寄出電郵、觀看分鐘、中轉分鐘、活躍用戶）。快取 30 分鐘。
2. `recordCostDaily` 每 3 小時重新計算，並記錄每月估算，供 6 個月走勢圖使用。
3. 預算控制：已設定每月預算、已開啟自動暫停，而估算達到預算時，伺服器設定 `adminCost/budgetGuard.paused = true`，結束所有直播（`endReason: budget`），並拒絕一般用戶的 `startStream` 及 `joinStream`。估算回落至預算以下（或設定有變）時自動恢復。兩種情況都會記錄。
4. 中轉上限：每月中轉估算用量達到上限（預設 900 GB）時，`getTurnCredentials` 停止發出密碼。

## 7. 伺服器函式規格

除特別註明外，所有 callable 函式都要求已登入。錯誤使用 Firebase `HttpsError` 代碼及中文書面語訊息：

```json
{ "code": "failed-precondition", "message": "直播功能暫停中，請稍後再試" }
```

### 7.1 Callable 函式

| 類別 | 函式 | 頻率限制（每位用戶） |
|---|---|---|
| 健康檢查 | `pingCloudFunctions` | — |
| 帳戶 | `sendVerificationEmail`、`verifyEmailToken`、`requestPasswordReset`、`confirmPasswordReset`、`uploadAvatar`、`deleteMyAccount` | 每小時 5、—、每小時 5、—、每小時 10、每小時 3 |
| 中學生帳戶 | `confirmEducation`、`requestSchoolEmailVerification`、`verifySchoolEmailToken`、`reviewSchoolEmailDomain`（管理員） | 每小時 10、每日 5、每小時 30、— |
| 溫習室 | `verifyRoomPassword`、`getRoomPassword`、`getTurnCredentials`、`reportRtcResult` | 每 5 分鐘 10、—、每小時 30、每小時 60 |
| 計分 | `awardStudyPoints`、`confirmStreamWatching` | 每分鐘 6 次加額度桶、每小時 10 |
| 扭蛋 | `spendGachaPoints`、`convertDuplicateStickers`、`exchangeStickerFragments` | —、每分鐘 10、每分鐘 20 |
| 社交 | `followUser`、`unfollowUser`、`postStudyPhoto`、`deleteStudyPhoto` | 每分鐘 30、—、每 10 分鐘 5 及每日 6、— |
| 直播 | `startStream`、`joinStream`、`streamHeartbeat`、`endStream`、`sendStreamMessage`、`moderateStream` | 每小時 10、每小時 60、—、—、每 10 秒 3、— |
| 處分 | `submitReport`、`moderateUser`（管理員） | 每 10 分鐘 5、— |
| 導師 | `applyTutorRole`、`approveTutorApplication`、`rejectTutorApplication`、`suspendTutor`、`reinstateTutor`、`beginTutorNoteUpload`、`registerTutorNoteUpload`、`selectTutorNotePreviewPages`、`deleteTutorNote` | 申請每日 3、上載每日 20、預覽每小時 30 |
| 營運開支 | `getCostDashboard`、`saveCostSettings`（超級管理員） | — |
| 維護 | `backfillPublicProfiles`（管理員） | — |

### 7.2 觸發函式及定時工作

| 函式 | 觸發 | 用途 |
|---|---|---|
| `syncPublicProfileOnUserWrite` | `users/{uid}` 有寫入 | 維持公開資料卡副本 |
| `syncLeaderboardOnUserWrite` | `users/{uid}` 有寫入 | 維持排行榜紀錄及學校總數 |
| `moderateBuddyPost`、`moderateBuddyComment`、`moderateQaPost`、`moderateQaComment`、`moderateChatMessage` | 新增文件 | 過濾文字、執行發文頻率限制、修正留言數目 |
| `moderateChatSummary` | `directChats/{id}` 有寫入 | 過濾對話預覽 |
| `cleanupStaleStreams` | 每 10 分鐘 | 結束 3 分鐘沒有心跳的直播；刪除結束超過 90 日的直播 |
| `recordCostDaily` | 每 3 小時（香港時間，第 17 分鐘） | 重新計算開支估算；執行預算控制 |

### 7.3 例子：計分請求

```json
{
  "points": 1,
  "hoursIncrement": 0.016666666666666666,
  "roomId": "",
  "streamId": "HTVdWk4uqS9y46cJpcp5",
  "activeStone": 0
}
```

回覆：

```json
{
  "ok": true,
  "points": 102,
  "exp": 282,
  "hours": 3.4,
  "todayMinutes": 1,
  "stoneInfo": { "stones": { "1": 3 }, "stoneMinutes": 7.5, "earned": null },
  "levelReward": null,
  "golden": null
}
```

## 8. 前端規格

### 8.1 主要功能表（登入後）

| 功能表 | 畫面 |
|---|---|
| 主頁 | 歡迎語、今日統計、Ottie 寵物卡、今日目標、溫習日曆、溫習室入口 |
| 視訊溫習室 | 房間大堂（中學生／公開兩區）、房間畫面 |
| Study with me | 直播大堂、主播畫面、觀眾畫面、留言 |
| 疑難解答區 | 按科目提問（正式站暫時隱藏） |
| 教材中心 | 導師目錄及筆記（正式站暫時隱藏） |
| 時數扭蛋機 | 扭蛋、圖鑑、紀錄、碎片兌換 |
| 溫習排行榜 | 分區／校內／學校總，本月／累積 |
| 書伴廣場 | 好友、尋找書伴留言牆、追蹤、聊天視窗 |
| 溫習日記 | 自己或朋友的相片牆 |
| 學生身份驗證 | 帳戶類型、四項條件、學校電郵表格、對照表 |
| 管理教材（只限導師） | 導師筆記管理 |
| 管理後台（只限管理員） | 兩層分頁 |

管理員可在「網站內容」→「功能表及圖示」隱藏功能，或把功能鎖定（顯示為灰色並標示「已關閉」）。

### 8.2 主要介面行為

- **停用的按鈕會說明原因。** 例如「開始直播」按鈕保持可見但不可按，並顯示未符合的條件（年齡或溫習日數）。
- **只用自製對話框。** 所有確認都使用網站自己的 `appConfirm`／`appPrompt`（全螢幕時亦可見），不使用瀏覽器原生對話框。
- **公開資料卡：** 點擊任何用戶名稱（溫習室、直播留言、排行榜、聊天）即可開啟。
- **計分即時顯示：** 積分先在畫面即時增加，再以伺服器回覆的數值為準。
- **版本檢查：** 每 10 分鐘比對伺服器版本，有新版即提示重新載入（身處溫習室時延後）。
- **PWA 安裝提示：** 7 日內最多一次；App 內置瀏覽器不顯示。

### 8.3 內容及風格規則

- 所有用戶可見的中文使用書面語；廣東話只用於「廣東話」語言選項。
- 介面不使用 emoji，只使用線條圖示。
- 色調：深藍配檸檬黃點綴；除帳戶類型對照表的剔號外，不使用綠色。
- 每個 script 都加上 `?v=<版本號>`，避免瀏覽器使用舊快取。

### 8.4 無障礙及版面

- 由 375px 手機寬度至電腦均可使用；視像格仔會自動調整。
- 按鈕有文字標籤；狀態不只靠顏色表示（例如「已關閉」、「LIVE」標籤）。

## 9. 時間安排及失敗處理

### 9.1 時間

| 工作 | 頻率 |
|---|---|
| 計分（溫習室或直播） | 進行中每 60 秒 |
| 防掛機提示（溫習室） | 可設定，預設 30 分鐘；5 分鐘內回應 |
| 觀眾確認（直播） | 每 25 分鐘；30 分鐘未確認即停止計分 |
| 直播心跳 | 每 60 秒 |
| 清理殘留直播 | 每 10 分鐘 |
| 開支估算及預算控制 | 每 3 小時 |
| 溫習室心跳／清理殘留房間 | 5 分鐘沒有心跳的房間，任何人都可刪除 |
| 版本檢查 | 每 10 分鐘 |

### 9.2 失敗處理

- 計分失敗會在瀏覽器排隊，每 20 秒重試；被拒絕的請求（不在房內、直播已結束）不會重試。
- 未能取得 TURN 密碼時，溫習室改用公開 STUN 伺服器。
- 未能查詢 LiveKit 時，心跳沿用之前的觀看人數，不會結束直播。
- 未能讀取 Vultr 或 Google Monitoring 數據時，營運開支改用系統估算，並顯示原因。
- 主播斷線即結束直播，大堂不會出現沒有畫面的直播。

## 10. 保安及法規

- Firestore 規則：只容許寫入白名單欄位；保護計數器、分數及處分欄位；私人文件只限本人及管理員。
- Storage 規則：溫習相片及導師 PDF 只可經函式寫入；貼圖上載只限管理員，並限制大小及類型。
- 網頁為所有 Firebase 服務初始化 App Check（reCAPTCHA Enterprise）。
- 刪除帳戶須在 5 分鐘內重新驗證身份。
- 學校電郵索引只儲存 SHA-256 雜湊值。
- 密鑰（`EMAILJS_PRIVATE_KEY`、`CF_TURN_KEY_ID`、`CF_TURN_API_TOKEN`、`LIVEKIT_API_KEY`、`LIVEKIT_API_SECRET`、`VULTR_API_KEY`）按專案分別存放於 Firebase Secret Manager。
- 服務條款及私隱政策設中英文版，可在後台修改；私隱政策涵蓋直播資料保留、學校電郵、第三方處理者（Vultr、Cloudflare、EmailJS、Google）及自行刪除帳戶。

## 11. 監察及操作紀錄

- **管理員操作紀錄**（`adminAuditLog`）：記錄每個管理員操作，只可新增，可在「管治」→「操作紀錄」查看。
- **系統紀錄**（`adminLogs`）：帳戶刪除、預算暫停及恢復。
- **營運開支：** 各服務用量百分比、估算開支、6 個月走勢、警示清單（70% 留意、90% 緊急）。
- **中轉統計：** 每月直接／中轉／失敗連線次數及中轉 GB。
- **瀏覽器除錯面板**（Staging）：版本、載入時間、對話監聽狀態。
- **WebRTC 紀錄：** Console 篩選 `WebRTC` 可看到完整連線過程。

## 12. 測試及驗收

### 12.1 自動測試

| 測試組 | 工具 | 涵蓋範圍 |
|---|---|---|
| 端對端（26 項） | Playwright，對 Staging 執行；Chromium 及 WebKit | 帳戶流程、扭蛋、6 種手機／平板／電腦尺寸配兩種語言的版面、私隱、溫習室入房／離開／重新入房、好友及私訊 |
| 資料庫規則（66 項） | Firebase Emulator 及 `@firebase/rules-unit-testing` | 私人資料讀取、防作弊欄位保護、註冊、伺服器專用 collection、後台設定、在線狀態、好友／私訊、溫習室／成員 |

每次推上正式站前，兩組測試都會在本機執行。

### 12.2 重要驗收情境

1. 一般帳戶不能讀取或進入中學生溫習室。
2. 用戶不能經資料庫自行提高積分、時數或等級。
3. 不在房內的用戶不能讀取房間成員名單。
4. 即使瀏覽器的按鈕被改為可按，未滿 16 歲的主播仍會被伺服器拒絕。
5. 直播觀眾獲得一半積分；主播獲得全數；主播關閉鏡頭則沒有分數。
6. 含電話號碼的留言會被過濾。
7. 停權用戶的計分請求會被拒絕。
8. 刪除帳戶後，該用戶會從好友名單及排行榜消失。
9. 把預算設定低於現時估算，會結束直播，並阻止一般用戶開新直播。
10. Staging 網頁一定使用測試用的 Firebase 專案。

## 13. 版本歷程（摘要）

| 版本範圍 | 主要內容 |
|---|---|
| v1.199 或之前 | 溫習室、計分、扭蛋、社交、排行榜、疑難解答區、導師功能、多語言 |
| v1.200–v1.211 | 公開資料卡、伺服器寄電郵、合照、PWA、中轉伺服器、新用戶導覽 |
| v1.219–v1.224 | 貼圖改版、石頭、黃金時段 |
| v1.225–v1.228 | 舉報及停權、直播、兩層後台、營運開支、最低開播年齡 |
| v1.229 | 中學生帳戶：學校電郵驗證及每年確認學歷 |
| v1.230 | 直播計分（主播及觀眾）、內容過濾、自行刪除帳戶、預算控制 |

## 14. 未經明確批准前不包括

- 付款、訂閱或廣告。
- 錄影或儲存溫習室及直播的影像。
- 直播觀眾開咪或開鏡頭。
- 自動審查直播畫面。
- 原生手機 App。
