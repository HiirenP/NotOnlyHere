# Security Audit Report

**Date:** 2026-12-19  
**Scope:** local safe checks only. No exploit development, no production targets, no credential stuffing beyond seeded lockout verification.

## Confirmed controls

| Control | Evidence |
|---|---|
| Unauthenticated member APIs rejected | `GET /account` 401, `GET /feed` 401 |
| Password hashes not returned | Account payload check PASS |
| Session cookies HttpOnly + SameSite=Lax | Login `Set-Cookie` inspection |
| CSRF cookie readable, not HttpOnly | `noh_csrf` present; extra suite X-003 PASS |
| CSRF required on authenticated mutations | POST `/posts` cookie without `x-csrf-token` → 403 `CSRF_REJECTED`; matching header → 201 |
| Member cannot call admin APIs | Nest and BFF 403 |
| Member HTML `/admin` redirected | 307 `/app` |
| Suspended / banned / unverified login blocked | 401 with status codes |
| Account lockout | Extra suite X-013 PASS |
| Post edit/delete IDOR denied | 403 |
| Stored XSS not executed in feed | Payload visible as text |
| SQL-like search string | 200, no 500 |
| Weak password rejected | 400 |
| Duplicate email register | 400 |
| Logout invalidates session | Account 401 after logout |
| Production Stripe HMAC | Isolated check rejects missing/bad/stale signatures |

## Findings

| ID | Severity | Finding | Status |
|---|---|---|---|
| BUG-002 | Critical | Unauthenticated `POST /api/v1/internal/outbox/noop` returned 201 and wrote outbox rows | Fixed — now 404 |
| BUG-003 | High | No account lockout; `failedAttempts` incremented but `lockedUntil` never set | Fixed — lock after 5 failures / 15 min; retested `ACCOUNT_LOCKED` |
| BUG-004 | High | Missing `X-Content-Type-Options` / `X-Frame-Options`; `X-Powered-By: Express` | Fixed on API and web |
| BUG-005 | High | Stripe webhook accepted unsigned events whenever secret was missing, including production-default logic | Fixed for production — HMAC `t=,v1=` required. Local unsigned still allowed when non-production and secret unset |
| BUG-006 | High | CSRF cookie issued, never verified by API or BFF | Fixed — Nest verifies double-submit when `noh_access` is present; BFF `proxyToApi` forwards the cookie token |
| BUG-007 | Medium | Invalid input caused 500s (empty login, bad UUID, malformed webhook) | Fixed to 4xx |
| BUG-008 | Medium | Worker `notification.email` crashed on missing notification FK and retried forever | Fixed — null FK allowed; max 8 attempts then DEAD |
| BUG-015 | Medium | Dev auth buttons and `PHASE0_DEV_AUTH=true` on local login | Acceptable locally; must stay off in production |
| BUG-016 | Medium | OAuth Google/Apple not configured | BLOCKED live; login now surfaces `oauth_not_configured` |
| BUG-017 | Low | Cookies not `Secure` on local HTTP | Expected locally; required in production HTTPS |

## CSRF note

Authenticated Nest mutations now require matching `noh_csrf` cookie and `x-csrf-token`. Login, register, password reset, email verify, dev-session, Stripe webhook, and OAuth callbacks are exempt. The BFF copies `noh_csrf` into `x-csrf-token` for proxied calls. SameSite=Lax remains the browser cross-site POST control; the BFF auto-forward is defense-in-depth for direct API access, not a replacement for SameSite.

## Stripe note

When `NODE_ENV=production` or a webhook secret is set outside `STRIPE_MODE=dev`, the API verifies Stripe’s signed payload. Local development without a secret still accepts unsigned JSON so seeded payment tests can run. Live Stripe dashboard delivery was not executed.

## Outbox / worker

Worker was started for QA. Production must run the worker continuously.

## Verdict

Critical unauthenticated outbox write is closed. Lockout, headers, CSRF verification, and production webhook HMAC are in place and retested locally. The app is **not** production-security-ready until live OAuth credentials, Stripe test-mode delivery, Secure cookies, and `PHASE0_DEV_AUTH` shutdown are done on staging.
