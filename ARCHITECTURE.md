# Architecture

## Phase 1 foundation

Next.js App Router and React render public pages on the server. TypeScript strict mode validates shared application models. Tailwind provides design tokens and reusable utilities, with CSS handling editorial layouts. Fontsource keeps font files local. Lucide supplies consistent interface icons. `src/lib/site.ts` centralises business settings, property types and transaction options.

## Phase 2 catalogue

- `src/lib/catalogue/repository.ts` exposes the `CatalogueRepository` contract for search, detail, featured and related listings. It uses the Supabase adapter at runtime. An unconfigured local preview has an empty catalogue.
- `criteria.ts` parses single-value URL parameters into typed criteria. The category path controls its own transaction or property type. Filter and sort submissions reset pagination. Category and page links keep applicable criteria. Reversed budget or area bounds are ordered before filtering.
- The SQL adapter implements the same query behaviour as the Phase 2 in-memory test adapter. It computes both counts and the requested page in a single statement and maps published approved media to same-origin `/media/[id]` URLs.
- Test fixtures are staged by Playwright in an ignored, separate loopback site with a visible fixture notice. The public runtime does not import the fixture module or serve its document.

## Application boundaries

- Public routes read through the publishable key with no visitor session attached. Existing URL parsing preserves the Phase 2 controls and sends bounded filters to PostgreSQL.
- Admin routes use the Supabase SSR cookie flow, live owner membership and TOTP. Phase 4 will add the multi-section editor and publishing workflow.
- Storage bytes and metadata are written separately. The upload route removes the new object if metadata insertion fails. Phase 4 will manage cleanup of orphaned objects and auditable publication changes.
- Fetch published records dynamically with no-store requests so approval and publication changes apply on the next request. Revisit tagged caching only after measuring catalogue traffic and defining invalidation for publication and media changes.
- Phase 5 will save enquiries and notification outbox rows within one transaction. A retryable sender will use a transactional email provider and a deduplication key.

## Architecture decisions

Use PostgreSQL relationships for configurations, enquiries and media so ordering and constraints can be enforced in the database. Reserve JSON for optional, display-oriented metadata. Use two independent provisioned Supabase accounts and an owner membership table so access is attributable and individually revocable. Keep environments separated using business-owned Supabase and Vercel projects.
