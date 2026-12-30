# PROJECT_TESTING_MAP

**Status:** Phase 1 inventory from code inspection. Nothing in this file is a pass/fail test result.  
**Environment for later testing:** local only (`localhost:3000` web, `localhost:3001` API, Postgres, Redis). Production/live customer data is out of scope.  
**Date of inventory:** 2026-12-19

Code existence is not treated as proof that a feature works.

---

## 1. Project structure

| Path | Role |
|---|---|
| `apps/web` | Next.js 15 member app + admin panel + BFF (`/api/*`) |
| `apps/api` | NestJS 11 REST API (`/api/v1`) + Socket.IO `/messages` |
| `apps/worker` | Outbox poller, email log (dev), exports, deletions, moderation, blog schedule, analytics DAU |
| `packages/contracts` | Shared TypeScript API types |
| `packages/ui` | Shared design tokens/components |
| `packages/config` | Shared TS config |
| `DesignApp` | Vite design preview (mock data, not runtime) |
| `Website` | Static marketing site (Vite) |
| `apps/api/prisma` | PostgreSQL schema, migrations, seed |
| `docker-compose.yml` | Postgres 16 + Redis 7 |

Workspaces: npm workspaces `apps/*`, `packages/*`. Node >= 20.

---

## 2. Technologies

| Layer | Stack |
|---|---|
| Frontend | Next.js 15, React 19, Tailwind, Socket.IO client |
| BFF | Next route handlers, cookie-forwarding proxy to Nest |
| API | NestJS, Express, cookie-parser, Prisma |
| DB | PostgreSQL via Prisma |
| Cache/queue | Redis in compose; **no Redis client found in API/worker source** |
| Auth | Server sessions in DB; httpOnly `noh_access` / `noh_refresh`; `noh_csrf` issued |
| Password | argon2id |
| Realtime | Socket.IO namespace `/messages` on API origin (bypasses Next BFF) |
| Tests | API: Vitest + Supertest (phase e2e). Web: Playwright library scripts. Worker: Vitest |

---

## 3. Runtime communication

```text
Browser
  → Next page (requireAccount / requireAdmin)
  → design screen
  → fetch same-origin /api/...
  → BFF proxyToApi (forwards cookies)
  → Nest /api/v1/...
  → Prisma / PostgreSQL

Messages realtime:
Browser → Socket.IO http://localhost:3001/messages (session cookie)

Worker:
Polls outbox_events every ~3s → side effects (dev email logs, flags, exports)
```

There is no Next `middleware.ts`. HTML route protection is in `apps/web/src/lib/require-account.ts`. BFF routes do **not** re-check admin roles; Nest guards are the permission boundary.

---

## 4. Authentication and authorization

| Mechanism | Detail |
|---|---|
| Register / login / logout | Cookie session |
| Email verify / resend | Token emails (worker logs in dev) |
| Forgot / reset password | Token emails (worker logs in dev) |
| Sessions | Access ~15 min, refresh ~30 days, family TTL 90 days |
| AuthGuard | Requires ACTIVE user from `noh_access` |
| AdminGuard | Auth + `@AdminPermission` (role permission or `*`) |
| requireAdmin (web) | Any of SUPER_ADMIN, STAFF, MODERATOR, CONTENT_EDITOR, ANALYST |
| Dev login | `PHASE0_DEV_AUTH=true` and non-production |
| OAuth Google/Apple | Start/callback exist; linking/Apple flow incomplete in code (must be tested, not assumed) |
| CSRF | Cookie issued; **no CSRF verification found in API source** |

Seeded local accounts (password `Demo1234!`):

| Email | Role |
|---|---|
| `demo@notonlyhere.local` | Member (Alex Morgan after design seed) |
| `member2@notonlyhere.local` | Member |
| `admin@notonlyhere.local` | SUPER_ADMIN |
| `moderator@notonlyhere.local` | MODERATOR (admin demo seed) |
| `editor@notonlyhere.local` | CONTENT_EDITOR |
| `analyst@notonlyhere.local` | ANALYST |
| `staff@notonlyhere.local` | STAFF |

---

## 5. Member application modules (HTML)

Public: `/`, `/blog`, `/blog/[slug]`, `/legacy/*`, `/circles/invites/[token]`.

Auth: `/login`, `/register`, `/verify-email`, `/forgot-password`, `/reset-password`.

