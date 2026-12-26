"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { isActivePath, mainNavigation } from "@/config/navigation";
import { cn } from "@/lib/utils";

type NavLinksProps = { className?: string; onNavigate?: () => void };

export function NavLinks({ className, onNavigate }: NavLinksProps) {
  const pathname = usePathname();

  return (
    <ul className={cn("flex gap-1", className)}>
      {mainNavigation.map(({ href, label }) => (
        <li key={href}>
          <Link
            href={href}
            onClick={onNavigate}
            aria-current={isActivePath(pathname, href) ? "page" : undefined}
            className="flex min-h-11 items-center whitespace-nowrap rounded-full px-3 font-extrabold xl:px-4 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground aria-[current=page]:bg-aurora aria-[current=page]:text-white aria-[current=page]:shadow-signal"
          >
            {label}
          </Link>
        </li>
      ))}
    </ul>
  );
}
