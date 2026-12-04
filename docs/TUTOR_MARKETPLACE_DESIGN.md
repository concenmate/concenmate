# 導師 PDF 筆記商店 — 設計文件（草案 v3）

本文件是「導師帳號類型 + 付費 PDF 筆記商店」呢個延伸功能嘅設計草案，涵蓋 Firestore 資料結構、Storage 路徑、同 Cloud Functions 清單。呢份文件純粹係設計階段嘅參考，尚未落實成程式碼；待你睇過確認方向冇問題，先開始實際動工。

設計前提（承接之前傾過嘅決定）：

- **（2026-11-11 新增方向）對象**：「導師教學資源」屬中學生專屬功能，只限「中學生帳戶」（學歷為中學生、未滿 20 歲）獲取／購買；帳戶類型規則見 `PROGRESS.md` 最後一節。權限由伺服器判斷。

- 收款分帳採用「先全部收入指定戶口，每月手動結算分帳畀導師」嘅模式。
- 付款方式為 PayMe／轉數快，無法自動化確認到帳，故採用「買家轉賬並填備註編號 → 上傳付款截圖 → 管理員人手核實」嘅半自動流程。
- 「內容解鎖權限」同「支付確認方式」喺結構上完全分開，方便日後加入 Apple IAP／Google Play Billing 等其他付款方式，毋須重寫核心邏輯。
- **科目／課題分類**：由每位導師自行決定，完全冇一份「全站統一」嘅科目清單。導師喺自己嘅後台可以自由新增「科目」，每個科目底下再自由新增「課題」分頁，課題入面以一格一格嘅預覽卡形式展示佢上傳嘅筆記 PDF。一個導師可以同時賣多過一科。
- **導師身份**：自助申請，導師喺前台填資料提交申請，管理員喺後台審批（通過先解鎖上傳筆記嘅權限）。
- **預覽頁**：唔係固定「攞前半」，而係由導師自己喺已上傳嘅 PDF 入面，逐頁揀邊幾頁攞嚟做預覽，**最多揀 3 頁**。
- **平台抽成**：固定百分比，呢個百分比數值由管理員喺後台設定同隨時調整。
- **導師停權**：已上架嘅筆記自動下架（新客戶睇唔到、買唔到），但已購買嘅學生保留下載權，唔會因為導師之後被停權而追溯收回。
- **退款**：唔設自助退款按鈕，改用電郵申請——學生電郵管理員（連同訂單編號同原因），管理員人手核實情況後，喺後台親自處理退款，同步收回下載權限。

## 1. Firestore 資料結構

### 1.1 `users/{uid}`（延伸現有欄位）

```
role: 'student' | 'tutor' | 'admin'
```

`role` 只可以由 Cloud Function（審批導師申請嗰陣）寫入，前端不可直接改。

### 1.2 `tutorApplications/{uid}`（新增）— 導師申請

```
uid             : string
displayName     : string   // 申請時填嘅導師公開顯示名稱
bio             : string   // 自我介紹
subjectsIntended: array<string>   // 打算教授嘅科目（自由文字，僅供管理員審批時參考，
                                    // 唔係正式嘅科目資料——正式科目要通過審批之後，
                                    // 導師先至喺自己後台建立）
contactInfo     : string   // 聯絡方式，方便管理員審批時有需要可以聯絡核實身份
status          : 'pending' | 'approved' | 'rejected'
rejectionReason : string
submittedAt     : number
reviewedAt      : number
reviewedBy      : string   // 管理員 uid
```

學生喺前台填好呢份申請並提交後，狀態為 `pending`；管理員後台睇到待審批名單，通過就將 `users/{uid}.role` 改做 `'tutor'`，同時建立 `tutors/{uid}` 檔案。

### 1.3 `tutors/{uid}`（新增）— 導師公開資料

```
uid          : string
displayName  : string
bio          : string
avatarBase64 : string   // 沿用同用戶頭像一樣嘅 base64 存放方式
payoutName   : string   // 收款人姓名（純顯示，畀管理員月結對數方便）
payoutNote   : string   // 收款備註（例如 PayMe 手機尾三位數）
status       : 'active' | 'suspended'   // suspended 由管理員設定，可以隨時解除
createdAt    : number
```

