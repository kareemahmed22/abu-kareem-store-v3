export const productCategoryIds = ["receivers", "remotes", "screens", "dishes", "accessories"] as const;

export type ProductCategoryId = (typeof productCategoryIds)[number];

export const productAvailabilities = ["in_stock", "out_of_stock", "on_request"] as const;

export type ProductAvailability = (typeof productAvailabilities)[number];

export type ProductImage = { src: string; alt: string };

export type ProductSpec = { label: string; value: string };

/** Shape the UI expects. Phase 04 maps database rows to this. */
export type Product = {
  /** Database id for real products; placeholders have none. */
  id?: string;
  slug: string;
  name: string;
  categoryId: ProductCategoryId;
  description: string | null;
  /** Integer piasters (1 EGP = 100). `null` when no price is published. */
  pricePiasters: number | null;
  availability: ProductAvailability | null;
  images: ProductImage[];
  /** Comparison data, editable later from admin. Optional per product. */
  specs?: ProductSpec[];
  pros?: string[];
  cons?: string[];
  /** Development stand-in, never a real product. */
  isPlaceholder?: boolean;
};
