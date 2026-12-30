# Functional Test Report

**Date:** 2026-12-19  
**Environment:** local only — `http://localhost:3000` (web), `http://localhost:3001` (API), Postgres, worker started during QA.  
**Accounts:** seeded `@notonlyhere.local` users, password `Demo1234!`. No production data.

Code inspection was not treated as a pass. Results below come from executed browser, BFF, and API checks. Finish-pass numbers are the latest executed results.

## Scope executed

| Area | Method | Result |
|---|---|---|
| Marketing `/`, `/blog`, `/register` | Playwright crawl | PASS |
| Member login (email + username + returnTo) | Browser + smoke suite | PASS |
| Onboarding gate | `auth-onboarding.browser.spec.mjs` | 20/20 PASS |
| Member routes (`/app/*` listed below) | Playwright crawl UI-010–UI-038 | PASS |
| Composer publish | Smoke + finish-pass browser | PASS — `QA finish pass composer check` saved and visible after feed reload |
| Feed reaction | Finish-pass browser Support click | PASS — Support (1); Support Given 2 → 3 |
| Search `q=mental` | Member integration after reseed | PASS — 1 result |
| Jordan profile posts | Member integration after reseed | PASS — 1 post |
| Messages / conversations | API + member suite | PASS |
| Circles / Anxiety Support | Member suite | PASS |
| Events RSVP controls | Member suite | PASS |
| Resources list | Member suite | PASS |
| Mood / wellness | Browser | PASS; `/app/wellness` redirects to `/app/mood` by design |
| Ava | Browser | PASS (dev canned provider) |
| Settings pages | Crawl | PASS; `/app/profile/edit` redirects to `/app/settings` by design |
| XSS payload in feed | Browser text check | PASS — rendered as text, not executed |
| Logout / protected route | Smoke + finish-pass browser | PASS |
| Paid resource lock | API GET `/resources/deep-dive-workbook` | PASS 403 without entitlement |
| Analytics beacon | Browser resource timing | PASS — `POST /api/analytics/events` fired |

### Member routes loaded while authenticated

`/app`, `/app/feed`, `/app/composer`, `/app/search`, `/app/saved`, `/app/circles`, `/app/connections`, `/app/messages`, `/app/notifications`, `/app/invite`, `/app/ava`, `/app/mood`, `/app/wellness`, `/app/events`, `/app/resources`, `/app/explore`, `/app/stories/new`, `/app/profile`, `/app/profile/edit`, `/app/settings` and nested settings pages.

Playwright crawl finish pass: **51 PASS / 0 FAIL / 0 INFO**.

Member integration finish pass: **19/19 PASS**.

## Defects found during functional execution

| ID | Finding | Status |
|---|---|---|
| BUG-001 | BFF `GET /api/wellness/checkins` returned 405 while Nest GET works; feed rail calls this | Fixed, retested 200 |
| BUG-010 | Existing web suites looked for a “Log in” button; UI says “Sign In” | Test selectors updated; smoke/design now pass |
| BUG-011 | Member integration expects seed copy/data that e2e runs replaced | Fixed after reseed; finish pass 19/19 |
| BUG-012 | Analytics ingest missing; dashboard zeros | Fixed; beacon and dashboard verified |

## Not executed / BLOCKED

| Item | Reason |
|---|---|
| Google / Apple OAuth completion | Client IDs empty; start redirects to `oauth_not_configured`; login now shows “Google or Apple sign-in is not configured yet.” |
| Real email inbox | Worker logs only |
| Phone verification | Not in product |
| 15-minute access-token expiry wait | Timeboxed out of this run |
| Live Stripe Checkout | Dev stub only; no live charges |

## Verdict

Core member journeys work on local seed data: login, feed, compose, reactions, circles, messages, notifications, mood, resources, settings, logout. Finish pass closed seed-data drift and analytics ingest. Live OAuth remains blocked without client credentials.