呢份文件喺申請獲批准嗰一刻由 Cloud Function 自動建立，內容之後導師可以自行編輯（除咗 `status`，只有管理員可以停權）。

### 1.4 `tutorSubjects/{subjectId}`（新增）— 導師自訂科目

```
tutorUid  : string
name      : string   // 科目名稱，由導師自己輸入，例如「中學數學」
order     : number   // 顯示排序，方便導師自己拖曳調整
createdAt : number
```

### 1.5 `tutorTopics/{topicId}`（新增）— 科目底下嘅課題分頁

```
tutorUid  : string
subjectId : string
name      : string   // 課題名稱，由導師自己輸入，例如「三角函數」
order     : number
createdAt : number
```

### 1.6 `tutorNotes/{noteId}`（新增）— 筆記商品資料

```
tutorUid          : string
subjectId         : string
topicId           : string
title             : string
description       : string
priceCents        : number   // 用「仙」為單位存放，例如 HK$38 存 3800
currency          : 'HKD'
pageCount         : number
previewPages      : array<number>   // 導師揀嚟做預覽嘅頁碼，例如 [1,2,5]，
                                      // 最多 3 個元素（由 selectTutorNotePreviewPages
                                      // 呢個 Cloud Function 強制檢查，前端亦都要響 UI
                                      // 度做埋防呆，唔止靠後端）
previewStoragePath: string   // 預覽 PDF 的 Storage 路徑（公開可讀）
fullStoragePath   : string   // 完整版 PDF 的 Storage 路徑（前端永遠讀唔到）
coverImageUrl     : string   // 封面縮圖（可選）
status            : 'draft' | 'awaiting_preview_selection' | 'published' | 'delisted' | 'removed'
purchaseCount     : number
createdAt         : number
updatedAt         : number
```

`status` 嘅生命週期：導師上傳完整版 PDF 後為 `draft`／`awaiting_preview_selection`（等緊導師揀預覽頁），揀完預覽頁、系統生成咗 `preview.pdf` 之後轉做 `published`，正式喺商店見到。`delisted` 係新增嘅狀態，專門畀「導師被停權」呢個情境用——同導師自己主動落架嘅 `removed` 分開，方便日後如果導師解除停權，可以分辨返邊啲筆記係因為停權而暫時隱藏（可以一鍵復架），邊啲係導師自己決定永久下架嘅。

### 1.7 `orders/{orderId}`（新增）— 訂單紀錄

```
buyerUid            : string
noteId              : string
tutorUid            : string
amountCents         : number
platformFeeCents    : number   // 按落單當刻嘅平台抽成百分比算出，鎖定落單時嘅數值，
                                 // 唔會因為之後管理員改咗百分比而變動已成立嘅訂單
netToTutorCents     : number   // amountCents - platformFeeCents
currency            : 'HKD'
paymentProvider     : 'manual_payme'
referenceCode       : string
proofStoragePath    : string
status              : 'pending_payment' | 'pending_verification' | 'confirmed' | 'rejected' | 'refunded'
rejectionReason     : string
confirmedBy         : string
refundReason        : string   // 管理員處理退款申請時填低，方便日後查數對數
refundedBy          : string   // 執行退款嘅管理員 uid
createdAt           : number
confirmedAt         : number
refundedAt          : number
```

### 1.8 `entitlements/{buyerUid}_{noteId}`（新增）— 下載權限紀錄

```
buyerUid   : string
noteId     : string
tutorUid   : string
orderId    : string
grantedAt  : number
```

### 1.9 `tutorPayouts/{tutorUid}_{yyyy-mm}`（新增）— 月結分帳紀錄

```
tutorUid         : string
period           : string   // 例如 "2026-09"
grossCents       : number
platformFeeCents : number
netCents         : number
orderIds         : array<string>
status           : 'pending' | 'paid'
paidAt           : number
paidBy           : string
```

### 1.10 `admin_config/marketplaceFee`（新增）— 平台抽成設定

```
feePercent : number   // 例如 15，即抽 15%
updatedAt  : number
updatedBy  : string
```

