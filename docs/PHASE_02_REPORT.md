# Phase 02 report: visual identity and public storefront

## Owner decisions (final, 1 December 2026)

1. **Contact details:** no phone or WhatsApp number for now. They will be added in
   a later phase, and are required before the public launch.
2. **Catalog:** stays empty. Fake products or test data must never be shown to
   customers as real. `SHOW_PLACEHOLDER_PRODUCTS` is for local design review only, is
   off by default and is ignored by production builds.
3. **Four customer steps:** the current approved wording stays unchanged.
4. **Dialect:** simple, clear, professional Egyptian Arabic for marketing copy.

### Copy changed under decision 4

Marketing copy means the hero, the "why" heading, service descriptions, the
pricing note and the contact banner. Navigation, buttons, forms, validation,
status, empty and error messages, category labels and page metadata are
unchanged. Headings that read naturally in both registers are also unchanged.

| Before | After |
| --- | --- |
| محل أبو كريم للستالايت والإلكترونيات: أجهزة وإكسسوارات، وتحديث وصيانة الرسيفر، وتركيب الأطباق وضبط الإشارة. | محل أبو كريم للستالايت والإلكترونيات: عندنا أجهزة وإكسسوارات، وبنحدّث ونصلّح الرسيفر، وبنركّب الأطباق ونظبط الإشارة. |
| لماذا أبو كريم؟ | ليه أبو كريم؟ |
| اعرف طرق التواصل مع المحل وتفاصيل طلب الخدمة. | اعرف تفاصيل الخدمات اللي بنقدمها. (final, pre-merge pass) |
| فحص أعطال أجهزة الاستقبال وإصلاحها. | بنفحص أعطال الرسيفر ونصلّحها. |
| تحديث برنامج تشغيل جهاز الاستقبال. | بنحدّث سوفت وير جهاز الرسيفر. |
| تركيب طبق الاستقبال ووحدة LNB وتوصيل الكابلات. | بنركّب طبق الدش ووحدة LNB ونوصّل الكابلات. |
| توجيه الطبق وضبط استقبال إشارة القمر الصناعي. | بنوجّه الطبق ونظبط استقبال إشارة القمر الصناعي. |
| فني يتوجه إلى مكانك لتنفيذ أعمال التركيب أو الصيانة. | الفني بييجي لحد عندك لأعمال التركيب أو الصيانة. |
| سعر الخدمة يعتمد على نوع العمل المطلوب، وقد يحتاج إلى معاينة أو عرض سعر قبل التنفيذ. | سعر الخدمة بيتحدد حسب الشغل المطلوب، وممكن يحتاج معاينة أو عرض سعر قبل التنفيذ. |

## Implemented pages

| Route | Contents | Rendering |
| --- | --- | --- |
| `/` | Hero, categories, featured products, services, workflow, contact CTA | Static |
| `/products` | Search, category filter, sort, grid, empty and loading states | Dynamic |
| `/products/[slug]` | Gallery, price, availability, description, quantity, related; 404 for unknown slugs | Dynamic |
| `/services` | Five services and a quotation note | Static |
| `/contact` | Detail slots, map placeholder, validated form | Dynamic |

## Reusable components

- UI: `Button`, `Input`, `Textarea`, `Select`, `Label`, `Card`, `Badge`, `Skeleton`
- Layout: `SiteShell`, `SiteHeader`, `SiteFooter`, `MobileNavigation`, `NavLinks`, `BrandMark`, `PageMain`, `Container`
- Shared: `SectionHeading`, `PageHeader`, `EmptyState`, `ErrorState`, `StatusScreen`
- Products: `ProductCard`, `ProductGrid`, `ProductGridSkeleton`, `CategoryCard`, `ProductFilters` (includes the search input), `ProductGallery`, `OrderControls`
- Services, contact, home: `ServiceCard`, `ServiceList`, `ContactForm`, `HeroSection`, `HeroVisual`, `ProcessSection`, `ContactCta`

## Design decisions

- Emerald primary, forest-black header/hero/footer, off-white reading surfaces, gold only on dark areas and the placeholder badge.
- Cairo with a fluid three-step heading scale.
- Typographic wordmark; no logo was invented. `businessDetails.logoSrc` accepts a real one.
- Original dish drawing in the hero until real photography exists.
- Services are rows rather than tiles. Numbering is used only for the four customer steps, which describe contacting the shop, not an online ordering system.
- Controls are at least 40px high (44px by default).
- Reduced motion is honoured.

