import { readFileSync } from "node:fs";
import { join } from "node:path";

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// The bell imports its Server Actions; stub them so no server module loads.
vi.mock("@/features/technician-change-requests/actions", () => ({
  getOwnerTechnicianNotifications: vi.fn(async () => ({ owner: false, requests: [] })),
  reviewTechnicianChange: vi.fn(async () => ({ status: "success" })),
}));

import {
  DeleteTechnicianButton,
  TechnicianVisibilityButton,
} from "@/features/admin-technicians/components/technician-row-actions";
import { initialTechnicianFormState } from "@/features/admin-technicians/types";
import { OwnerNotificationBell } from "@/features/technician-change-requests/components/owner-notifications";

const action = vi.fn(async () => initialTechnicianFormState);

describe("technician row actions", () => {
  it("renders clear hide and delete buttons naming the technician", () => {
    const hide = renderToStaticMarkup(
      <TechnicianVisibilityButton action={action} technicianName="أحمد علي" isPublished isActive />,
    );
    expect(hide).toContain('aria-label="إخفاء فني «أحمد علي» من العرض"');
    expect(hide).toContain("إخفاء من العرض");

    const show = renderToStaticMarkup(
      <TechnicianVisibilityButton action={action} technicianName="أحمد علي" isPublished={false} isActive />,
    );
    expect(show).toContain('aria-label="إظهار فني «أحمد علي» في العرض"');
    expect(show).toContain("إظهار في العرض");

    const remove = renderToStaticMarkup(
      <DeleteTechnicianButton action={action} technicianName="أحمد علي" isPublished />,
    );
    expect(remove).toContain('aria-label="حذف فني «أحمد علي»"');
    expect(remove).toContain("حذف");
    // The confirmation dialog itself is closed until the button is pressed.
    expect(remove).not.toContain("احذف نهائيًا");
  });

  it("confirms by name before hiding or deleting, with the delete confirmation sent", () => {
    // Dialog content mounts in a portal on open, which static rendering
    // cannot reach, so its copy and wiring are pinned from the source (the
    // same approach as server-surface-guard.test.ts).
    const source = readFileSync(
      join(__dirname, "..", "src/features/admin-technicians/components/technician-row-actions.tsx"),
      "utf8",
    );
    expect(source).toContain("إخفاء الفني من العرض؟");
    expect(source).toContain("حذف الفني نهائيًا؟");
    expect(source).toContain("بصورته نهائيًا");
    expect(source).toContain("احذف نهائيًا");
    expect(source).toContain("إلغاء");
    expect(source).toContain('hiddenFields={{ confirm: "yes", ...(returnTo ? { returnTo } : {}) }}');
    expect(source).toContain("if (!pending) setOpen(next)");
    expect(source).toContain("cancelRef.current?.focus()");
  });
});

describe("OwnerNotificationBell in the header", () => {
  it("renders nothing before the server says the visitor is the owner", () => {
    expect(renderToStaticMarkup(<OwnerNotificationBell />)).toBe("");
  });

  it("lives in the site header on every page, not on the homepage", () => {
    const header = readFileSync(
      join(__dirname, "..", "src/components/layout/site-header.tsx"),
      "utf8",
    );
    expect(header).toContain("OwnerNotificationBell");
    const home = readFileSync(join(__dirname, "..", "src/app/(public)/page.tsx"), "utf8");
    expect(home).not.toContain("OwnerNotification");
    // The header survives navigation, so the counter refreshes per page.
    const source = readFileSync(
      join(__dirname, "..", "src/features/technician-change-requests/components/owner-notifications.tsx"),
      "utf8",
    );
    expect(source).toContain("usePathname");
    expect(source).toContain("إشعارات المالك");
  });

  it("shows the bell with a counter and approve/reject with previews", () => {
    const source = readFileSync(
      join(__dirname, "..", "src/features/technician-change-requests/components/owner-notifications.tsx"),
      "utf8",
    );
    expect(source).toContain("getOwnerTechnicianNotifications");
    expect(source).toContain("if (!notifications?.owner) return null");
    expect(source).toContain("طلبات تعديل الفنيين");
    expect(source).toContain("الصورة الحالية");
    expect(source).toContain("الصورة الجديدة");
    expect(source).toContain("النبذة الجديدة");
    expect(source).toContain("رقم التليفون");
    expect(source).toContain("موافقة ونشر");
    expect(source).toContain("رفض");
  });
});
