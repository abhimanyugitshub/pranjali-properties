# Sitemap

| Route | Purpose | Phase |
| --- | --- | --- |
| `/` | Service introduction, catalogue entry, featured state, Pune localities and contact | 1 |
| `/properties` | Public catalogue with URL-backed search, filters, sorting and pagination. Displays an empty state until inventory is published. | 1–3 |
| `/properties/category/[slug]` | `residential`, `commercial`, `sale`, `rent` and `lease` are implemented in Phase 2. Upcoming and resale categories follow with inventory management. Enable plots and pre-leased only if offered. | 2–4 |
| `/properties/[slug]` | Published property details, related listings and direct contact. Submission and tracked enquiries follow in Phase 5. | 2–5 |
| `/about`, `/contact` | Company information and enquiry or direct contact. Phase 1 links to homepage sections. | 6 |
| `/blog`, `/blog/[slug]` | Published editorial content | 6 |
| `/privacy`, `/terms`, `/disclosures` | Owner-approved policies and property disclosures | 6 |
| `/admin/login`, `/admin/mfa`, `/admin` | Owner sign-in, TOTP verification and protected landing page. The management dashboard follows in Phase 4. | 3–4 |
| `/admin/media/upload`, `/media/[id]` | Owner-only validated upload and public delivery of published approved media | 3 |
| `/admin/properties`, `/admin/properties/[id]` | Listing creation, media, preview and publication | 4 |
| `/admin/enquiries`, `/admin/enquiries/[id]` | Enquiry status, assignments, notes and follow-ups | 5 |
| `/admin/content` | Settings, categories, homepage and blog editing | 4–6 |
| `/robots.txt`, `/sitemap.xml` | Crawler rules and canonical published pages | 6 |

Catalogue searches use `q`, `type`, `transaction`, `kind`, `bhk`, `possession`, `minBudget`, `maxBudget`, `minArea`, `maxArea`, `sort` and `page` so criteria survive refresh and can be shared. Empty public catalogues and categories use `noindex` in Phase 2. Revisit catalogue indexing when inventory is connected.

## Editorial

- `/news` and `/blogs` expose separate editorial indexes with search and topic filters.
- `/news/[slug]` and `/blogs/[slug]` expose published articles.
- `/sitemap.xml` includes public editorial routes and published article URLs.
- `/admin/editorial/news` and `/admin/editorial/blogs` are owner-only management areas with private edit and preview pages.
