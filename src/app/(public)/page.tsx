import { PackageSearch } from "lucide-react";
import { unstable_rethrow } from "next/navigation";

import { Container } from "@/components/layout/container";
import { PageMain } from "@/components/layout/page-main";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import {
  CategoryRail,
  ExperienceBento,
  FeaturedRail,
  PortalHero,
  ServicesAccordion,
  TrustContact,
} from "@/features/home/home-experience";
import { ServicesTicker } from "@/features/home/services-ticker";
import { getProducts } from "@/features/products/data";
import { OwnerNotifications } from "@/features/technician-change-requests/components/owner-notifications";
import { localBusinessJsonLd } from "@/lib/seo";
import { shopWhatsappHref } from "@/lib/whatsapp";

/**
 * Home as a store experience: banner portal with quick search, category
 * rail, featured products slider, interactive services, trust + contact.
 */
export default async function HomePage() {
  // Keep the rest of the homepage available if the optional catalog is temporarily down.
  let featured: Awaited<ReturnType<typeof getProducts>> = [];
  let catalogUnavailable = false;
  try {
    featured = (await getProducts()).slice(0, 8);
  } catch (error) {
    unstable_rethrow(error);
    catalogUnavailable = true;
    console.error("[home] Featured products could not be loaded", error);
  }
  const chat = shopWhatsappHref("أهلًا محل أبو كريم، بدوّر على منتج وعاوز أعرف المتاح وسعره.");

  return (
    <PageMain>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(localBusinessJsonLd()) }}
      />
      <PortalHero />
      {/* Renders only for the signed-in owner: technician change requests. */}
      <OwnerNotifications />
      <ServicesTicker />
      <ExperienceBento />
      <CategoryRail />

      {featured.length > 0 ? (
        <FeaturedRail products={featured} />
      ) : (
        <section aria-label="المنتجات" className="pb-9 sm:pb-14">
          <Container>
            <EmptyState
              icon={PackageSearch}
              title={catalogUnavailable ? "المنتجات مش ظاهرة دلوقتي" : "المنتجات لسه بتتجهز"}
              description={
                catalogUnavailable
                  ? "جرّب تاني بعد شوية، أو كلمنا واتساب وهنساعدك على طول."
                  : "كلمنا واتساب وقولنا محتاج إيه، وهنقولك المتاح وسعره."
              }
            >
              {chat && (
                <Button asChild variant="whatsapp">
                  <a href={chat} target="_blank" rel="noreferrer">
                    كلمنا واتساب
                  </a>
                </Button>
              )}
            </EmptyState>
          </Container>
        </section>
      )}

      <ServicesAccordion />
      <TrustContact />
    </PageMain>
  );
}
