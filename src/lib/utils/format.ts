import { localeConfig } from "@/config/locale";

const { locale, currency, timeZone } = localeConfig;

const currencyFormatter = new Intl.NumberFormat(locale, { style: "currency", currency });
const numberFormatter = new Intl.NumberFormat(locale);
const dateFormatter = new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone });

export const formatCurrency = (amount: number) => currencyFormatter.format(amount);
export const formatNumber = (value: number) => numberFormatter.format(value);
export const formatDate = (date: Date) => dateFormatter.format(date);
