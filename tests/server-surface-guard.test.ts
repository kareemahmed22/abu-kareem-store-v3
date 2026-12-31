import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * Everything the browser can call directly: Server Actions, Route Handlers and
 * protected pages. Adding to this surface must be a conscious, reviewed choice,
 * so these tests fail until the allowlists below are updated deliberately.
 */
const root = join(__dirname, "..", "src");

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : [path];
  });
}
const rel = (path: string) => relative(join(__dirname, ".."), path).replaceAll("\\", "/");
const sources = files(root).filter((path) => /\.(ts|tsx)$/.test(path));

describe("server surface", () => {
  it("has exactly the reviewed Server Action modules and exports", () => {
    const actionFiles = sources.filter((path) =>
      /^\s*(["'])use server\1/.test(readFileSync(path, "utf8")),
    );
    expect(actionFiles.map(rel).sort()).toEqual([
      "src/features/admin-accounts/actions.ts",
      "src/features/admin-products/actions.ts",
      "src/features/admin-technicians/actions.ts",
      "src/features/auth/actions.ts",
      "src/features/technician-change-requests/actions.ts",
      "src/features/technician-self/actions.ts",
    ]);

    const exportsOf = (file: string) => {
      const source = readFileSync(join(__dirname, "..", file), "utf8");
      expect(source, file).not.toMatch(/export\s+(const|let|default)/);
      return [...source.matchAll(/export\s+(?:async\s+)?function\s+(\w+)/g)].map((match) => match[1]);
    };
    // signIn and signOut change only the caller's own session; getSignedInState
    // is the Gmail invitation's claims-only probe and returns no data.
    expect(exportsOf("src/features/auth/actions.ts").sort()).toEqual([
      "getSignedInState",
      "signIn",
      "signOut",
    ]);
    // Phase 04C: catalog administration. Each one is checked below.
    expect(exportsOf("src/features/admin-products/actions.ts").sort()).toEqual([
      "abandonImageUpload",
      "createProduct",
      "deleteProduct",
      "finalizeImageUpload",
      "requestImageUpload",
      "updateProduct",
      "updateProductImages",
    ]);
  });

  it("has exactly the reviewed account Server Actions, each starting with the owner check", () => {
    const source = readFileSync(join(root, "features", "admin-accounts", "actions.ts"), "utf8");
    expect(source).not.toMatch(/export\s+(const|let|default)/);
    expect([...source.matchAll(/export\s+(?:async\s+)?function\s+(\w+)/g)].map((match) => match[1]).sort()).toEqual([
      "grantAdmin",
      "grantTechnician",
      "updateAccountAccess",
    ]);
    expect(source).toMatch(/await requirePermission\("accounts:manage", "\/admin"\)/);
    const bodies = source.split(/export\s+async\s+function\s+/).slice(1);
    expect(bodies).toHaveLength(3);
    for (const body of bodies) {
      const firstAwait = body.slice(body.indexOf("{")).match(/await\s+(\w+)\(/);
      expect(firstAwait?.[1]).toBe("ownerClient");
    }
  });

  it("has exactly the reviewed technician Server Actions, each starting with the admin check", () => {
    const source = readFileSync(join(root, "features", "admin-technicians", "actions.ts"), "utf8");
    expect(source).not.toMatch(/export\s+(const|let|default)/);
    expect([...source.matchAll(/export\s+(?:async\s+)?function\s+(\w+)/g)].map((match) => match[1]).sort()).toEqual([
      "abandonTechnicianPhotoUpload",
      "createTechnician",
      "deleteTechnician",
      "deleteTechnicianPhoto",
      "finalizeTechnicianPhotoUpload",
      "requestTechnicianPhotoUpload",
      "setTechnicianVisibility",
      "updateTechnician",
    ]);
    expect(source).toMatch(/await requirePermission\("technicians:manage", "\/admin"\)/);
    const bodies = source.split(/export\s+async\s+function\s+/).slice(1);
    expect(bodies).toHaveLength(8);
    for (const body of bodies) {
      const firstAwait = body.slice(body.indexOf("{")).match(/await\s+(\w+)\(/);
      expect(firstAwait?.[1]).toBe("adminClient");
    }
  });

  it("has exactly the reviewed technician self Server Actions, each starting with the technician check", () => {
    const source = readFileSync(join(root, "features", "technician-self", "actions.ts"), "utf8");
    expect(source).not.toMatch(/export\s+(const|let|default)/);
    expect([...source.matchAll(/export\s+(?:async\s+)?function\s+(\w+)/g)].map((match) => match[1]).sort()).toEqual([
      "abandonOwnTechnicianPhotoUpload",
      "cancelOwnTechnicianChange",
      "deleteOwnTechnicianPhoto",
      "finalizeOwnTechnicianPhotoUpload",
      "requestOwnTechnicianPhotoUpload",
      "updateOwnTechnician",
    ]);
    expect(source).toMatch(/await requirePermission\("technician:self", "\/technician"\)/);
    const bodies = source.split(/export\s+async\s+function\s+/).slice(1);
    expect(bodies).toHaveLength(6);
    for (const body of bodies) {
      const firstAwait = body.slice(body.indexOf("{")).match(/await\s+(\w+)\(/);
      expect(firstAwait?.[1]).toBe("technicianClient");
    }
  });

  it("has exactly the reviewed owner-review Server Actions, owner-only", () => {
    const source = readFileSync(
      join(root, "features", "technician-change-requests", "actions.ts"),
      "utf8",
    );
    expect(source).not.toMatch(/export\s+(const|let|default)/);
    expect([...source.matchAll(/export\s+(?:async\s+)?function\s+(\w+)/g)].map((match) => match[1]).sort()).toEqual([
      "getOwnerTechnicianNotifications",
      "reviewTechnicianChange",
    ]);
    // The bell probe answers owner:false to everyone else instead of
    // redirecting off the homepage; reviewing demands the owner permission.
    expect(source).toMatch(/hasPermission\(session\.user, "technician-changes:review"\)/);
    expect(source).toMatch(/await requirePermission\("technician-changes:review", "\/admin"\)/);
  });

  it("makes every catalog Server Action authorise an active admin before doing anything", () => {
    const source = readFileSync(join(root, "features", "admin-products", "actions.ts"), "utf8");
    // The shared guard demands the admin-only permission, read from the database.
    expect(source).toMatch(/await requirePermission\("catalog:manage", "\/admin"\)/);

    const bodies = source.split(/export\s+async\s+function\s+/).slice(1);
    expect(bodies).toHaveLength(7);
    for (const body of bodies) {
      const name = body.slice(0, body.indexOf("("));
      // The first awaited call of the function is the guard: nothing runs before it.
      const firstAwait = body.slice(body.indexOf("{")).match(/await\s+(\w+)\(/);
      expect(firstAwait?.[1], `${name} starts with adminClient()`).toBe("adminClient");
    }
  });

  it("makes every account admin page and layout demand the owner-only permission", () => {
    const dir = join(root, "app", "(auth)", "admin", "accounts");
    const guarded = files(dir).filter((path) => /(page|layout)\.tsx$/.test(path));
    expect(guarded.length).toBeGreaterThanOrEqual(2);
    for (const path of guarded) {
      expect(readFileSync(path, "utf8"), rel(path)).toMatch(
        /await requirePermission\("accounts:manage"/,
      );
    }
  });

  it("has no Route Handlers besides the Google auth callback, and no middleware", () => {
    const handlers = files(root).filter((path) => /(^|\/)route\.(ts|js)$/.test(rel(path)));
    // The one handler exchanges the OAuth code for a session; anything else
    // must be reviewed here before it ships.
    expect(handlers.map(rel)).toEqual(["src/app/auth/callback/route.ts"]);
    expect(files(root).filter((path) => /(^|\/)middleware\.(ts|js)$/.test(rel(path)))).toEqual([]);
  });

  it("makes every protected page call requirePermission itself", () => {
    const pages = files(join(root, "app", "(auth)")).filter((path) => path.endsWith("page.tsx"));
    // Login and reset-password are public by design; everything else is protected.
    const protectedPages = pages.filter(
      (path) => !path.includes(join("(auth)", "login")) && !path.includes(join("(auth)", "reset-password")),
    );
    expect(protectedPages.map(rel).sort()).toEqual([
      "src/app/(auth)/account/page.tsx",
      "src/app/(auth)/admin/accounts/page.tsx",
      "src/app/(auth)/admin/page.tsx",
      "src/app/(auth)/admin/products/[id]/page.tsx",
      "src/app/(auth)/admin/products/new/page.tsx",
      "src/app/(auth)/admin/products/page.tsx",
      "src/app/(auth)/admin/technicians/[id]/page.tsx",
      "src/app/(auth)/admin/technicians/new/page.tsx",
      "src/app/(auth)/admin/technicians/page.tsx",
      "src/app/(auth)/technician/page.tsx",
    ]);
    for (const page of protectedPages) {
      expect(readFileSync(page, "utf8"), rel(page)).toMatch(/await requirePermission\(/);
    }
    // Catalog administration needs the admin-only permission, not just any session.
    for (const page of protectedPages.filter((path) => path.includes(join("admin", "products")))) {
      expect(readFileSync(page, "utf8"), rel(page)).toMatch(/await requirePermission\("catalog:manage"/);
    }
  });

  it("makes every technician admin page and layout demand the admin-only permission", () => {
    const dir = join(root, "app", "(auth)", "admin", "technicians");
    const guarded = files(dir).filter((path) => /(page|layout)\.tsx$/.test(path));
    expect(guarded.length).toBeGreaterThanOrEqual(4);
    for (const path of guarded) {
      expect(readFileSync(path, "utf8"), rel(path)).toMatch(/await requirePermission\("technicians:manage"/);
    }
  });

  it("makes the technician self page demand the technician-only permission", () => {
    const source = readFileSync(join(root, "app", "(auth)", "technician", "page.tsx"), "utf8");
    expect(source).toMatch(/await requirePermission\("technician:self", "\/technician"\)/);
  });

  it("keeps secret keys out of the source", () => {
    for (const path of sources) {
      expect(readFileSync(path, "utf8"), rel(path)).not.toMatch(/SERVICE_ROLE|sb_secret_[A-Za-z0-9]/);
    }
  });
});
