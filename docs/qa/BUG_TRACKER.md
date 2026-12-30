# Bug Tracker

**Date:** 2026-12-19  
**Environment:** local QA  
**Retest:** finish pass after CSRF, Stripe HMAC, analytics ingest, seed restore, admin UI, OAuth code

| ID | Severity | Area | Title | Status | Evidence / retest |
|---|---|---|---|---|---|
| BUG-001 | High | BFF | `GET /api/wellness/checkins` 405 | Fixed | Browser console 405; after GET handler, BFF 200 |
| BUG-002 | Critical | API | Unauthenticated outbox noop | Fixed | Was 201; now 404 |
| BUG-003 | High | Auth | Failed logins never locked account | Fixed | 5 failures then `ACCOUNT_LOCKED`; extra suite X-013 PASS |
| BUG-004 | High | HTTP | Missing frame/nosniff headers; Express powered-by | Fixed | API `nosniff` + `DENY`; web `DENY` |
| BUG-005 | High | Payments | Unsigned webhook accepted if secret missing | Fixed for production path | Isolated HMAC check: missing/bad/stale signature → 401; valid `t=,v1=` → 200. Local unsigned still allowed when non-production and secret unset (X-008 INFO 201) |
| BUG-006 | High | CSRF | CSRF cookie unused | Fixed | Nest POST `/posts` with session cookie and no `x-csrf-token` → 403 `CSRF_REJECTED`. Matching header → 201. BFF `/api/posts` with cookies → 201 |
| BUG-007 | Medium | API | Empty login / bad UUID / bad webhook returned 500 | Fixed | Now 400 |
| BUG-008 | High | Worker | Notification email FK failure retried forever | Fixed | Worker logs “notification email delivered” |
| BUG-009 | Medium | Ops | Worker was not running; outbox backlog | Mitigated in QA | Started `dev:worker`; must be in deploy runbook |
| BUG-010 | Medium | Tests | Web suites used “Log in” / old composer copy | Fixed | Smoke 23/23, design 28/28 |
| BUG-011 | Low | Tests/data | Member suite `mental` search and Jordan posts empty | Fixed | After reseed: search `mental` 1 result; Jordan posts 1; member suite 19/19 |
| BUG-012 | High | Analytics | Dashboard metrics all 0; web never ingests analytics events | Fixed | Beacon `POST /api/analytics/events`; dashboard Engagement 255,296 after reseed + ingest; analytics page Tracked events 138 |
| BUG-013 | Low | Admin UI | “Upgrade plan” placeholder CTA | Fixed | Sidebar now “Open safety queue” → `/admin/safety` |
| BUG-014 | Low | Admin UI | Users table flashes empty while loading | Fixed | Loading title `Loading members…`; empty helper hidden while title starts with Loading |
| BUG-015 | Medium | Auth | Local demo login + prefilled credentials | Open for prod | `PHASE0_DEV_AUTH=true` locally |
| BUG-016 | High | Auth | Google/Apple OAuth incomplete / unconfigured | BLOCKED live; code completed locally | Start redirects `oauth_not_configured`; login now shows that message. Google callback exchanges code when client id+secret exist. Apple callback still needs team/key credentials |
| BUG-017 | Medium | Payments | Live Stripe not tested | BLOCKED | Dev stub only; no live charges |
| BUG-018 | Medium | Email | Real mailbox delivery not tested | BLOCKED | Dev log transport |
| BUG-019 | Low | QA first pass | phase15 resource 404 vs 403 | Not reproduced | Later 83/83; finish-pass API suite 83/83 |
| BUG-020 | Medium | Redis | Compose Redis not used by app; port 6379 conflict at start | Open | Ready check still passed via Postgres |
| BUG-021 | High | Types | `npm run type-check` fails | Open | Full rerun 2026-12-19: API OAuth `codeVerifier` nullability; web `lucide-react` types and related TS errors |

## Counts

- Found this audit: 21
- Fixed / closed after finish pass: 14 (001–008, 010–014, plus 009 mitigated locally)
- Open: 3 (015, 020, 021)
- Blocked external: 3 (016 live credentials, 017 live Stripe, 018 real email)
- Not reproduced: 1 (019)
