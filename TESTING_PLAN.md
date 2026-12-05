# Testing plan

## Phase 1

Run `npm run lint`, `npm run typecheck`, `npm run build` and `npm run test:e2e`. Browser checks cover the desktop and mobile homepage, navigation, search parameter handoff, contact links and empty inventory. Inspect responsive spacing, focus order, form labels and horizontal overflow.

## Phase 2

Playwright runs public checks at desktop, tablet and mobile widths. The public app always has empty inventory. A separate loopback test app exercises filtering, sorting, pagination, cards, media, optional detail sections and related results with synthetic data. The test app is staged under `.playwright-fixtures/` and the fixture document is only served there.

The public test server uses port 3212 by default and ignores any hosted connection in `.env.local`. Set `PLAYWRIGHT_PORT` to another free loopback port if necessary. After a production build, set `PLAYWRIGHT_USE_BUILD=1` to run the public checks against that build. The fixture server starts automatically on port 3211. Use `PLAYWRIGHT_CHANNEL=msedge` to run with an installed Microsoft Edge. Accessibility checks combine axe with keyboard checks for navigation, mobile menu, search and gallery controls.

## Phase 3

- The Phase 3 suite applies its three migrations to disposable embedded PostgreSQL. Tests exercise RLS for anonymous, ordinary authenticated, AAL1 owner and AAL2 owner roles. They cover owner CRUD, revoked membership, direct base-table denial, private field canaries, public RPC field allowlists, location opt-in and removal, draft and unapproved visibility, approved media delivery, private enquiries, object policies and upload validation.
- The Playwright backend project stages a loopback-only app. Its Supabase HTTP test double exercises the actual frontend adapter and cookie/auth actions, with real PostgreSQL policy checks. It covers MFA enrollment and rejection, sign-out, non-owner denial, origin checking, validated uploads, and published and private media behaviour. The test double does not verify the hosted Auth or Storage implementation.
- `npm run test:supabase` is the separate end-to-end check against actual local Supabase services. It requires Docker, a disposable local stack and the variables listed in `DEPLOYMENT.md`. No hosted project or production data is used by either suite.

The Phase 3 verification passed against a disposable native Supabase stack in WSL, using the Supabase CLI for the fixture membership insert. The production build, lint, TypeScript checks, five database and media tests, and 35 Playwright tests also passed. Hosted project settings and the two real owner accounts still need verification after provisioning.

## Later phases

- Use Vitest for filter and pagination logic, Zod validation, state transitions, price formatting, publication rules and notification retries.
- Use integration tests with development Supabase for migration replay, publication visibility, access matrices, anonymous enquiry privacy, media restrictions, ordering, assignment and notification retries.
- Extend Playwright for the enquiry workflow and operational verification of both provisioned owners. Complement automated accessibility checks with manual review.
- Run production build validation, route metadata and sitemap checks, environment isolation review, backup rehearsal and failed-notification recovery before launch.

## Phase 4 dashboard verification

- The embedded database tests preserve the original Phase 3 coverage on the original migrations and exercise the full chain for Phase 4. The latter include AAL and membership enforcement, direct write denial, concurrent owner edits, publication rollback, approved public location, audit attribution, cross-property media denial and retirement.
- The browser fixtures exercise the public routes across desktop, tablet and mobile, plus a mobile owner create-to-archive flow, TOTP, preview headers, public/private document approval and prior live-version preservation during editing.
- Run `npm run test:supabase` against a disposable full stack to check real Auth, PostgREST and Storage. Release checks also include lint, TypeScript, production build, database tests and Playwright.
- Review the hosted dry-run and migration SHA-256 before application. The dry-run verifies pending migration history. Local SQL and API tests verify behavior. Verify the two real owners separately after account provisioning is authorised.

## Editorial testing

- `npm run test:db` covers both section lifecycles, owner and MFA gating, index and detail visibility, concurrent drafts, audit, editorial Storage permissions, path and article ownership, and structured content validation.
- The Playwright backend fixture exercises real application routes against an isolated PostgreSQL engine and simulated Auth and Storage. It covers both owner editor flows, upload, formatting, private preview, search and filtering, sitemap, the live snapshot, unpublish and archive, with desktop owner and mobile public views. The app is never pointed at production for these tests.
