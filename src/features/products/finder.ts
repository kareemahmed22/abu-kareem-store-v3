import type { Product, ProductCategoryId } from "./types";

/**
 * "اعثر على الجهاز المناسب" — pure recommendation logic.
 * Answers are descriptive (no invented prices): budget is a relative tier
 * inside each product type, matched against a hand-tuned profile per slug.
 * Unknown products (future admin rows) still score by category alone.
 */

export const finderNeeds = ["receiver", "screen", "dish", "remote-accessory", "full-setup"] as const;
export type FinderNeed = (typeof finderNeeds)[number];

export const finderPriorities = ["quality", "simple", "signal", "multi"] as const;
export type FinderPriority = (typeof finderPriorities)[number];

export const finderBudgets = ["economy", "balanced", "best", "any"] as const;
export type FinderBudget = (typeof finderBudgets)[number];

export const finderSetups = ["have-both", "have-screen", "have-dish", "from-scratch"] as const;
export type FinderSetup = (typeof finderSetups)[number];

export type FinderAnswers = {
  need: FinderNeed;
  priority: FinderPriority;
  budget: FinderBudget;
  setup: FinderSetup;
};

export type FinderRecommendation = {
  product: Product;
  score: number;
  /** 0–100 match percentage for display. */
  match: number;
  reasons: string[];
};

type Profile = {
  /** Relative price tier inside its type: 1 economy, 2 balanced, 3 premium. */
  tier: 1 | 2 | 3;
  quality: number;
  simple: number;
  signal: number;
  multi: number;
  /** Needs a dish already installed to be useful. */
  needsDish?: boolean;
  /** Needs a screen already owned to be useful. */
  needsScreen?: boolean;
  /** Part of a from-scratch home setup. */
  setupPiece?: boolean;
};

const profiles: Record<string, Profile> = {
  "receiver-hd-mini": { tier: 1, quality: 1, simple: 3, signal: 1, multi: 0, needsDish: true, needsScreen: true, setupPiece: true },
  "receiver-full-hd-wifi": { tier: 2, quality: 2, simple: 2, signal: 1, multi: 0, needsDish: true, needsScreen: true, setupPiece: true },
  "receiver-4k": { tier: 3, quality: 3, simple: 1, signal: 1, multi: 0, needsDish: true, needsScreen: true },
  "receiver-central-dish": { tier: 2, quality: 1, simple: 2, signal: 2, multi: 1, needsScreen: true },
  "receiver-multi-satellite": { tier: 3, quality: 2, simple: 0, signal: 2, multi: 2, needsDish: true, needsScreen: true },
  "dish-70": { tier: 1, quality: 0, simple: 3, signal: 1, multi: 0, setupPiece: true },
  "dish-85": { tier: 2, quality: 0, simple: 2, signal: 3, multi: 1, setupPiece: true },
  "dish-100": { tier: 3, quality: 0, simple: 1, signal: 3, multi: 2 },
  "lnb-single": { tier: 1, quality: 0, simple: 3, signal: 2, multi: 0, needsDish: true, setupPiece: true },
  "lnb-twin-quad": { tier: 2, quality: 0, simple: 1, signal: 2, multi: 3, needsDish: true },
  "lnb-quattro-central": { tier: 3, quality: 0, simple: 0, signal: 3, multi: 3, needsDish: true },
  "cable-rg6": { tier: 1, quality: 0, simple: 2, signal: 3, multi: 1, setupPiece: true },
  "diseqc-4x1": { tier: 1, quality: 0, simple: 1, signal: 2, multi: 3, needsDish: true },
  "multiswitch-central": { tier: 3, quality: 0, simple: 0, signal: 3, multi: 3, needsDish: true },
  "f-connectors": { tier: 1, quality: 0, simple: 2, signal: 2, multi: 1, setupPiece: true },
  "satellite-finder": { tier: 2, quality: 0, simple: 1, signal: 3, multi: 0, needsDish: true },
  "dish-mount-arm": { tier: 1, quality: 0, simple: 2, signal: 2, multi: 0, needsDish: true },
  "receiver-power-adapter": { tier: 1, quality: 0, simple: 3, signal: 0, multi: 0 },
  "remote-receiver": { tier: 1, quality: 0, simple: 3, signal: 0, multi: 0 },
  "remote-tv": { tier: 1, quality: 0, simple: 3, signal: 0, multi: 0, needsScreen: true },
  "remote-universal": { tier: 2, quality: 0, simple: 2, signal: 0, multi: 3 },
  "tv-32-hd": { tier: 1, quality: 1, simple: 3, signal: 0, multi: 0, setupPiece: true },
  "tv-43-full-hd": { tier: 2, quality: 2, simple: 2, signal: 0, multi: 0, setupPiece: true },
  "tv-55-4k-smart": { tier: 3, quality: 3, simple: 2, signal: 0, multi: 1 },
  "tv-wall-mount-fixed": { tier: 1, quality: 0, simple: 2, signal: 0, multi: 0, needsScreen: true },
  "tv-wall-mount-arm": { tier: 2, quality: 0, simple: 2, signal: 0, multi: 1, needsScreen: true },
};