沿用現有 `admin_config/gacha`、`admin_config/levelSystem` 嗰個模式——管理員後台直接讀寫呢份文件（受 `firestore.rules` 嘅 `isAdmin()` 規則保護），`createOrder` 呢個 Cloud Function 落單嗰刻讀取呢個百分比，計出 `platformFeeCents` 鎖定落訂單度。

## 2. Storage 檔案結構（新增路徑）

| 路徑 | 用途 | 權限 |
|---|---|---|
| `tutor_notes/{tutorUid}/{noteId}/full.pdf` | 完整版正本 | 讀取：**任何人都不可直接讀取**，只有 Cloud Function（Admin SDK）存取；寫入：導師經簽署上傳網址直接上傳 |
| `tutor_notes/{tutorUid}/{noteId}/preview.pdf` | 導師揀選頁數後自動生成嘅預覽版 | 讀取：已登入即可；寫入：僅透過 Cloud Function |
| `payment_proofs/{orderId}/{fileName}` | 買家上傳嘅付款截圖 | 讀取：僅限管理員；寫入：已登入買家（限自己嘅訂單），限 3MB |

## 3. Cloud Functions 清單（`functions/index.js` 新增）

| Function | 用途 | 備註 |
|---|---|---|
| `applyTutorRole` | 學生提交導師申請 | 寫入 `tutorApplications/{uid}`，狀態 `pending` |
| `approveTutorApplication` | 管理員通過申請 | 限管理員；transaction 同時：`tutorApplications.status='approved'`、`users.role='tutor'`、建立 `tutors/{uid}` |
| `rejectTutorApplication` | 管理員拒絕申請並填原因 | 限管理員 |
| `createTutorSubject` | 導師新增／編輯自己嘅科目 | 檢查 `role==='tutor'` 且係本人 `tutorUid` |
| `createTutorTopic` | 導師喺某科目底下新增／編輯課題分頁 | 檢查該 `subjectId` 屬於呼叫者本人 |
| `requestTutorNoteUploadUrl` | 導師上傳 PDF 正本前，先攞一個 Storage 簽署上傳網址 | PDF 檔案通常數 MB 至數十 MB，唔適合好似 `uploadAvatar` 咁用 base64 直接塞入 Cloud Function 請求（會超出請求大小上限），改用「先攞簽署網址 → 前端直接上傳去 Storage」嘅兩段式流程 |
| `registerTutorNoteUpload` | 導師上傳完 PDF 正本後通知伺服器 | 用 Admin SDK 讀取 PDF 頁數，寫入 `tutorNotes.pageCount`，狀態轉做 `awaiting_preview_selection`；並簽發一個限時嘅「擁有者專用」下載連結，畀導師自己前端用 pdf.js 睇返啱啱上傳嗰份 PDF 逐頁揀邊幾頁做預覽（呢條連結只有作者本人拎到，唔係公開嘅） |
| `selectTutorNotePreviewPages` | 導師揀好預覽頁數後提交 | 驗證呼叫者係該筆記嘅 `tutorUid`；用 `pdf-lib` 從正本抽出揀定嘅頁面組成 `preview.pdf`；寫入 `previewPages`、`previewStoragePath`，狀態轉做 `published` |
| `createOrder` | 學生落單購買一份筆記 | 讀取 `admin_config/marketplaceFee` 算出 `platformFeeCents`／`netToTutorCents`，生成訂單同備註編號 |
| `submitPaymentProof` | 學生上傳付款截圖 | 只可以改自己嘅訂單，狀態轉做 `pending_verification` |
| `confirmOrderPayment` | 管理員核實收款後確認訂單 | 限管理員；transaction 寫入 `entitlements`、累加 `tutorNotes.purchaseCount`、累加當月 `tutorPayouts` |
| `rejectOrderPayment` | 管理員拒絕核實唔到嘅訂單 | 限管理員 |
| `getTutorNoteDownloadUrl` | 已購買嘅學生索取完整版下載連結 | 驗證 `entitlements` 存在，簽發限時（例如 15 分鐘）下載連結 |
| `markTutorPayoutPaid` | 管理員完成某導師某月結算後標記已支付 | 限管理員 |
| `suspendTutor` | 管理員將導師停權 | 限管理員；transaction 將 `tutors.status='suspended'`，並將該導師名下所有 `status='published'` 嘅 `tutorNotes` 批量轉做 `delisted`（新客戶睇唔到、買唔到），但**唔會**觸碰任何已存在嘅 `entitlements`，已購買學生繼續保留下載權 |
| `reinstateTutor` | 管理員解除導師停權 | 限管理員；將 `tutors.status='active'`，並將因停權而變 `delisted` 嘅筆記復架做 `published`（`removed` 嘅唔會被復架，因為嗰啲係導師自己決定落架，唔屬於停權引致） |
| `refundOrder` | 管理員處理電郵收到嘅退款申請 | 限管理員；只可以處理 `status='confirmed'` 嘅訂單；transaction 將訂單轉做 `refunded`、記低 `refundReason`／`refundedBy`、**刪除**對應嘅 `entitlements` 文件（學生之後下載唔到，但已經落咗機嘅檔案本身收唔返）、扣減返嗰個月 `tutorPayouts` 嘅應付金額（如果嗰個月已經 `paid` 咗，就記錄做下期結算嘅扣減項，唔會追溯改動已支付紀錄） |

