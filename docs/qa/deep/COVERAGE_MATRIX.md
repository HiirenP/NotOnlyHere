# Deep Audit Coverage Matrix

**Date:** 2026-12-19  
**Environment:** local `localhost:3000` / `localhost:3001` only.  
**Honesty rule:** 100% is not claimed. Status is based on executed probes in this pass.

Legend: D=discovered, I=investigated, T=test written, E=executed, P=passed, F=failed, B=blocked, N=not tested.

## Execution totals

| Suite | Pass | Fail | Info | Blocked |
|---|---|---|---|---|
| `docs/qa/deep/_run-deep-api-audit.mjs` | 227 | 15 | 1 | 2 |
| `docs/qa/deep/_run-deep-followup.mjs` | 30 | 12 | 0 | 0 |
| `docs/qa/deep/_run-deep-db-audit.mjs` | 11 | 3 | 9 | 0 |
| `docs/qa/deep/_run-deep-regression.mjs` | 7 | 16 | 0 | 0 |
| `docs/qa/deep/_run-deep-agent-followup.mjs` | 11 | 16 | 2 | 0 |
| Browser: member login, feed, paid resource, `/admin` redirect | executed | resource `NaN%` confirmed | | |

Some first-pass FAILs were reclassified after follow-up (PUBLIC visibility is valid; donation unknown non-UUID is 400 because `publicId` is UUID; analytics 400 was a bad test payload; messaging IDOR first used a conversation member2 belongs to). Confirmed defects remain in the regression suite.

## Feature / module matrix

| Area | D | I | T | E | Result |
|---|---|---|---|---|---|
| Health live/startup/ready | Y | Y | Y | Y | P |
| Auth login/logout/CSRF/lock fields | Y | Y | Y | Y | F refresh missing; F GET logout; F register 500/enumeration; F session id echo |
| Register / forgot / reset / verify | Y | Y | Y | Y | P for weak password, enumeration, invalid token paths sampled |
| OAuth Google/Apple start | Y | Y | Y | Y | P start handled; token exchange B (no provider keys) |
| Dev-session | Y | Y | Y | Y | F returns `sessionId` in JSON |
| Sessions list/revoke | Y | Y | Y | Y | P sampled |
| Account export/delete password gates | Y | Y | Y | Y | P gates; full deletion B (would destroy local accounts; disposable seed user already missing) |
| Feed list / ONLY_ME / CONNECTIONS | Y | Y | Y | Y | P visibility for ONLY_ME and CONNECTIONS |
| Feed search | Y | Y | Y | Y | F missing `q` 500; F circle posts leak |
| Posts CRUD / comments / reactions | Y | Y | Y | Y | P ownership; F idempotency unused; F circle post IDOR |
| Bookmarks | Y | Y | Y | Y | F concurrent upsert 500 |
| Anonymous posts/comments | Y | Y | Y | Y | P identity hidden; F author ONLY_ME interact; F block bypass on comment/react; F edit label |
| Media upload/complete/file | Y | Y | Y | Y | F ONLY_ME and circle images readable by other members |
| Profiles / connections / blocks | Y | Y | Y | Y | F circle posts on profile; F DM send after block; P self-connect rejected |
| Stories | Y | Y | Y | Y | P connection required |
| Circles directory/detail/join | Y | Y | Y | Y | F hidden search leak; F invalid enum 500; P hidden detail 404 |
| Circle membership/invites/mutes | Y | Y | Y | Y | P invite create; F mute does not block comments; invite outbox DEAD; accept/decline still N |
| Messaging | Y | Y | Y | Y | P participant isolation after retest; P UUID idempotency; F send after block |
| Notifications | Y | Y | Y | Y | P other-user mark-read returns `{ok:false}` |
| Wellness | Y | Y | Y | Y | P isolation and mood bounds |
| Events / RSVP | Y | Y | Y | Y | P member cannot create; duplicate RSVP 200/200 |
| Ava AI | Y | Y | Y | Y | P conversation isolation; preferences 403 without consent |
| Resources | Y | Y | Y | Y | F paid progress after entitlement; F detail omits progress; F admin draft list |
| Donations | Y | Y | Y | Y | P public status hides PII; P member/staff refund denied; checkout local 201 |
| Stripe webhook | Y | Y | Y | Y | P local unsigned completed purchase; production HMAC previously verified, not re-run here |
| Blogs public/admin | Y | Y | Y | Y | P draft not public; member cannot write |
| Analytics ingest/admin | Y | Y | Y | Y | P valid page.view; staff analytics 403; analyst read foreign export 200 |
| Admin users/roles/audit/circles/reports/flags | Y | Y | Y | Y | P member denied; admin GET 200 |
| Admin suspend/restore | Y | Y | Y | B | disposable seed user missing (`findUnique` null, login 401) |
| Referrals / reports create | Y | Y | Y | Y | F report ONLY_ME existence oracle |
| Migration admin/public | Y | Y | Y | Y | P admin GET; public resolve sampled |
| Outbox noop | Y | Y | Y | Y | P 404 |
| Worker outbox | Y | Y | Y | Y | F circle.membership_requested DEAD x6 |
| Socket.IO `/messages` | Y | Y | N | N | not executed live this pass |
| BFF login/feed/admin/CSRF post | Y | Y | Y | Y | P |
| Member `/admin` UI | Y | Y | Y | Y | P redirect to `/app` |
| Paid resource UI | Y | Y | Y | Y | F `NaN% complete` |

## Nest GET inventory

All discovered protected GET routes were executed unauthenticated (expect 401/403) and as the relevant member or admin role. See `deep-api-results.json`.

## What was not fully tested

| Item | Why |
|---|---|
| OAuth token exchange | Google/Apple client secrets empty |
| Real card payments / Stripe live refunds | no live Stripe; local webhook used |
| Real email/SMS | worker logs only |
| Account deletion end-to-end | destructive; disposable account already gone |
| 15-minute cookie expiry wait | not waited; cookie `Max-Age=900` observed |
| Socket.IO message fanout | not executed this pass |
| Circle invite accept/decline | no unused invite token prepared |
| Every Nest mutating handler with full invalid-type matrix | GET inventory complete; mutating handlers sampled by risk |
| Production | out of scope |

## Models

74 Prisma models discovered. Integrity checks executed for users, posts, comments, reactions, bookmarks, circles/memberCount, outbox, sessions, wellness encryption, donations, resources/entitlements, comment_reactions. Remaining models were counted or touched indirectly through API tests. Soft-delete of posts leaves some ACTIVE comments (`deletedPostsActiveComments: 2`).
