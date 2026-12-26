/**
 * Anonymous visit counting, kept deliberately light: a random visitor id the
 * browser made for itself, the path, and nothing else. No IP, no fingerprint,
 * no account link. One row per page per browser session.
 */

export const VISITOR_ID_KEY = "abu-kareem-visitor-id";
export const SESSION_PATHS_KEY = "abu-kareem-session-paths";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** The stored visitor id, or null when missing/corrupt (caller mints a new one). */
export function validVisitorId(value: unknown): string | null {
  return typeof value === "string" && uuidPattern.test(value) ? value : null;
}

/**
 * Only the path is stored: query strings and hashes are dropped so nothing
 * personal (a search term, a token) can ride along. Returns null for anything
 * that is not a plain internal path.
 */
export function normalizeVisitPath(pathname: unknown): string | null {
  if (typeof pathname !== "string") return null;
  const path = pathname.split(/[?#]/, 1)[0] ?? "";
  if (!path.startsWith("/") || path.length > 200) return null;
  return path;
}

/** Paths already counted in this browser session, from sessionStorage JSON. */
export function parseSessionPaths(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === "string").slice(0, 100);
  } catch {
    return [];
  }
}

/** Count a page once per session, and never when the browser asks not to be tracked. */
export function shouldCountVisit(input: {
  pathname: unknown;
  sessionPaths: readonly string[];
  doNotTrack?: string | null;
}): string | null {
  if (input.doNotTrack === "1" || input.doNotTrack === "yes") return null;
  const path = normalizeVisitPath(input.pathname);
  if (!path || input.sessionPaths.includes(path)) return null;
  return path;
}
