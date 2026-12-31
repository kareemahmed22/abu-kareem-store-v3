import { localeConfig } from "@/config/locale";

const { locale, timeZone } = localeConfig;

/*
 * Prices use Latin digits ("5,050 ج.م.") even though the rest of the site
 * uses Arabic-Indic digits: in the RTL layout the Arabic-Indic price read
 * as a jumbled, direction-flipped string on phones. Whole pounds drop the
 * ".00"; piasters keep two decimals so "125.50" never looks like "125.5".
 * The string itself is plain (no bidi marks) so WhatsApp order messages
 * stay clean; on screen, wrap it in <PriceText> for direction isolation.
 */
const wholePoundsFormatter = new Intl.NumberFormat("ar-EG-u-nu-latn", {
  maximumFractionDigits: 0,
});
const piastersFormatter = new Intl.NumberFormat("ar-EG-u-nu-latn", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export const formatCurrency = (amount: number) => {
  const formatter = Number.isInteger(amount) ? wholePoundsFormatter : piastersFormatter;
  return `${formatter.format(amount)} ج.م.`;
};

const numberFormatter = new Intl.NumberFormat(locale);
const dateFormatter = new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone });

export const formatNumber = (value: number) => numberFormatter.format(value);
export const formatDate = (date: Date) => dateFormatter.format(date);