Member (`/app/*`): onboarding, feed, composer, post, search, saved, circles (+ detail, invites), profile, connections, messages, notifications, invite, Ava, mood/wellness, events, resources, explore, stories composer, settings (profile, security, connections, sessions, reports, blocked, Ava, data export, delete).

---

## 6. Admin panel modules

| Route | Screen |
|---|---|
| `/admin` | Dashboard |
| `/admin/analytics` | Analytics |
| `/admin/users` + `/admin/users/detail` | Users |
| `/admin/roles` | Roles & permissions |
| `/admin/circles` | Circles |
| `/admin/safety` | AI flags + member reports |
| `/admin/content` | Blog / Events / Resources |
| `/admin/donations` | Donations |
| `/admin/broadcasts` | Broadcasts |
| `/admin/migration` | Migration / redirects |
| `/admin/audit` | Audit log |

---

## 7. API inventory (Nest `/api/v1`)

Health is unprefixed: `GET /health/live|startup|ready`.

### Public / unauthenticated (must still be tested)

- Auth: register, login, logout, email verify/resend, password forgot/reset, username-available
- OAuth: `GET /auth/oauth/:provider/start|callback`
- Blogs: list, slug, related, rss
- Donations: `GET /donations/:publicId/status`
- Stripe webhook: `POST /payments/stripe/webhook`
- Analytics ingest: `POST /analytics/events`
- Legacy: `GET /legacy/resolve`
- Migration claim: `POST /auth/migration/claim-request`
- **`POST /internal/outbox/noop` — no guards in source (security test required)**

### Authenticated member APIs (high level)

Account, sessions, profiles, connections, blocks, media upload, feed/posts/comments/reactions/bookmarks, circles + invites/mutes, conversations/messages + Socket.IO, notifications, wellness, stories, events RSVP, resources + purchase-session, Ava, anonymous quota, reports, referrals, donation checkout.

### Admin APIs (Auth + AdminPermission)

Users (list/detail/suspend/ban/restore), roles assign/remove, circles archive/activate/feature, safety summary, AI flags, reports, anonymous reveal, blogs CRUD/publish/schedule, broadcasts, donations + refund, analytics dashboard/users/engagement/funnel/exports, audit logs, migration runs/reconciliation/readiness/redirects. Events/resources writes use `event.write` / `resource.write`.

### BFF

~128 Next `/api/*` routes proxy to Nest. Auth login/logout also set cookies. Media file and export download are binary. OAuth redirects to Nest rather than proxying.

Full method-level lists live in Postman collections under `docs/backend-deliverables/postman/` and Nest controllers. Execution-phase API testing will enumerate every discovered controller method.

---

## 8. Database (Prisma / PostgreSQL)

**Enums:** UserStatus, OutboxStatus, ConnectionStatus, MediaPurpose, MediaStatus, AccountExportStatus, ActivityType, PostVisibility, ContentStatus, ReactionKind, IdentityProvider, TokenPurpose, CircleVisibility, CircleJoinPolicy, CircleRole, MembershipStatus, CircleStatus, MessageStatus, NotificationStatus, EventStatus, RsvpStatus, EventReminderKind, AiRole, AiConsentType, AiFlagStatus, ResourceKind, ResourceAccess, DonationFrequency, DonationStatus, PurchaseStatus, BlogStatus, AnalyticsExportStatus, MigrationEntityType, MigrationMapStatus, MigrationRunStatus.

**Models (74):** User, Credential, UserIdentity, EmailToken, OAuthTransaction, Profile, MediaAsset, Story, StoryView, Connection, UserBlock, AccountExport, ActivityEvent, Post, PostAnonymousAuthor, PostMedia, PostLinkPreview, Comment, CommentAnonymousAuthor, AnonymousUsageDaily, AuditLog, PostReaction, PostBookmark, CommentReaction, SessionFamily, Session, Circle, CircleMute, CircleMember, CircleInvite, Conversation, ConversationParticipant, Message, MessageReaction, Notification, EmailDelivery, AdminBroadcast, BroadcastRecipient, WellnessCheckin, Event, EventScheduleVersion, EventRsvp, EventReminder, AiConsent, AiPreference, AiConversation, AiMessage, AiUsageDaily, AiModFlag, Resource, ResourceProgress, Donation, DonationPayment, ResourcePurchase, ResourceEntitlement, StripeEvent, BlogPost, BlogCategory, BlogTag, BlogPostCategory, BlogPostTag, AnalyticsEventDefinition, AnalyticsEventDedup, AnalyticsEvent, AnalyticsDailyAggregate, AnalyticsExport, MigrationRun, MigrationSourceMap, LegacyRedirect, ReferralAttribution, ContentReport, AdminRole, AdminRolePermission, AdminUserRole, OutboxEvent, OutboxConsumption.

