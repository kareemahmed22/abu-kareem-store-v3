import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { mainNavigation } from "@/config/navigation";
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
