import "server-only";

/**
 * Automatic back-in-stock email through Brevo's free tier (REST, no SDK).
 * Brevo lets a single sender email be verified for free (300 emails/day)
 * without owning a domain.
 *
 * Configuration is environment-only and optional:
 *   BREVO_API_KEY           server secret from brevo.com (never NEXT_PUBLIC_)
 *   STOCK_ALERT_FROM_EMAIL  the verified sender email in Brevo
 *   STOCK_ALERT_FROM_NAME   optional sender display name
 * Without the key or the sender email nothing is sent and nothing breaks:
 * alerts stay pending and the admin can still WhatsApp customers who left
 * a phone.
 */

const DEFAULT_FROM_NAME = "محل أبو كريم";

function senderFromEnv(env: Record<string, string | undefined>) {
  const raw = env.STOCK_ALERT_FROM_EMAIL?.trim();
  if (!raw) return null;
  // Tolerate a "Name <email>" value even though the name has its own variable.
  const formatted = raw.match(/^(.*?)\s*<\s*([^<>\s]+@[^<>\s]+)\s*>$/);
  const email = formatted?.[2] ?? raw;
  if (!/^[^\s@]+@[^\s@]+$/.test(email)) return null;
  const name =
    env.STOCK_ALERT_FROM_NAME?.trim() || formatted?.[1]?.trim() || DEFAULT_FROM_NAME;
  return { name, email };
}

export function stockAlertEmailConfigured(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return Boolean(env.BREVO_API_KEY?.trim()) && senderFromEnv(env) !== null;
}

export async function sendStockAlertEmail(
  input: { to: string; subject: string; text: string; html: string },
  options: { env?: Record<string, string | undefined>; fetchFn?: typeof fetch } = {},
): Promise<boolean> {
  const env = options.env ?? process.env;
  const apiKey = env.BREVO_API_KEY?.trim();
  const sender = senderFromEnv(env);
  if (!apiKey || !sender) return false;
  const fetchFn = options.fetchFn ?? fetch;
  try {
    const response = await fetchFn("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "api-key": apiKey,
        accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        sender,
        to: [{ email: input.to }],
        subject: input.subject,
        textContent: input.text,
        htmlContent: input.html,
      }),
    });
    if (!response.ok) {
      console.error("[stock-alerts] email send failed", { status: response.status });
      return false;
    }
    return true;
  } catch (error) {
    console.error("[stock-alerts] email send error", {
      message: error instanceof Error ? error.message : "unknown",
    });
    return false;
  }
}
