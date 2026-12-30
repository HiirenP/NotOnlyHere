# Automated Test Results

**Date:** 2026-12-19  
**Rerun:** full automated suite, local only  
**Rule:** only executed commands are listed. Failures are not rewritten as passes.

## Suites (this rerun)

| Suite | Command | Result |
|---|---|---|
| API Vitest e2e | `npm test --workspace @notonlyhere/api` | **83 passed, 0 failed** (19 files, 40.19s) |
| Worker Vitest | `npm test --workspace @notonlyhere/worker` | **1 passed, 0 failed** |
| Web smoke | `npm run test:smoke --workspace @notonlyhere/web` | **23 passed, 0 failed** |
| Design parity | `npm run test:design --workspace @notonlyhere/web` | **28 passed, 0 failed** |
| Member integration | `npm run test:member --workspace @notonlyhere/web` | **19 passed, 0 failed** |
| Auth onboarding | `node apps/web/test/auth-onboarding.browser.spec.mjs` | **20 passed, 0 failed** |
| Type-check | `npm run type-check` | **FAIL** — API 1 error, web multiple errors; worker/contracts/ui passed |
| Live API audit | `node docs/qa/_run-live-api-audit.mjs` | **77 PASS / 0 FAIL / 1 INFO** |
| Extra security/API | `node docs/qa/_run-live-api-audit-extra.mjs` | **25 PASS / 0 FAIL / 6 INFO** |
| Browser crawl | `node docs/qa/_run-browser-qa.mjs` | **51 PASS / 0 FAIL / 0 INFO** |
| Stripe HMAC check | `npx tsx docs/qa/_run-stripe-hmac-check.mjs` | missing/bad/stale rejected; valid HMAC accepted |

Database was reseeded with `npm run db:seed` after the API e2e run and before the web/live suites. Seeded lockouts were cleared after the extra lockout check.

## Member integration (this rerun)

```
PASS: Search API returns 1 results for mental
PASS: Jordan profile has 1 posts
19 passed, 0 failed
```

## Type-check failures (this rerun)

`npm run type-check` exited non-zero.

API:

```
src/auth/oauth.service.ts(128,59): error TS2345: Argument of type 'string | null' is not assignable to parameter of type 'string'.
```

Web (representative):

- `lucide-react` has no declaration file (`TS7016`) across admin/member design components
- `src/design/components/social/FeedRightRail.tsx(49,21): Property 'setTimeout' does not exist on type 'never'`
- `src/design/layouts/Shells.tsx` filter callbacks typed against `unknown` (`TS2769`)

Worker, contracts, and ui type-check passed.

## Live INFO cases kept as INFO

- Live API audit CORS header check deferred to browser/BFF
- Local unsigned Stripe webhook accepted in development when secret is unset
- member2 conversation read returned 200 (participant case)
- API stores XSS payload as text
- Google/Apple OAuth start redirects `oauth_not_configured`
- Staff analytics dashboard 403

## CI gap

`.github/workflows/ci.yml` runs migrate, seed, type-check, API tests, and API build. Web/browser suites are not in CI. This rerun executed them locally. CI type-check would currently fail on the errors above.