## 4. 前端主要新增模組（規劃中，未落實）

- **導師申請頁**：學生填寫顯示名稱／簡介／打算教嘅科目／聯絡方式，提交後等審批。
- **導師後台**（新增 `tutor-panel.js`，仿照 `admin-panel.js` 嘅模式）：
  - 科目管理：新增／排序科目
  - 每個科目底下嘅課題分頁：新增／排序課題
  - 每個課題入面以格仔卡片形式展示已上傳嘅筆記（封面、標題、價錢、銷量）
  - 上傳新筆記：選 PDF → 上傳 → 等頁數讀取完成 → 逐頁預覽揀選要公開嘅預覽頁 → 確認發佈
  - 銷量同應收分帳一覽
- **筆記商店頁面**：瀏覽／搜尋（按導師／科目／課題篩選）、睇預覽、下單購買。
- **管理後台新增分頁**：
  - 導師申請審批列表
  - 訂單核實列表（人手核對付款截圖）、退款處理（憑學生電郵嘅訂單編號搜尋落單）
  - 導師停權／解除停權
  - 平台抽成百分比設定（`admin_config/marketplaceFee`）
  - 每月分帳結算表（跨導師一覽 + 標記已支付）
- **退款申請入口**：唔設自助按鈕，喺「我的購買記錄」頁尾加一句提示文字，例如「如對已購內容有疑問，歡迎電郵 [你嘅客服電郵] 並附上訂單編號申請退款」，純文字說明，唔連結任何表單或自動化流程。

## 5. 目前設計已涵蓋嘅細節

以下三點之前列為待定，現已確認並反映喺上面嘅資料結構同 Cloud Functions 清單入面：

- 導師停權 → 已上架筆記自動下架（`delisted`），已購買學生保留下載權，唔受影響。
- 退款 → 唔設自助按鈕，改用電郵人手申請，管理員喺後台憑訂單編號處理，處理後同步收回下載權限。
- 預覽頁 → 導師自選，最多 3 頁，前後端雙重檢查數量上限。

## 6. 分階段開發計劃

整個功能唔會一次過完成，而係拆做六個階段，每個階段完成後都可以獨立喺 staging 測試，確認冇問題先進入下一階段。順序係按「先建立基礎身份，再到內容管理，最後先到金流」嘅原則排列，令風險較高（涉及金錢）嘅部分放到最後、且建基喺前面已經測試穩定嘅基礎之上。

### Phase A — 導師身份與申請審批（已完成，v1.132.1）

**目標**：建立「導師」呢個角色，並讓用戶可以申請、管理員可以審批。

- 資料結構：`users.role`、`tutorApplications`、`tutors`
- Cloud Functions：`applyTutorRole`、`approveTutorApplication`、`rejectTutorApplication`、`suspendTutor`、`reinstateTutor`
- 前端申請入口有兩條路，兩條路底層都係呼叫同一個 `applyTutorRole`：
  1. **註冊時揀選**（v1.132.1 新增）：註冊表格頂部加咗「🎒 我是學生／🎓 我是導師」切換，揀導師嗰邊會顯示導師專屬欄位（自我介紹、想教嘅科目），取代學生專屬欄位（學校、年級等）。註冊成功嗰刻就會連同表格資料自動送出導師申請，唔使事後再補一步。
  2. **已註冊嘅學生帳戶事後申請**：喺「我的帳戶」入面隨時可以撳「🎓 申請成為導師」補交申請。
  - 無論邊條路，申請送出之後都係 `status='pending'`，一律要等管理員喺後台「🎓 導師申請」分頁批准，`role` 先會由（未設定，即學生）變做 `tutor`；批核之前，呢個帳戶同一般學生帳戶用起上嚟完全冇分別。
