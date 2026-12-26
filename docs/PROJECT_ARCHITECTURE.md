# Project architecture

## Decisions

| Decision | Reason |
| --- | --- |
| One Next.js app, App Router | One codebase and deployment for public, admin and technician areas |
| Server Components by default | Less browser JavaScript; data access stays on the server |
| Strict TypeScript plus `noUncheckedIndexedAccess` | Catch missing-data bugs early |
| Cache Components left off | Not needed yet; revisit with real data |
| Cairo installed from npm | No request to a font CDN at build time or runtime |
| Light surfaces plus a `.theme-dark` scope | Readable pages with dark header, hero and footer; the same tokens and components work in both |
| Arabic only, no translation library | `lang`/`dir`/locale are centralised in `config/locale.ts` |
| Env validated with Zod, Supabase lazily | Clear errors; the app builds before Supabase exists |
| `noindex` metadata | The unfinished site must not be indexed; remove at launch |
| Filters kept in the URL | Shareable and maps directly to a database query |
| No root `loading.tsx` | It streams every route and turns real 404 responses into 200. Add loading files per segment, never above `[slug]` |

## Folder responsibilities

| Folder | Contains |
| --- | --- |
| `src/app` | Routing and page composition only |
| `src/components/ui` | shadcn/ui primitives, no business logic |
| `src/components/layout` | Page structure |
| `src/components/shared` | Reusable cross-feature components |
| `src/config` | Static application settings |
| `src/lib` | Framework-level helpers |
| `src/features/<name>` | Domain types, data access, schemas and components |
| `tests` | Unit tests |

Created only when first needed, to avoid empty scaffolding:

- `src/app/(admin)`, `(technician)`: route groups with their own
  layouts. Parentheses do not appear in URLs and **do not protect anything**;
  use real segments such as `(admin)/admin/...` to avoid path clashes.
- `src/app/api`: route handlers, for webhooks or external clients.
- `src/features/orders`, `inventory`, `technicians`, `customers`.
- `src/hooks`, `src/types`.

## Public storefront

- `src/app/(public)/layout.tsx` provides the header and footer; each page renders
  one `PageMain`.
- A feature should not import another feature's internals. `contact` reads the
  public service list from `services`; `home` composes only its own sections.
- Pages read products only through `features/products/data.ts`. Phase 04
  replaces those function bodies; components receive typed `Product` props.
- Design tokens, type scale and shadows are defined in `app/globals.css`.
  Radius: `md` controls, `xl` cards, `2xl` feature panels. Page width is
  `Container` (`max-w-6xl`); breakpoints are Tailwind defaults.
- The contact form validates with `features/contact/schema.ts` and sends
  nothing. Phase 05 must validate the same schema again on the server.

## Frontend / backend boundaries

- Components are server-side unless marked `"use client"`.
- Server-only modules import `server-only`, so a client import fails the build.
- Mutations will use Server Actions. Each action validates input with Zod and
  checks authorization itself.
- Secrets never use the `NEXT_PUBLIC_` prefix.

## Localization

- Root document is `lang="ar" dir="rtl"`.
- Use logical utilities (`ms-*`, `me-*`, `ps-*`, `pe-*`, `text-start`) rather
  than left/right, so a future English LTR layout works.
- Format money, numbers and dates with `lib/utils/format.ts`
  (`ar-EG`, `EGP`, `Africa/Cairo`).
- Adding English later means a locale route segment and message files.
  UI text is currently written inline and will need extracting.
- Store money as integers (piasters) or `numeric`, never floating point.

## Supabase strategy

| File | Use |
| --- | --- |
| `lib/supabase/client.ts` | Client Components |
| `lib/supabase/server.ts` | Server Components, Actions, Route Handlers (one per request) |
| `lib/supabase/env.ts` | Validated URL and publishable key |

| `lib/supabase/proxy.ts`, `src/proxy.ts` | Refresh session cookies; early redirect for protected paths. Matcher: `/login`, `/account`, `/admin` |
| `lib/supabase/database.types.ts` | Handwritten types mirroring the migrations |

Authentication and authorization (Phase 03):

- `features/auth/session.ts` verifies the token with `getClaims()` and reads the role and
  `is_active` from `profiles` with the user's own token. `requirePermission()` is the only
  authorization entry point; call it in every protected page, Server Action and Route
  Handler. The proxy and layouts are not protection.
- Roles and permissions: `features/auth/roles.ts`. Decisions are pure functions in
  `features/auth/access.ts`.
- A page that reads the session must be added to `protectedPaths` and the proxy matcher.
- Session cookies are httpOnly, SameSite=Lax and Secure in production (`lib/supabase/cookies.ts`,
  used by `server.ts` and `proxy.ts`). The browser client cannot read the session, so all
  authentication stays on the server. HttpOnly stops scripts from reading the tokens but not from
  acting as the user while the page is open; see `docs/PHASE_03_REPORT.md` section 4b (a CSP is still to do).
- `NEXT_PUBLIC_*` values are baked in at build time; changing them needs a new build.
- Tests: unit (`tests/`), browser tests against a local Supabase mock (`e2e/mock`, `npm run
  test:e2e`) and optional tests against the real project (`e2e/real`, `npm run test:e2e:real`).
  `tests/server-surface-guard.test.ts` lists the only Server Actions allowed; new ones need review.
- Roles change only through SQL. Privilege columns are guarded by column grants, RLS and a trigger.
- Migrations in `supabase/migrations`, tests in `supabase/tests/database`, first-admin script
  in `supabase/scripts`. `scripts/db/test-local.sh` runs them on plain PostgreSQL with a shim.
- Every new table: enable RLS, revoke everything from `anon` and `authenticated`, grant back
  only what is needed, in the same migration. `auto_expose_new_tables` is off locally.
- No service-role key is used. If one becomes necessary, use it in a `server-only` module.

Later phases:

- Generate database types with the CLI.
- Define Storage bucket policies before allowing uploads.

## shadcn/ui

Set up manually: `components.json`, theme tokens, `cn` and the components in
`components/ui`. The shadcn registry was unreachable, so they follow shadcn
conventions but were not generated by the CLI. Verify
`npx shadcn@latest add <component>` on a machine with registry access.

## Deployment (Netlify, not yet performed)

- `netlify.toml` sets the build command and Node 22. Netlify applies its
  Next.js adapter automatically; do not pin it.
- Set environment variables in the Netlify UI before building.
- Verify the security headers from `next.config.ts` on a deploy preview.
- A Content Security Policy is not configured yet.
