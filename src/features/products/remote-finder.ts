import type { Product } from "./types";

/**
 * Smart Remote Finder: pure recommendation logic.
 *
 * Honesty rule: we never claim a specific model is guaranteed compatible.
 * Matching is by device type and brand mentions in the shop's own product
 * copy, and every result tells the customer to confirm the model on
 * WhatsApp before buying.
 */

export type RemoteDeviceType = "tv" | "receiver";
export type RemoteCondition = "lost" | "broken";

export type RemoteBrand = {
  id: string;
  label: string;
  /** Spellings that may appear in product names/descriptions. */
  aliases: readonly string[];
};

export const tvBrands: readonly RemoteBrand[] = [
  { id: "samsung", label: "سامسونج", aliases: ["سامسونج", "samsung"] },
  { id: "lg", label: "LG", aliases: ["lg", "إل جي"] },
  { id: "toshiba", label: "توشيبا", aliases: ["توشيبا", "toshiba"] },
  { id: "sony", label: "سوني", aliases: ["سوني", "sony"] },
  { id: "sharp", label: "شارب", aliases: ["شارب", "sharp"] },
  { id: "tcl", label: "TCL", aliases: ["tcl"] },
  { id: "hisense", label: "هايسنس", aliases: ["هايسنس", "hisense"] },
  { id: "unionaire", label: "يونيون إير", aliases: ["يونيون إير", "يونيون اير", "unionaire"] },
  { id: "tornado", label: "تورنيدو", aliases: ["تورنيدو", "tornado"] },
  { id: "fresh", label: "فريش", aliases: ["فريش", "fresh"] },
  { id: "jac", label: "جاك", aliases: ["جاك", "jac"] },
  { id: "grouhy", label: "جروهي", aliases: ["جروهي", "grouhy"] },
];

export const receiverBrands: readonly RemoteBrand[] = [
  { id: "starsat", label: "ستار سات", aliases: ["ستار سات", "ستارسات", "starsat", "star sat"] },
  { id: "humax", label: "هيوماكس", aliases: ["هيوماكس", "humax"] },
  { id: "truman", label: "ترومان", aliases: ["ترومان", "truman"] },
  { id: "senator", label: "سيناتور", aliases: ["سيناتور", "senator"] },
  { id: "qumax", label: "كيوماكس", aliases: ["كيوماكس", "qumax"] },
  { id: "tiger", label: "تايجر", aliases: ["تايجر", "tiger"] },
  { id: "astro", label: "أسترو", aliases: ["أسترو", "استرو", "astro"] },
  { id: "premium", label: "بريميوم", aliases: ["بريميوم", "premium"] },
];

export function brandsFor(deviceType: RemoteDeviceType): readonly RemoteBrand[] {
  return deviceType === "tv" ? tvBrands : receiverBrands;
}

export type RemoteFinderAnswers = {
  deviceType: RemoteDeviceType;
  /** Brand id from the lists above, or "other" when not listed. */
  brandId: string;
  /** Free-text model, optional. */
  model?: string;
  condition: RemoteCondition;
};

export type RemoteRecommendation = {
  product: Product;
  score: number;
  reasons: string[];
};

type RemoteKind = "tv" | "receiver" | "universal" | "unknown";

function productText(product: Product): string {
  const specs = (product.specs ?? []).map((spec) => `${spec.label} ${spec.value}`).join(" ");
  return `${product.name} ${product.description ?? ""} ${specs}`.toLowerCase();
}

/** Classify a remote product from the shop's own copy. */
export function remoteKind(product: Product): RemoteKind {
  const text = productText(product);
  if (/متعدد|شامل|universal|أكتر من جهاز|اكتر من جهاز/.test(text)) return "universal";
  const mentionsTv = /شاشة|شاشات|تلفزيون|\btv\b/.test(text);
  const mentionsReceiver = /رسيفر|ريسيفر|receiver/.test(text);
  if (mentionsTv && !mentionsReceiver) return "tv";
  if (mentionsReceiver && !mentionsTv) return "receiver";
  return "unknown";
}

export function recommendRemotes(
  products: readonly Product[],
  answers: RemoteFinderAnswers,
  limit = 4,
): RemoteRecommendation[] {
  const brand = brandsFor(answers.deviceType).find((entry) => entry.id === answers.brandId);
  const deviceLabel = answers.deviceType === "tv" ? "شاشة" : "رسيفر";

  return products
    .filter((product) => product.categoryId === "remotes")
    .map((product) => {
      const kind = remoteKind(product);
      const text = productText(product);
      const reasons: string[] = [];
      let score = 0;

      if (brand && brand.aliases.some((alias) => text.includes(alias.toLowerCase()))) {
        score += 50;
        reasons.push(`مذكور في وصفه إنه غالبًا متوافق مع ${brand.label}`);
      }
      if (kind === answers.deviceType) {
        score += 40;
        reasons.push(`ريموت ${deviceLabel} بديل، وهو نفس نوع جهازك`);
      } else if (kind === "universal") {
        score += 25;
        reasons.push("ريموت متعدد بيشتغل على أكتر من جهاز بعد ضبطه على نوع الجهاز");
      } else if (kind === "unknown") {
        score += 5;
      } else {
        score -= 30;
      }

      if (product.availability === "in_stock") score += 5;
      else if (product.availability === "on_request") score += 2;
      else if (product.availability === "out_of_stock") score -= 15;

      if (answers.condition === "lost") {
        reasons.push("بديل جاهز لو الريموت الأصلي ضاع");
      }
      reasons.push("ابعت الموديل واتساب للتأكيد قبل ما تشتري");

      return { product, score, reasons };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

/** WhatsApp order message carrying the customer's device details. */
export function remoteOrderMessage(
  productName: string,
  answers: RemoteFinderAnswers,
): string {
  const deviceLabel = answers.deviceType === "tv" ? "شاشة" : "رسيفر";
  const brand = brandsFor(answers.deviceType).find((entry) => entry.id === answers.brandId);
  const brandPart = brand ? ` ${brand.label}` : "";
  const model = answers.model?.trim();
  const modelPart = model ? ` موديل ${model}` : "";
  const conditionPart = answers.condition === "lost" ? "والريموت الأصلي ضاع" : "والريموت الأصلي عطلان";
  return `أهلًا محل أبو كريم، عندي ${deviceLabel}${brandPart}${modelPart} ${conditionPart}. الموقع رشّح لي «${productName}»، هل هو متوافق مع جهازي؟ وعاوز أعرف سعره.`;
}

/** WhatsApp message when the customer's brand is not in the list. */
export function remoteUnknownBrandMessage(answers: RemoteFinderAnswers): string {
  const deviceLabel = answers.deviceType === "tv" ? "شاشة" : "رسيفر";
  const model = answers.model?.trim();
  const modelPart = model ? ` موديل ${model}` : "";
  const conditionPart = answers.condition === "lost" ? "والريموت الأصلي ضاع" : "والريموت الأصلي عطلان";
  return `أهلًا محل أبو كريم، عندي ${deviceLabel}${modelPart} ${conditionPart} ومش لاقي ماركتي في الموقع. إيه الريموت المتوافق مع جهازي؟`;
}