const needCategories: Record<FinderNeed, ProductCategoryId[]> = {
  receiver: ["receivers"],
  screen: ["screens"],
  dish: ["dishes", "accessories"],
  "remote-accessory": ["remotes", "accessories"],
  "full-setup": ["receivers", "screens", "dishes", "accessories", "remotes"],
};

const budgetTier: Record<Exclude<FinderBudget, "any">, 1 | 2 | 3> = {
  economy: 1,
  balanced: 2,
  best: 3,
};

const priorityReason: Record<FinderPriority, string> = {
  quality: "بيخدم اللي يهمك: صورة أوضح",
  simple: "سهل في الاستخدام اليومي",
  signal: "بيساعدك على إشارة أقوى وأثبت",
  multi: "ينفع لأكتر من شاشة أو جهاز",
};

const budgetReason: Record<FinderBudget, string> = {
  economy: "من أوفر الاختيارات في نوعه",
  balanced: "توازن حلو بين الإمكانيات والسعر",
  best: "من أعلى فئة في نوعه",
  any: "اختيار قوي أيًا كانت ميزانيتك",
};

function profileOf(product: Product): Profile {
  return (
    profiles[product.slug] ?? { tier: 2, quality: 1, simple: 1, signal: 1, multi: 0 }
  );
}

export function scoreProduct(product: Product, answers: FinderAnswers): FinderRecommendation {
  const profile = profileOf(product);
  const reasons: string[] = [];
  let score = 0;

  const categories = needCategories[answers.need];
  const categoryIndex = categories.indexOf(product.categoryId);
  if (answers.need === "full-setup") {
    if (profile.setupPiece) {
      score += 40;
      reasons.push("قطعة أساسية لو بتجهّز من الصفر");
    } else {
      score += 10;
    }
  } else if (categoryIndex === 0) {
    score += 40;
    reasons.push("من نفس نوع الجهاز اللي بتدوّر عليه");
  } else if (categoryIndex > 0) {
    score += 22;
    reasons.push("بيكمّل اللي عندك وبيشتغل معاه");
  }

  const priorityScore = profile[answers.priority];
  score += priorityScore * 9;
  if (priorityScore >= 2) reasons.push(priorityReason[answers.priority]);

  if (answers.budget === "any") {
    score += 12;
  } else {
    const distance = Math.abs(profile.tier - budgetTier[answers.budget]);
    score += distance === 0 ? 20 : distance === 1 ? 9 : 0;
    if (distance === 0) reasons.push(budgetReason[answers.budget]);
  }

  // Setup fit: don't push gear that needs what the customer doesn't have.
  const hasDish = answers.setup === "have-both" || answers.setup === "have-dish";
  const hasScreen = answers.setup === "have-both" || answers.setup === "have-screen";
  if (profile.needsDish && !hasDish && answers.need !== "full-setup") score -= 14;
  if (profile.needsScreen && !hasScreen && answers.need !== "full-setup") score -= 10;
  if (answers.setup === "from-scratch" && profile.setupPiece) {
    score += 8;
    if (!reasons.some((reason) => reason.includes("من الصفر")))
      reasons.push("ينفعك وانت بتبدأ من الصفر");
  }
  if (answers.setup === "have-screen" && product.categoryId === "receivers") {
    score += 6;
    reasons.push("هيشتغل على شاشتك اللي عندك");
  }
  if (answers.setup === "have-dish" && product.categoryId === "receivers") {
    score += 6;
    reasons.push("هيشتغل على الطبق اللي عندك");
  }

  if (product.availability === "in_stock") score += 4;
  if (product.availability === "out_of_stock") score -= 25;

  const match = Math.max(5, Math.min(98, Math.round(score)));
  return { product, score, match, reasons: reasons.slice(0, 3) };
}