- 管理後台：新增「🎓 導師申請」分頁，可以睇待審批申請、批准／駁回，同埋管理已批准導師名單（停權／解除停權）。
- 驗收標準：用戶喺註冊表格揀「導師」並填妥資料 → 帳戶建立成功嘅同時已經自動送出導師申請 → 管理員喺後台見到並批准 → 該用戶嘅 `role` 變成 `tutor`。已經係學生帳戶嘅用戶亦都可以事後喺「我的帳戶」補交申請，行同一套審批流程。暫時仲未有任何實際導師功能可用（因為 Phase B 先建立後台）。

### Phase B＋C 合併 — 導師介面分家、科目／課題管理、PDF 上傳與預覽頁選取（已完成，v1.133.0）

**目標**：導師登入後見到嘅介面同學生／Admin 完全分開，並且可以自行建立科目／課題分類、上傳筆記 PDF、揀選預覽頁、定價、刪除。

- **導師介面完全分家**（呢個係實作時新增嘅要求，原本 Phase B 冇明確講到）：`role==='tutor'` 嘅帳戶登入之後，側邊欄由學生嗰一套（視訊溫習室／學科溫習卡／疑難解答區／溫習資源／時數扭蛋機／夥伴與讀書會／溫習日記／學生身份驗證）完全隱藏，淨係留低「🏠 主頁」＋「🗂️ 管理教材」兩項。實作方式：`index.html` 幫學生專屬嗰批 nav 按鈕加咗 `student-only-nav` class，`tutor-panel.js` 嘅 `applyRoleBasedSidebar()` 喺每次登入／刷新用戶資料後根據 `role` 切換顯示，唔使個別頁面自己判斷。
- 資料結構：`tutorSubjects`（`tutorUid`、`name`、`createdAt`）、`tutorTopics`（`tutorUid`、`subjectId`、`name`、`createdAt`）、`tutorNotes`（`tutorUid`、`subjectId`、`topicId`、`title`、`description`、`priceCents`、`pageCount`、`previewPages`、`fullStoragePath`、`previewStoragePath`、`status`、`purchaseCount`、`createdAt`、`updatedAt`）
- 科目／課題：前端直接用 Firestore SDK 讀寫，由 `firestore.rules` 嘅 `isActiveTutor()`＋擁有者判斷保護（唔使額外 Cloud Function，同原本設計唔同——實作時發現呢類純分類文字結構冇必要行 Cloud Function，跟返 app 入面 `qa_posts`／`rooms` 嗰種「擁有者直接讀寫」慣例即可）；刪除只准喺底下冇任何課題／教材先做得到，防止留低孤兒紀錄。
- Storage 路徑：`tutor_notes/{tutorUid}/{noteId}/full.pdf`（完整版）、`.../preview.pdf`（預覽版）
- Cloud Functions：`beginTutorNoteUpload`（建立 `status='draft'` 教材紀錄，攞 noteId）、`registerTutorNoteUpload`（PDF 上傳完成後用 `pdf-lib` 讀返實際頁數）、`selectTutorNotePreviewPages`（用 `pdf-lib` 由完整版抽出最多 3 頁另存做 `preview.pdf`，狀態轉做 `published`，可以重複再揀）、`deleteTutorNote`（刪除教材文件連同 Storage 入面嘅 `full.pdf`／`preview.pdf`，擁有者或 admin 都可以做）。⚠️ 同原本設計文件講嘅 `requestTutorNoteUploadUrl`（簽發 Storage signed URL）唔同——實作時發現 PDF 檔案可以由前端用 Firebase Storage 用戶端 SDK 直接寫入（`storage.rules` 已經開放導師本人寫入自己路徑，上限 50MB），唔使額外簽發 signed URL 呢一步，流程簡化咗。
- 前端：新增 `tutor-panel.js`（跟 `admin-panel.js` 嘅寫法），「管理教材」分頁包含科目分頁列 → 課題分頁列 → 教材格仔（卡片顯示標題／簡介／定價／頁數／預覽頁／狀態），每張卡片有「揀預覽頁」「編輯」「刪除」。上傳流程：填標題／簡介／定價／選 PDF → 送出 → 讀取頁數 → 揀最多 3 頁預覽（目前用簡單嘅頁數清單 checkbox 揀選，未有 pdf.js 視覺化縮圖預覽，屬於已知嘅簡化，日後可以再優化）→ 確認發佈。
- 驗收標準：導師可以喺「管理教材」建立「科目 → 課題」樹狀結構、上傳 PDF、揀預覽頁、設定定價、編輯、刪除。呢個階段學生前台「溫習資源」分頁仲未接返已發佈嘅教材（依然顯示「🚧 開發中」），呢部分留返做下一步（購買前嘅公開瀏覽頁面，屬於 Phase D 嘅一部分）。