Integrity checks planned: unique constraints (email, username, circle slug, blog slug, story view PK, etc.), FK cascades, soft-delete (`deletedAt` / ContentStatus), session revocation on suspend/ban.

---

## 9. Third-party / external

| Integration | Local behavior (from code) | Test constraint |
|---|---|---|
| Stripe | Dev stub checkout (`cs_dev_*`) unless keys set | No live charges/refunds |
| Stripe webhook | Local unsigned allowed when non-production and secret unset; otherwise HMAC `t=,v1=` | Safe local only; production path unit-checked |
| Email | Outbox + worker **logs** in development | Do not send real mail |
| OpenAI / Ava | Default `AI_PROVIDER=dev` canned replies | No live LLM unless configured |
| Google OAuth | Code exchanges token and links user when client id/secret exist | Live login BLOCKED until credentials provided |
| Apple OAuth | Start + form_post callback implemented; token exchange needs Apple team/key | Live login BLOCKED until Apple keys provided |
| Media | Local disk `MEDIA_ROOT` / `.media` | Local files only |
| Account export | Local `.exports` | Local files only |
| Resend/S3 | Documented as future adapters; not in API deps | N/A until configured |

---

## 10. Existing automated tests (inventory, not results)

| Suite | Path | Command |
|---|---|---|
| API e2e phases 0–18 | `apps/api/test/phase*-e2e-spec.ts` | `npm test --workspace @notonlyhere/api` |
| Worker unit | `apps/worker/src/index.test.ts` | workspace test |
| Web smoke | `apps/web/test/smoke.browser.spec.mjs` | `npm run test:smoke --workspace @notonlyhere/web` |
| Design parity | `apps/web/test/design-parity.browser.spec.mjs` | `npm run test:design` |
| Member integration | `apps/web/test/member.integration.spec.mjs` | `npm run test:member` |
| Auth/onboarding browser | `apps/web/test/auth-onboarding.browser.spec.mjs` | `node ...` (no npm script) |

CI (`.github/workflows/ci.yml`): migrate, seed, type-check, API tests, API build. **Web/browser tests are not in CI.**

---

## 11. Known inspection notes (not confirmed bugs until executed)

These are **hypotheses from source**, to be proven or dismissed in later phases:

1. Login lockout was missing; finish pass retested lock after 5 failures.
2. Security headers were missing; API/web now send nosniff / DENY.
3. CSRF cookie is now verified on authenticated mutations.
4. `POST /internal/outbox/noop` now returns 404.
5. Google OAuth linking is coded; live credentials still absent. Apple token exchange still needs keys.
6. Redis unused by app code despite compose.
7. Worker notification-email poison path was fixed; other event types still need deploy monitoring.
8. Stripe webhook HMAC is implemented for non-dev/production; live Stripe delivery untested.
9. Admin refund gated by `donation.read` rather than a dedicated refund permission.
10. `GET /resources` may omit drafts (admin CMS).

---

## 12. Out of scope for destructive actions

- Production databases and live customer accounts
- Real Stripe charges, refunds, webhooks against live mode
- Real email/SMS
- Destructive security exploits
- Wiping the local DB unless explicitly approved (seeded local data may be mutated with uniquely named test records)

---

## 13. Test account matrix (planned)

| Account | Use |
|---|---|
| demo member | Happy path member journeys |
| member2 / jordan / sam | Cross-user IDOR and messaging |
| suspended / banned / pending seed users | Status gates |
| admin / moderator / editor / analyst / staff | RBAC |
| disposable user | Deletion dry-run only if approved |

---

## 14. Document set (created after approved execution)

- `docs/qa/PROJECT_TESTING_MAP.md` (this file)
- `docs/qa/FUNCTIONAL_TEST_REPORT.md`
- `docs/qa/ADMIN_PANEL_TEST_REPORT.md`
- `docs/qa/API_TEST_REPORT.md`
- `docs/qa/SECURITY_AUDIT_REPORT.md`
- `docs/qa/PERFORMANCE_TEST_REPORT.md`
- `docs/qa/BUG_TRACKER.md`
- `docs/qa/AUTOMATED_TEST_RESULTS.md`
- `docs/qa/FINAL_QA_SUMMARY.md`
