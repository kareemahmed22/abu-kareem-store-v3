import { SatelliteDish } from "lucide-react";

const items = [
  "رسيفرات HD و4K",
  "تركيب أطباق دش",
  "ضبط إشارة",
  "صيانة وتحديث رسيفر",
  "عدسات LNB",
  "ريموتات وإكسسوارات",
  "حوامل شاشات",
  "فني لحد عندك",
];

/**
 * Modern services marquee under the hero. Content is duplicated for a
 * seamless CSS loop; the copy is aria-hidden and motion stops entirely
 * under prefers-reduced-motion (global rule).
 */
export function ServicesTicker() {
  const row = (hidden: boolean) => (
    <ul
      aria-hidden={hidden || undefined}
      className="flex shrink-0 items-center gap-8 pe-8"
    >
      {items.map((item) => (
        <li
          key={item}
          className="flex items-center gap-2 whitespace-nowrap text-sm font-extrabold text-muted-foreground"
        >
          <SatelliteDish aria-hidden="true" className="size-4 text-amber-500" />
          {item}
        </li>
      ))}
    </ul>
  );

  return (
    <div
      dir="ltr"
      className="ticker-mask overflow-hidden border-b border-border bg-card/60 py-2.5 backdrop-blur sm:py-3.5"
    >
      <div className="animate-ticker flex w-max">
        {row(false)}
        {row(true)}
      </div>
    </div>
  );
}
