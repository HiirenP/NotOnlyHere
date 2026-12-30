# Database Documentation

**Engine:** PostgreSQL  
**ORM:** Prisma  
**Schema file:** `apps/api/prisma/schema.prisma`

Identifiers are UUIDs unless noted. Timestamps use `created_at` / `updated_at` on most tables.

---

## 1. Entity relationship overview

```mermaid
erDiagram
  User ||--o| Profile : has
  User ||--o| Credential : has
  User ||--o{ SessionFamily : has
  SessionFamily ||--o{ Session : contains
  User ||--o{ Post : writes
  Post ||--o{ Comment : has
  Post ||--o{ PostReaction : has
  Post ||--o{ PostBookmark : saved
  User ||--o{ Connection : requests
  User ||--o{ CircleMember : joins
  Circle ||--o{ CircleMember : includes
  Circle ||--o{ Post : hosts
  Conversation ||--o{ Message : contains
  User ||--o{ Notification : receives
  User ||--o{ WellnessCheckin : records
  Event ||--o{ EventRsvp : has
  Resource ||--o{ ResourceProgress : tracks
  Donation ||--o{ DonationPayment : has
  BlogPost ||--o{ BlogPostCategory : tagged
  AdminRole ||--o{ AdminUserRole : granted
```

---

## 2. Enumerations

| Enum | Values |
|------|--------|
| `UserStatus` | PENDING_VERIFICATION, ACTIVE, SUSPENDED, BANNED, DELETION_PENDING, ANONYMIZED |
| `ConnectionStatus` | PENDING, ACCEPTED, REJECTED |
| `PostVisibility` | PUBLIC, MEMBERS, CONNECTIONS, ONLY_ME |
| `ContentStatus` | ACTIVE, DELETED |
| `ReactionKind` | SUPPORT, HUG, INSIGHTFUL |
| `CircleVisibility` | PUBLIC, PRIVATE, HIDDEN |
| `CircleJoinPolicy` | OPEN, APPROVAL, PRIVATE |
| `CircleRole` | MEMBER, ADMIN |
| `MembershipStatus` | PENDING, ACTIVE, DECLINED, LEFT, REMOVED |
| `CircleStatus` | PENDING, ACTIVE, ARCHIVED |
| `MediaPurpose` | AVATAR, PROFILE_COVER, POST_IMAGE, BLOG_IMAGE, RESOURCE_MEDIA |
| `MediaStatus` | PENDING, READY, FAILED, DELETED |
| `EventStatus` | DRAFT, PUBLISHED, CANCELLED |
| `RsvpStatus` | GOING, MAYBE, NOT_GOING |
| `ResourceKind` | ARTICLE, VIDEO, WORKSHEET |
| `ResourceAccess` | PUBLIC_FREE, MEMBER, PAID_ONCE |
| `DonationFrequency` | ONE_TIME, MONTHLY |
| `DonationStatus` | PENDING, SUCCEEDED, ACTIVE, PAST_DUE, CANCELLED, FAILED, REFUNDED |
| `PurchaseStatus` | PENDING, PAID, FAILED, REFUNDED |
| `BlogStatus` | DRAFT, SCHEDULED, PUBLISHED, ARCHIVED |
| `AiConsentType` | AI_USE, PERSONALIZATION, CIRCLE_RECOMMENDATIONS |
| `AiFlagStatus` | OPEN, REVIEWED, DISMISSED, ACTIONED |
| `OutboxStatus` | PENDING, PROCESSING, DELIVERED, DEAD |
| `IdentityProvider` | GOOGLE, APPLE |
| `TokenPurpose` | VERIFY_EMAIL, RESET_PASSWORD, CHANGE_EMAIL |

---

## 3. Identity and access

| Table | Purpose | Key relationships |
|-------|---------|-------------------|
| `users` | Account, status, legal acceptance, founding flag, deletion dates | 1:1 profile and credential |
| `credentials` | Password hash, failed attempts, lock | PK = user id |
| `user_identities` | OAuth provider links | Unique provider + subject |
| `email_tokens` | Verify / reset tokens (hashed) | Belongs to user |
| `oauth_transactions` | OAuth state | Standalone |
| `profiles` | Username, display name, bio, avatar/cover media | 1:1 user |
| `session_families` | Device/session group | User |
| `sessions` | Refresh token hash, generation | Family |
| `admin_roles` / `admin_role_permissions` / `admin_user_roles` | RBAC | User ↔ role |
| `audit_logs` | Admin and security actions | Optional actor |

