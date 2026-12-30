# QA Test Plan — NotOnlyHere

**Assignment:** Pre-delivery functional, API, security, and end-to-end validation  
**Environment:** Local development (`NODE_ENV=development`)  
**Application code changes during QA:** None  
**Date of execution:** 20 December 2026  

---

## 1. Objective

Validate the documented NotOnlyHere platform before client delivery by **executing** tests against the running local system. Tests are not marked PASS from source inspection alone.

---

## 2. Environment

| Item | Value |
|------|--------|
| Classification | Development (local) |
| Web | `http://localhost:3000` |
| API | `http://localhost:3001` (`/api/v1`, health at `/health/*`) |
| Database | PostgreSQL on port 5432 (Docker) |
| Auth | Cookie sessions; `PHASE0_DEV_AUTH=true` (non-production demo login available) |
| Accounts | Seeded local member and Super Admin (credentials not recorded in reports) |
| Payments | Dev/stub Stripe mode expected — no live charges |
| Email | Worker logs verification mail; no production mailbox |

Production systems were **not** targeted.

---

## 3. Safety rules followed

- Dedicated seeded/local test accounts only  
- No production configuration changes  
- No real payment, refund, SMS, or paid email  
- No destructive load / DoS  
- Safe test records only (QA-prefixed posts, reports, circles where created)  
- Application source not modified to force passing results  

---

## 4. Strategy

| Phase | Focus | Method |
|-------|--------|--------|
| 1 | Docs vs code | Read `/documentation`; build this plan |
| 2 | Member app | Browser journeys + member BFF/API calls |
| 3 | Admin panel | Browser modules + admin APIs + member impact |
| 4 | Backend APIs | Direct HTTP against NestJS |
| 5 | E2E workflows | Member action → DB/API → admin → member |
| 6 | Security / edge | Unauth access, RBAC, validation, duplicates |
| 7 | Regression | Re-hit critical paths; run automated suites |

Status values: **PASS**, **FAIL**, **BLOCKED**, **NOT TESTED**.

---

## 5. Scope

### In scope

- Public auth pages, member app, admin console, Nest API, worker-dependent flows where observable  
- Documented modules in MEMBER_APP_GUIDE, ADMIN_PANEL_GUIDE, BACKEND_API_DOCUMENTATION  

### Out of scope / limited

- Production hosting, TLS, backups  
- Live Stripe Checkout and live mailbox delivery (BLOCKED if not configured)  
- Marketing `Website/` Vite app (separate; smoke only if time)  
- Destructive account deletion of seeded primary accounts  
- Load testing  

---

## 6. Module-wise master checklist

### Public / auth
- [ ] Landing `/`
- [ ] Register validation (empty, weak password, age, legal, duplicate)
- [ ] Login success / invalid credentials
- [ ] Unauthenticated `/app` redirect
- [ ] Forgot password generic response
- [ ] Verify-email page
- [ ] OAuth start (expect incomplete linking)
- [ ] Public blog list/detail

### Member app
- [ ] Feed load, modes, infinite scroll
- [ ] Daily check-in
- [ ] Composer / post / react / comment / bookmark / report
- [ ] Search, saved
- [ ] Circles list/detail/join
- [ ] Connections, welcome list
- [ ] Messages
- [ ] Notifications
- [ ] Profile, settings, blocked
- [ ] Mood, Ava, events, resources
- [ ] Explore, invite (including stub buttons)
- [ ] Onboarding
- [ ] Logout / session

### Admin
- [ ] Access denied for member
- [ ] Dashboard, users, detail, suspend/restore (safe target)
- [ ] Roles
- [ ] Circles activate/archive (safe)
- [ ] Safety reports/flags
- [ ] Content blog
- [ ] Donations, analytics, audit

### API
- [ ] Health
- [ ] Authz 401/403
- [ ] Validation 400
- [ ] Pagination
- [ ] Duplicate/idempotent behaviours

### E2E
- [ ] Register → cannot login until verify
- [ ] Post → feed persistence
- [ ] Connection → message
- [ ] Report → admin safety list
- [ ] Admin suspend → member login blocked → restore

### Automated
- [ ] `apps/api` vitest e2e
- [ ] Web type-check / lint if feasible
- [ ] API type-check if feasible

---

## 7. Entry / exit criteria

**Entry:** Local web + API + DB healthy.  
**Exit:** All checklist items executed or marked BLOCKED/NOT TESTED with reason; bugs logged; final summary written.

---

## 8. Deliverables

All files under `documentation/QA_TESTING/` as specified by the QA assignment.
