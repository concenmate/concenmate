#!/bin/bash
# 在 Android 專案加入鏡頭、咪高峰等權限（只需在 npx cap add android 之後執行一次）。
set -e
cd "$(dirname "$0")/.."
M="android/app/src/main/AndroidManifest.xml"
[ -f "$M" ] || { echo "找不到 $M，請先執行 npx cap add android"; exit 1; }
for P in CAMERA RECORD_AUDIO MODIFY_AUDIO_SETTINGS POST_NOTIFICATIONS; do
  grep -q "android.permission.$P\"" "$M" || perl -0pi -e "s#</manifest>#    <uses-permission android:name=\"android.permission.$P\" />\n</manifest>#" "$M"
done
grep -q 'android.hardware.camera"' "$M" || perl -0pi -e 's#</manifest>#    <uses-feature android:name="android.hardware.camera" android:required="false" />\n</manifest>#' "$M"
# 推送通知：預設細圖示及顏色（v1.233.0）
grep -q 'default_notification_icon' "$M" || perl -0pi -e 's#</application>#    <meta-data android:name="com.google.firebase.messaging.default_notification_icon" android:resource="\@drawable/ic_stat_notify" />\n        <meta-data android:name="com.google.firebase.messaging.default_notification_color" android:resource="\@color/ic_launcher_background" />\n        <meta-data android:name="com.google.firebase.messaging.default_notification_channel_id" android:value="default" />\n    </application>#' "$M"
echo "已加入權限："; grep -o 'android.permission.[A-Z_]*\|android.hardware.camera"' "$M" | sort -u
