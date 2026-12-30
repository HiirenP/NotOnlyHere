# Auth + Onboarding — Detailed Test Plan

**Scope:** Register, verify-email, forgot/reset password, and welcome onboarding.  
**Design source of truth:** https://notonlyhere-webapp-design-prototype.vercel.app/design/...  
**Real app routes:** `/register`, `/verify-email`, `/forgot-password`, `/reset-password`, `/app/onboarding`  
**Demo credentials:** `demo@notonlyhere.local` / `Demo1234!` (username: `demo`)

---

## Parity checklist (design → app)

| Surface | Design URL | App URL | Content parity | Behavior |
|---------|------------|---------|----------------|----------|
| Register | `/design/auth/register` | `/register` | Invite field, age + Terms/Guidelines, optional invited banner via `?ref=` | Live username check, password strength, referral attribution |
| Verify email | `/design/auth/verify-email` | `/verify-email` | Check email copy, 24h expiry, Resend | Token verify + resend API; success → login with onboarding return |
| Forgot password | `/design/auth/forgot-password` | `/forgot-password` | Email field, Send reset link, Back to sign in | Anti-enumeration success copy + `/reset-password?token=` |
| Onboarding | `/design/app/onboarding` | `/app/onboarding` | Welcome → Circles → Check-in → Ava → Ready | Persists memberships, check-in, `onboardingCompletedAt`; skip allowed |

---

## Conventions

| Field | Values |
|-------|--------|
| **ID** | `REG-NNN`, `VER-NNN`, `FPW-NNN`, `RPW-NNN`, `ONB-NNN`, `GATE-NNN` |
| **Priority** | P0 blocker · P1 core UX · P2 polish |
| **Type** | `E2E` browser · `API` contract · `UI` visual/content |
| **Status** | fill `PASS` / `FAIL` / `BLOCKED` during runs |

Automation entry point: `apps/web/test/auth-onboarding.browser.spec.mjs`

---

## 1. Register (`/register`)

### Content / UI

| ID | Priority | Type | Steps | Expected |
|----|----------|------|-------|----------|
| REG-001 | P0 | UI | Open `/register` | AuthShell; title **Join NotOnlyHere**; subtitle about 16+; display name, username (`@username`), email, password, optional invite code |
| REG-002 | P0 | UI | Open `/register?ref=demo` | Banner **You were invited** with `@demo`; invite field prefilled `demo` |
| REG-003 | P1 | UI | Inspect legal checkboxes | Age 16+ checkbox; single Terms + Community Guidelines acceptance with working marketing links |
| REG-004 | P1 | UI | Footer | **Already have an account? Sign in** → `/login` |

### Validation

| ID | Priority | Type | Steps | Expected |
|----|----------|------|-------|----------|
| REG-010 | P0 | E2E | Submit empty required fields | Browser/HTML required validation blocks submit |
| REG-011 | P0 | E2E | Username `ab` or `Bad Name` | Hint shows invalid; submit blocked or server `INVALID` |
| REG-012 | P0 | E2E | Username `demo` | Hint **already taken**; Create account disabled/blocked |
| REG-013 | P0 | E2E | Password `short` | Strength weak; error requiring 8+ chars, number, symbol |
| REG-014 | P0 | E2E | Strong password, age unchecked | Error: confirm 16 or older |
| REG-015 | P0 | E2E | Strong password, age checked, terms unchecked | Error: accept Terms / Guidelines |
| REG-016 | P1 | E2E | Type password meeting rules | Strength meter advances; checklist turns green |

### Happy path + referral

| ID | Priority | Type | Steps | Expected |
|----|----------|------|-------|----------|
| REG-020 | P0 | E2E | Unique username/email, strong password, both checkboxes, no invite | `POST /api/auth/register` 2xx → `/verify-email?email=...` |
| REG-021 | P0 | E2E | Same as REG-020 with invite `demo` | Register succeeds; API stores referral when referrer exists |
| REG-022 | P1 | E2E | Invite code `@Demo` / mixed case | Normalized; still attributes to `demo` when valid |
| REG-023 | P2 | E2E | Invite code for nonexistent user | Register still succeeds (referral optional / ignored) |
| REG-024 | P0 | API | Duplicate email | 409-style conflict; form shows error; stay on register |

---

## 2. Verify email (`/verify-email`)

| ID | Priority | Type | Steps | Expected |
|----|----------|------|-------|----------|
| VER-001 | P0 | UI | Open `/verify-email?email=you@example.com` | **Check your email**; shows address; 24 hours copy; Resend enabled; Back to sign in |
| VER-002 | P1 | UI | Open `/verify-email` (no email) | Generic copy without address; Resend disabled |
| VER-003 | P0 | E2E | Click Resend with email query | `POST /api/auth/resend-verification`; soft success message (no account leak) |
| VER-004 | P0 | E2E | Open `/verify-email?token=<valid>` | Auto `POST /api/auth/verify-email`; **Email verified**; CTA → `/login?returnTo=/app/onboarding` |
| VER-005 | P0 | E2E | Open with expired/invalid token | Error state; message invalid/expired; Back to sign in |
| VER-006 | P1 | E2E | After verify, sign in | Lands on `/app/onboarding` when `onboardingCompletedAt` is null |

