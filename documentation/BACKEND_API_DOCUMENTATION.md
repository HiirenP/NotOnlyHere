# Backend and API Documentation

## 1. Architecture

| Item | Detail |
|------|--------|
| Framework | NestJS 11 on Express |
| Default port | 3001 (`API_PORT`) |
| Prefix | `/api/v1` except `/health/*` |
| Database | PostgreSQL via Prisma |
| Auth | Cookie session (`AuthGuard`) |
| Admin | `AdminGuard` + permission decorator |
| Realtime | Socket.IO namespace `/messages` |
| Errors | Global filter; JSON with `status`, `code`, `detail`, `errors`, `requestId` |
| CORS | `WEB_URL` only, credentials allowed |

The Next.js app is the usual client. It exposes `/api/*` BFF routes that forward cookies to this API.

**Auth legend:** Public · Auth · Admin(permission)

---

## 2. Folder structure (API)

```text
apps/api/src/
  main.ts, app.module.ts
  auth/          login, sessions, OAuth
  account/       account, export, deletion, onboarding
  profiles/      profiles, connections, blocks, media
  feed/          feed, posts, comments, bookmarks, search
  circles/       circles, membership, invites
  messaging/     conversations, messages, websocket
  notifications/
  reports/, moderation/, anonymous/
  wellness/, events/, resources/, ai/
  payments/      donations, purchases, Stripe webhook
  blog/, analytics/, migration/, referrals/
  admin/         users, roles, circles, anonymous reveal
  health/, outbox/, audit/, prisma/, common/
```

Worker: `apps/worker/src/index.ts`.

---

## 3. Common error shape

```json
{
  "type": "about:blank",
  "title": "UNAUTHORIZED",
  "status": 401,
  "code": "UNAUTHORIZED",
  "detail": "Authentication required",
  "requestId": "…"
}
```

Validation errors may include an `errors` object keyed by field.

---

## 4. Health (no `/api/v1` prefix)

| Method | Path | Auth | Purpose |
|--------|------|------|---------|
| GET | `/health/live` | Public | Liveness |
| GET | `/health/startup` | Public | Startup |
| GET | `/health/ready` | Public | Database ready |

---

## 5. Auth and sessions

| Method | Path | Auth | Body / query | Purpose |
|--------|------|------|--------------|---------|
| POST | `/auth/register` | Public | displayName, username, email, password, ageConfirmed, terms/privacy/guidelines, referralCode? | Create account |
| POST | `/auth/login` | Public | email, password, returnTo? | Sign in; sets cookies |
| POST | `/auth/logout` | Public | — | End current session |
| POST | `/auth/logout-all` | Auth | — | End all sessions |
| POST | `/auth/logout-others` | Auth | — | End other sessions |
| POST | `/auth/email/verify` | Public | token | Verify email |
| POST | `/auth/email/resend` | Public | email | Resend verification |
| POST | `/auth/password/forgot` | Public | email | Start reset (generic response) |
| POST | `/auth/password/reset` | Public | token, password | Set new password |
| POST | `/auth/password/change` | Auth | currentPassword, newPassword | Change password |
| GET | `/auth/username-available` | Public | username | Availability check |
| POST | `/auth/dev-session` | Public | email? | Dev-only demo session |
| GET | `/account/sessions` | Auth | — | List sessions |
| DELETE | `/account/sessions/:id` | Auth | — | Revoke session |
| GET | `/auth/oauth/:provider/start` | Public | returnTo | Start OAuth |
| GET | `/auth/oauth/:provider/callback` | Public | code, state | OAuth callback (linking incomplete) |
| POST | `/auth/migration/claim-request` | Public | email | Claim imported account |

---

## 6. Account

| Method | Path | Auth | Purpose |
|--------|------|------|---------|
| GET | `/account` | Auth | Current account, roles, founding flag, onboarding |
| PATCH | `/account/onboarding` | Auth | Mark onboarding complete |
| POST | `/account/export` | Auth | Request export (password) |
| GET | `/account/export` | Auth | Latest export status |
| GET | `/account/export/:id/download` | Auth | Download export |
| DELETE | `/account` | Auth | Request deletion (password) |

---

## 7. Profiles, connections, blocks, media

