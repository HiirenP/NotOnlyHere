# API Test Report

**Date:** 2026-12-19  
**Target:** Nest `http://localhost:3001` and Next BFF `http://localhost:3000/api/*`  
**Auth:** cookie sessions from seeded accounts

## Automated Nest e2e

Command: `npm test --workspace @notonlyhere/api`

| Run | Result |
|---|---|
| First QA run | 82 passed, 1 failed (`phase15` locked resource expected 403, got 404) |
| Isolated phase15 rerun | 5/5 passed |
| Full rerun before fixes | 83/83 passed |
| After lockout change + worker running | 82/83 — disposable login 401 because worker had removed that user’s credential |
| After phase2 test restored disposable credential | 83/83 passed |
| Finish pass after CSRF test headers | **83/83 passed** |

Worker: `npm test --workspace @notonlyhere/worker` → **1/1 passed**.

## Live Nest audit (`docs/qa/_run-live-api-audit.mjs`)

Finish pass: **78 cases, 77 PASS, 0 FAIL, 1 INFO**. The script now sends `x-csrf-token` from the `noh_csrf` cookie.

Covered: health, unauthenticated 401, login success/failure, empty login 400, member vs admin RBAC, feed CRUD, IDOR edit 403, XSS stored as text, circles/conversations/notifications/stories/wellness/AI/events/resources/blogs, all listed admin GET modules with member 403, OAuth start 302, duplicate register 400, invalid UUID 400, security headers, sessions/profile/connections, moderator/analyst RBAC, malformed webhook 400, logout then 401.

INFO: CORS header check deferred to browser/BFF path.

Direct CSRF probe (not in the 78-case script): authenticated `POST /api/v1/posts` without CSRF header → **403** `CSRF_REJECTED`; with matching header → **201**.

## Extra live checks (`docs/qa/_run-live-api-audit-extra.mjs`)

Finish pass: **31 cases, 25 PASS, 0 FAIL, 6 INFO**.

PASS highlights: HttpOnly session cookies, SameSite=Lax, invalid UUID 400, empty login 400, post delete IDOR 403, CSRF reject without token (X-012 403), lockout after 5 failures, suspended/banned/pending login 401, member admin denial, paid resource 403, weak password 400, editor RBAC.

INFO:

- X-008 local unsigned complete webhook still accepted in development because `STRIPE_WEBHOOK_SECRET` is unset (201).
- X-010 conversation 200 for member2 is expected when participant.
- X-022 XSS accepted by API.
- X-025/X-026 OAuth not configured.
- X-031 staff analytics 403.

## Stripe HMAC isolated check

`npx tsx docs/qa/_run-stripe-hmac-check.mjs` with production env and local-only secret:

| Case | Result |
|---|---|
| Missing signature | 401 `INVALID_SIGNATURE` |
| Bad `v1` | 401 `INVALID_SIGNATURE` |
| Valid `t=,v1=` | accepted |
| Timestamp older than 5 minutes | 401 `INVALID_SIGNATURE` |

## BFF

| Check | Result |
|---|---|
| Login form POST `/api/auth/login` | PASS |
| Authenticated BFF `POST /api/posts` with cookies | 201 PASS — BFF forwarded CSRF |
| `POST /api/analytics/events` | 201 PASS |
| Member `/api/admin/users` | 403 PASS |
| `GET /api/wellness/checkins` after fix | 200 PASS |

## Error handling after fixes

| Input | Before | After |
|---|---|---|
| Login `{}` | 500 | 400 |
| Invalid UUID on authenticated post/admin user | 500 | 400 |
| Malformed Stripe webhook | 500 | 400 |
| Authenticated mutation without CSRF | 201 | 403 |

## Verdict

Nest authz, IDOR on posts/conversations, admin permission gates, and CSRF rejection passed executed tests. Production webhook authenticity is implemented and unit-checked with HMAC; live Stripe was not used. Live OAuth remains blocked without credentials.
