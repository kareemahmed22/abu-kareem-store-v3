import { MessageCircle } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

import { PriceText } from "@/components/shared/price-text";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { shopWhatsappHref } from "@/lib/whatsapp";

import { getCategoryLabel } from "../categories";
import { availabilityTone, formatAvailability, formatPrice } from "../labels";
import type { Product } from "../types";
import { CategoryIcon } from "./category-icon";
import { CompareToggle } from "./compare";

export type ProductCardProps = { product: Product; headingLevel?: "h2" | "h3" };

/**
 * Compact on phones (short 16/10 cover image, clamped title/description,
 * smaller actions) so the two-column grid and the home slider stay light;
 * from `sm` up it returns to the roomier 4/3 contain presentation.
 */
export function ProductCard({ product, headingLevel: Heading = "h3" }: ProductCardProps) {
  const [image] = product.images;
  const price = formatPrice(product.pricePiasters);
  const order = shopWhatsappHref(
    `أهلًا محل أبو كريم، عاوز أطلب «${product.name}» (${price}).`,
  );

  return (
    <Card className="card-glass card-lift group relative flex h-full flex-col overflow-hidden">
      <Link
        href={`/products/${product.slug}`}
        className="relative flex aspect-16/10 items-center justify-center overflow-hidden bg-[radial-gradient(70%_90%_at_50%_0%,rgb(103_232_249/0.22),transparent_65%),radial-gradient(60%_80%_at_85%_110%,rgb(168_85_247/0.2),transparent_65%),linear-gradient(150deg,var(--secondary),var(--card)_60%,var(--signal-soft))] sm:aspect-4/3"
        aria-label={`عرض تفاصيل: ${product.name}`}
      >
        {image ? (
          <Image
            src={image.src}
            alt={image.alt}
            fill
            unoptimized
            sizes="(min-width: 1024px) 25vw, (min-width: 640px) 42vw, 62vw"
            className="object-cover transition-transform duration-500 group-hover:scale-105 sm:object-contain sm:p-4 sm:group-hover:scale-108 sm:group-hover:-rotate-1"
          />
        ) : (
          <>
            <span className="flex size-16 items-center justify-center rounded-full bg-card/80 shadow-card sm:size-24">
              <CategoryIcon id={product.categoryId} className="size-8 text-primary sm:size-12" />
            </span>
            <span className="sr-only">مفيش صورة للمنتج ده</span>
          </>
        )}
        {product.isPlaceholder && (
          <Badge variant="notice" className="absolute start-2 top-2 px-1.5 py-0.5 text-[10px] shadow-card sm:start-3 sm:top-3 sm:px-2 sm:text-xs">
            منتج استرشادي
          </Badge>
        )}
        <Badge
          variant={availabilityTone(product.availability)}
          className="absolute bottom-2 start-2 px-1.5 py-0.5 text-[10px] shadow-card sm:bottom-3 sm:start-3 sm:px-2 sm:text-xs"
        >
          {formatAvailability(product.availability)}
        </Badge>
      </Link>
      {/* Compare lives on the image corner: in the two-column phone grid
          the action row only has room for details + WhatsApp. */}
      <div className="absolute end-2 top-2 z-10 sm:end-3 sm:top-3">
        <CompareToggle
          item={{ slug: product.slug, name: product.name, image: image?.src }}
          tooltipSide="bottom"
          className="size-10 min-h-10 min-w-10 shadow-card backdrop-blur sm:size-11 sm:min-h-11 sm:min-w-11"
        />
      </div>
      <div className="flex flex-1 flex-col gap-0.5 p-3 sm:gap-1.5 sm:p-5">
        <p className="text-[11px] font-bold text-muted-foreground sm:text-sm">{getCategoryLabel(product.categoryId)}</p>
        <Heading className="line-clamp-2 text-sm font-black leading-snug sm:text-lg">
          <Link href={`/products/${product.slug}`} className="hover:text-primary">
            {product.name}
          </Link>
        </Heading>
        {product.description && (
          <p className="line-clamp-1 text-xs leading-relaxed text-muted-foreground sm:line-clamp-2 sm:text-[13px]">
            {product.description}
          </p>
        )}
        <p className="mt-0.5 sm:mt-0">
          <PriceText className="text-gold-gradient w-fit text-base font-black sm:text-2xl">
            {price}
          </PriceText>
        </p>
        <div className="mt-auto flex gap-1.5 pt-2 sm:gap-2 sm:pt-3">
          <Button
            asChild
            variant="secondary"
            className="h-10 min-w-0 flex-1 px-2 text-[13px] sm:h-11 sm:text-sm"
          >
            <Link href={`/products/${product.slug}`}>
              شوف التفاصيل<span className="sr-only">: {product.name}</span>
            </Link>
          </Button>
          {order && (
            <Button asChild variant="whatsapp" size="icon" className="size-10 shrink-0 sm:size-11">
              <a href={order} target="_blank" rel="noreferrer">
                <MessageCircle aria-hidden="true" className="size-[18px] sm:size-5" />
                <span className="sr-only">اطلب {product.name} على واتساب (يفتح في نافذة جديدة)</span>
              </a>
            </Button>
          )}
        </div>
      </div>
    </Card>
  );
}