| Method | Path | Auth | Purpose |
|--------|------|------|---------|
| GET | `/profiles/me` | Auth | Own profile + stats |
| PATCH | `/profiles/me` | Auth | Update profile (version required) |
| GET | `/profiles/:username` | Auth | Public member profile |
| GET | `/profiles/:username/posts` | Auth | Profile posts |
| GET | `/profiles/:username/activity` | Auth | Own activity only |
| GET | `/connections` | Auth | List connections |
| GET | `/connections/welcome` | Auth | People to welcome |
| POST | `/connections/requests` | Auth | Send request `{ username }` |
| POST | `/connections/:id/accept` | Auth | Accept |
| DELETE | `/connections/:id` | Auth | Remove / cancel |
| GET | `/blocks` | Auth | List blocks |
| POST | `/blocks` | Auth | Block by userId or username |
| DELETE | `/blocks/:userId` | Auth | Unblock |
| POST | `/media/uploads` | Auth | Create upload intent |
| PUT | `/media/:id/binary` | Auth | Upload bytes (`x-upload-token`) |
| POST | `/media/:id/complete` | Auth | Finish upload |
| GET | `/media/:id/file` | Auth | Stream file |

---

## 8. Feed, posts, comments, bookmarks

| Method | Path | Auth | Purpose |
|--------|------|------|---------|
| GET | `/feed` | Auth | Global feed (`mode`, `cursor`, `limit`) |
| GET | `/feed/search` | Auth | Search posts (`q`) |
| GET | `/bookmarks` | Auth | Saved posts |
| POST | `/posts` | Auth | Create post |
| GET | `/posts/:id` | Auth | Get post |
| PATCH | `/posts/:id` | Auth | Edit (`body`, `version`) |
| DELETE | `/posts/:id` | Auth | Delete own post |
| GET | `/posts/:id/comments` | Auth | List comments |
| POST | `/posts/:id/comments` | Auth | Add comment |
| PUT | `/posts/:id/reactions/:kind` | Auth | Set reaction |
| DELETE | `/posts/:id/reactions/:kind` | Auth | Remove reaction |
| PUT | `/posts/:id/bookmark` | Auth | Save |
| DELETE | `/posts/:id/bookmark` | Auth | Unsave |
| PATCH | `/comments/:id` | Auth | Edit comment |
| DELETE | `/comments/:id` | Auth | Delete comment |
| POST | `/link-previews` | Auth | Fetch URL preview |
| GET | `/anonymous/quota` | Auth | Remaining anonymous posts today |

Comment reaction **data** is stored and returned with comments, but no dedicated HTTP route to set or clear a comment reaction was found in `feed.controller.ts`. Post reactions have PUT/DELETE routes.

---

## 9. Circles

| Method | Path | Auth | Purpose |
|--------|------|------|---------|
| POST | `/circles` | Auth | Create circle |
| GET | `/circles` | Auth | Directory (`q`) |
| GET | `/circles/:id` | Auth | Detail |
| PATCH | `/circles/:id` | Auth | Update (circle admin) |
| DELETE | `/circles/:id` | Auth | Archive (circle admin) |
| GET | `/circles/:id/feed` | Auth | Circle posts |
| GET | `/circles/:id/members` | Auth | Members |
| GET | `/circles/:id/membership-requests` | Auth | Pending requests |
| POST | `/circles/:id/membership-requests/:userId/approve` | Auth | Approve |
| POST | `/circles/:id/membership-requests/:userId/decline` | Auth | Decline |
| DELETE | `/circles/:id/members/:userId` | Auth | Remove member |
| POST | `/circles/:id/membership` | Auth | Join / request |
| DELETE | `/circles/:id/membership` | Auth | Leave |
| POST | `/circles/:id/invites` | Auth | Invite user |
| GET | `/circles/:id/invites` | Auth | List invites |
| DELETE | `/circles/:id/invites/:inviteId` | Auth | Revoke invite |
| PUT | `/circles/:id/mutes/:userId` | Auth | Mute |
| DELETE | `/circles/:id/mutes/:userId` | Auth | Unmute |
| POST | `/circles/:id/posts/:postId/remove` | Auth | Remove post (`reason`) |
| POST | `/circle-invites/:token/accept` | Auth | Accept invite |
| POST | `/circle-invites/:token/decline` | Auth | Decline invite |
| DELETE | `/circle-invites/:id` | Auth | Revoke by id |