## Honest behaviour for features not built yet

- The catalog is empty. In `npm run dev`, `SHOW_PLACEHOLDER_PRODUCTS=true` shows labelled stand-ins with no price, stock or image.
- "Add to order" says ordering is not enabled and adds nothing.
- The contact form validates and states that nothing is sent or stored.
- The header order button leads to the contact form. There is no cart.

## Changed files

A = added, M = modified, D = deleted, R = moved. This report is also new.

    M  .env.example
    M  README.md
    M  docs/PROJECT_ARCHITECTURE.md
    R079  src/app/loading.tsx  src/app/(public)/contact/loading.tsx
    A  src/app/(public)/contact/page.tsx
    A  src/app/(public)/error.tsx
    A  src/app/(public)/layout.tsx
    A  src/app/(public)/not-found.tsx
    A  src/app/(public)/page.tsx
    A  src/app/(public)/products/(list)/loading.tsx
    A  src/app/(public)/products/(list)/page.tsx
    A  src/app/(public)/products/[slug]/page.tsx
    A  src/app/(public)/services/page.tsx
    M  src/app/error.tsx
    M  src/app/global-error.tsx
    M  src/app/globals.css
    M  src/app/layout.tsx
    M  src/app/not-found.tsx
    D  src/app/page.tsx
    A  src/components/layout/brand-mark.tsx
    A  src/components/layout/mobile-navigation.tsx
    A  src/components/layout/nav-links.tsx
    A  src/components/layout/page-main.tsx
    A  src/components/layout/site-footer.tsx
    A  src/components/layout/site-header.tsx
    A  src/components/layout/site-shell.tsx
    A  src/components/shared/empty-state.tsx
    A  src/components/shared/error-state.tsx
    A  src/components/shared/page-header.tsx
    A  src/components/shared/section-heading.tsx
    M  src/components/shared/status-screen.tsx
    A  src/components/ui/badge.tsx
    M  src/components/ui/button.tsx
    A  src/components/ui/card.tsx
    A  src/components/ui/input.tsx
    A  src/components/ui/label.tsx
    A  src/components/ui/select.tsx
    A  src/components/ui/textarea.tsx
    A  src/config/business.ts
    A  src/config/navigation.ts
    M  src/config/site.ts
    A  src/features/contact/contact-form.tsx
    A  src/features/contact/schema.ts
    A  src/features/home/contact-cta.tsx
    A  src/features/home/hero-section.tsx
    A  src/features/home/hero-visual.tsx
    A  src/features/home/process-section.tsx
    A  src/features/products/categories.ts
    A  src/features/products/components/category-card.tsx
    A  src/features/products/components/category-icon.tsx
    A  src/features/products/components/order-controls.tsx
    A  src/features/products/components/product-card.tsx
    A  src/features/products/components/product-filters.tsx
    A  src/features/products/components/product-gallery.tsx
    A  src/features/products/components/product-grid.tsx
    A  src/features/products/data.ts
    A  src/features/products/labels.ts
    A  src/features/products/placeholders.ts
    A  src/features/products/quantity.ts
    A  src/features/products/query.ts
    A  src/features/products/types.ts
    A  src/features/services/components/service-card.tsx
    A  src/features/services/services.ts
    A  tests/catalog-safety.test.ts
    A  tests/contact-cta.test.ts
    A  tests/contact.test.ts
    A  tests/process-section.test.ts
    A  tests/products.test.ts

## Dependencies

None added or removed.

## Tests executed

Local, Node 22:

| Check | Result |
| --- | --- |
| `npm ci` | Passed |
| `npm run lint` | Passed, 0 warnings |
| `npm run typecheck` | Passed |
| `npm run test` | 32/32 passed (7 files; 25 new) |
| `npm run build` | Passed |

Browser checks (Chromium, production build, empty and placeholder catalogs).
These were one-off scripts and are **not** part of the repository or CI.

| Check | Result |
| --- | --- |
| Widths 320, 390, 768, 1024, 1440: horizontal overflow | None |
| RTL, one `h1` and one `main` per page, no skipped heading levels | Passed |
| Internal links and anchors (29 empty, 39 placeholder) | No broken links |
| Unknown route and unknown product | HTTP 404 |
| axe-core 4 at 390 and 1440 | 0 violations |
| 18 interaction checks (form, service preselect, skip link, menu keyboard and focus, filters, search, quantity, add-to-order, no-JavaScript, reduced motion) | 18/18 passed |

