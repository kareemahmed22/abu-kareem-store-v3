import { formatCurrency } from "@/lib/utils/format";

import type { ProductAvailability } from "./types";

export const formatPrice = (pricePiasters: number | null) =>
  pricePiasters === null ? "اسأل عن السعر" : formatCurrency(pricePiasters / 100);

const availabilityLabels: Record<ProductAvailability, string> = {
  in_stock: "متوفر",
  out_of_stock: "غير متوفر",
  on_request: "متوفر عند الطلب",
};

export const formatAvailability = (availability: ProductAvailability | null) =>
  availability === null ? "التوفر غير محدد" : availabilityLabels[availability];

/** How a status looks. "Unavailable" must stand out, but the product stays visible. */
export const availabilityTone = (availability: ProductAvailability | null) =>
  availability === "in_stock" ? "success" : availability === "out_of_stock" ? "danger" : "neutral";
