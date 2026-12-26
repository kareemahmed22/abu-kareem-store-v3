/**
 * Where Google sign-in returns to. `next` is user input, so it is carried
 * through the callback and re-validated there against the role
 * (`destinationAfterLogin`); here it is only kept when it is a plain internal
 * path, so the callback URL itself can never point off-site.
 */
export function googleCallbackUrl(origin: string, next?: string | null): string {
  const url = new URL("/auth/callback", origin);
  if (next && /^\/[a-z0-9/_-]*$/i.test(next)) url.searchParams.set("next", next);
  return url.toString();
}
