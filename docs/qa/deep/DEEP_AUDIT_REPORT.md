# NotOnlyHere Deep Testing Report

**Date:** 2026-12-19  
**Mode:** independent audit; product code was not changed.  
**Scope:** local seeded environment only.  
**Verdict:** not production-ready. Several privacy and data-integrity defects are reproducible.

This report uses source traces plus live evidence. It does not claim every mutating edge of all 196 Nest handlers was exhaustively typed. Coverage is in `COVERAGE_MATRIX.md`.

## How the application actually runs

1. Browser talks to Next.js. Most member/admin UI calls `/api/*` BFF routes.
2. BFF forwards cookies and copies `noh_csrf` into `x-csrf-token`.
3. Nest `/api/v1` applies CSRF on mutating requests when `noh_access` is present.
4. `AuthGuard` loads the session by cookie id. Admin routes also require a permission key.
5. Services enforce ownership, visibility, circle membership, and entitlements in varying completeness.
6. Prisma/Postgres stores records. Worker drains `outbox_events`. Socket.IO `/messages` pushes DM events.

## Confirmed defects

### D-01 Circle posts are readable and writable by non-members who know the post id
**Severity:** high / privacy  
**Evidence:** member2 `GET /api/v1/posts/{circlePostId}` returned 200 and the hidden-circle body. Comments list 200, comment create 201, reaction 200, bookmark 200.  
**Cause:** `PostsService.getPost`, `CommentsService.assertCanViewPost`, `ReactionsService.setPostReaction`, and `BookmarksService.save` call `canViewPost`, which ignores `circleId`. Circle membership is enforced on `GET /circles/:id/feed` only.  
**Files:** `apps/api/src/feed/posts.service.ts`, `comments.service.ts`, `feed-policy.service.ts`, `bookmarks.service.ts`.

### D-02 Circle posts appear in global search for non-members
**Severity:** high / privacy  
**Evidence:** member2 search for the unique circle body returned the post (`hits=1`).  
**Cause:** `SearchService.searchPosts` does not filter `circleId` and then uses `canViewPost`.  
**File:** `apps/api/src/feed/search.service.ts`.

### D-03 Hidden circles appear in directory search
**Severity:** high / privacy  
**Evidence:** unfiltered `GET /circles` correctly omitted the hidden circle. `GET /circles?q=DEEP-FU-...` returned `{ visibility: "HIDDEN" }` to a non-member.  
**Cause:** `CirclesService.listCircles` puts visibility in one `OR` and the text query in a second `OR`. In a Prisma `where` object the later `OR` overwrites the first. Cursor pagination has the same overwrite pattern.  
**File:** `apps/api/src/circles/circles.service.ts`.

### D-04 Post images ignore post visibility and circle membership
**Severity:** high / privacy  
**Evidence:** after attaching a PNG to an ONLY_ME post, member2 `GET /media/{id}/file` returned 200 and 70 bytes. Same result for a hidden-circle post image. ONLY_ME post JSON itself correctly 404s.  
**Cause:** `MediaService.getReadableAsset` allows any authenticated user to read a READY `POST_IMAGE` if it is attached to an ACTIVE post. It does not call `canViewPost` or circle membership.  
**File:** `apps/api/src/media/media.service.ts`.

### D-05 Paid resource progress is rejected even after entitlement
**Severity:** high / functional  
**Evidence:** demo purchased Deep Dive Workbook via local webhook; `GET /resources/deep-dive-workbook` then returned 200 and the paid body. `PUT /resources/{id}/progress` still returned 403 `NOT_ENTITLED`.  
**Cause:** `updateProgress` loads the resource without `entitlements`, and `hasEntitlement` treats missing entitlements as not entitled for `PAID_ONCE`.  
**File:** `apps/api/src/resources/resources.service.ts`.

### D-06 Resource detail omits progress, UI shows `NaN% complete`
**Severity:** high / functional  
**Evidence:** browser on `/app/resources/deep-dive-workbook` after entitlement showed paid body and `NaN% complete`.  
**Cause:** `serializeDetail` returns `viewer.canAccess` / `requiresPurchase` only. `ResourceDetailScreen` reads `data.viewer.progressPercent`.  
**Files:** `resources.service.ts`, `apps/web/src/design/screens/member/ResourceDetailScreen.tsx`.  
The progress button also updates local state without checking `response.ok`.

