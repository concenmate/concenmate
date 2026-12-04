# ConcenMate 自動化測試

用 Playwright（Microsoft 出品嘅免費測試工具）自動開兩個瀏覽器扮兩個學生，
喺 **Staging（concenmate-dev）** 照劇本測試溫習室。唔會掂到正式站資料。

## 第一次安裝（只需做一次）

```
cd ~/Desktop/concenmate-app/tests/e2e
npm install
npx playwright install chromium
npx playwright install webkit
cp .env.example .env
open -e .env
```
喺打開咗嘅 `.env` 入面填返兩個 Staging 測試帳戶嘅帳號 ID 同密碼，儲存。

## 每次測試

```
cd ~/Desktop/concenmate-app/tests/e2e
npm test
```
- 全部通過會見到 ✓
- 有問題會見到 ✘ 同埋邊一步失敗
- 想睇詳細報告（連截圖同錄影）：`npm run report`
- 想親眼睇住佢自動操作：`npm run test:watch`

## 測試內容
- `tests/room.spec.js`：視訊溫習室入房、連線、開鏡頭、離開、重新入房
- `tests/privacy.spec.js`：其他用戶讀唔到私人資料，但睇到公開資料卡
- `tests/social.spec.js`：加好友、接受邀請、私訊、移除好友（行完會還原返唔係好友）
- `tests/gacha.spec.js`：扭蛋扣分及抽貼紙（學生A 要有 30 PTS 以上先會測試完整抽獎；唔夠分就只測試「分數不足會被拒絕」）
- `tests/layout.spec.js`：版面檢查——用 Android 細手機（Samsung）、iPhone SE、iPhone 15、Android（Pixel）、iPad、電腦（Chrome 及 Safari）七種尺寸；iPhone／iPad／電腦 Safari 用真正嘅 Safari 引擎（WebKit），中英文各一次打開主頁，自動檢查空白按鈕、文字被遮住、畫面可以左右捲、手機版大片空白等問題；截圖放喺 `test-results/layout/`
- `tests/layout-app.spec.js`：登入後版面檢查——用學生 A 登入，7 種尺寸逐個打開主頁、溫習室大廳、疑難解答區、會員、扭蛋機、排行榜、書伴廣場、溫習日記、我的帳戶、學生身份驗證，檢查空白按鈕、伸出畫面被切走、可以左右捲等問題；截圖放喺 `test-results/layout-app/`
- `tests/account.spec.js`：唔可以自己改驗證狀態、身份、分數等；已驗證帳戶重寄驗證信會回覆「已經驗證過」
- `tests/tutor.spec.js`：導師功能——頁面結構完整（讀書日記卡、導師頁、管理教材）、教材中心撳導師會顯示資料、瀏覽次數只可以加 1、學生唔可以申請廣告或者睇收費記錄；`.env` 有填 `TEST_TUTOR_ID`／`TEST_TUTOR_PASSWORD` 先會再測試導師嘅管理教材（切換科目唔會閃舊課題）

- 網站嘅確認視窗（v1.227.8 起改用自製視窗 `appConfirm`）喺測試登入時會自動當作撳「確定」（見 `tests/helpers.js` 嘅 `login()`）
- Study with me 直播暫時未有自動測試（要用真鏡頭），改用人手測試：管理員開播、另一帳戶觀看、留言、刪除及封鎖

## 只行其中一個測試
```
npx playwright test tests/social.spec.js
```
只檢查版面：
```
npx playwright test tests/layout.spec.js tests/layout-app.spec.js
open test-results
```
（截圖每次行測試都會自動清走舊嘅、換過新嘅，唔使手動刪除。想保留某張就複製去其他資料夾。）

## 註冊流程點解冇自動測試？
每次註冊都會真係寄一封驗證信，用掉 EmailJS 每月 200 封嘅免費額度，所以註冊流程仍然用人手測試。
