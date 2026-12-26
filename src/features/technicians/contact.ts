const digitMap: Record<string, string> = {
  "٠": "0", "١": "1", "٢": "2", "٣": "3", "٤": "4", "٥": "5", "٦": "6", "٧": "7", "٨": "8", "٩": "9",
  "۰": "0", "۱": "1", "۲": "2", "۳": "3", "۴": "4", "۵": "5", "۶": "6", "۷": "7", "۸": "8", "۹": "9",
};

/** The stored form: an Egyptian mobile number, 01xxxxxxxxx. Same rule as the database check. */
export const MOBILE_PATTERN = /^01[0125]\d{8}$/;

/**
 * Turns what a person typed into the stored form, or `null` when it is not an Egyptian
 * mobile number. Accepts Arabic-Indic digits, spaces, dashes, dots, brackets, and the
 * +20 / 0020 / 20 prefixes. Anything else (letters, other countries, short numbers) is
 * refused rather than guessed at.
 */
export function normalizeEgyptianMobile(input: string): string | null {
  let digits = input.trim().replace(/[٠-٩۰-۹]/g, (digit) => digitMap[digit] ?? digit);
  if (!/^\+?[\d\s\-().]+$/.test(digits)) return null;
  const hadPlus = digits.startsWith("+");
  digits = digits.replace(/\D/g, "");
  if (hadPlus || digits.startsWith("0020") || (digits.startsWith("20") && digits.length === 12)) {
    digits = digits.replace(/^(?:\+|00)?20/, "0");
  }
  return MOBILE_PATTERN.test(digits) ? digits : null;
}

/** `tel:` link for a stored number. `null` for anything that is not a stored number. */
export function phoneHref(phone: string | null | undefined): string | null {
  return phone && MOBILE_PATTERN.test(phone) ? `tel:+20${phone.slice(1)}` : null;
}

/** `wa.me` link for a stored number: international digits only, no `+`. */
export function whatsappHref(whatsapp: string | null | undefined): string | null {
  return whatsapp && MOBILE_PATTERN.test(whatsapp) ? `https://wa.me/20${whatsapp.slice(1)}` : null;
}

/** How a stored number is shown to people: 0114 805 4555. */
export function formatMobile(phone: string): string {
  return MOBILE_PATTERN.test(phone) ? `${phone.slice(0, 4)} ${phone.slice(4, 7)} ${phone.slice(7)}` : phone;
}