A forced server error (temporary copy) showed the Arabic error state inside the
site header and footer without leaking details. `npm run dev` served the main
routes.

Found and fixed during these checks: an unhidden skip link, invalid definition
list markup on `/contact`, and unknown products returning 200 with a duplicated
header and footer.

After the 1 December copy changes, `npm ci`, lint, typecheck, 23/23 tests and
build were rerun. A browser check of `/`, `/products`, `/services` and `/contact`
at the five widths (default build) found no overflow, no product links or test
data, and no phone or WhatsApp link; a placeholder product URL returned 404. The
axe and interaction checks above were not rerun.

## Final pre-merge pass (1 December 2026)

Changes:

- Contact banner text, as supplied by the owner. Layout and link are unchanged.
- On phones, "request" buttons opened `/contact` above the form, because the
  browser jumped to the anchor while the loading skeleton was showing. The form
  now scrolls into view after it appears.
- At 768px the header wrapped onto extra lines. Between 768px and 1023px the
  order button is now an icon with the same accessible name.
- The two loading screens no longer render a second `main` with a duplicate id.
- New test: the catalog is empty unless the flag is exactly `true`.
- Removed an incorrect claim that filtering works without JavaScript.

Results on the final code:

| Check | Result |
| --- | --- |
| `npm ci`, lint, typecheck, build | Passed |
| Unit tests | 29/29 |
| axe-core 4.14.1: 59 runs (320, 390, 768, 1024, 1280; menu open; form errors; empty and placeholder builds) | 0 violations. 1 item needing manual review: `aria-hidden-focus` on the menu library's focus guard; focus containment passed |
| Keyboard at 390 and 1280: reachability, focus ring contrast at least 3:1 | 433 focus targets, no failures |
| Overflow, RTL, headings, overlapping or clipped elements, 40px targets | No failures |
| html-validate 9 (standard preset, server HTML) | 1 error, see limitations |
| Interaction scripts | 18/18 and 13/13 |
| Form anchor after click and direct load, five widths | 26/26 |

The browser scripts, axe-core and html-validate are not part of the repository or
CI.

Correction: the earlier "no-JavaScript" check only confirmed that the submit
button was disabled. It did not confirm that the form was visible, and it is not.

Deployment safety: neither `netlify.toml` nor the CI workflow sets
`SHOW_PLACEHOLDER_PRODUCTS`, and default-build pages contain no stand-in data.
No Netlify site settings were available to inspect, and nothing in the code stops
someone from setting the variable there.

## Phase 02 finalization

- Home banner button now says "اعرف الخدمات" and opens `/services`.
- Production builds always return an empty catalog, even with
  `SHOW_PLACEHOLDER_PRODUCTS=true`. This replaces the deployment-safety risk
  noted above. Preview deployments are production builds, so stand-ins can only
  be viewed with `npm run dev`. Earlier browser results on the "placeholder
  build" were obtained before this change.

## Pre-launch tasks

- Make `/products`, `/contact` and unknown product pages show their content
  without JavaScript (not done in this phase; see the first limitation below).

## Known limitations

- Without JavaScript, `/products`, `/contact` and unknown product pages show no
  content, because Next.js streams it. Removing the loading screens or changing
  rendering needs a separate decision.
- The server HTML of an unknown product is the Next.js error shell, without
  `lang`. The rendered page is Arabic and right-to-left.
- Not tested on real phones, Safari, Firefox or a screen reader.
- No Netlify deploy preview.
- Arabic UI text is inline; English needs extraction and a locale segment.
- Product search matches names only, without Arabic letter normalisation.
- No favicon, social image or Content Security Policy.

## Needed from the business

- Approved logo and original photos
- Before public launch: phone and WhatsApp number (deferred by decision 1)
- Address, map link, working hours, social links
- Real products: names, categories, prices, availability, photos
- Review of the colloquial marketing copy listed above

## Phase 01 preservation

Lint, type, test and build commands and the CI workflow are unchanged. Supabase
clients, environment validation, formatters, security headers and their tests are
untouched. Error, loading and not-found handling remain, reorganised as above.
