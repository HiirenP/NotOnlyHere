# Member Application Guide

This guide covers the **member-facing** product in the Next.js app (`/app` and public auth pages).  
**Part A** is a non-technical user manual. **Part B** documents each feature in operational and system detail.

Admin tools are in [ADMIN_PANEL_GUIDE.md](./ADMIN_PANEL_GUIDE.md).

---

# Part A — Member user manual

## A1. Create an account

1. Open **Register**.
2. Enter your display name, username, email, and password.
3. Confirm you are 16 or older and accept the Terms, Privacy Policy, and Community Guidelines.
4. Submit. You will be asked to verify your email.
5. Open the verification link, then **Sign in**.

Username rules: 3–30 characters, lowercase letters, numbers, and underscore.  
Password rules: at least 8 characters, including a number and a symbol.

If a friend invited you, the register page may show an invite banner.

## A2. Sign in and sign out

1. Open **Login**.
2. Enter email or username and password.
3. After sign-in you enter the member app.
4. Use **Log out** in the sidebar when you are finished.

If you forget your password, use **Forgot password**. You will always see a generic confirmation so the site does not reveal whether an email is registered.

Google and Apple buttons may appear. Social sign-in is **not fully connected** yet; use email and password.

## A3. Find your way around

**Desktop sidebar:** Feed, My profile, Circles, Messages, Notifications, Connections, Saved, Ava, Events, Resources, Explore, Invite, Settings, Log out.

**Phone bottom bar:** Feed, Circles, Post, Chat, Profile.

Badges show unread messages, unread notifications, and incoming connection requests.

## A4. Use the feed

1. Open **Feed**.
2. Optionally check in with “How are you feeling today?”
3. Scroll **Share moment** to see connections, or tap Share moment to create a post.
4. Open **Your Circles** to jump into a circle you joined.
5. Write a post from the composer card, or open **Post**.
6. Switch **Chronological** or **Relevant**.
7. Scroll down; more posts load automatically.
8. On a post you can react (Support, Hug, Insightful), comment, save, share to a connection, report, or block.

The right side of the feed shows Ava, encouragement, **People to welcome**, and **Today’s Community**.

## A5. Circles

1. Open **Circles**.
2. Search, or switch **Joined** / **Discover**.
3. Open a circle to read discussion, About, and Members.
4. **Join**, **Request**, or use an invite, depending on the circle.
5. To create a circle, use the create form (name, description, guidelines, visibility, join policy).

If you are a circle admin, you can invite people, approve requests, mute or remove members, and remove posts (a reason is required).

## A6. Connections and messages

1. Open **Connections**.
2. Send a request by username, or accept incoming requests.
3. After someone accepts, open **Messages** and start a chat.
4. You can react to messages, search chats, hide a conversation, or block someone.

You can only message people you are connected with, and not if either person has blocked the other.

## A7. Profile and settings

1. Open **My profile** to see your posts and stats (Support given, Kind responses, Circles joined). A green shield means Founding Member (first 1,000 accounts).
2. Open **Settings** to edit profile, photo, and cover; change password; review sessions; export data; or delete your account.
3. Open **Blocked** under settings to unblock someone.

## A8. Mood, Ava, events, resources

- **Mood:** record how you feel and view 7-day or 30-day trends.
- **Ava:** read the consent notice, then chat. Ava is **not** a therapist or emergency service. Daily message limit applies.
- **Events:** browse upcoming events and RSVP.
- **Resources:** open articles or other materials and mark progress.
- **Notifications:** tap an item to jump to the related post, connection, circle, chat, or event.
- **Saved:** posts you bookmarked.
- **Search:** find posts, people, or circles.
- **Invite:** copy your invite link.

## A9. If something goes wrong

| Situation | What to do |
|-----------|------------|
| Cannot sign in | Confirm email is verified; check password; account may be suspended |
| Username taken | Choose another username |
| Cannot message | You need an accepted connection and no block |
| Circle join pending | Wait for a circle admin to approve |
| Ava limit reached | Try again the next day |
| Need to report harm | Use Report on the post, comment, or profile |

---

# Part B — Feature documentation

