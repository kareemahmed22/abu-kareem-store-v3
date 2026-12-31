import { readFileSync } from "node:fs";
import { join } from "node:path";

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { DeleteProductButton } from "@/features/admin-products/components/delete-product-button";
import { initialFormState } from "@/features/admin-products/types";

const action = vi.fn(async () => initialFormState);

describe("DeleteProductButton", () => {
  it("renders a clear delete button naming the product it would delete", () => {
    const html = renderToStaticMarkup(<DeleteProductButton action={action} productName="رسيفر HD" isPublished />);
    expect(html).toContain('aria-label="حذف منتج «رسيفر HD»"');
    expect(html).toContain("حذف");
    // The confirmation dialog itself is closed until the button is pressed.
    expect(html).not.toContain("احذف نهائيًا");
  });

  it("asks for confirmation by name, warns the pictures go too, and only then confirms", () => {
    // The dialog content mounts in a portal on open, which static rendering
    // cannot reach, so its copy and wiring are pinned from the source (the
    // same approach as server-surface-guard.test.ts).
    const source = readFileSync(
      join(__dirname, "..", "src/features/admin-products/components/delete-product-button.tsx"),
      "utf8",
    );
    expect(source).toContain("حذف المنتج نهائيًا؟");
    expect(source).toContain("{productName}");
    expect(source).toContain("بصوره نهائيًا");
    expect(source).toContain("هيختفي من المتجر فورًا");
    expect(source).toContain("احذف نهائيًا");
    expect(source).toContain("إلغاء");
    // Submitting the dialog is the explicit confirmation the service demands.
    expect(source).toContain('<input type="hidden" name="confirm" value="yes" />');
    // It cannot be dismissed mid-delete, and the safe choice takes focus.
    expect(source).toContain("if (!pending) setOpen(next)");
    expect(source).toContain("cancelRef.current?.focus()");
  });
});