### D-07 Access cookie expires in 15 minutes and refresh is unused
**Severity:** high / session  
**Evidence:** login `Set-Cookie` for `noh_access` had `Max-Age=900`. `noh_refresh` is issued. `POST /api/v1/auth/refresh` is 404. DB session `expiresAt` is 30 days.  
**Cause:** `SessionService.setCookies` uses `SESSION_ACCESS_TTL_MS` (15 minutes). No refresh route reads `noh_refresh`.  
**Files:** `session.service.ts`, `auth.constants.ts`.

### D-08 Concurrent bookmarks can 500
**Severity:** medium / concurrency  
**Evidence:** five parallel `PUT /posts/:id/bookmark` returned `200,500,200,500,500`. Unique constraint exists, so duplicates were not stored, but callers see 500.  
**Cause:** `upsert` race is not mapped to a conflict/success response.

### D-09 Invalid circle `joinPolicy` returns 500
**Severity:** medium  
**Evidence:** `joinPolicy: "INVITE"` returned 500. Valid `PRIVATE` create returned 201.  
**Cause:** enum is passed through to Prisma with no request validation / exception mapping.

### D-10 `GET /feed/search` without `q` returns 500
**Severity:** medium  
**Evidence:** live 500 `INTERNAL_ERROR`.  
**Cause:** `SearchService.searchPosts` calls `options.q.trim()` with no guard.

### D-11 Post `idempotencyKey` is accepted and ignored
**Severity:** medium  
**Evidence:** two creates with the same key returned different ids.  
**Cause:** `createPost` types `idempotencyKey` and never reads it.

### D-12 Admin resource list cannot see drafts
**Severity:** medium / admin consistency  
**Evidence:** admin created a DRAFT resource; `GET /resources` and BFF `/api/admin/resources` did not include it.  
**Cause:** BFF forwards to member list, which filters `status: PUBLISHED`. `updateResource` exists on the service and has no controller route.

### D-13 Circle membership outbox events are marked DEAD
**Severity:** medium / integration  
**Evidence:** DB groupBy found 6 `circle.membership_requested` rows `DEAD` / `UNKNOWN_EVENT_TYPE`.  
**Cause:** API emits `circle.membership_requested` and `circle.invite_received`. Worker handles neither. In-app notifications are created synchronously, so the user-visible notify path can still work, but the outbox contract is broken.

### D-14 `circle.memberCount` drifts from ACTIVE memberships
**Severity:** medium / data integrity  
**Evidence:** Work Stress stored 3 actual 4; Wellness Circle stored 2 actual 1.  
**Cause:** seed upsert writes a hardcoded `memberCount` and later membership changes can diverge; counters are not recomputed.

### D-15 Member purchase and donation checkout have no BFF
**Severity:** medium / incomplete workflow  
**Evidence:** `POST localhost:3000/api/resources/{id}/purchase-session` 404; donations checkout BFF 404. No purchase button on `ResourceDetailScreen`. Paid content can still be unlocked by calling Nest + local webhook directly.

### D-16 Resource progress UI / BFF exists, paid progress API fails
Covered by D-05 and D-06. Listed separately because the member UI is wired and still cannot persist paid progress.

### D-17 Anonymous ONLY_ME posts cannot be commented, reacted, or bookmarked by the author
**Severity:** high / functional  
**Evidence:** author `GET` of own anonymous ONLY_ME post returned 200. Comment, reaction, and bookmark then returned 404.  
**Cause:** comment/reaction/bookmark loaders fetch the post without `anonymousAuthor`. `resolveAuthorUserId` becomes null, so ONLY_ME fails closed even for the author.  
**Files:** `comments.service.ts`, `bookmarks.service.ts`, `feed-policy.service.ts`.

### D-18 Blocked members can still comment and react to anonymous posts
**Severity:** high / privacy  
**Evidence:** after member2 blocked demo, search correctly hid demo’s anonymous MEMBERS post. Direct comment returned 201 and reaction returned 200.  
**Cause:** same missing `anonymousAuthor` include. Block checks require a resolved author id.