## Screen inventory (verified routes)

| Route | What the member sees |
|-------|----------------------|
| `/register`, `/login`, `/verify-email`, `/forgot-password`, `/reset-password` | Account access |
| `/blog`, `/blog/[slug]` | Public blog |
| `/app`, `/app/feed` | Home feed |
| `/app/composer` | Create post |
| `/app/post/[postId]` | Post and comments |
| `/app/search` | Search |
| `/app/saved` | Saved posts |
| `/app/circles`, `/app/circles/[circleId]`, `/app/circles/invites/[token]` | Circles |
| `/app/connections` | Connection inbox |
| `/app/messages` | Direct messages |
| `/app/notifications` | Notifications |
| `/app/profile/[username]` | Profile |
| `/app/settings`, `/app/settings/blocked` | Settings and blocks |
| `/app/mood` | Mood and trends |
| `/app/ava` | Ava chat |
| `/app/events` | Events and RSVP |
| `/app/resources`, `/app/resources/[slug]` | Resources |
| `/app/explore` | Navigation hub |
| `/app/invite` | Invite link |
| `/app/onboarding` | First-run wizard |

For each feature: overview, access, usage, behaviour, rules, APIs, errors, dependencies.

---

## B1. Registration

**Overview:** Creates a member account and profile.  
**Purpose:** Controlled entry with age and legal consent.  
**Benefits:** Personal community identity.  
**Access:** `/register`  
**How to use:** See A1.  
**Functionality:** Username availability is checked as you type. Success sends the user to email verification.  
**Business logic:** Age, legal versions, unique email/username, password policy, optional referral, founding-member flag if fewer than 1,000 users exist.  
**Backend:** `POST /api/auth/register`, `GET /api/auth/username-available`  
**Errors:** `AGE_REQUIRED`, `LEGAL_REQUIRED`, `INVALID_USERNAME`, `WEAK_PASSWORD`, `EMAIL_TAKEN`, `USERNAME_TAKEN`  
**Dependencies:** Email verification (worker). See [FEATURE_WORKFLOWS.md](./FEATURE_WORKFLOWS.md).

---

## B2. Email verification

**Access:** `/verify-email`  
**How to use:** Open the link with `token`, or resend using the email address.  
**Backend:** `POST /api/auth/verify-email`, `POST /api/auth/resend-verification`  
**Rules:** Token TTL 24 hours. Login is blocked until verified.  
**Limitation:** Development worker logs the email instead of sending it.

---

## B3. Login, logout, password reset

**Access:** `/login`, `/forgot-password`, `/reset-password`  
**Backend:** `POST /api/auth/login`, logout endpoints, `POST /api/auth/password/forgot`, `POST /api/auth/password/reset`  
**Rules:** Must be verified and `ACTIVE`. Generic login error. Reset token TTL 1 hour.  
**Sessions:** Settings lists devices; members can revoke one session or sign out others.

---

## B4. Onboarding

**Access:** `/app/onboarding` (not forced by the server)  
**Steps:** Welcome → choose circles → mood → Ava intro → feed.  
**Backend (best effort):** join circles, save check-in, `PATCH /api/account/onboarding`  
**Limitation:** Circle cards may start from placeholder data; Ava step is a static preview.

---

## B5. Feed

**Overview:** Home timeline of community posts (non-circle posts).  
**Access:** `/app` and `/app/feed`  
**How to use:** See A4.  
**Widgets:** Daily check-in, moments rail (connections), Your Circles (up to 3), right rail.  
**Backend:** `GET /api/feed`, profile, circles, connections, welcome, events, resources, wellness.  
**Rules:** Visibility and blocks; infinite scroll via cursor.  
**Limitation:** Some right-rail/encouragement copy is decorative.

---

## B6. Composer and posts

**Access:** `/app/composer`, post cards, `/app/post/[postId]`  
**Actions:** Create with visibility, optional anonymity, feeling, up to 4 images; react; comment; edit/delete own content; bookmark; share to DM; report; block.  
**Backend:** posts, comments, reactions, bookmarks, media upload, reports, blocks.  
**Rules:** Body max 5,000 characters; edit window 15 minutes; anonymous daily limit 10; version required for edits.  
**Limitation:** Video upload is not implemented.

