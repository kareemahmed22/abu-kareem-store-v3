# Phase 03 report: Supabase database, authentication and permissions

Status: **not complete.** Implemented and verified on plain PostgreSQL 16, in unit
tests and in browser tests against a **local mock** of Supabase Auth. The migrations
are applied on the real project (`abu-kareem-store`) and checked in its catalog, and the
owner account is an admin there. **Sign-in on the deployed site against the real
Supabase project has not been tested yet**; Phase 03 is complete only when it is
(section 8b says how to run that test).

## 1. What was done

- Migrations for the role type, helper functions and `public.profiles`, with RLS,
  an updated-at trigger, a new-user trigger and a backfill.
- Email and password sign-in and sign-out (Server Actions, `@supabase/ssr`).
- `src/proxy.ts` refreshes session cookies and sends visitors without a verified
  token away from `/account` and `/admin`.
- Server-side authorization (`requirePermission`) that reads the role from the
  database on every request.
- Pages: `/login`, `/account` (any active user), `/admin` (admin only; welcome,
  email and role only).
- First-admin script, local test harness, pgTAP tests, unit tests, browser tests against a
  local Supabase mock, an optional real-project test suite, CI jobs.
- Migrations applied to the real project and the owner promoted to admin (section 5).
- Public pages, the empty catalog, the design and all Phase 01 and 02 tests are unchanged.
  No signup form exists; `enable_signup` is `false` in `supabase/config.jsonc`.

## 2. Database design

| Migration | Contents |
| --- | --- |
| `20261201120000_roles_and_helpers.sql` | `private` schema (not exposed by the API), enum `app_role`, `private.clean_full_name`, `private.set_updated_at` |
| `20261201120100_profiles.sql` | `public.profiles`, triggers, grants, RLS, policies, new-user trigger, backfill |

`profiles`: `id` (PK, FK to `auth.users` with `on delete cascade`), `full_name`
(null, or trimmed and 1 to 100 characters), `role` (`app_role`, default `customer`),
`is_active` (default `true`), `created_at`, `updated_at`.

Decisions:

- **Enum instead of text plus check**: invalid roles are impossible and the type is shared.
- **No extra indexes**: the primary key serves every query. Add one on `role` when a
  list needs it.
- **No email column**: the email lives in `auth.users`; copying it would drift.
- **Helpers live in `private`**: the Data API cannot call them.
- **Default role is `customer`**, never taken from signup metadata.
- **Backfill** copies only the display name, never a role, and can be re-run.
- Tables for products, orders, customers, technicians and tasks are not created.

## 3. Roles and permissions

| Role | Meaning | Permissions enforced now | Names reserved for later |
| --- | --- | --- | --- |
| `admin` | Shop owner | `account:view`, `admin:access` | `catalog:manage`, `orders:manage`, `tasks:assign` |
| `staff` | Employee | `account:view` | `orders:manage` |
| `technician` | Technician | `account:view` | `tasks:work` |
| `customer` | Customer | `account:view` | none |

Inactive accounts have no permission. Reserved names do nothing yet; every later
feature must enforce them in its own RLS policies too. (`src/features/auth/roles.ts`)

How a request is authorized:

1. The proxy verifies the token with `getClaims()`, refreshes cookies, and redirects
   page loads of protected paths. It is an early filter only.
2. Each protected page calls `requirePermission()`, which verifies claims again, then
   reads the profile with the user's own token (so RLS applies). The role is never taken
   from the token, user metadata, a form or a cookie.
3. Any failure (no profile, query error, malformed row, inactive) denies access.
4. Server Actions must call the same check; the proxy does not redirect POSTs.
5. `/login` only follows `next` for known paths the role may open.

## 4. RLS and privileges on `profiles`

RLS is enabled. All privileges are revoked from `public`, `anon` and `authenticated`,
then:

| Who | Allowed |
| --- | --- |
| `anon` | Nothing |
| `authenticated` | `select`; `update` of the single column `full_name` |
| `service_role` | Everything (bypasses RLS; the app never uses it) |

Policies:

- `profiles_select`: own row, or any row if the caller is an **active** admin.
- `profiles_update_own`: own row and active only.
- No insert or delete policy: rows come from the trigger and the cascade.

Defence in depth: a trigger rejects any change to `id`, `role`, `is_active` or
`created_at` made by `anon` or `authenticated`, even if a later migration grants too much.

`private.is_active_admin()` is `SECURITY DEFINER` with `search_path = ''`, takes no
arguments, only reads the caller's own row, and is executable only by `authenticated`.
It avoids policy recursion. `private.handle_new_user()` is `SECURITY DEFINER`, executable
by nobody through the API, and ignores signup metadata except a cleaned display name.

