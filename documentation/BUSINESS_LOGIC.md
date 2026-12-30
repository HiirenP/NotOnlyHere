# Business Logic and Rules

This document lists rules **verified in source code**. Items that cannot be decided from code are marked **Requires Business Confirmation**.

---

## 1. Accounts and authentication

| Rule | Implementation |
|------|----------------|
| Age | Registration requires `ageConfirmed`. Error code `AGE_REQUIRED`. Product copy says 16 or older. |
| Legal acceptance | Terms, Privacy Policy, and Community Guidelines must all be accepted. Version stored: `2026-07-30`. |
| Username | 3–30 characters: lowercase letters, numbers, underscore. Normalised to lowercase. |
| Password | Minimum 8 characters, at least one number and one symbol. |
| Email | Stored lowercase. Must be unique. |
| New account status | `PENDING_VERIFICATION` until email is verified. |
| Login | Requires verified email **and** `status === ACTIVE`. Generic error: “Invalid email or password.” |
| Email verify token | 24 hours. |
| Password reset token | 1 hour. Reset revokes sessions. Forgot-password always returns a generic success message. |
| Founding member | On register, `isFoundingMember` is true if fewer than 1000 users already exist (`existingCount < 1000`). Migration import uses the same cap. Seed backfills the first 1000 users by `createdAt`. |
| Referral | Optional `referralCode` is matched to a referrer **username**. Self-referral is ignored. One referee can have only one attribution row. |
| Onboarding | Completing onboarding sets `onboardingCompletedAt`. **No server gate** blocks `/app` if onboarding is incomplete. |
| Founding badge | Shown in member UI when the API returns `foundingMember: true`. |

**Requires Business Confirmation:** whether the founding-member cap must remain 1,000 for launch.

---

## 2. User status lifecycle

```mermaid
stateDiagram-v2
  [*] --> PENDING_VERIFICATION: Register
  PENDING_VERIFICATION --> ACTIVE: Email verified
  ACTIVE --> SUSPENDED: Admin suspend
  ACTIVE --> BANNED: Admin ban
  SUSPENDED --> ACTIVE: Admin restore
  BANNED --> ACTIVE: Admin restore
  ACTIVE --> DELETION_PENDING: Member requests deletion
  DELETION_PENDING --> ANONYMIZED: Worker after grace period
```

| Status | Meaning |
|--------|---------|
| `PENDING_VERIFICATION` | Registered; cannot log in until verified |
| `ACTIVE` | Full member access (subject to other rules) |
| `SUSPENDED` | Moderated; sessions revoked when not ACTIVE |
| `BANNED` | Moderated; sessions revoked |
| `DELETION_PENDING` | Deletion requested; 7-day grace (`DELETION_GRACE_DAYS`) |
| `ANONYMIZED` | Worker completed deletion/anonymisation |

Admins cannot moderate **themselves**. Moderating a user who holds an admin role requires the `*` permission.

---

## 3. Sessions

| Rule | Value in code |
|------|----------------|
| Access cookie TTL | 15 minutes (`SESSION_ACCESS_TTL_MS`) |
| Refresh cookie TTL | 30 days |
| Session family absolute TTL | 90 days |
| Cookies | `noh_access`, `noh_refresh`, `noh_csrf` |

Refresh-token **rotation is not implemented** (see limitations). Failed-login `lockedUntil` is **never set** by current code.

---

## 4. Posts and feed

| Rule | Implementation |
|------|----------------|
| Body length | Max 5,000 characters (`POST_BODY_MAX`) |
| Images | Max 4 per post; JPEG/PNG/WebP |
| Edit window | 15 minutes (`POST_EDIT_WINDOW_MS`); updates require matching `version` (optimistic concurrency) |
| Visibility `ONLY_ME` | Author only |
| Visibility `CONNECTIONS` | Author and accepted connections |
| Visibility `PUBLIC` and `MEMBERS` | Any **authenticated** viewer who is not blocked (policy treats both the same) |
| Circle posts | Viewer must be an **active** circle member |
| Blocks | Posts from blocked users (either direction) are hidden |
| Global feed | Excludes posts that belong to a circle (`circleId` set) |
| Feed modes | `CHRONOLOGICAL` or `RELEVANT` |
| Default page size | 20 |
| Anonymous posts/comments | Daily limit **10** per UTC day. Display label like `GentleFox123`. Real author stored in anonymous-author tables. |
| Reactions | One reaction per user per post: `SUPPORT`, `HUG`, or `INSIGHTFUL` |
| Bookmarks | Unique per user + post |
| Soft delete | Status `DELETED`; deleted content is not viewable |

**Requires Business Confirmation:** whether `PUBLIC` should be visible without login, and whether `PUBLIC` and `MEMBERS` should differ.

---

## 5. Circles

| Visibility | Who can discover / open |
|------------|-------------------------|
| `PUBLIC` | Listed in directory |
| `PRIVATE` | Restricted; see circle policy |
| `HIDDEN` | Only members see it in directory/detail |

| Join policy | Behaviour |
|-------------|-----------|
| `OPEN` | Join immediately → membership `ACTIVE` |
| `APPROVAL` | Membership `PENDING`; circle admins approve or decline |
| `PRIVATE` | Invite required (`INVITE_REQUIRED`) |

