// Staging 由 Cloudflare Access 鎖住：測試瀏覽器向 Staging 網址發出的請求，
// 自動加上服務權杖（Service token），只加去 Staging，不會傳去 Firebase 等其他網站。
const STAGING_URL = process.env.STAGING_URL || 'https://staging.concenmate.com/';

async function useStagingAccess(context) {
  const id = process.env.CF_ACCESS_CLIENT_ID;
  const secret = process.env.CF_ACCESS_CLIENT_SECRET;
  if (!id || !secret || id.includes('請填')) return; // 未設定就照舊（例如 Staging 未加門口驗證）
  const origin = new URL(STAGING_URL).origin;
  await context.route(origin + '/**', (route) => route.continue({
    headers: { ...route.request().headers(), 'CF-Access-Client-Id': id, 'CF-Access-Client-Secret': secret },
  }));
}

module.exports = { useStagingAccess };