Admins cannot change roles through the API in this phase. Roles change only through SQL
(bootstrap script or the SQL Editor), which keeps escalation off the web surface.

## 4b. Session cookies and HttpOnly

The session cookies are `HttpOnly`, `SameSite=Lax` and `Secure` in production
(`src/lib/supabase/cookies.ts`, used by the server client and the proxy). Compatibility with
`@supabase/ssr`: its server client takes these options (`cookieOptions`) and reads and writes
the cookies itself, so sign-in, refresh and sign-out work with HttpOnly (checked in the browser
tests). Only the browser client cannot see the session, and nothing uses it.

What HttpOnly does and does not do:

- It stops JavaScript from **reading** the cookie, so an XSS bug cannot copy the tokens and
  use them from elsewhere or later.
- It does **not** stop an XSS bug from **acting as the user**. While the page is open, the
  browser attaches the cookie to same-origin requests by itself, so injected script can still
  call the site's Server Actions or load pages as the signed-in user. `SameSite=Lax` does not
  help against script that already runs on the site.
- What limits that: no raw HTML injection (the source has no `dangerouslySetInnerHTML`; React
  escapes output), the Server Actions origin check, authorization re-checked on every
  request, and only two Server Actions that touch nothing but the caller's own session.
- Not done yet: a Content-Security-Policy (today only `X-Content-Type-Options`,
  `X-Frame-Options` and `Referrer-Policy` are sent). Add one before launch, and keep any future
  admin Server Action small and guarded by `requirePermission` inside the action itself.

## 5. Supabase setup: what is done, what is left

Project: `abu-kareem-store`, ref `xepbgytmgnosuifhqspt` (eu-west-1, PostgreSQL 17).

Done (2026-12-03, with your approval; nothing else on the project was changed):

- Both migrations were applied in order with the Supabase tool and their catalog state was
  checked: schema, enum values, table and columns, RLS, both policies, grants, triggers,
  functions and the security advisors (no findings at that time).
- The migration history lists them as `roles_and_helpers` and `profiles` with the tool's
  own version numbers (`20261203230449`, `20261203230510`), not the file names. If the
  Supabase CLI is linked later, run `supabase migration repair` so the history matches the files.
- The owner account was invited from the dashboard and accepted; its profile was created by
  the new-user trigger as `customer`, then `bootstrap_admin.sql` ran once for that account
  (section 6). Exactly one active admin exists.

Left for you (these are dashboard settings I cannot read or change):

1. Authentication > Sign In / Providers: **turn off "Allow new users to sign up"** and confirm
   Email is on. (`supabase/config.jsonc` only configures local development.)
2. Authentication > Sign In / Providers > Password security: enable leaked-password
   protection (the advisor warns about it).
3. Authentication > URL Configuration: Site URL = the Netlify URL (a final domain is not
   chosen yet) and add `http://localhost:3000/**` and the Netlify URL with `/**` as redirect URLs.
4. Netlify: add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (section 7)
   before the build, then deploy.
5. Check the JWT expiry and refresh-token settings and note the values (section 8b uses them).

To recreate this in another project (for example a staging one): create the project, run the
two files in `supabase/migrations/` in order in the SQL Editor (or `supabase db push`), then
follow section 6.

## 6. Creating the first admin safely

Already done for the owner account (section 5). The procedure, kept for a rebuild or a new project:

1. Authentication > Users > Add user > Create new user, with the owner's email, a strong
   password, and **Auto Confirm User** ticked (or send an invite and wait until it is accepted).
2. Copy `supabase/scripts/bootstrap_admin.sql`, replace `REPLACE_WITH_ADMIN_EMAIL` in the copy
   and never edit the original.
3. Paste it in the SQL Editor and run it once. It refuses to run if the email is unknown or
   unconfirmed, or if an active admin already exists, and nobody becomes admin automatically.
4. Do not save the edited copy. Create staff and technician accounts the same way
   (they stay `customer` until a role is set by SQL; role management UI is a later phase).

## 7. Environment variables

| Variable | Where | Note |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Netlify, `.env.local` | Public |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Netlify, `.env.local` | Public; a secret key is rejected by validation |
| `NEXT_PUBLIC_HCAPTCHA_SITE_KEY` | Netlify, `.env.local` | Public hCaptcha site key (UUID). Required while hCaptcha is on in Supabase. The hCaptcha secret is only in the Supabase dashboard |

No service-role or secret key is used anywhere. GitHub Actions needs no secrets.