### Phase D — 商店瀏覽與落單付款

**目標**：學生可以瀏覽、落單、上傳付款截圖，管理員核實後解鎖下載。

- 資料結構：`orders`、`entitlements`、`admin_config/marketplaceFee`
- Cloud Functions：`createOrder`、`submitPaymentProof`、`confirmOrderPayment`、`rejectOrderPayment`、`getTutorNoteDownloadUrl`
- 前端：筆記商店頁（瀏覽／搜尋）、落單同上傳截圖畫面、管理後台新增「訂單核實」分頁、平台抽成百分比設定畫面
- 驗收標準：學生可以完成落單 → 上傳付款截圖 → 管理員喺後台核實 → 學生獲得下載權限並可以下載完整版 PDF。呢個階段開始涉及真實金錢流向，必須喺 `concenmate-dev` 用測試帳戶行足全流程先可以推正式

### Phase D′（未來擴展，暫緩）— 升級做 Airwallex 自動收款

**目標**：學生撳「購買」之後可以用 FPS／AlipayHK／WeChat Pay 自動過數，過數完成即時解鎖下載，唔使再靠管理員人手核對付款截圖（即係取代 Phase D 入面「上傳付款截圖 → 人手核實」嗰段流程）。

**先決條件（未完成，阻住呢個 Phase 開始）**：Alvis 未有已登記嘅香港有限公司／商業登記證。Airwallex（同絕大部份香港收款平台，包括 PayMe for Business、Adyen）申請商戶戶口都要求先有商業登記先受理審批，純個人身份申請唔到。所以呢個 Phase 要等 Alvis 完成公司／商業登記手續之後先可以正式開始。

**點解揀 Airwallex（2026-09-21 已做過市場調查，比較過主要香港收款平台）**：
- **PayMe for Business**（HSBC）：手續費最平（app 收款 1.2%、API 整合 1.5%），但淨係得 PayMe 一種方式，唔連埋 AlipayHK／WeChat Pay，而且一定要有 HSBC 商業戶口先申請得到。
- **Airwallex**（已揀）：一個整合就可以同時收 FPS、AlipayHK、WeChat Pay（大約 AlipayHK 2.8%+HK$2、WeChat Pay 1%+HK$2、本地卡 3.3%+HK$2.35），對中小企／初創嘅申請門檻相對易過大銀行，唔限死一定要用 HSBC。
- **Adyen**：都支援 AlipayHK／WeChat Pay／PayMe 三合一（2024 年 4 月先加入 PayMe），但主打企業級客戶，對呢個規模嘅個人項目嚟講申請門檻太高。
- **AlipayHK 直接申請**：手續費幾平（網上 0.8%–2.2%），但淨係得 AlipayHK 一種。
- 結論：冇一間可以「一個申請就攬晒 PayMe＋AlipayHK＋WeChat Pay」，Airwallex 已經係當中覆蓋面最闊、門檻對中小企／初創最友善嘅選擇，所以揀咗佢做未來升級嘅目標平台（放棄埋 Stripe，因為 Stripe 官方喺香港冇原生支援 FPS／PayMe／AlipayHK，主要得信用卡同大陸版 Alipay／WeChat Pay，唔夠貼近香港學生嘅日常收款習慣）。

