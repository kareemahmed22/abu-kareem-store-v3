import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { mainNavigation } from "@/config/navigation";
import { TechnicianCardAdminActions } from "@/features/admin-technicians/components/technician-card-admin-actions";
import { TechnicianCard } from "@/features/technicians/components/technician-card";
import { TechnicianContact } from "@/features/technicians/components/technician-contact";
import type { Technician } from "@/features/technicians/types";

const technician: Technician = {
  id: "1",
  slug: "ahmed-ali",
  name: "أحمد علي",
  phone: "01148054555",
  whatsapp: "01012345678",
  description: "فني استقبال",
  specialties: ["استقبال القنوات", "صيانة الدش"],
  serviceAreas: ["القاهرة"],
  photoUrl: null,
};

describe("TechnicianContact", () => {
  it("shows a call link and a WhatsApp link, both built from the stored numbers", () => {
    const html = renderToStaticMarkup(<TechnicianContact technician={technician} />);
    expect(html).toContain('href="tel:+201148054555"');
    expect(html).toContain('href="https://wa.me/201012345678?text=');
    expect(html).toContain('rel="noreferrer"');
    expect(html).toContain('target="_blank"');
  });

  it("shows no WhatsApp button when there is no WhatsApp number", () => {
    const html = renderToStaticMarkup(<TechnicianContact technician={{ ...technician, whatsapp: null }} />);
    expect(html).toContain("tel:+201148054555");
    expect(html).not.toContain("wa.me");
    expect(html).not.toContain("واتساب");
  });

  it("renders nothing, not a dead button, when a number is malformed", () => {
    expect(renderToStaticMarkup(<TechnicianContact technician={{ ...technician, phone: "javascript:alert(1)", whatsapp: "x" }} />)).toBe("");
  });

  it("never emits a malformed link for a bad phone but a good WhatsApp number", () => {
    const html = renderToStaticMarkup(<TechnicianContact technician={{ ...technician, phone: "123" }} />);
    expect(html).not.toContain("tel:");
    expect(html).toContain("wa.me/201012345678");
  });
});

describe("TechnicianCard", () => {
  it("shows the name, tags, description and a details link by slug", () => {
    const html = renderToStaticMarkup(<TechnicianCard technician={technician} />);
    expect(html).toContain("أحمد علي");
    expect(html).toContain("استقبال القنوات");
    expect(html).toContain("صيانة الدش");
    expect(html).toContain("القاهرة");
    expect(html).toContain("فني استقبال");
    expect(html).toContain('href="/technicians/ahmed-ali"');
  });

  it("shows a placeholder avatar (the initial) rather than a broken image", () => {
    const html = renderToStaticMarkup(<TechnicianCard technician={technician} />);
    expect(html).not.toContain("<img");
  });

  it("shows the photo when there is one", () => {
    const html = renderToStaticMarkup(
      <TechnicianCard technician={{ ...technician, photoUrl: "https://storage.test/photo.jpg?token=x" }} />,
    );
    expect(html).toContain("<img");
    expect(html).toContain("صورة أحمد علي");
  });

  it("does not leak admin-only fields", () => {
    const html = renderToStaticMarkup(
      <TechnicianCard technician={{ ...technician, is_published: false, sort_order: 9 } as unknown as Technician} />,
    );
    expect(html).not.toMatch(/is_published|sort_order|مسودة/);
  });
});

describe("navigation", () => {
  it("links the technicians directory once", () => {
    expect(mainNavigation.filter((item) => item.href === "/technicians")).toEqual([{ href: "/technicians", label: "الفنيين" }]);
  });
});

describe("TechnicianCard manager controls", () => {
  it("shows no management controls or status by default (visitor view)", () => {
    const html = renderToStaticMarkup(<TechnicianCard technician={technician} />);
    expect(html).not.toContain("تعديل");
    expect(html).not.toContain("إخفاء");
    expect(html).not.toContain("حذف");
    expect(html).not.toContain("مخفي من العرض");
    expect(html).toContain("شوف التفاصيل");
  });

  it("renders the admin bar and status when the manager view passes them", () => {
    const html = renderToStaticMarkup(
      <TechnicianCard
        technician={technician}
        adminStatus="مخفي من العرض"
        adminActions={<div>أزرار إدارة</div>}
      />,
    );
    expect(html).toContain("مخفي من العرض");
    expect(html).toContain("أزرار إدارة");
    // A hidden record has no public page: no dead details link.
    expect(html).not.toContain("شوف التفاصيل");
    expect(html).not.toContain('href="/technicians/ahmed-ali"');
  });
});

describe("TechnicianCardAdminActions", () => {
  const action = async () => ({ status: "idle" as const });

  it("links edit straight to the admin form and offers hide and delete", () => {
    const html = renderToStaticMarkup(
      <TechnicianCardAdminActions
        technicianId="00000000-0000-4000-8000-0000000000b1"
        technicianName="أحمد علي"
        isPublished
        isActive
        visibilityAction={action}
        deleteAction={action}
      />,
    );
    expect(html).toContain(
      'href="/admin/technicians/00000000-0000-4000-8000-0000000000b1?from=technicians"',
    );
    expect(html).toContain("تعديل");
    expect(html).toContain("إخفاء");
    expect(html).toContain("حذف");
    expect(html).toContain('aria-label="إخفاء فني «أحمد علي» من العرض"');
    expect(html).toContain('aria-label="حذف فني «أحمد علي»"');
  });

  it("offers show instead of hide for a hidden technician", () => {
    const html = renderToStaticMarkup(
      <TechnicianCardAdminActions
        technicianId="00000000-0000-4000-8000-0000000000b1"
        technicianName="أحمد علي"
        isPublished={false}
        isActive
        visibilityAction={action}
        deleteAction={action}
      />,
    );
    expect(html).toContain("إظهار");
    expect(html).toContain('aria-label="إظهار فني «أحمد علي» في العرض"');
  });
});
