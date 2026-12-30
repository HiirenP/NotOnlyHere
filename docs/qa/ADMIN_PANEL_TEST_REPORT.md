# Admin Panel Test Report

**Date:** 2026-12-19  
**Environment:** local `http://localhost:3000/admin`  
**Admin account:** `admin@notonlyhere.local`  
**Member denial account:** `demo@notonlyhere.local`

## Access control (executed)

| Check | Result |
|---|---|
| Unauthenticated BFF `GET /api/admin/users` | 401 PASS |
| Member BFF `GET /api/admin/users` | 403 PASS |
| Member HTML `/admin` | 307 → `/app` PASS |
| Admin BFF `GET /api/admin/users` | 200 PASS |
| Member Nest admin routes | 403 PASS (roles, circles, safety, flags, reports, blogs, donations, analytics, audit, broadcasts, migration) |
| Moderator flags | 200 PASS |
| Moderator roles (`*` required) | 403 PASS |
| Analyst dashboard | 200 PASS |
| Analyst users | 403 PASS |
| Editor users | 403 PASS |
| Editor blogs | 200 PASS |
| Staff analytics dashboard | 403 INFO (role has no analytics permission in current matrix) |

## Page loads (Playwright, admin session)

| Route | Result | Notes |
|---|---|---|
| `/admin` | PASS | Finish-pass browser: Engagement 255,296; Profile views 73,832; Impressions 892,271; Reach 459,221 |
| `/admin/analytics` | PASS | After load: New registrations 1; Monthly active 2; Tracked events 138; Funnel conversion 9%; Daily signups 300 |
| `/admin/users` | PASS | After load: 20 members, “Showing 1 – 8 of 20 results” |
| `/admin/users/detail` | PASS | Loads |
| `/admin/roles` | PASS | Loads |
| `/admin/circles` | PASS | Loads |
| `/admin/safety` | PASS | Finish-pass CTA “Open safety queue” landed on `/admin/safety`; 5 results |
| `/admin/content` | PASS | Loads |
| `/admin/donations` | PASS | Loads |
| `/admin/broadcasts` | PASS | Loads |
| `/admin/migration` | PASS | Loads |
| `/admin/audit` | PASS | Loads |

Design-parity suite admin routes: **9/9 PASS**. Finish-pass crawl UI-051–UI-062: PASS.

## Observed admin product issues

| ID | Finding | Severity | Finish-pass status |
|---|---|---|---|
| BUG-012 | Dashboard engagement / profile views / impressions / reach stay 0 | High | Fixed — seed aggregates plus ingest; browser showed non-zero cards |
| BUG-013 | Sidebar “Upgrade plan” is a non-product CTA | Low | Fixed — “Open safety queue” |
| BUG-014 | Users list first paint showed “0 results” until fetch completed | Low UX | Fixed — loading title hides the empty helper |

## Verdict

Admin HTML and Nest RBAC held under executed checks. The panel is usable with seeded data. Analytics widgets now show seeded aggregates and ingested events. Live production analytics still need a staging ingest volume check.
