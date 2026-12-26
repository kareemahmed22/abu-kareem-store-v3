export const mainNavigation = [
  { href: "/", label: "الرئيسية" },
  { href: "/products", label: "المنتجات" },
  { href: "/services", label: "الخدمات" },
  { href: "/technicians", label: "الفنيين" },
  { href: "/contact", label: "كلمنا" },
] as const;

export const requestServiceHref = "/contact#contact-form";
export const searchHref = "/products#product-search";

export function isActivePath(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}
