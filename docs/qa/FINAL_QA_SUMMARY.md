# Final QA Summary

**Product:** NotOnlyHere web + Nest API + worker  
**Date:** 2026-12-19  
**Environment:** local only (`localhost:3000` web, `localhost:3001` API)  
**Production readiness:** **Not ready for production cutover**

This report is from a full automated rerun after the finish-pass fixes. Functional, security, and browser suites passed. Type-check failed. Live OAuth, live Stripe, and real email remain blocked.

## What was executed

1. Confirmed API and web were up; unlocked seeded accounts.
2. Ran API e2e, worker unit, workspace type-check, and Stripe HMAC check.
3. Reseeded the local database.
4. Ran live API audit and extra security/API checks.
5. Ran web smoke, design parity, member integration, auth/onboarding, and the Playwright crawl.
6. Wrote this summary from those executed results.

## Scoreboard (this rerun)

| Bucket | Result |
|---|---|
| API e2e | **83/83 PASS** |
| Worker unit | **1/1 PASS** |
| Web smoke | **23/23 PASS** |
| Design parity | **28/28 PASS** |
| Member integration | **19/19 PASS** |
| Auth/onboarding | **20/20 PASS** |
| Live API audit | **77 PASS / 0 FAIL / 1 INFO** |
| Extra security/API | **25 PASS / 0 FAIL / 6 INFO** |
| Browser crawl | **51 PASS / 0 FAIL / 0 INFO** |
| Stripe HMAC isolated check | **PASS** |
| Workspace type-check | **FAIL** |

## Passing product checks

- Seeded member and admin logins, feed, composer, search, circles, messages, notifications, mood, resources, settings, logout.
- CSRF rejection without token; authenticated mutations succeed with the token / BFF forward.
- Admin RBAC, member denial of `/admin`, lockout, suspended/banned/pending login gates.
- Analytics dashboard reads seeded aggregates; member search finds the restored “mental” post and Jordan posts.
- Production Stripe HMAC path rejects missing, bad, and stale signatures.

## Failures and blockers

### Failed this rerun

**Type-check:** `npm run type-check` failed.

- API: `apps/api/src/auth/oauth.service.ts` passes `transaction.codeVerifier` (`string | null`) into `exchangeGoogleCode`, which expects `string`.
- Web: missing `lucide-react` types, plus `FeedRightRail.tsx` / `Shells.tsx` TypeScript errors.

These did not fail the runtime browser or API suites, but CI type-check would fail.

### Still blocked / not executed

1. Google/Apple live login — client IDs/secrets and Apple keys are empty locally. Start redirects to `oauth_not_configured`.
2. Live Stripe Checkout charges/refunds — not executed. Local unsigned webhooks remain allowed when non-production and the secret is unset.
3. Real email/SMS delivery — worker logs only.
4. Production must disable `PHASE0_DEV_AUTH`, set Secure cookies, run the worker, and set `STRIPE_WEBHOOK_SECRET`.
5. Performance load/production build timings were not rerun in this pass.

## Recommendation

Do not ship to production on this evidence. Local seeded runtime suites passed on this rerun. Fix type-check, then run a production-like staging pass with HTTPS cookies, worker, Stripe test mode, and real OAuth apps before cutover.

Supporting files: `AUTOMATED_TEST_RESULTS.md`, `BUG_TRACKER.md`, `API_TEST_REPORT.md`, `SECURITY_AUDIT_REPORT.md`, `FUNCTIONAL_TEST_REPORT.md`, `ADMIN_PANEL_TEST_REPORT.md`.
