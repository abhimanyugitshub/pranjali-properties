# Application security

## Owner authentication

- Existing owners sign in with a Supabase email/password session and verify a time-based authenticator code. Provision the two accounts individually and disable public signup and anonymous sign-ins in the hosted Auth settings.
- The app verifies the current user with Supabase Auth and checks active owner membership. Database RLS applies the same membership check and requires an `aal2` claim. An ordinary authenticated user or an owner who has only entered their password receives no owner access.
- Admin pages and actions are server-only. Sessions use HTTP-only, SameSite Lax cookies, with Secure enabled for the HTTPS deployment origin. Next.js refreshes sessions on admin routes. Admin responses use private, no-store caching and noindex. The upload route also checks the exact request origin.
- Only operators with access to the Supabase SQL Editor can create or enable owner membership. To revoke access, set `private.owners.enabled` to false for that user UUID. Their current session then fails the ownership check on its next request. Use dashboard Auth administration for password or MFA recovery and revoke existing sessions when appropriate.

## Phase 3 database and media baseline

- Anonymous callers have no application base-table grants. Ordinary authenticated callers see no base-table rows under the verified-owner policies. The catalogue functions read fixed-column security-barrier views in the unexposed `private` schema. The views use their owner's privileges and explicitly enforce publication, parent visibility and media approval even when a verified owner calls the functions.
- Keep confidential listing data in `property_private_details`. The public address and location fields are separate, optional copies and default to empty. Public description, amenities, captions and published documents should contain customer-facing information. Precise coordinates, seller contacts, internal notes and internal specifications have no catalogue projection.
- Only active MFA-verified owners can write listings, configurations, developers or media metadata. Enquiries and activities are private. Anonymous users have no grants on them. Ordinary authenticated users have no matching policies. There is no public enquiry write endpoint in Phase 3.
- `property-media` is a private bucket. Each path takes the form `<property UUID>/<kind>/<media UUID>.<extension>`. The bucket permits JPEG, PNG, WebP and PDF at up to 4 MiB. The upload route also checks file signatures and media kind. Photo uploads accept images and brochures accept PDFs. Documents and floor plans accept either.
- New uploads start unapproved. Media delivery requires an approved-media RPC result and an independently authorised Storage read. The RPC can resolve approved object paths only. Public catalogue responses use `/media/<id>` URLs. The route serves PDFs as attachments and sets no-store and nosniff headers. The image optimizer is restricted to bundled images. A visitor may retain a file already downloaded while it was public.
- Uploads require the owner’s session and use a publishable key. The service-role credential is absent from the web app. The optional test runner uses only a disposable local admin key to provision test users. Application SQL migrations contain neither real inventory nor Auth credentials.

## Remaining controls

Phase 5 will add rate-limited enquiry submission and notification delivery. Verify hosted Auth settings, full-stack tests, HTTPS, backup restoration and monitoring before release.

## Phase 4 dashboard boundary

Each owner page and mutation verifies the Supabase session, active membership and TOTP assurance. PostgreSQL repeats the owner check. Browser roles cannot directly write properties, configurations, private details or media records. Publication locks the working copy and commits the live changes and audit entry together. Stale edits are rejected. Private preview pages and files carry no-store and noindex headers.

Phase 4 removes the four direct access policies on the existing private bucket. Browser sessions, including verified owners, cannot directly read, upload, delete or sign files. The upload route validates request origin, size, type and file signature before using the server key to write an immutable object. A service-only receipt adds it as private. Public file delivery checks the approved catalogue projection on every request. Admin file delivery checks active MFA-verified ownership. Both endpoints use the server-only client without issuing signed URLs.

A failed registration with uncertain outcome can leave a private orphan. Reconcile it against media metadata before deleting it. Archiving preserves the listing records and associated files.

### Approved public file delivery

`GET /media/[id]` is the public read exception for the server-side Supabase secret. It accepts a single UUID path segment and uses the anonymous `catalogue_media` lookup to require an approved file on a published, approved listing. The returned path must match the requested media UUID, a property UUID, an allowlisted media kind and its MIME extension. The server downloads that exact path from the fixed private `property-media` bucket. Query parameters and request headers cannot override these selections. The secret stays in the server environment and the route reports generic errors without credentials or upstream diagnostics. Owner operations use their separate MFA checks.

Public responses use `Cache-Control: private, no-store` and `X-Content-Type-Options: nosniff`. Images are delivered inline with their allowlisted image type. PDFs use a generated attachment filename and a sandboxed Content Security Policy. These headers control delivery. Uploaded PDF contents remain intact.

Unpublishing takes effect for visibility checks that start after the database transaction commits. New requests to an old URL return `404` while the listing is unpublished or the file is unapproved. A request whose lookup already authorized it may finish during or after unpublishing because approval and Storage download are separate operations. There is no signed URL or application cache to expire. A visitor can still keep bytes they already downloaded.

The application has no request rate limit for public file delivery. Each permitted request can reach both the database and Storage, so abuse can consume application capacity and bandwidth. Configure and verify a shared ingress rate limit for `/media/*` before exposing it to public traffic. Check normal gallery loads and downloads when selecting the limit.

## Editorial controls

The News and Blogs dashboard uses the existing owner guard and inherits the private, no-store and noindex headers. Database write functions verify active membership and `aal2`. The upload route also checks the origin and verified owner identity before it uses the server-only Storage client. The receipt rechecks active membership, the article revision, storage object and canonical path. Direct browser Storage uploads, reads and signed URLs have no policy in the new editorial bucket.

Article bodies are bounded JSON trees. PostgreSQL validates allowed node types, attributes, links and image ownership. Next.js renders the validated values as React text and elements. News source links use HTTPS. The structured-data script escapes opening angle brackets. Image uploads accept JPEG, PNG and WebP up to 4 MiB, require a matching signature, decode under a pixel limit, and convert to WebP without retaining source metadata. Private previews use the protected image route. Public editorial files use the documented public media exception and the same `/media/` prefix for hosting-layer rate limiting.

Visibility is checked on every public image request. A request authorised just before unpublish can finish, and visitors may retain bytes already saved. Retired or unused uploads remain privately stored for possible reuse or operator reconciliation. No automated deletion is scheduled.