**開始呢個 Phase 之前要行嘅行政手續（唔關寫程式事）**：
1. 去稅務局網上登記做「商業登記證」（每年約 HK$250，一兩日內搞掂）
2. 用呢個商業登記，向 Airwallex 申請商戶戶口，等佢哋審批（通常幾日到一兩個禮拜）
3. 審批通過後，Airwallex 會發 API key／webhook 密鑰俾 Alvis，先可以開始寫程式碼

**技術影響（審批通過、攞到 API key 之後先做）**：
- `orders.paymentProvider` 由固定 `'manual_payme'` 擴展做 `'manual_payme' | 'airwallex'`，兩種方式並存（例如導師未完成 KYC 期間仍然可以用返人手核實作為後備）
- 新增 Cloud Function（暫定名 `handleAirwallexWebhook`）：接收 Airwallex 過數成功嘅 webhook 通知，驗證簽名後直接將對應 `orders.status` 轉做 `confirmed`、寫入 `entitlements`——呢條路徑唔經 `submitPaymentProof`／`confirmOrderPayment`（人手核實）嗰兩步，一收到 webhook 就即時解鎖，唔使等管理員
- 前端「落單」畫面：`airwallex` 訂單唔顯示「上傳付款截圖」嗰步，改為跳轉去 Airwallex 提供嘅收銀頁面／顯示 FPS／AlipayHK／WeChat Pay 嘅付款碼，等待期間畫面顯示「等待付款確認」，webhook 一到就自動跳轉去「已解鎖」畫面
- 手續費（2.8%／1%／3.3% 視乎付款方式）由邊個承擔（平台自行食起定係轉嫁俾導師／學生）要另外拍板，會反映喺 `admin_config/marketplaceFee` 嘅計法度
- 驗收標準：學生落單 → 揀 FPS／AlipayHK／WeChat Pay 過數 → Airwallex webhook 通知伺服器 → 幾秒內自動解鎖下載，全程唔使任何管理員介入

**同 Phase D 嘅關係**：唔阻住 Phase D 開始。Phase D 依然按原定計劃用 `manual_payme`（人手核實）先上線，等 Alvis 完成商業登記、Airwallex 審批通過之後，先做呢個 Phase D′ 做升級，兩者可以獨立咁分開時間表進行。

### Phase E — 導師分帳結算

**目標**：管理員每月可以一覽各導師嘅銷售總額，並標記已支付。

- 資料結構：`tutorPayouts`
- Cloud Functions：`markTutorPayoutPaid`
- 前端：管理後台新增「每月分帳結算表」分頁（跨導師一覽、標記已支付）
- 驗收標準：管理員可以喺月結時見到每位導師嗰個月嘅總銷售、平台抽成、應付淨額，並喺實際轉賬畀導師之後標記為已支付

### Phase F — 退款處理

**目標**：處理學生透過電郵提出嘅退款申請。

- Cloud Functions：`refundOrder`
- 前端：「我的購買記錄」頁尾加退款申請提示文字（純文字，唔連結表單）；管理後台憑訂單編號搜尋落單並執行退款
- 驗收標準：管理員憑學生電郵提供嘅訂單編號，喺後台搜尋到該筆訂單並執行退款，該筆訂單嘅 `entitlements` 被收回、`tutorPayouts` 金額同步調整
- 備註：Phase F 可以同 Phase D 一齊做（因為兩者都圍繞住 `orders` 呢個結構），亦可以留到 Phase D 喺正式環境運作一段時間、累積咗真實訂單之後先做，視乎你想點分配時間

### 建議

如果想穩陣啲，可以逐個 Phase 交俾我，每次淨係開發一個 Phase，喺 staging 測試冇問題先推正式，再開始下一個 Phase。呢個做法嘅好處係就算中途想調整某個細節（例如揀預覽頁嘅上限想改做 5 頁），都只係影響緊做緊嗰個 Phase，唔會累積太多未測試嘅改動。

準備好嘅話，下一步就可以開始實際修改 `firestore.rules`、`storage.rules`、`functions/index.js` 同前端程式碼，由 Phase A 開始。
