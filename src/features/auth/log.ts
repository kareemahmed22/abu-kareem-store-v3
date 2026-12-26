/** Where in the sign-in flow a failure happened. */
export type LoginStage = "captcha" | "sign_in" | "oauth" | "profile" | "access" | "exception";

type Details = { code?: unknown; status?: unknown; name?: unknown; reason?: unknown };

// Only short identifiers survive, so an error that carries free text (an email,
// a token, a server message) can never reach the logs through this function.
const identifier = /^[A-Za-z0-9_.-]{1,64}$/;

const safe = (value: unknown) =>
  typeof value === "string" && identifier.test(value) ? value : null;

/** The structured record for one failed sign-in. Holds codes only, never input. */
export function loginFailureRecord(stage: LoginStage, details: Details = {}) {
  return {
    event: "auth.login_failed",
    stage,
    code: safe(details.code),
    status: typeof details.status === "number" ? details.status : null,
    name: safe(details.name),
    reason: safe(details.reason),
  } as const;
}

/**
 * Writes one JSON line to the server log (Netlify function logs). The browser
 * still only sees the Arabic message. Never pass the form data, the email or a
 * session here.
 */
export function logLoginFailure(stage: LoginStage, details: Details = {}) {
  console.error(JSON.stringify(loginFailureRecord(stage, details)));
}
