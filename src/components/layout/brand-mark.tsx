import Image from "next/image";
import Link from "next/link";

import { businessDetails } from "@/config/business";
import { siteConfig } from "@/config/site";

/** Shop logo badge (public/icons/icon-192.png) + wordmark. */
export function BrandMark() {
  const { logoSrc } = businessDetails;

  return (
    <Link href="/" className="group flex min-h-11 min-w-0 items-center gap-2 rounded-2xl sm:gap-3">
      {logoSrc ? (
        <Image src={logoSrc} alt={siteConfig.legalName} width={132} height={44} />
      ) : (
        <>
          <Image
            src="/icons/icon-192.png"
            alt=""
            width={96}
            height={96}
            className="size-9 shrink-0 rounded-xl object-cover shadow-signal ring-1 ring-white/15 transition-transform duration-300 group-hover:scale-105 group-hover:-rotate-6 sm:size-12 sm:rounded-2xl"
          />
          <span className="flex flex-col whitespace-nowrap leading-tight">
            <span className="text-lg font-black sm:text-2xl">{siteConfig.name}</span>
            <span className="text-[10px] font-bold text-muted-foreground sm:text-xs">للدش والإلكترونيات</span>
          </span>
        </>
      )}
    </Link>
  );
}
