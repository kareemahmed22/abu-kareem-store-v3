import { cn } from "@/lib/utils";

/**
 * A formatted price ("5,050 ج.م.") isolated from the surrounding RTL text
 * so the number and currency always read in that order on screen, instead
 * of flipping with the paragraph direction. Non-numeric labels such as
 * "اسأل عن السعر" stay RTL.
 */
export function PriceText({
  children,
  className,
}: {
  children: string;
  className?: string;
}) {
  const isAmount = /^[\d]/.test(children.trim());
  return (
    <bdi
      dir={isAmount ? "ltr" : "rtl"}
      className={cn("inline-block whitespace-nowrap tabular-nums", className)}
    >
      {children}
    </bdi>
  );
}