### D-19 Circle posts appear on the author’s profile for non-members
**Severity:** high / privacy  
**Evidence:** member2 `GET /profiles/demo/posts` included a circle post from a circle member2 had not joined.  
**Cause:** `listByUsername` filters `authorUserId` + `canViewPost` and never checks `circleId`.

### D-20 Circle mute blocks posting but not commenting
**Severity:** medium  
**Evidence:** muted member2 circle post create returned 403. Comment on an existing circle post returned 201.  
**Cause:** `createPost` calls `isCircleMuted`; `CommentsService.create` does not.

### D-21 Blocking does not stop messages in an existing conversation
**Severity:** high / privacy  
**Evidence:** after demo blocked jordan, `POST /conversations/{id}/messages` still returned 201.  
**Cause:** `MessagesService.send` only calls `assertParticipant`. `canMessage` is used when opening a conversation, not when sending.

### D-22 Reports accept posts the reporter cannot view
**Severity:** medium / privacy  
**Evidence:** member2 `POST /reports` for demo’s ONLY_ME post returned 201. A missing UUID returned 404.  
**Cause:** `assertTargetExists` checks existence only, not `canViewPost`.

### D-23 Session list returns live access-cookie ids
**Severity:** medium / security  
**Evidence:** `GET /account/sessions` included the current `noh_access` value.  
**Cause:** `listSessions` maps `family.sessions[0].id`, and that id is the access cookie.

### D-24 BFF logout accepts GET
**Severity:** medium / CSRF  
**Evidence:** `GET /api/auth/logout` with the member cookie returned 303 to login.  
**Cause:** `apps/web/src/app/api/auth/logout/route.ts` exports GET and POST. SameSite=Lax still sends cookies on top-level cross-site GET.

### D-25 Register missing email returns 500; taken email returns 409 EMAIL_TAKEN
**Severity:** medium  
**Evidence:** omitted email → 500. Existing demo email → 409 `EMAIL_TAKEN`.  
**Cause:** `normalizeEmail` assumes a string; register enumerates existing emails. Login itself stays generic.

### D-26 Invalid search cursor returns 500; post update skips max length
**Severity:** medium  
**Evidence:** `GET /feed/search?q=hello&cursor=not-a-cursor` → 500. `PATCH /posts/:id` with 5001 characters → 200.  
**Cause:** search calls `decodeCursor` without try/catch. Update checks non-empty only.

### D-27 Anonymous comment edit drops the generated label
**Severity:** low  
**Evidence:** PATCH response author label was `"Anonymous"` instead of the generated label.  
**Cause:** update include omits `anonymousAuthor`.

### D-28 Invite outbox events are marked DEAD
**Severity:** medium  
**Evidence:** after a live invite create, DB contained `circle.invite_received` `DEAD` / `UNKNOWN_EVENT_TYPE`, plus the earlier 6 `circle.membership_requested` DEAD rows.

## Security concerns

| ID | Finding | Notes |
|---|---|---|
| S-01 | D-01 to D-04 | Authorization is enforced in list views and missing on direct object access. |
| S-02 | Dev-session returns `sessionId` in JSON | Local `PHASE0_DEV_AUTH=true`. Session id is the access cookie value. |
| S-03 | Refund uses `donation.read` | Currently only SUPER_ADMIN has that permission, so live staff cannot refund. The permission is still the wrong verb. |
| S-04 | Malformed `noh_access` UUID returns 400 | Prisma P2023 mapped to 400 instead of 401. |
| S-05 | CSRF | Missing CSRF on cookie-authenticated POST `/posts` returned 403. BFF post create succeeded. |
| S-06 | Anonymous authors | Feed, get, and search hid ids/usernames. |
| S-07 | Wellness notes | Other member got 403. Notes stored encrypted. |
| S-08 | Public donation status | Returned status/amount only, no donor email. |
| S-09 | Link preview | Rejects http/localhost. Preview is stubbed, not fetched. |
| S-10 | Analytics export get is not owner-scoped | Analyst `GET /admin/analytics/exports/{adminExportId}` returned 200. Seeded ANALYST has `analytics.read`. |
| S-11 | Register email enumeration | 409 `EMAIL_TAKEN` vs success path. |
| S-12 | Session ids in session list | Same values as `noh_access`. |
| S-13 | GET logout | Confirmed 303 with session cookie. |