---

## B7. Search and saved

**Search (`/app/search`):** tabs Posts, People, Circles. People search is connections plus exact username.  
**Saved (`/app/saved`):** `GET /api/bookmarks` with load more.

---

## B8. Circles

**List:** `/app/circles` — `GET/POST /api/circles`  
**Detail:** `/app/circles/[circleId]` — feed, members, join/leave, admin tools.  
**Invite:** `/app/circles/invites/[token]`  
**Rules:** OPEN / APPROVAL / PRIVATE join; hidden circles; mutes block posting.  
**Limitation:** Events tab on circle detail is a placeholder.

---

## B9. Connections

**Access:** `/app/connections`  
**Actions:** Request, accept, decline/cancel, remove. Incoming requests drive the sidebar badge.  
**Backend:** `/api/connections`, `/api/connections/request`, accept, delete.  
**Welcome list:** `GET /api/connections/welcome`

---

## B10. Messages

**Access:** `/app/messages`  
**Actions:** Open thread, send, react, search (≥2 characters), hide chat, block, view profile.  
**Backend:** conversations and messages APIs; Socket.IO `/messages`; 15s poll fallback.  
**Rules:** Accepted connection required.

---

## B11. Notifications

**Access:** `/app/notifications`  
**Actions:** Open list, mark one read, mark all read.  
**Backend:** `GET /api/notifications`, unread count, mark read.

---

## B12. Profile

**Access:** `/app/profile` redirects to own username; `/app/profile/[username]` for others.  
**Self:** edit via Settings. **Others:** connect, message, block, report.  
**Backend:** `GET /api/profile/me`, `GET /api/profiles/:username`, posts.  
**Quirk:** Connections tab lists the viewer’s connections.

---

## B13. Settings, blocked, data, deletion

**Access:** `/app/settings`, `/app/settings/blocked`  
**Panels:** profile, security, connections shortcut, my reports, sessions, Ava link, export, delete.  
**Backend:** profile patch, password change, sessions, export, delete, blocks, reports.  
**Rules:** Export and delete require password. Deletion has a 7-day grace period.

---

## B14. Mood

**Access:** `/app/mood` (`/app/wellness` redirects here)  
**Backend:** check-ins and trends. One check-in per local day.  
**Limitation:** Empty trends may show a sample chart.

---

## B15. Ava

**Access:** `/app/ava`  
**Flow:** consent → chat → history.  
**Backend:** `/api/ai/*`  
**Rules:** consent required; 50 messages per UTC day; not clinical care.

---

## B16. Events

**Access:** `/app/events`  
**Actions:** list, RSVP. Staff/Super Admin can create events on this screen.  
**Backend:** `/api/events`, RSVP.

---

## B17. Resources

**Access:** `/app/resources`, `/app/resources/[slug]`  
**Actions:** browse, open, update progress.  
**Backend:** resources list, by-slug, progress. Paid purchase session API exists; live payment UI is limited.

---

## B18. Explore and invite

**Explore:** static hub linking to other member features.  
**Invite:** `GET /api/referrals/me`; copy link. Share buttons are not wired.

---

## B19. Public blog

**Access:** `/blog`, `/blog/[slug]` — no member login required.  
**Backend:** public blog APIs.

---

## B20. Redirect-only member routes

| Route | Goes to |
|-------|---------|
| `/app/profile` | Own profile |
| `/app/profile/edit` | Settings |
| `/app/post` | Feed |
| `/app/wellness` | Mood |
| `/app/circles/[id]/members` | Circle detail |
| `/app/settings/sessions`, `/data` | Settings |
| `/app/settings/connections` | Connections |
| `/circles/invites/[token]` | Member invite page |

---

## Related documents

- [BUSINESS_LOGIC.md](./BUSINESS_LOGIC.md)
- [BACKEND_API_DOCUMENTATION.md](./BACKEND_API_DOCUMENTATION.md)
- [KNOWN_LIMITATIONS.md](./KNOWN_LIMITATIONS.md)
