# أبو كريم — Abu Kareem

منصة ويب تجارية لمحل **أبو كريم** للستالايت والإلكترونيات في مصر.
Production-oriented web platform for an Egyptian satellite and electronics shop.

**Status:** Phase 03 (database, authentication and permissions) is implemented. The
migrations are applied to the real Supabase project `abu-kareem-store` and the owner account
is an admin there. Sign-in on a deployed site has **not** been tested against the real project
yet, so Phase 03 is not marked complete. The catalog is empty and forms send nothing.

## Technology stack

| Area | Choice |
| --- | --- |
| Framework | Next.js 16 (App Router), React 19 |
| Language | TypeScript 5.9, strict mode |
| Styling | Tailwind CSS 4, shadcn/ui conventions, Cairo font (self-hosted) |
| Backend | Supabase: PostgreSQL and Auth (Storage not used yet) |
| Validation | Zod |
| Quality | ESLint 9, Vitest |
| Hosting (planned) | Netlify |

TypeScript 7 and ESLint 10 are intentionally not used yet: the Next.js lint
toolchain does not declare support for them. ESLint 9 is marked deprecated by
npm; upgrade once `eslint-config-next`'s plugins support 10.

## Requirements

- Node.js 22.12 or newer (see `.nvmrc`)
- npm 10 or newer
- A Supabase project (`abu-kareem-store` exists; the public site works without one, sign-in needs the two variables below)

## Installation

```bash
npm ci
cp .env.example .env.local   # optional in Phase 01
npm run dev                  # http://localhost:3000
```

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SITE_URL` | No (set in production) | Canonical URL for metadata |
| `NEXT_PUBLIC_SUPABASE_URL` | When Supabase is used | Project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | When Supabase is used | Publishable / anon key |
| `SHOW_PLACEHOLDER_PRODUCTS` | No | `true` shows labelled stand-in products in `npm run dev` for design review. Ignored by production builds, including preview deployments |

Without the Supabase variables, `/login` is disabled and `/admin` and `/account` redirect to it.
Never put a secret or `service_role` key in a `NEXT_PUBLIC_` variable.
`NEXT_PUBLIC_` values are fixed at build time, so rebuild after changing them.

## Commands

| Command | Action |
| --- | --- |
| `npm run dev` | Development server |
| `npm run lint` | ESLint (warnings fail) |
| `npm run typecheck` | Route type generation and `tsc` |
| `npm run test` | Unit tests |
| `npm run build` | Production build |
| `npm run start` | Serve the production build |
| `npm run check` | Lint, typecheck, test and build |
| `npm run test:e2e` | Browser tests (Playwright) against a production build and a local Supabase mock. First time: `npx playwright install chromium` |
| `npm run test:e2e:real` | Optional: browser tests against the real Supabase project through a site you started; see below |
| `scripts/db/test-local.sh` | Migrations and pgTAP RLS tests on a throwaway PostgreSQL (needs PostgreSQL 16 and pgTAP) |

## Project structure

```
src/
  app/            Routes, layouts, loading / error / not-found
  components/     ui (shadcn), layout, shared
  features/       home, products, services, contact
  config/         Site and locale settings
  lib/            supabase, utils, validations
public/           branding (original assets), images
tests/            Unit tests
docs/             Architecture
```

See [docs/PROJECT_ARCHITECTURE.md](docs/PROJECT_ARCHITECTURE.md).

## Pages

Public: `/`, `/products`, `/products/[slug]`, `/services`, `/contact`.
Sign-in required: `/login`, `/account`, `/admin` (admin only). There is no public signup.
Setup and the first-admin procedure: [docs/PHASE_03_REPORT.md](docs/PHASE_03_REPORT.md).

Shop details (phone, WhatsApp, address, hours, social links, logo) are set in
`src/config/business.ts`. They stay `null` until the owner supplies them.

## Roadmap

- [x] Phase 01: foundation and architecture
- [x] Phase 02: visual identity and public storefront UI (pending review)
- [ ] Phase 03: Supabase database, authentication and permissions (implemented and tested locally; complete once sign-in is verified on a real Supabase project, see docs/PHASE_03_REPORT.md)
- [ ] Phase 04: products and inventory
- [ ] Phase 05: service requests and customer orders
- [ ] Phase 06: admin dashboard
- [ ] Phase 07: technician assignment
- [ ] Phase 08: notifications

## Testing sign-in against the real project

`npm run test:e2e:real` signs in with the owner account on a site that uses your real
Supabase project. It writes no data and changes no settings (signing in and out creates and
ends one Auth session, see `docs/PHASE_03_REPORT.md` section 8b), and records no traces,
screenshots or video. What it does and does not prove is listed there too.

1. Put the real values in `.env.local` and start the site (`npm run dev`), or deploy it.
2. Create `.env.e2e.local` (git-ignored) with `E2E_ADMIN_EMAIL=...` and `E2E_ADMIN_PASSWORD=...`.
   Variables set in your shell work too. Never commit them or paste them in chat.
3. hCaptcha is enforced on `/login`, so a program cannot sign in. Run the tests headed
   with `E2E_CAPTCHA_MANUAL=1` and tick the checkbox yourself when the browser opens
   (without that variable the sign-in tests are skipped):
   `E2E_CAPTCHA_MANUAL=1 npm run test:e2e:real -- --headed`. To test the deployed site, add `E2E_BASE_URL=https://your-site`
   (plain HTTP to a remote host is refused).

## hCaptcha on the login page

Supabase Authentication has hCaptcha switched on (Authentication > Attack Protection), so
every sign-in must carry a CAPTCHA token. `/login` shows the hCaptcha widget, keeps the
submit button closed until it is solved, and passes the token to
`signInWithPassword({ options: { captchaToken } })` in the Server Action.

- `NEXT_PUBLIC_HCAPTCHA_SITE_KEY`: the **public** site key from the hCaptcha dashboard.
  Set it in Netlify (scopes Builds, Functions, Runtime), then **redeploy**: it is baked in at
  build time. Without it `/login` shows a configuration message and sign-in stays closed.
- The hCaptcha **secret** lives only in the Supabase dashboard. Never put it in this repo,
  in Netlify, or in chat.
- The browser tests replace the hCaptcha script with a stub (`e2e/support/hcaptcha.ts`),
  because the real widget cannot run offline or be automated.
