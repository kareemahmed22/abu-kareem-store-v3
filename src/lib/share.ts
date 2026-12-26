import { businessDetails } from "@/config/business";
import { siteConfig } from "@/config/site";

/** Title used by the native share sheet and social cards. */
export const shareTitle = `${siteConfig.legalName} — ${siteConfig.category}`;

/**
 * Ready-to-send Arabic share text: shop name, services, address, phone and
 * the site link. The link preview (banner image) comes from the page's
 * Open Graph tags when the URL is pasted into WhatsApp/Facebook.
 */
export function buildShareText(url: string): string {
  const lines = [
    `${siteConfig.legalName} ${siteConfig.category} 📡`,
    "بيع وتركيب وصيانة: رسيفرات وشاشات وأطباق وريموتات.",
  ];
  if (businessDetails.address) lines.push(`📍 ${businessDetails.address}`);
  if (businessDetails.whatsapp) {
    lines.push(`📞 0${businessDetails.whatsapp.slice(2)} (واتساب)`);
  }
  lines.push(`شوف المنتجات واطلب على واتساب: ${url}`);
  return lines.join("\n");
}

/** WhatsApp share link (recipient picker) with the ready text prefilled. */
export function whatsappShareHref(url: string): string {
  return `https://wa.me/?text=${encodeURIComponent(buildShareText(url))}`;
}
