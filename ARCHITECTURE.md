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
- Admin routes use the Supabase SSR cookie flow, live owner membership and TOTP. Property and editorial publishing use revision-checked drafts, published snapshots and audit records.
- Storage bytes and metadata are written separately. Upload routes attempt cleanup after a definite metadata failure. An ambiguous result can leave a private object for reconciliation.
- Fetch published records dynamically with no-store requests so approval and publication changes apply on the next request. Revisit tagged caching only after measuring catalogue traffic and defining invalidation for publication and media changes.
- Phase 5 will save enquiries and notification outbox rows within one transaction. A retryable sender will use a transactional email provider and a deduplication key.

## Architecture decisions

Use PostgreSQL relationships for configurations, enquiries and media so ordering and constraints can be enforced in the database. Reserve JSON for optional, display-oriented metadata. Use two independent provisioned Supabase accounts and an owner membership table so access is attributable and individually revocable. Keep environments separated using business-owned Supabase and Vercel projects.

## Editorial publishing

News and Blogs have separate public indexes and owner workflows. One shared section discriminator keeps records, URLs, search, related articles and publication actions scoped to the correct section. The owner dashboard links to both sections. The two routes use the existing owner session and MFA policies.

The editor saves an allowlisted structured document, with headings, links, lists, quotations and figures. The public renderer uses React elements for the saved content. Images use a separate private bucket and run through a server decode, resize and WebP conversion. The site serves these prepared images through visibility-checked media routes. No CMS subscription or external editor service is used.

Publishing atomically copies the current draft to its live snapshot and records the action. Saving changes to a live article leaves the prior snapshot public. Each draft has a revision to detect overlapping edits. Article metadata, sitemap entries and related links read the public projection. A property link renders only if the property is currently public.