---

## 10. Messaging and notifications

| Method | Path | Auth | Purpose |
|--------|------|------|---------|
| GET | `/conversations` | Auth | Inbox |
| POST | `/conversations` | Auth | Open/create `{ userId }` |
| GET | `/conversations/unread-count` | Auth | Unread total |
| GET | `/conversations/search` | Auth | Search messages |
| GET | `/conversations/:id` | Auth | Conversation |
| POST | `/conversations/:id/read` | Auth | Mark read |
| DELETE | `/conversations/:id` | Auth | Leave / hide |
| GET | `/conversations/:id/messages` | Auth | Message page |
| POST | `/conversations/:id/messages` | Auth | Send `{ body, clientMessageId }` |
| PUT | `/messages/:id/reactions/:emoji` | Auth | React |
| DELETE | `/messages/:id/reactions/:emoji` | Auth | Remove reaction |
| GET | `/notifications` | Auth | List |
| GET | `/notifications/unread-count` | Auth | Badge |
| PATCH | `/notifications/:id/read` | Auth | Mark one |
| POST | `/notifications/read-all` | Auth | Mark all |

WebSocket: connect to `/messages` with session cookies. Server emits `ready` and `message:new`.

---

## 11. Reports, referrals, wellness, events, resources, AI

| Method | Path | Auth | Purpose |
|--------|------|------|---------|
| POST | `/reports` | Auth | Create report |
| GET | `/reports` | Auth | My reports |
| GET | `/referrals/me` | Auth | Invite link and stats |
| GET | `/wellness/checkins` | Auth | List check-ins |
| POST | `/wellness/checkins` | Auth | Upsert today |
| GET | `/wellness/checkins/:id` | Auth | One check-in |
| PATCH | `/wellness/checkins/:id` | Auth | Update |
| DELETE | `/wellness/checkins/:id` | Auth | Delete |
| GET | `/wellness/trends` | Auth | `window=7d\|30d` |
| GET | `/events` | Auth | List events |
| POST | `/events` | Admin(`event.write`) | Create |
| GET | `/events/:id` | Auth | Detail |
| PATCH | `/events/:id` | Admin(`event.write`) | Update |
| DELETE | `/events/:id` | Admin(`event.write`) | Delete |
| PUT | `/events/:id/rsvp` | Auth | RSVP |
| DELETE | `/events/:id/rsvp` | Auth | Clear RSVP |
| GET | `/events/:id/attendees` | Auth | Attendees |
| GET | `/resources` | Auth | Catalogue |
| GET | `/resources/:slug` | Auth | By slug (route order: by-slug used by BFF) |
| PUT | `/resources/:id/progress` | Auth | Progress |
| POST | `/resources/:id/purchase-session` | Auth | Paid resource checkout |
| POST | `/resources` | Admin(`resource.write`) | Create resource |
| GET/PUT | `/ai/consent` | Auth | Consent |
| GET/PUT | `/ai/preferences` | Auth | Preferences |
| GET/POST | `/ai/conversations` | Auth | List / create |
| GET/DELETE | `/ai/conversations/:id` | Auth | Get / delete |
| GET/POST | `/ai/conversations/:id/messages` | Auth | History / send |
| GET | `/ai/quota` | Auth | Daily remaining |
| GET | `/ai/conversation-starters` | Auth | Starters |
| GET | `/ai/circle-recommendations` | Auth | Recommendations |

---

## 12. Payments and public blog

| Method | Path | Auth | Purpose |
|--------|------|------|---------|
| POST | `/donations/checkout-session` | Auth | Start donation |
| GET | `/donations/:publicId/status` | Public | Donation status |
| POST | `/payments/stripe/webhook` | Public | Stripe events |
| GET | `/blogs` | Public | Published list |
| GET | `/blogs/rss.xml` | Public | RSS |
| GET | `/blogs/:slug` | Public | Article |
| GET | `/blogs/:slug/related` | Public | Related |
| POST | `/analytics/events` | Public | Ingest analytics |
| GET | `/legacy/resolve` | Public | Legacy path redirect |

---

## 13. Admin APIs