| Rule | Implementation |
|------|----------------|
| Invite TTL | 7 days |
| Membership statuses | `PENDING`, `ACTIVE`, `DECLINED`, `LEFT`, `REMOVED` |
| Circle statuses | `PENDING`, `ACTIVE`, `ARCHIVED` |
| Mute | Muted member cannot post in that circle (unexpired mute) |
| Circle admin remove post | Requires a reason |
| Platform admin | Can **activate** or **archive** circles from `/admin/circles` |

---

## 6. Connections, blocks, and messages

| Rule | Implementation |
|------|----------------|
| Connection request | By username of an `ACTIVE` user. Cannot connect to self. |
| Duplicate pending | If the other person already requested, accepting happens automatically. |
| Statuses | `PENDING`, `ACCEPTED`, `REJECTED` |
| Direct messages | Require **accepted** connection and **no block** either way |
| Conversations | Direct (`DIRECT`); unique pair key |
| Message send | Requires `clientMessageId` (idempotent per sender) |
| Reactions on messages | Emoji per user per message |
| Block | Prevents profile view, connections, and messaging |

People to welcome (`GET /connections/welcome`): exclude self, existing `ACCEPTED`/`PENDING` connections, and blocks. Prefer members of the viewer’s circles, then recent active users. Returns up to 3 people by default.

---

## 7. Notifications

In-app notifications are created for social events (connection request/accept, reactions, comments, circle activity, messages, events, broadcasts). Recipients can mark one or all as read.

Broadcasts (API): audience type `ALL_ACTIVE` creates notifications for active users. There is **no admin UI** for broadcasts.

---

## 8. Reports and AI flags

| Rule | Implementation |
|------|----------------|
| Report targets | `post`, `comment`, or `user` |
| Cannot report self | Yes |
| Duplicate OPEN report | Same reporter + target within 24 hours returns the existing report |
| Reason / details | Reason max 120 chars; details max 2,000 |
| Admin review | Status becomes `REVIEWED`, `DISMISSED`, or `ACTIONED` with a note. **Does not automatically delete content or ban the user.** |
| AI flags | Created by the worker from regex evaluation (`moderation.evaluate`). Admin can review/dismiss/action. **Does not auto-remove content.** |

---

## 9. Wellness

| Rule | Implementation |
|------|----------------|
| Mood | Integer (UI uses 1–5) |
| One check-in per local date | Unique `(userId, localDate)` — upsert |
| Note | Optional; encrypted at rest |
| Trends | `7d` or `30d` window |

---

## 10. Events

| Rule | Implementation |
|------|----------------|
| List | Members can list published events |
| RSVP | `GOING`, `MAYBE`, `NOT_GOING`; clearing RSVP is supported |
| Create / update / delete | Requires `event.write` (STAFF or Super Admin) |
| Reminders | Worker sends 24-hour and 1-hour reminders |

---

## 11. Resources and purchases

| Access | Meaning in schema |
|--------|-------------------|
| `PUBLIC_FREE` | Free |
| `MEMBER` | Members |
| `PAID_ONCE` | One-time purchase |

Progress can be updated by the member. Purchase session API exists; live Stripe Checkout is not fully wired (see integrations). Creating resources requires `resource.write`. **No admin UI** for resource catalogue management.

---

## 12. Donations

Allowed amounts in minor units (cents) for USD: **500, 1000, 2500, 5000**. Frequency: `ONE_TIME` or `MONTHLY`. Checkout session API requires login. Admin donations screen is **read-only**.

---

## 13. Ava (AI)

| Rule | Implementation |
|------|----------------|
| Consent | `AI_USE` required before chat |
| Other consent types | `PERSONALIZATION`, `CIRCLE_RECOMMENDATIONS` |
| Daily quota | **50** accepted messages per UTC day |
| Encryption | Conversation content encrypted (AES-256-GCM) |
| Crisis | UI states Ava is not a therapist and shows crisis guidance |

---

## 14. Admin permissions (seeded)

| Role | Seeded permissions |
|------|-------------------|
| `SUPER_ADMIN` | `*`, plus explicit keys used in seed |
| `MODERATOR` | `ai_flags.review`, `member_reports.review`, `user.read`, `user.moderate` |
| `STAFF` | `event.write` |
| `CONTENT_EDITOR` | `blog.read`, `blog.write`, `blog.publish`, `resource.write` |
| `ANALYST` | `analytics.read`, `analytics.export` |

Permissions checked in code but **not assigned in seed** except via Super Admin `*`: `migration.read`, `migration.write`, `broadcast.create`, `broadcast.read`, `anonymous_identity.reveal`.

Role assignment requires `role.assign`. Listing the full roles matrix requires `*`. The last Super Admin cannot be removed. A Super Admin cannot demote themselves.

---

## 15. Media

| Purpose | Max size |
|---------|----------|
| Avatar | 2 MB |
| Cover / post image | 5 MB |
| Raw upload body | 6 MB |

Only JPEG, PNG, WebP.

---

## 16. Account export and deletion

| Action | Rule |
|--------|------|
| Export | Password required. Worker writes JSON to export storage. Download when ready. |
| Delete | Password required. Status → `DELETION_PENDING`. Grace **7 days**. Worker anonymises after due date. |

---

## 17. Blog

Statuses: `DRAFT`, `SCHEDULED`, `PUBLISHED`, `ARCHIVED`. Public site lists published posts only. Worker publishes due scheduled posts. Admin UI supports create, edit, publish, unpublish, archive. **Schedule** exists on the API but is **not** in the admin UI.

---

## 18. Referrals

`GET /referrals/me` returns a link of the form `/register?ref={username}`. Stats `sent`, `opened`, and `joined` currently all equal the attribution count (no separate open/join funnel).
