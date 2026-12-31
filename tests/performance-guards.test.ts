import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

// Guards for the performance pass: scroll jank on the owner's computer came
// from backdrop/filter blur repainting and heavy client libraries shipping
// to every public page. These keep those from creeping back.
describe("performance guards", () => {
  it("glass cards and fixed chrome carry no backdrop blur", () => {
    const globals = read("src/app/globals.css");
    const cardGlass = /@utility card-glass \{([^}]*)\}/.exec(globals)?.[1] ?? "";
    expect(cardGlass).not.toContain("backdrop-filter");
    for (const file of [
      "src/components/layout/site-header.tsx",
      "src/components/layout/mobile-action-bar.tsx",
      "src/features/auth/gmail-signin-invite.tsx",
    ]) {
      expect(read(file), file).not.toContain("backdrop-blur");
    }
  });

  it("decorative blobs use gradients, not filter blur", () => {
    for (const file of [
      "src/features/home/home-experience.tsx",
      "src/features/home/hero-section.tsx",
      "src/features/home/hero-visual.tsx",
      "src/components/shared/page-header.tsx",
    ]) {
      expect(read(file), file).not.toMatch(/blur-(2xl|3xl)/);
    }
  });

  it("public pages do not ship the Supabase client or zod for small jobs", () => {
    expect(read("src/features/visits/visit-tracker.tsx")).not.toContain("supabase/client");
    expect(read("src/lib/supabase/env.ts")).not.toMatch(/^import .*zod/m);
    const google = read("src/features/auth/google-login-button.tsx");
    expect(google).toContain('await import("@/lib/supabase/client")');
    expect(google).not.toMatch(/^import .*supabase\/client/m);
  });

  it("infinite decorative animations pause off screen", () => {
    const reveal = read("src/components/layout/scroll-reveal.tsx");
    expect(reveal).toContain("animationPlayState");
    expect(reveal).toContain("animate-ticker");
  });
});
