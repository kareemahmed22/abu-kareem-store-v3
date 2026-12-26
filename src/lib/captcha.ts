// hCaptcha site keys are UUIDs (hCaptcha's public test key is one too).
const siteKeyPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The PUBLIC hCaptcha site key, or null when it is missing or malformed.
 * Referenced statically so Next.js inlines it at build time: change it in Netlify,
 * then redeploy. The hCaptcha secret is configured only in the Supabase dashboard
 * (Authentication > Attack Protection) and never belongs in this app.
 */
export function getHcaptchaSiteKey(): string | null {
  const key = process.env.NEXT_PUBLIC_HCAPTCHA_SITE_KEY?.trim();
  return key && siteKeyPattern.test(key) ? key : null;
}
