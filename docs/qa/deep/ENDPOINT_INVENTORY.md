# Deep Audit Endpoint Inventory

**Date:** 2026-12-19  
**Source:** Nest controllers and Next.js `route.ts` files, not documentation.  
**Prefix:** Nest `/api/v1` except `/health/*`.

Second discovery pass re-counted **40 controllers** and **196** HTTP handlers. BFF `route.ts` files: **129**.

## Nest handlers by controller

| Controller | Handlers | Auth |
|---|---|---|
| health | GET live, startup, ready | public |
| auth | POST register, login, logout, logout-all, logout-others, email/verify, email/resend, password/forgot, password/reset, password/change, dev-session; GET username-available | mixed |
| auth/oauth | GET start, GET callback, POST callback | public |
| account | GET, PATCH onboarding, POST/GET export, GET export/:id/download, DELETE | session |
| account/sessions | GET, DELETE :id | session |
| feed | GET, GET search | session |
| bookmarks | GET | session |
| posts | POST, GET/PATCH/DELETE :id, GET/POST comments, PUT/DELETE reactions, PUT/DELETE bookmark | session |
| comments | PATCH, DELETE | session |
| link-previews | POST | session |
| profiles | GET/PATCH me, GET :username, :username/posts, :username/activity | session |
| connections | GET, GET welcome, POST requests, POST :id/accept, DELETE :id | session |
| blocks | GET, POST, DELETE :userId | session |
| media | POST uploads, PUT :id/binary, POST :id/complete, GET :id/file | session |
| circles | POST, GET, GET/PATCH/DELETE :id, feed, members, membership-requests, approve, decline, DELETE members/:userId, POST/DELETE membership, invites CRUD, mutes, remove post | session |
| circle-invites | POST accept/decline, DELETE :id | session |
| conversations | GET, POST, unread-count, search, GET/DELETE :id, POST read, GET/POST messages | session |
| messages | PUT/DELETE reactions | session |
| notifications | GET, unread-count, PATCH :id/read, POST read-all | session |
| admin/broadcasts | POST, GET, GET :id | admin |
| wellness | GET/POST checkins, GET/PATCH/DELETE checkins/:id, GET trends | session |
| events | GET, POST, GET/PATCH/DELETE :id, PUT/DELETE rsvp, GET attendees | session / event.write |
| ai | consent GET/PUT, preferences GET/PUT, conversations CRUD, messages, quota, starters, circle-recommendations | session |
| anonymous | GET quota | session |
| resources | GET, PUT :id/progress, POST :id/purchase-session, GET :slug, POST create | session / resource.write |
| donations | POST checkout-session, GET :publicId/status | mixed |
| admin/donations | GET, GET :id, POST :id/refund | donation.read |
| payments/stripe | POST webhook | signature / local unsigned |
| blogs | GET list, rss.xml, :slug/related, :slug | public |
| admin/blogs | GET, POST, GET/PATCH/DELETE :id, publish, schedule, unpublish | blog.* |
| analytics | POST events | optional session |
| admin/analytics | users, dashboard, engagement, funnel, POST exports, GET exports/:id | analytics.* |
| admin/users | GET, GET :id, suspend, ban, restore | user.* |
| admin/audit-logs | GET | audit.read |
| admin/roles | GET, POST assign, DELETE assign/:userId/:roleKey | role.assign |
| admin/circles | GET, archive, activate, feature, unfeature | user.read / moderate |
| admin/safety | GET summary | ai_flags.review |
| admin/ai/flags | GET, GET :id, PATCH :id | ai_flags.review |
| admin/anonymous-authors | POST :type/:id/reveal | anonymous_identity.reveal |
| reports | POST, GET | session |
| admin/reports | GET, PATCH :id | member_reports.review |
| stories | GET rail, GET users/:userId, POST, POST :id/view, DELETE :id | session |
| referrals | GET me | session |
| legacy | GET resolve | public |
| auth/migration | POST claim-request | public |
| admin/migration | runs, reconciliation, release-readiness, redirects | migration.* |
| internal/outbox | POST noop | always 404 |

## BFF gaps vs Nest

These Nest routes have **no** matching `apps/web/src/app/api/**/route.ts`:

- `GET/PUT /ai/preferences`
- `GET /ai/conversation-starters`
- `GET /ai/circle-recommendations`
- `POST /link-previews`
- `POST /donations/checkout-session`
- `GET /donations/:publicId/status`
- `POST /resources/:id/purchase-session`
- `GET /blogs*` (public blog pages call Nest from the server instead)
- `GET /account` (account JSON is loaded through other BFF/profile routes)
- wellness `GET/PATCH/DELETE /wellness/checkins/:id`
- events `GET/PATCH/DELETE /events/:id` and `GET /events/:id/attendees`
- `POST /auth/refresh` (Nest also has no refresh route)

Admin BFF `/api/admin/resources` GET forwards to member `GET /resources`, which returns only published resources.

## Background / realtime

- Worker `apps/worker/src/index.ts`: outbox poll, due event reminders, scheduled blogs, daily analytics.
- Socket.IO namespace `/messages`, cookie session, room `user:{id}`.
- No Nest cron module. Worker `setInterval` is the scheduler.
