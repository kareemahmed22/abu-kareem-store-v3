import { readFileSync } from "node:fs";
import { join } from "node:path";

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// The invitation probes the session through a Server Action; stub it.
vi.mock("@/features/auth/actions", () => ({
  getSignedInState: vi.fn(async () => ({ signedIn: false })),
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/",
}));

import {
  GMAIL_INVITE_DISMISS_DAYS,
  GmailSignInInvite,
  gmailInviteDismissed,
} from "@/features/auth/gmail-signin-invite";

const DAY = 24 * 60 * 60 * 1000;

describe("gmailInviteDismissed", () => {
  it("stays dismissed for a respectable period, then may return", () => {
    const now = 1_800_000_000_000;
    expect(gmailInviteDismissed(String(now - DAY), now)).toBe(true);
    expect(gmailInviteDismissed(String(now - (GMAIL_INVITE_DISMISS_DAYS - 1) * DAY), now)).toBe(true);
    expect(gmailInviteDismissed(String(now - GMAIL_INVITE_DISMISS_DAYS * DAY), now)).toBe(false);
    expect(gmailInviteDismissed(String(now - 90 * DAY), now)).toBe(false);
  });

  it("treats missing or broken storage as never dismissed", () => {
    expect(gmailInviteDismissed(null, Date.now())).toBe(false);
    expect(gmailInviteDismissed("", Date.now())).toBe(false);
    expect(gmailInviteDismissed("not-a-date", Date.now())).toBe(false);
  });
});

describe("GmailSignInInvite", () => {
  it("renders nothing until the visitor is known to be signed out", () => {
    expect(renderToStaticMarkup(<GmailSignInInvite />)).toBe("");
  });

  it("is homepage-only, signed-out-only, dismissible, and never a modal", () => {
    const source = readFileSync(
      join(__dirname, "..", "src/features/auth/gmail-signin-invite.tsx"),
      "utf8",
    );
    expect(source).toContain('pathname !== "/"');
    expect(source).toContain("getSignedInState");
    expect(source).toContain("gmailInviteDismissed");
    expect(source).toContain("GoogleLoginButton");
    expect(source).toContain("إغلاق دعوة التسجيل");
    expect(source).toContain("مش دلوقتي، كمّل تصفح");
    // A light card above the mobile action bar, not an overlay.
    expect(source).toContain("bottom-[calc(5.5rem+env(safe-area-inset-bottom))]");
    expect(source).not.toContain("fixed inset-0");
    // Mounted once in the shell, so it can greet the first open.
    const shell = readFileSync(
      join(__dirname, "..", "src/components/layout/site-shell.tsx"),
      "utf8",
    );
    expect(shell).toContain("GmailSignInInvite");
  });
});