/**
 * Top recommendations, best first. For a full setup the list is diversified
 * across categories so it reads as a shopping list, not four receivers.
 * Always returns something when the catalog is non-empty (nearest matches).
 */
export function recommendProducts(
  products: readonly Product[],
  answers: FinderAnswers,
  limit = 4,
): FinderRecommendation[] {
  const scored = products
    .map((product) => scoreProduct(product, answers))
    .sort((a, b) => b.score - a.score || a.product.name.localeCompare(b.product.name, "ar"));

  if (answers.need !== "full-setup") return scored.slice(0, limit);

  const picked: FinderRecommendation[] = [];
  const usedCategories = new Set<ProductCategoryId>();
  for (const entry of scored) {
    if (picked.length >= limit) break;
    if (usedCategories.has(entry.product.categoryId)) continue;
    usedCategories.add(entry.product.categoryId);
    picked.push(entry);
  }
  for (const entry of scored) {
    if (picked.length >= limit) break;
    if (!picked.includes(entry)) picked.push(entry);
  }
  return picked.sort((a, b) => b.score - a.score);
}

export const finderQuestions = [
  {
    id: "need",
    title: "بتدوّر على إيه؟",
    hint: "اختار أقرب حاجة للي محتاجه",
    options: [
      { value: "receiver", label: "رسيفر", hint: "عشان تشغّل القنوات" },
      { value: "screen", label: "شاشة", hint: "تلفزيون أو حامل ليه" },
      { value: "dish", label: "طبق وإشارة", hint: "طبق أو عدسة أو تقوية إشارة" },
      { value: "remote-accessory", label: "ريموت أو إكسسوار", hint: "ريموت أو سلك أو وصلات" },
      { value: "full-setup", label: "تجهيز كامل", hint: "بجهّز من الأول خالص" },
    ],
  },
  {
    id: "priority",
    title: "إيه الأهم عندك؟",
    hint: "على أساسه هنرتب لك الترشيحات",
    options: [
      { value: "quality", label: "جودة الصورة", hint: "أوضح صورة ممكنة" },
      { value: "simple", label: "البساطة", hint: "يشتغل من غير تعقيد" },
      { value: "signal", label: "إشارة ثابتة", hint: "صورة ثابتة من غير تقطيع" },
      { value: "multi", label: "أكتر من شاشة", hint: "أكتر من أوضة في نفس الوقت" },
    ],
  },
  {
    id: "budget",
    title: "ميزانيتك في حدود إيه؟",
    hint: "دي فئات تقريبية، والسعر النهائي هنقولهولك على واتساب",
    options: [
      { value: "economy", label: "اقتصادي", hint: "أوفر حاجة تنفع" },
      { value: "balanced", label: "متوسط", hint: "قيمة كويسة مقابل السعر" },
      { value: "best", label: "أفضل إمكانيات", hint: "أعلى حاجة متاحة" },
      { value: "any", label: "مش فارقة", hint: "رشّح لي الأنسب وخلاص" },
    ],
  },
  {
    id: "setup",
    title: "عندك إيه دلوقتي؟",
    hint: "عشان ما نرشّحلكش حاجة ناقصها قطعة",
    options: [
      { value: "have-both", label: "عندي طبق وشاشة", hint: "الأساسيات موجودة" },
      { value: "have-screen", label: "عندي شاشة بس", hint: "ناقصني الاستقبال" },
      { value: "have-dish", label: "عندي طبق بس", hint: "ناقصني شاشة أو رسيفر" },
      { value: "from-scratch", label: "ببدأ من الصفر", hint: "لسه ما عنديش حاجة" },
    ],
  },
] as const;
