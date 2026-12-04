# ConcenMate · Firestore Rules 自動測試

喺你部 Mac 入面開一個「模擬 Firestore」（emulator），用假帳戶（alice、bob、admin1、carol）
逐條試 `concenmate/firestore.rules`：「學生讀唔讀到別人電郵？」「可唔可以自己加分？」等等。
**完全唔會掂到 Staging 或正式網站嘅資料。**

## 第一次設定（只做一次）

1. 安裝 Java 21（Firebase 模擬器需要）：
   - 開 https://adoptium.net/temurin/releases/?os=mac&version=21
   - 揀 macOS、**.pkg**，Apple 晶片（M1/M2/M3/M4）揀 aarch64，Intel 揀 x64
   - 下載後雙擊安裝
   - 開新 Terminal 打 `java -version`，見到 `21` 即成功
2. 安裝測試工具：
   ```
   cd ~/Desktop/concenmate-app/tests/rules
   npm install
   ```

## 每次改完 firestore.rules 之後

```
cd ~/Desktop/concenmate-app/tests/rules
npm test
```

- 第一次行會自動下載模擬器（約 1 分鐘）
- 最後見到 `# fail 0` 即全部通過
- 有 `not ok` 嘅話，影相俾 Claude 睇

測試內容見 `tests/firestore-rules.test.mjs`。