| Method | Path | Permission | Purpose |
|--------|------|------------|---------|
| GET | `/admin/users` | user.read | List users |
| GET | `/admin/users/:id` | user.read | Detail |
| POST | `/admin/users/:id/suspend` | user.moderate | Suspend |
| POST | `/admin/users/:id/ban` | user.moderate | Ban |
| POST | `/admin/users/:id/restore` | user.moderate | Restore |
| GET | `/admin/audit-logs` | audit.read | Audit |
| GET | `/admin/roles` | `*` | Roles matrix |
| POST | `/admin/roles/assign` | role.assign | Assign |
| DELETE | `/admin/roles/assign/:userId/:roleKey` | role.assign | Remove |
| GET | `/admin/circles` | user.read | Circles |
| POST | `/admin/circles/:id/archive` | user.moderate | Archive |
| POST | `/admin/circles/:id/activate` | user.moderate | Activate |
| GET | `/admin/ai/flags` | ai_flags.review | Flags |
| GET | `/admin/ai/flags/:id` | ai_flags.review | Flag detail |
| PATCH | `/admin/ai/flags/:id` | ai_flags.review | Resolve flag |
| GET | `/admin/reports` | member_reports.review | Reports |
| PATCH | `/admin/reports/:id` | member_reports.review | Resolve report |
| GET/POST | `/admin/blogs` | blog.read / blog.write | List / create |
| GET/PATCH/DELETE | `/admin/blogs/:id` | blog.read / write | Get / edit / archive |
| POST | `/admin/blogs/:id/publish` | blog.publish | Publish |
| POST | `/admin/blogs/:id/schedule` | blog.publish | Schedule |
| POST | `/admin/blogs/:id/unpublish` | blog.publish | Unpublish |
| GET | `/admin/donations` | donation.read | Donations |
| GET | `/admin/analytics/users` | analytics.read | Users overview |
| GET | `/admin/analytics/engagement` | analytics.read | Engagement |
| GET | `/admin/analytics/funnel` | analytics.read | Funnel |
| POST | `/admin/analytics/exports` | analytics.export | Create export |
| GET | `/admin/analytics/exports/:id` | analytics.read | Get export |
| POST | `/admin/broadcasts` | broadcast.create | Broadcast |
| GET | `/admin/broadcasts/:id` | broadcast.read | Broadcast status |
| POST | `/admin/anonymous-authors/:type/:id/reveal` | anonymous_identity.reveal | Reveal author |
| POST | `/admin/migration/runs` | migration.write | Import run |
| GET | `/admin/migration/runs/:id/reconciliation` | migration.read | Run report |
| GET | `/admin/migration/reconciliation` | migration.read | Latest summary |
| GET | `/admin/migration/release-readiness` | migration.read | Readiness |
| GET/POST | `/admin/migration/redirects` | migration.read / write | Legacy redirects |

---

## 14. Internal

| Method | Path | Auth | Purpose |
|--------|------|------|---------|
| POST | `/internal/outbox/noop` | Public | Walking-skeleton outbox event |

---

## 15. Middleware, jobs, uploads

- **RequestIdMiddleware** on all routes.
- **AuthGuard** loads `req.user` from session cookies.
- **AdminGuard** checks permissions.
- **Outbox + worker:** emails, exports, deletion, notification email records, moderation evaluation, scheduled blogs, event reminders, daily analytics.
- **Uploads:** three-step media flow; JPEG/PNG/WebP; size limits in [BUSINESS_LOGIC.md](./BUSINESS_LOGIC.md).

---

## 16. BFF mapping

Member and admin browsers call `/api/...` on the web origin. Those routes forward to `/api/v1/...`. Examples:

| Browser | API |
|---------|-----|
| `/api/feed` | `/api/v1/feed` |
| `/api/profile/me` | `/api/v1/profiles/me` |
| `/api/admin/users` | `/api/v1/admin/users` |
| `/api/connections/welcome` | `/api/v1/connections/welcome` |

---

## 17. Related documents

- [DATABASE_DOCUMENTATION.md](./DATABASE_DOCUMENTATION.md)
- [SYSTEM_ARCHITECTURE.md](./SYSTEM_ARCHITECTURE.md)
- [THIRD_PARTY_INTEGRATIONS.md](./THIRD_PARTY_INTEGRATIONS.md)
