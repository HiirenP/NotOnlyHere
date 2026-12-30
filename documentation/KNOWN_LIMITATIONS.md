# Known Limitations and Coverage

This file lists **verified** gaps, stubs, and items that need a business decision. It is not a product roadmap.

---

## 1. Incomplete or stubbed product areas

| Area | What exists | Limitation |
|------|-------------|------------|
| Email | Outbox + worker | Development **console log only**; no mail provider |
| OAuth | Start/callback routes and login buttons | Callback does not complete linking (`oauth_linking_pending`); Apple marked pending |
| Session refresh | Refresh cookie and DB rows | **No refresh/rotation endpoint**; practical session follows access cookie lifetime |
| CSRF | `noh_csrf` cookie issued | **No CSRF validation** found on mutating routes |
| Account lockout | `failedAttempts`, `lockedUntil` columns | `lockedUntil` is **never set** |
| Stripe | Schema, checkout APIs, webhook, admin list | Dev session ids; no live Checkout SDK; no member donation UI |
| Media | Upload + local disk | No S3/CDN |
| Redis | Docker Compose | Unused by API |
| Marketing `Website/` | Separate Vite site | Not the member-app auth/runtime |
| Next.js `/` | Minimal landing | Not the full marketing site |

---

## 2. Member UI stubs and quirks

| Item | Detail |
|------|--------|
| Explore | Static navigation hub; no dedicated explore API |
| Invite | Copy link and stats are real; Email / Message / More / “Send another” buttons have no handlers |
| Onboarding | Persists joins, mood, and completion; circle list starts from mock data until API returns; Ava step is static |
| Composer video | `mode=video` has no upload flow |
| Circle Events tab | Placeholder “No upcoming events” |
| Encouragement card | Static copy (“5 members”) |
| Daily check-in suggestions | Mock mood metadata / circle paths |
| Mood trends | Empty API result falls back to a sample chart series in the UI |
| Event covers | Placeholder images; API has no cover field |
| Profile Connections tab | Shows the **viewer’s** accepted connections, not the profile owner’s |
| People search | Connections + exact username lookup; not a full member directory |
| Settings “Ava data & consent” | Link to Ava; no granular consent editor on Settings |
| Onboarding gate | Completing onboarding is not required to use `/app` |
| Founding badge on posts | Implemented on profile, posts, and welcome rail when API flag is true |
| Comment reactions | Schema and serialized comment payloads include reactions; no write API route was found |
| Link preview API | `POST /api/v1/link-previews` exists; no Next.js BFF route was found under `apps/web/src/app/api` |

---

## 3. Admin UI gaps

| Item | Detail |
|------|--------|
| Dashboard extra tabs and date filter | Decorative; only Overview is populated |
| Safety nav badge | Hardcoded `3` |
| Users / circles / audit filters | Mostly client-side on the loaded page; API supports more query params |
| Blog schedule | API exists; not in admin UI |
| Broadcasts | API only |
| Migration console | APIs exist; design admin redirects; legacy panel is unused |
| Anonymous identity reveal | API only |
| Resource catalogue admin | API create only |
| Events admin screen | Create is on member Events page for STAFF / SUPER_ADMIN |
| Report / flag resolution | Does not auto-remove content or ban users |
| Circle archive/activate | No audit log written |

---

## 4. Business rules needing confirmation

1. Should `PUBLIC` posts be visible without login? Today all feed APIs require authentication, and `PUBLIC` is treated like `MEMBERS` for signed-in viewers.  
2. Should the founding-member cap remain 1,000?  
3. What is the production email provider and from-address?  
4. What donation amounts and currencies should be offered at launch?  
5. Should Ava use OpenAI in production, and what data-processing terms apply?  
6. Should report “ACTIONED” automatically hide content? Today it does not.

---

## 5. Technical limitations

- Access cookie lifetime is 15 minutes; without refresh rotation, members may be signed out sooner than a 30-day refresh cookie suggests.
- Env example session TTL variables are unused.
- Account export includes profile, connections, blocks, and activity — confirm with legal whether this meets the intended export scope.
- Worker moderation is regex-based (`dev-mod-v1`), not a full ML classifier.
- Referral stats do not track opens separately from joins.
- CI builds API and contracts; web production build is not in the same CI job list as reviewed.

---

## 6. Documentation coverage checklist

Status key: **Documented** = covered in this package from source review.

### Applications

| Module | Status | Where documented |
|--------|--------|------------------|
| Next.js member app | Documented | MEMBER_APP_GUIDE |
| Next.js admin console | Documented | ADMIN_PANEL_GUIDE |
| NestJS API | Documented | BACKEND_API_DOCUMENTATION |
| Worker | Documented | SYSTEM_ARCHITECTURE, FEATURE_WORKFLOWS |
| Public blog | Documented | MEMBER_APP_GUIDE, BACKEND |
| Marketing Website | Documented as separate | PROJECT_OVERVIEW, KNOWN_LIMITATIONS |
| DesignApp | Documented as preview only | PROJECT_OVERVIEW |

### Member features

| Feature | Status |
|---------|--------|
| Register, verify, login, password reset | Documented |
| Onboarding | Documented |
| Feed, composer, post detail, reactions, comments, bookmarks, share | Documented |
| Search, saved posts | Documented |
| Circles, invites, circle admin tools | Documented |
| Connections, welcome list, blocks | Documented |
| Messages + realtime | Documented |
| Notifications | Documented |
| Profile and settings | Documented |
| Mood / wellness | Documented |
| Ava | Documented |
| Events and RSVP | Documented |
| Resources and progress | Documented |
| Explore, invite | Documented (including stubs) |
| Reports | Documented |
| Founding member badge | Documented |

### Admin features

| Feature | Status |
|---------|--------|
| Dashboard | Documented |
| Users and detail | Documented |
| Roles | Documented |
| Circles | Documented |
| Safety (flags + reports) | Documented |
| Content / blogs | Documented |
| Donations | Documented |
| Analytics | Documented |
| Audit | Documented |
| API-only admin capabilities | Documented as API-only |

### Backend modules

Auth, OAuth, account, profiles, media, feed, anonymous quota, circles, messaging, notifications, reports, referrals, wellness, events, AI, moderation, resources, payments, blog, analytics, migration, admin users/roles/circles/anonymous, health, outbox — **all documented** in BACKEND_API_DOCUMENTATION.

### Database

All Prisma models in `schema.prisma` are grouped in DATABASE_DOCUMENTATION.

---

## 7. Verification notes

Documentation was compared against:

- Next.js `page.tsx` routes under `apps/web/src/app`
- NestJS `*controller*.ts` route decorators
- Prisma schema models and enums
- Admin and member screen implementations
- Worker outbox handlers

Features that exist only as unused mock screens (`AuthScreens.tsx`, legacy `MemberShell.tsx`) are **not** presented as live product features.

---

## 8. Related documents

- [README.md](./README.md)
- [BUSINESS_LOGIC.md](./BUSINESS_LOGIC.md)
- [THIRD_PARTY_INTEGRATIONS.md](./THIRD_PARTY_INTEGRATIONS.md)
