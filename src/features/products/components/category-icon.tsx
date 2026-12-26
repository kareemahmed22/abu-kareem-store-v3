import { Cable, type LucideIcon, SatelliteDish, Tv } from "lucide-react";
import type { ComponentType, SVGProps } from "react";

import type { ProductCategoryId } from "../types";

const svgDefaults = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.75,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

function ReceiverIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...svgDefaults} {...props}>
      <rect x="2" y="9" width="20" height="8" rx="2" />
      <path d="M5 17v2M19 17v2M6 13h5M16 13h.01M19 13h.01" />
    </svg>
  );
}

function RemoteIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...svgDefaults} {...props}>
      <rect x="7" y="2" width="10" height="20" rx="3" />
      <circle cx="12" cy="8" r="2" />
      <path d="M10 13h.01M14 13h.01M10 17h.01M14 17h.01" />
    </svg>
  );
}

const icons: Record<ProductCategoryId, LucideIcon | ComponentType<SVGProps<SVGSVGElement>>> = {
  receivers: ReceiverIcon,
  remotes: RemoteIcon,
  screens: Tv,
  dishes: SatelliteDish,
  accessories: Cable,
};

export function CategoryIcon({ id, className }: { id: ProductCategoryId; className?: string }) {
  const Icon = icons[id];
  return <Icon aria-hidden="true" className={className} />;
}
