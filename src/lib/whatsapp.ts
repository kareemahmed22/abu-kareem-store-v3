import { businessDetails } from "@/config/business";

/** wa.me link to the shop with a prefilled message; null when no number is set. */
export function shopWhatsappHref(message: string): string | null {
  if (!businessDetails.whatsapp) return null;
  return `https://wa.me/${businessDetails.whatsapp}?text=${encodeURIComponent(message)}`;
}

export function shopPhoneHref(): string | null {
  return businessDetails.phone ? `tel:${businessDetails.phone}` : null;
}

/** Display form of the shop number: 0114 805 4555. */
export function formatShopPhone(): string | null {
  const digits = businessDetails.whatsapp;
  if (!digits || digits.length !== 12) return businessDetails.phone;
  const local = `0${digits.slice(2)}`;
  return `${local.slice(0, 4)} ${local.slice(4, 7)} ${local.slice(7)}`;
}
