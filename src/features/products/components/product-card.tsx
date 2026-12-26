import { BellRing, MessageCircle } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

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

export function ProductCard({ product, headingLevel: Heading = "h3" }: ProductCardProps) {
  const [image] = product.images;
  const price = formatPrice(product.pricePiasters);
  const order = shopWhatsappHref(
    `أهلًا محل أبو كريم، عاوز أطلب «${product.name}» (${price}).`,
  );

  return (
    <Card className="card-glass card-lift group flex h-full flex-col overflow-hidden">
      <Link
        href={`/products/${product.slug}`}
        className="relative flex aspect-4/3 items-center justify-center overflow-hidden bg-[radial-gradient(70%_90%_at_50%_0%,rgb(103_232_249/0.22),transparent_65%),radial-gradient(60%_80%_at_85%_110%,rgb(168_85_247/0.2),transparent_65%),linear-gradient(150deg,var(--secondary),var(--card)_60%,var(--signal-soft))]"
        aria-label={`عرض تفاصيل: ${product.name}`}
      >
        {image ? (
          <Image
            src={image.src}
            alt={image.alt}
            fill
            unoptimized
            sizes="(min-width: 1024px) 25vw, 50vw"
            className="object-contain p-2.5 drop-shadow-[0_18px_24px_rgb(2_4_24/0.45)] transition-transform duration-500 group-hover:scale-108 group-hover:-rotate-1 sm:p-4"
          />
        ) : (
          <>
            <span className="flex size-24 items-center justify-center rounded-full bg-card/80 shadow-card">
              <CategoryIcon id={product.categoryId} className="size-12 text-primary" />
            </span>
            <span className="sr-only">مفيش صورة للمنتج ده</span>
          </>
        )}
        {product.isPlaceholder && (
          <Badge variant="notice" className="absolute start-2 top-2 px-2 py-0.5 text-[11px] shadow-card sm:start-3 sm:top-3 sm:text-xs">
            منتج استرشادي
          </Badge>
        )}
        <Badge
          variant={availabilityTone(product.availability)}
          className="absolute bottom-2 start-2 px-2 py-0.5 text-[11px] shadow-card sm:bottom-3 sm:start-3 sm:text-xs"
        >
          {formatAvailability(product.availability)}
        </Badge>
      </Link>
      <div className="flex flex-1 flex-col gap-1 p-3.5 sm:gap-1.5 sm:p-5">
        <p className="text-xs font-bold text-muted-foreground sm:text-sm">{getCategoryLabel(product.categoryId)}</p>
        <Heading className="text-[15px] font-black leading-snug sm:text-lg">
          <Link href={`/products/${product.slug}`} className="hover:text-primary">
            {product.name}
          </Link>
        </Heading>
        <p className="text-gold-gradient w-fit text-lg font-black sm:text-2xl">{price}</p>
        <div className="mt-auto flex gap-2 pt-2.5 sm:pt-3">
          <Button asChild variant="secondary" className="flex-1 px-2">
            <Link href={`/products/${product.slug}`}>
              شوف التفاصيل<span className="sr-only">: {product.name}</span>
            </Link>
          </Button>
          <CompareToggle item={{ slug: product.slug, name: product.name, image: image?.src }} />
          {product.availability === "out_of_stock" ? (
            <Button asChild variant="outline" size="icon" className="size-11 shrink-0">
              <Link href={`/products/${product.slug}#stock-alert`}>
                <BellRing aria-hidden="true" className="size-5" />
                <span className="sr-only">نبّهني لما {product.name} يرجع</span>
              </Link>
            </Button>
          ) : order && (
            <Button asChild variant="whatsapp" size="icon" className="size-11 shrink-0">
              <a href={order} target="_blank" rel="noreferrer">
                <MessageCircle aria-hidden="true" className="size-5" />
                <span className="sr-only">اطلب {product.name} على واتساب (يفتح في نافذة جديدة)</span>
              </a>
            </Button>
          )}
        </div>
      </div>
    </Card>
  );
}
