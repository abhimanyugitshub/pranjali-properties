# Supabase database schema

The initial three versioned migrations under `supabase/migrations/` install the relational schema and RLS, a private media bucket, and the public catalogue functions. Later migrations add the property dashboard and editorial workflows. The migrations contain no property or article seed data.

| Table | Purpose and relationships |
| --- | --- |
| `private.owners` | One UUID per authorised `auth.users` account. An enabled membership grants the first-factor owner check. Deleting the Auth user removes the membership. |
| `public.properties` | UUID and unique slug. Stores customer-facing title and descriptions, type, transaction, category, city, locality, neighbourhood, amenities, advertised prices, possession and RERA data. Manages publication and optional explicit copies in `public_address` and `public_location_label`. |
| `public.property_private_details` | Optional one-to-one owner-only record. Street address, coordinates, seller name and contact details, negotiation notes, internal comments, follow-up and internal specifications or metadata. Deleting a property cascades this record. |
| `public.developers` | Optional owner-managed developer relationship. Removing it clears the property reference. |
| `public.property_configurations` | Ordered child rows for BHK, carpet/built-up/plot area, bathrooms, parking and optional asking prices. Individual listings can use a single row. New projects can use multiple rows. |
| `public.property_media` | Ordered metadata linked to a property and a unique Storage path. Holds type, MIME, byte count, label, alt text, caption, cover flag and approval. A partial unique index permits one cover per property. |
| `public.enquiries` | Private customer contact and message, status, preferred contact time, optional listing and assignment. Deleting a property clears the reference while preserving the enquiry. |
| `public.enquiry_activities` | Private notes and follow-up times, with an optional owner actor. Activity is linked to its enquiry. |

Asking prices use integer paise and may carry a monthly or annual period. Areas use numeric square feet. Timestamps use `timestamptz`; possession uses a date. Update triggers maintain `updated_at` on mutable entities. Availability has `available`, `under-offer`, and `unavailable` states independently of the `draft`, `published`, `unpublished`, and `archived` publication states. A public listing requires `published` status and both approval and publication timestamps at or before the current time. Featured is an independent flag and still requires that same visibility rule.

Public callers use catalogue RPCs. The invoker functions read explicitly projected, read-only `private.catalogue_properties`, `private.catalogue_configurations` and `private.catalogue_media` views. These views use a security barrier and explicitly enforce the publication or media approval checks. The `private` schema stays outside the Data API. Anonymous requests have no grants on the base tables. Ordinary authenticated requests have owner-only base-table RLS and see no rows.

Search and related RPCs return slug, title, type, kind, category, transaction, city, locality, neighbourhood, advertised prices, configurations, possession and approved cover photos. Detail adds description, amenities, RERA, approved gallery and documents, and text expressly entered into the two public location fields. Both public location fields default to `NULL`; modifying the private address or coordinates never copies them into a public response. The dedicated media-delivery RPC resolves the path, MIME type and kind of one approved object on a visible listing by its UUID. The other RPCs return same-origin `/media/` URLs only.

The search response includes the scoped count, filtered count and page in one snapshot. The SQL sorts with stable date and slug tie breakers, intersects asking-price ranges, and applies BHK and carpet-area criteria to the same configuration row. `supabase/config.toml` disables seeding and exposes only the `public` schema through PostgREST.

Deleting a property also removes its configuration and media metadata. Storage objects are managed through the Storage API and require separate cleanup. The owner dashboard archives properties and manages publication and media. Customer-facing enquiry submission and notifications are planned separately.

## Phase 4 dashboard

`public.property_working_copies` has one row per property. It stores editable customer-facing fields, configurations, ordered media selections and a revision number. The live listing uses the Phase 3 catalogue tables and public field allowlists. Contact details, precise coordinates and notes remain in `property_private_details`. Draft saves increment the revision. Publishing a populated public address or map label requires explicit confirmation.

`public.property_audit` stores the property ID, Auth actor ID, action, revision and timestamp. It contains no property field values. Both new tables have owner-only read RLS and accept mutations through guarded routines.

`property_media` records server validation, retirement and purge timestamps. Removing an approved file from a working copy keeps it available until publication. Retirement stops application delivery. The server attempts Storage removal and can retry on a later save or publication. Existing approved files, if present, stay live and require a validated upload to be approved on a new revision.

## News and Blogs

Migration `20261205000100_editorial.sql` adds the following tables. Every table has owner-only read RLS. Browser roles have no direct write grants.

| Table | Purpose |
| --- | --- |
| `public.editorial_articles` | Section-scoped slug, private draft JSON, last approved live snapshot, revision, status and publication timestamps. Explicit publication copies the saved draft into the live snapshot. |
| `public.editorial_authors` | Reusable public display names for blog contributors. Contains no account identifiers or email addresses. |
| `public.editorial_images` | Article-linked WebP or allowed image metadata and canonical object paths in the private `editorial-media` bucket. Upload registration verifies the current article revision. |
| `public.editorial_audit` | Actor UUID, article ID, revision, timestamp and lifecycle action. |

Public listing, detail, sitemap and image functions read security-barrier views gated by approval and publication. Owner functions use the inherited MFA checks. Only an image referenced by the approved snapshot of a published article is eligible for public delivery. The migration contains no article seed data.