**Netlify: these values are baked into the build.** `NEXT_PUBLIC_*` variables are
inlined by `next build`, in server code too. Set both before the deploy builds (scope
"Builds"), and trigger a new deploy after changing either one; a running deploy never
re-reads them. Setting them only for Functions or runtime does not work.
Without the variables the site builds and runs, `/login` shows that sign-in is unavailable,
and `/admin` and `/account` redirect to `/login`.

## 8. Tests run and results

| Check | Result |
| --- | --- |
| `npm run lint` | Passed, 0 warnings |
| `npm run typecheck` | Passed |
| `npm run test` | Superseded by section 8b (73/73 in 14 files after the later commits) |
| `npm run build` | Passed |
| `scripts/db/test-local.sh` (PostgreSQL 16, Supabase shim) | 47/47 pgTAP tests passed; backfill check passed; bootstrap script checks passed (refuses placeholder, unconfirmed, unknown email and a second admin) |
| Mutation check of the RLS tests | Each of 5 deliberate breakages (RLS off, open select policy, missing revokes, role taken from metadata, inactive admin allowed) made the suite fail |
| Built app without Supabase variables | `/`, `/products`, `/services`, `/contact`, `/login` return 200; `/admin` and `/account` return 307 to `/login` (also for POST); unknown route 404; login form disabled with an Arabic notice |

The pgTAP suite covers: anonymous reads and writes, user A against user B, self-promotion
(`role`, `is_active`, upsert), blank names, admin reads, admin cannot change roles,
staff and technician are not admins, forged role claims in the token, inactive admin,
the trigger when grants are loosened, cascade delete, and signup metadata being ignored.

GitHub Actions on this branch: both jobs passed (lint, typecheck, test and build; and the database job, which reran the migrations and 47/47 pgTAP tests on PostgreSQL 16 on ubuntu-24.04). `npm ci` ran locally and in CI.

## 8b. Browser tests: what uses the mock and what uses real Supabase

| Suite | Command | Talks to | Result |
| --- | --- | --- | --- |
| Unit tests | `npm run test` | nothing (mocked client) | 73/73 passed, 14 files |
| Browser tests, local mock | `npm run test:e2e` | a **local mock** of Supabase Auth and the profiles API (`e2e/support/mock-supabase.mjs`); never a real project | 29/29 passed (Chromium, production build) |
| Browser tests, real project | `npm run test:e2e:real` | the **real** project, through a site you start yourself | Not run by me: needs the owner password. Its code was exercised once against the local mock-backed site: 3/3 passed. Not yet run against real Supabase |
| Database tests | `scripts/db/test-local.sh` | throwaway PostgreSQL 16 | 47/47 pgTAP; backfill; bootstrap |

### What the real-project test does and does not prove

`npm run test:e2e:real` has three tests: a visitor is redirected from `/admin`; a wrong password
for an address that cannot exist shows the Arabic error and leaves no cookie; and, with the owner
credentials, sign in, reload, `/account`, `/login` redirect, and sign out.

It changes no data and no settings: it never calls Supabase or its APIs itself, makes no write
requests, and only uses the site's own login and logout buttons plus GET requests for pages
(enforced by `tests/e2e-real-guard.test.ts`). Side effects exist only because signing in is a
write inside Supabase Auth: it creates one Auth session and updates the owner's last-sign-in
time, signing out ends that session, and the attempts appear in Auth logs and rate-limit
counters. Nothing in `profiles` or any setting changes.

If it passes against the deployed site, it proves:

- The real Auth server accepts the owner's credentials, and a wrong one produces the error
  code the site maps to the Arabic message.
- The site verifies the token the real project issues, with its real signing method.
- The real `profiles` row, read through the real RLS policies and grants with the user's own
  token, says `admin`, so the new-user trigger, bootstrap and policies work end to end.
- The deployed build has the two variables, the cookies are HttpOnly (and Secure on https), and
  the Server Action sign-in and sign-out work on that domain (so no origin-check problem).
- A session survives reloads and page changes, and sign-out removes it.

It does **not** prove:

- **Session refresh.** A fresh token lasts the project's JWT expiry (default 1 hour) and the site
  refreshes only when under 90 seconds remain, so a test lasting seconds never refreshes.
  Refresh is proven only against the local mock.
- **Session expiry and refresh failure.** Not triggered either; the redirect with the expiry
  notice is proven only against the mock.
- Customer, staff, technician or inactive behaviour, and cross-user RLS: no such accounts exist
  on the real project and none may be created. These are proven by pgTAP and the mock only.
- Rate limits, leaked-password protection, the sign-up toggle, invite or reset links.

