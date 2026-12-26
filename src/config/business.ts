/**
 * Real shop details. Leave a value `null` until the owner supplies it:
 * the UI then says it has not been added. Never fill in sample data.
 */
export type BusinessDetails = {
  phone: string | null;
  /** International format, digits only, e.g. the number used in wa.me links. */
  whatsapp: string | null;
  address: string | null;
  mapUrl: string | null;
  workingHours: string | null;
  socialLinks: ReadonlyArray<{ label: string; url: string }>;
  /** Path under /public once an approved logo exists. */
  logoSrc: string | null;
};

export const businessDetails: BusinessDetails = {
  phone: "+201148054555",
  whatsapp: "201148054555",
  address: "قهبونة، مركز الحسينية، محافظة الشرقية",
  mapUrl: "https://www.google.com/maps/search/?api=1&query=%D9%85%D8%AD%D9%84%20%D8%A3%D8%A8%D9%88%20%D9%83%D8%B1%D9%8A%D9%85%20%D9%82%D9%87%D8%A8%D9%88%D9%86%D8%A9%20%D9%85%D8%B1%D9%83%D8%B2%20%D8%A7%D9%84%D8%AD%D8%B3%D9%8A%D9%86%D9%8A%D8%A9%20%D8%A7%D9%84%D8%B4%D8%B1%D9%82%D9%8A%D8%A9",
  workingHours: null,
  socialLinks: [],
  logoSrc: null,
};
