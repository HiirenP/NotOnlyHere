# Performance Test Report

**Date:** 2026-12-19  
**Environment:** local dev servers, seeded DB, single client. Not a load test.  
**Method:** 8 sequential samples per endpoint via Node `fetch`. Page timings from Playwright `networkidle` navigation.

## API / HTML latency (ms)

| Endpoint | avg | p95 | min | max | status |
|---|---:|---:|---:|---:|---|
| GET `/health/ready` | 4 | 7 | 3 | 7 | 200 |
| GET `/api/v1/feed` | 33 | 49 | 22 | 49 | 200 |
| GET `/api/v1/circles` | 17 | 19 | 16 | 19 | 200 |
| GET `/api/v1/notifications` | 14 | 17 | 12 | 17 | 200 |
| GET `/api/v1/conversations` | 20 | 24 | 15 | 24 | 200 |
| GET `/login` HTML | 231 | 982 | 87 | 982 | 200 |
| GET `/app/feed` unauth | 105 | 116 | 95 | 116 | 307 |

Live audit samples during functional calls: feed 17–54ms, admin GETs typically 9–32ms.

## Browser page loads (authenticated, networkidle)

Typical member pages: ~1.3–3.0s. Slowest observed in crawl:

| Page | ms |
|---|---:|
| `/app/messages` | 5845 |
| `/app/ava` | 6315 |
| `/app/profile` | 5713 |
| `/app/invite` | 5419 |
| `/admin/content` | 4732 |

These are development-mode Next.js timings, not production build numbers.

## Responsive

Mobile viewport 390×844 feed: loaded, no horizontal overflow detected.

## Not measured

- Concurrent users / soak
- Production `next start` build
- Redis (compose service unused by app code; local Redis port conflict at start of QA)
- CDN / image pipeline at scale

## Finish pass

Latency samples were **not rerun** after CSRF/analytics changes. Functional finish-pass API calls still returned quickly (feed ~26ms, admin GETs typically 12–29ms in the live audit). Those are single-request observations, not a replacement for the original 8-sample table.

## Verdict

Local API latency is acceptable for a seeded dataset. Browser times reflect Next dev compilation and are not a production SLO. A production performance sign-off needs a built app and concurrent load, which this run did not do.