---

## 3. Forgot password (`/forgot-password`)

| ID | Priority | Type | Steps | Expected |
|----|----------|------|-------|----------|
| FPW-001 | P0 | UI | Open page | **Reset password**; email field; Send reset link; Back to sign in |
| FPW-002 | P0 | E2E | Submit known email | Success copy: *If an account exists…*; no reveal whether email exists |
| FPW-003 | P0 | E2E | Submit unknown email | Same success copy as FPW-002 |
| FPW-004 | P1 | API | Trigger forgot | Outbox/email token created for existing users only |

---

## 4. Reset password (`/reset-password`)

| ID | Priority | Type | Steps | Expected |
|----|----------|------|-------|----------|
| RPW-001 | P0 | UI | Open without `token` | Invalid link message |
| RPW-002 | P0 | E2E | Open with valid token; set new strong password | Success; Sign in CTA → `/login` |
| RPW-003 | P0 | E2E | Login with new password | Succeeds |
| RPW-004 | P0 | E2E | Reuse same token | Fails (consumed/expired) |
| RPW-005 | P1 | E2E | Weak password | Rejected with clear error |

---

## 5. Onboarding (`/app/onboarding`)

### Access / gate

| ID | Priority | Type | Steps | Expected |
|----|----------|------|-------|----------|
| GATE-001 | P0 | E2E | New verified user logs in | Redirected to `/app/onboarding` |
| GATE-002 | P0 | E2E | Incomplete user visits `/app/feed` | Redirected to `/app/onboarding` |
| GATE-003 | P0 | E2E | Completed user visits `/app/onboarding` | Redirected to `/app/feed` |
| GATE-004 | P0 | E2E | Logged-out visits `/app/onboarding` | Redirected to login with `returnTo` |

### Step content (design parity)

| ID | Priority | Type | Steps | Expected |
|----|----------|------|-------|----------|
| ONB-001 | P0 | UI | Step Welcome | Progress labels Welcome…Ready; **You belong here**; personalized first name; blue panel lists Circles / Check-in / Ava |
| ONB-002 | P0 | UI | Click **Let’s begin** | Circles step; **Choose three Circles**; short identity lines; member counts; selection counter |
| ONB-003 | P0 | E2E | Select &lt; 3 circles | Continue disabled |
| ONB-004 | P0 | E2E | Select 3 circles | Continue enabled; max 3 enforced |
| ONB-005 | P0 | UI | Check-in step | Moods Hopeful/Okay/Struggling/Overwhelmed/Exhausted; private shield copy |
| ONB-006 | P0 | E2E | No mood selected | Continue disabled |
| ONB-007 | P0 | UI | Meet Ava step | AI disclaimer; private / no judgment / bridge bullets; sample chat |
| ONB-008 | P0 | E2E | **Finish setup** | Joins selected open circles (best-effort); posts check-in; `PATCH /api/account/onboarding`; Ready step |
| ONB-009 | P0 | UI | Ready step | Circles count, mood emoji, Ava card; **Enter your community** → `/app/feed`; invite link present |
| ONB-010 | P0 | E2E | **Skip for now** from any early step | Marks onboarding complete; lands on `/app/feed` |
| ONB-011 | P1 | E2E | Back navigation | Returns to previous step without clearing selections |
| ONB-012 | P1 | E2E | After finish, hit `/app/feed` | Stays on feed; gate no longer redirects |

### Persistence

| ID | Priority | Type | Steps | Expected |
|----|----------|------|-------|----------|
| ONB-020 | P0 | API | After finish | `account.onboardingCompletedAt` set |
| ONB-021 | P1 | API | Selected open circles | Membership `ACTIVE` for joinable circles |
| ONB-022 | P1 | API | Selected mood | Wellness check-in recorded for today |
| ONB-023 | P2 | E2E | API join/check-in fails | Wizard still reaches Ready (best-effort) |

---

## 6. Cross-flow regression

| ID | Priority | Type | Steps | Expected |
|----|----------|------|-------|----------|
| FLOW-001 | P0 | E2E | Register → verify (token) → login → onboarding → finish → feed | Full path without dead ends |
| FLOW-002 | P0 | E2E | Forgot → email token → reset → login | Can authenticate with new password |
| FLOW-003 | P1 | E2E | Invite link `/register?ref=<username>` end-to-end | Banner + attribution when referrer exists |
| FLOW-004 | P1 | UI | Side-by-side vs Vercel design pages | Same primary copy, fields, and step structure |

---

## Manual run log

| Date | Tester | Build / branch | Notes |
|------|--------|----------------|-------|
| | | | |

### Results tally

| Suite | Pass | Fail | Blocked |
|-------|------|------|---------|
| Register | | | |
| Verify | | | |
| Forgot / Reset | | | |
| Onboarding / Gate | | | |
| Cross-flow | | | |