Admin authorization on sampled admin GETs held: member 403, admin 200, staff denied users/analytics/donations, staff allowed broadcasts.

## Potential defects / environment

| ID | Finding | Status |
|---|---|---|
| P-01 | Disposable seed user is missing | Login 401; DB lookup null. Blocks suspend/restore retest. Prior deletion flow likely anonymized/removed it. |
| P-02 | Two ACTIVE comments remain on DELETED posts | Integrity INFO; post GET correctly 404s. |
| P-03 | `PUBLIC` posts still require login | UI labels them Public. Unauthenticated GET is 401. Product meaning of PUBLIC is members-only-without-connection-filter. |
| P-04 | Non-UUID `clientMessageId` returns generic 400 | Column is UUID. UUID retries were idempotent. |
| P-05 | Socket.IO fanout | Code reviewed, not live-tested this pass. Session revoke does not disconnect existing sockets until reconnect. |
| P-06 | Type-check still failing | From earlier rerun: API oauth `codeVerifier`, web `lucide-react` / FeedRightRail / Shells. Not re-run in this deep pass. |
| P-07 | Refund then webhook replay | Code does not check donation status before marking checkout completed. Local refund is blocked (`STRIPE_SECRET_KEY` missing), so replay-after-refund was not executed. |
| P-08 | Account deletion | Worker fully anonymizes only `disposable@notonlyhere.local`. Other users stay `DELETION_PENDING` after the outbox event is marked delivered. Not live-tested on a real member. |
| P-09 | OAuth silent email link | Code links an existing password account by email without requiring Google `email_verified`. Needs provider keys to live-test. |
| P-10 | Account deletion grace | Export payload omits posts, DMs, wellness, stories. Code review only. |

## Technical debt / incomplete surfaces

- `CommentReaction` model has no API usage.
- AI preferences, starters, and circle-recommendations have Nest routes and no BFF or member UI calls.
- Link-preview Nest route has no BFF; composer does not send `linkPreviewUrl`.
- Duplicate admin trees exist under `/admin/*` and `/app/admin/*`.
- `SESSION_ACCESS_TTL_MINUTES` in `.env.example` is unused; code uses constants.
- Feed list over-fetches `limit * 4` then filters in memory.
- Worker notification emails are marked SENT in dev logs, not delivered.

## What passed

Unauthenticated access to protected GETs was rejected. Member admin GETs were 403. ONLY_ME and CONNECTIONS post JSON stayed hidden from member2. Anonymous serialization hid identity. Wellness IDOR failed closed. Stories required a connection. Unconnected DMs were 403. Non-participant access to the demo–jordan conversation was 404. Deleted posts were unreadable. Draft blogs were not public. Analytics allowlist accepted valid `page.view`. Member `/admin` redirected to `/app`. CSRF and BFF post create worked.

## Regression suite

Run:

```bash
node docs/qa/deep/_run-deep-regression.mjs
node docs/qa/deep/_run-deep-api-audit.mjs
node docs/qa/deep/_run-deep-followup.mjs
node docs/qa/deep/_run-deep-agent-followup.mjs
cd apps/api && node ../../docs/qa/deep/_run-deep-db-audit.mjs
```

The regression suite currently fails 16 intended-behavior assertions (exit 1). That is expected until the product defects are fixed. It is not wired into CI.

## Independent review

Second discovery pass recounted 40 controllers / 196 handlers / 129 BFF routes / 74 models / worker handlers / Socket.IO gateway. Added to inventory: circle-invites, comments, link-previews, admin anonymous reveal, stripe webhook, migration, outbox noop. BFF gaps listed above were absent from the first mental inventory and were then probed (404).

A later static review pass raised extra hypotheses. Live follow-up confirmed D-17 through D-28. Demo–jordan connection was restored after the block/DM test.

No product functionality was changed.