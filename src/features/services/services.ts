import { type LucideIcon, RefreshCw, SatelliteDish, Signal, Truck, Wrench } from "lucide-react";

export type ServiceId =
  | "receiver-maintenance"
  | "receiver-update"
  | "dish-installation"
  | "signal-adjustment"
  | "external-service";

export type Service = { id: ServiceId; title: string; description: string; icon: LucideIcon };

export const services: readonly Service[] = [
  {
    id: "receiver-maintenance",
    title: "صيانة الرسيفر",
    description: "جهازك بيهنّج أو بيقطّع؟ هاته نفحصه ونصلّح العطل.",
    icon: Wrench,
  },
  {
    id: "receiver-update",
    title: "تحديث سوفت وير الرسيفر",
    description: "بنحدّث السوفت وير وترتيب القنوات على جهازك.",
    icon: RefreshCw,
  },
  {
    id: "dish-installation",
    title: "تركيب طبق الدش",
    description: "بنركّب الطبق والعدسة ونوصّل السلك، ونظبط الإشارة قبل ما نمشي.",
    icon: SatelliteDish,
  },
  {
    id: "signal-adjustment",
    title: "ضبط الإشارة",
    description: "الصورة بتقطّع؟ بنوجّه الطبق ونظبط الاستقبال على أقوى إشارة.",
    icon: Signal,
  },
  {
    id: "external-service",
    title: "فني لحد عندك",
    description: "تركيب أو صيانة عندك في البيت، من غير ما تشيل الجهاز وتيجي.",
    icon: Truck,
  },
];

export const pricingNote =
  "سعر كل خدمة بيتحدد حسب الشغل المطلوب، وأحيانًا بنحتاج نشوف المشكلة الأول قبل ما نقول السعر.";

export const serviceRequestHref = (id: ServiceId) => `/contact?service=${id}#contact-form`;