A manual check for refresh on the real project, without changing any setting: sign in on the
deployed site, leave the tab for a little longer than the JWT expiry shown in the dashboard
(1 hour by default), then reload `/admin`. Still signed in means the refresh worked; being sent
to `/login` with "انتهت الجلسة" means it did not. Tell me which, without any credentials.

The mock signs real JWTs (ES256 with a published JWKS, and HS256) and emulates the rule
that users read only their own profile, so the app's signature checks, cookie handling,
refresh and redirects run for real. It does not prove that the real Supabase behaves the
same: that is what the real-project suite is for.

Cases covered by the mock suite (all passing):

| # | Case | Covered by |
| --- | --- | --- |
| 1-3 | Owner signs in, role `admin` shown, `/admin` opens | `1-3: the owner signs in` |
| 4 | Visitor opening `/admin` or `/account` is redirected (also via POST and forged Server Action ids) | `4: visitors` |
| 5 | Customer and staff cannot open `/admin`, in the browser and by direct requests with their cookie | `5: customers and staff` |
| 6 | Sign-out ends the session on the server and removes the cookies | `6: signing out` |
| 7 | Reload and navigation keep the session | `7: reloading` |
| 8 | A token close to expiry is refreshed once, the cookie changes, later requests do not refresh again | `8-9: session refresh and expiry` |
| 9 | A token that expires and cannot be refreshed sends the user to `/login` with a notice, cookies cleared, and signing in again works | same |
| 10 | The two Server Actions cannot be abused: a cross-site call is refused before it runs, a malformed or unknown call signs nobody in | `10: Server Actions called directly` |

Also covered: role changes and deactivation take effect on the next request, wrong
password and unknown email look identical, inactive and profile-less accounts are refused
and keep no session, a failing profile lookup denies access, `next` cannot leave the site,
cookies are httpOnly, SameSite=Lax and Secure, a token signed with the wrong key or with
edited claims is rejected (ES256 and HS256), and the verification path used (local JWKS
or the Auth server) is the expected one. Deliberately breaking the admin check or the
httpOnly flag made the matching browser tests fail.

**Sensitive Server Actions and APIs:** none exist yet. The only Server Actions are
`signIn` and `signOut`, and there are no Route Handlers. `tests/server-surface-guard.test.ts`
fails if any other Server Action, Route Handler or middleware appears, or if a protected
page stops calling `requirePermission`, so a new one needs a deliberate, reviewed change
(and its own authorization tests).

## 9. What could not be verified, and why

- **Sign-in, sign-out, cookie refresh and session expiry against the real Auth server.** Only
  checked against the local mock. The local Supabase stack could not be started here (Docker
  image registries are blocked), and I do not have the owner password. Run the real-project
  suite (section 8b) locally and against the deployed site.
- **The new-user trigger and RLS on the real project.** The migrations are applied there and
  their catalog state was checked (RLS, policies, grants, triggers, functions) and the owner's
  profile was created by the trigger. The RLS behaviour for several users was tested on
  PostgreSQL 16 only, because no other real accounts exist and none may be created.
- **Settings I cannot read:** "Allow new users to sign up" must be off in the dashboard
  (`supabase/config.jsonc` only configures local development), plus the JWT expiry and
  refresh-token settings.
- **JWT signature verification and role lookup over PostgREST on the real project.** The pgTAP
  tests set `request.jwt.claims` by hand and the browser tests use the mock; the real-project
  suite covers it once it is run (section 8b).
- Session refresh and expiry on the real project: see 8b for why even the real-project suite
  does not cover them, and the manual check.
- `/login` and `/admin` were rendered in Chromium against the mock only, not reviewed visually
  on a real deployment.

## 10. What remains

- Deploy the site with both variables set at build time, then run `npm run test:e2e:real`
  against it (and once locally). Phase 03 is complete only after that passes.
- Turn off public sign-ups in the dashboard and enable leaked-password protection.
- A route for invite and password-reset links (none exists, so create accounts from the
  dashboard with "Auto Confirm User" for now).
- Known behaviour to remember: access tokens are stateless, so a user who is banned or signed
  out elsewhere keeps a valid token until it expires (default 1 hour). Role and `is_active`
  are re-read on every request, so setting `is_active = false` cuts access immediately.
- If the first login on Netlify fails with an "Invalid Server Actions request" error, set
  `experimental.serverActions.allowedOrigins` to the real domain.
- Add an `UPDATE` form for `full_name` if wanted, and a role-management UI (Phase 06),
  each with its own server-side checks.
- Generate `database.types.ts` with the CLI (currently handwritten).
- Add a Content-Security-Policy (section 4b).
- Pre-launch: rate limiting and CAPTCHA settings for sign-in, email templates, SMTP.
- Phases 04 to 08 as in the roadmap.
