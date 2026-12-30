# Feature Workflows

End-to-end flows **as implemented**. See [BUSINESS_LOGIC.md](./BUSINESS_LOGIC.md) for rules and [KNOWN_LIMITATIONS.md](./KNOWN_LIMITATIONS.md) for incomplete steps.

---

## 1. Registration, verification, and first login

```mermaid
flowchart TD
  A[Visitor opens /register] --> B[Submit name, username, email, password, age, legal]
  B --> C{Valid?}
  C -->|No| D[Show field errors]
  C -->|Yes| E[API creates user PENDING_VERIFICATION + profile]
  E --> F[Optional referral attribution]
  F --> G[Founding member if under 1000 users]
  G --> H[Outbox: verification email]
  H --> I[Worker logs email in development]
  I --> J[User opens /verify-email?token=]
  J --> K[User status ACTIVE]
  K --> L[Login]
  L --> M[Optional /app/onboarding]
  M --> N[/app/feed]
```

**Member steps**

1. Open Register and complete the form.
2. Check email for the verification link (in development, the worker logs the link rather than sending mail).
3. Sign in.
4. Optionally complete onboarding (join circles, mood, Ava intro).
5. Land on the feed.

---

## 2. Sign-in and session

1. Member submits email/username and password on `/login`.
2. API verifies credentials, verification, and `ACTIVE` status.
3. Cookies are set.
4. Next.js loads `/api/v1/account` on protected pages.
5. Logout clears the current session; “sign out others” revokes other families.

OAuth buttons start Google/Apple flows, but **account linking is not completed** in the callback (see limitations).

---

## 3. Create a post and see it on the feed

```mermaid
sequenceDiagram
  participant M as Member
  participant UI as Composer
  participant API as Nest API
  participant W as Worker

  M->>UI: Write text, optional photos, visibility, anonymous
  UI->>API: Upload media if needed
  UI->>API: POST /posts
  API->>API: Validate length, membership, mute, anonymous quota
  API->>API: Insert post
  API->>W: Outbox moderation.evaluate
  W->>API: May create AI flag
  M->>UI: Open feed
  UI->>API: GET /feed?mode=&cursor=
  API-->>UI: Visible posts only
```

Reactions, comments, bookmarks, edits (within 15 minutes), and deletes happen from the post card or post detail page.

---

## 4. Circles: join, approve, post

```mermaid
flowchart TD
  Discover[Member opens Circles] --> Policy{Join policy}
  Policy -->|OPEN| Join[Membership ACTIVE]
  Policy -->|APPROVAL| Pending[Membership PENDING]
  Policy -->|PRIVATE| Invite[Needs invite]
  Pending --> Admin[Circle admin approves or declines]
  Admin -->|Approve| Join
  Join --> Feed[Circle discussion feed]
  Feed --> Post[Create post with circleId]
```

Invite flow: circle admin invites by username → invitee opens `/app/circles/invites/{token}` → accept or decline (invite expires after 7 days).

---

## 5. Connections and welcome

1. Member sends a request by username (Connections screen, profile, or People to welcome).
2. Recipient sees an incoming request and a Connections badge.
3. Accept → both can message.
4. Decline/cancel/remove deletes the connection row.

People to welcome on the feed right rail loads `GET /connections/welcome` (shared-circle members who are not already connected).

---

## 6. Direct messages

```mermaid
flowchart LR
  A[Accepted connection] --> B[Start conversation]
  B --> C[Send message with clientMessageId]
  C --> D[Persist message]
  D --> E[Socket emit to recipient]
  D --> F[Recipient inbox unread]
```

If either person blocks the other, messaging is refused (`NOT_CONNECTED`).

---

## 7. Report → admin review → member impact

```mermaid
flowchart TD
  M[Member reports post, comment, or user] --> R[content_reports OPEN]
  R --> A[Moderator opens /admin/safety]
  A --> D{Decision}
  D --> Rev[REVIEWED / DISMISSED / ACTIONED]
  Rev --> Note[Resolution note stored]
  Note --> X[Does NOT auto-delete content or ban]
  X --> Manual[Staff take separate user or content actions if needed]
```

AI flags follow a similar review path. Closing a flag does not automatically remove the post.

---

## 8. Admin suspend / ban

1. Admin opens Users, finds the member, enters a reason.
2. API sets `SUSPENDED` or `BANNED` and writes an audit log.
3. Sessions are revoked.
4. The member can no longer use the app until restored to `ACTIVE`.

---

## 9. Mood check-in

1. Member selects a mood on the feed or `/app/mood`.
2. API upserts today’s local-date check-in; optional note is encrypted.
3. Trends page shows 7-day or 30-day history.

---

## 10. Ava conversation

1. Member opens `/app/ava`.
2. If `AI_USE` consent is missing, the consent gate is shown.
3. Member sends a message.
4. API checks quota (50/day), encrypts content, calls the configured provider (dev stub or OpenAI).
5. Reply is stored and returned.

---

## 11. Events and RSVP

1. Staff/Super Admin creates an event (member Events screen if the account has `event.write`).
2. Members RSVP Going / Maybe / Can’t go.
3. Worker later creates reminder notifications.

---

## 12. Donation (API path; member checkout UI)

```mermaid
flowchart TD
  API[POST /donations/checkout-session] --> Row[Donation PENDING]
  Row --> Stripe{Live Stripe?}
  Stripe -->|Current default| Dev[Dev session id cs_dev_...]
  Stripe -->|Configured live| Live[Would create real Checkout — not fully implemented]
  Dev --> WH[Webhook or simulated completion]
  WH --> Paid[Status SUCCEEDED / ACTIVE]
  Paid --> Admin[Visible on /admin/donations]
```

There is **no member donation screen** in the Next.js member app. Admin can only **view** donations.

---

## 13. Blog publish

1. Content editor creates a draft on `/admin/content`.
2. Publish sets `PUBLISHED` and `publishedAt`.
3. Public `/blog` and `/blog/[slug]` show the post.
4. Unpublish returns it to draft; archive hides it.

---

## 14. Account export and deletion

```mermaid
flowchart TD
  S[Settings] --> E[Request export with password]
  E --> W1[Worker builds JSON]
  W1 --> D1[Member downloads when READY]
  S --> Del[Request deletion with password]
  Del --> P[DELETION_PENDING + 7 day due date]
  P --> W2[Worker anonymises after due date]
```

---

## 15. Admin action → member app

| Admin action | Member-visible effect |
|--------------|------------------------|
| Suspend / ban | Cannot sign in / use the app; sessions end |
| Restore | Can sign in again if email verified |
| Archive circle | Circle leaves active use |
| Activate circle | Circle available again |
| Publish blog | Appears on public blog |
| Review report / flag | Status changes for staff; content stays until a separate moderation action |
| Assign admin role | User can open `/admin` (API still checks permissions) |

---

## 16. Related documents

- [MEMBER_APP_GUIDE.md](./MEMBER_APP_GUIDE.md)
- [ADMIN_PANEL_GUIDE.md](./ADMIN_PANEL_GUIDE.md)
- [BACKEND_API_DOCUMENTATION.md](./BACKEND_API_DOCUMENTATION.md)