---

## 4. Social graph

| Table | Purpose |
|-------|---------|
| `connections` | Request/accept between two users; unique pair |
| `user_blocks` | Composite PK blocker + blocked |
| `referral_attributions` | Referrer, referee (unique), referral code |

---

## 5. Content and feed

| Table | Purpose |
|-------|---------|
| `posts` | Body, visibility, anonymity, optional circle, version |
| `post_anonymous_authors` | Maps anonymous post → real user |
| `post_media` | Ordered images on a post |
| `post_link_previews` | Cached URL preview |
| `comments` | Threaded via `parent_comment_id` |
| `comment_anonymous_authors` | Anonymous comment identity |
| `post_reactions` / `comment_reactions` | One kind per user |
| `post_bookmarks` | Saved posts |
| `anonymous_usage_daily` | Daily anonymous contribution count |
| `content_reports` | Member reports |
| `ai_mod_flags` | Automated moderation flags |

---

## 6. Circles

| Table | Purpose |
|-------|---------|
| `circles` | Name, slug, visibility, join policy, status, member count |
| `circle_members` | Role + membership status |
| `circle_invites` | Token hash, expiry, accept/decline |
| `circle_mutes` | Mute a member in a circle |

---

## 7. Messaging and notifications

| Table | Purpose |
|-------|---------|
| `conversations` | Direct conversations, last message pointer |
| `conversation_participants` | Membership, last read, left at |
| `messages` | Body, client message id, status |
| `message_reactions` | Emoji reactions |
| `notifications` | In-app notifications with optional links to post, comment, circle, conversation, event |
| `email_deliveries` | Delivery records |
| `admin_broadcasts` / `broadcast_recipients` | Mass notifications |

---

## 8. Wellness, events, resources, payments

| Table | Purpose |
|-------|---------|
| `wellness_checkins` | Mood, encrypted note, local date |
| `events` / `event_schedule_versions` / `event_rsvps` / `event_reminders` | Events lifecycle |
| `resources` / `resource_progress` / `resource_purchases` / `resource_entitlements` | Learning content and paid access |
| `donations` / `donation_payments` | Donation records and Stripe ids |
| `stripe_events` | Webhook idempotency |

---

## 9. AI (Ava)

| Table | Purpose |
|-------|---------|
| `ai_consents` | Append-only consent history |
| `ai_preferences` | Encrypted preference values |
| `ai_conversations` / `ai_messages` | Encrypted chat |
| `ai_usage_daily` | Daily message counts |

---

## 10. Blog, analytics, migration, media, outbox

| Table | Purpose |
|-------|---------|
| `blog_posts`, `blog_categories`, `blog_tags`, join tables | Editorial content |
| `analytics_event_definitions`, `analytics_events`, `analytics_daily_aggregates`, `analytics_exports` | Product analytics |
| `migration_runs`, `migration_source_maps`, `legacy_redirects` | Legacy import and redirects |
| `media_assets` | Uploaded files metadata |
| `account_exports` | GDPR-style export jobs |
| `activity_events` | Profile/connection/post activity |
| `outbox_events` / `outbox_consumptions` | Reliable async jobs |

---

## 11. Important uniqueness and indexes

- `users.email` unique  
- `profiles.username` unique  
- `connections (requester_id, addressee_id)` unique  
- `wellness_checkins (user_id, local_date)` unique  
- `messages (sender_user_id, client_message_id)` unique  
- `circles.slug`, `events.slug`, `resources.slug`, `blog_posts.slug` unique  
- Feed indexes on `posts (created_at, id)`  

---

## 12. Cascade behaviour (high level)

Most child rows cascade when a user is deleted at the database level. Account deletion in the product is a **grace + anonymisation** workflow, not an immediate hard delete of every historical row. Media and some financial rows use `Restrict` or `SetNull` so history can remain consistent.

---

## 13. Related documents

- [BACKEND_API_DOCUMENTATION.md](./BACKEND_API_DOCUMENTATION.md)
- [BUSINESS_LOGIC.md](./BUSINESS_LOGIC.md)
