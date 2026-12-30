# Project Overview

## 1. Introduction

**NotOnlyHere** is a community portal for peer support. People register as members, join topic-based **Circles**, share posts, form **connections**, send private messages, track mood, browse events and resources, and use **Ava** (AI support companion). A separate **admin console** supports moderation, content, analytics, and operations.

The repository is a **monorepo**. The live product stack is:

| Package | Role |
|---------|------|
| `apps/web` | Next.js 15 member app, admin console, public auth pages, public blog, and a Backend-for-Frontend (BFF) at `/api/*` |
| `apps/api` | NestJS 11 REST API + Socket.IO messaging |
| `apps/worker` | Background worker that consumes the transactional outbox |
| `packages/contracts` | Shared TypeScript API types |
| `packages/ui` | Shared design tokens / UI |
| `packages/config` | Shared TypeScript config |
| `Website/` | Separate Vite + React **marketing** site (not part of the npm workspaces) |
| `DesignApp/` | Interactive design preview (not the production member app) |
| `docs/` | Earlier product and technical notes from development |
| `documentation/` | This client handover package |

---

## 2. Who uses the system

| Role | How they enter | What they do |
|------|----------------|--------------|
| **Visitor** | Public pages, register, login, blog | Create an account or read published blog posts |
| **Member** | `/app` after login and email verification | Use the community features |
| **Circle admin** | Circle they created or were made admin of | Approve join requests, invite, mute, remove members, remove circle posts |
| **Staff / Moderator / Content editor / Analyst / Super Admin** | `/admin` | Operate the console according to permissions |

Circle admin is a **membership role** (`MEMBER` or `ADMIN` on a Circle). Platform admin roles are separate (`AdminRole`).

---

## 3. Applications

### 3.1 Member application (`/app`)

Authenticated Next.js screens under `apps/web/src/app/app/**`. Unauthenticated visitors are redirected to `/login?returnTo=…`.

Primary navigation includes Feed, My profile, Circles, Messages, Notifications, Connections, Saved, Ava, Events, Resources, Explore, Invite, Settings, and Log out.

### 3.2 Admin panel (`/admin`)

Authenticated console. Any of these roles may open the UI: `SUPER_ADMIN`, `STAFF`, `MODERATOR`, `CONTENT_EDITOR`, `ANALYST`. The **API** then enforces per-endpoint permissions. Menus: Dashboard, Analytics, Users, Roles, Circles, Safety, Content, Donations, Audit.

### 3.3 Public auth and legal entry

- `/register` — create account  
- `/login` — sign in  
- `/verify-email` — confirm email  
- `/forgot-password`, `/reset-password` — password recovery  

### 3.4 Public blog

- `/blog` — published posts  
- `/blog/[slug]` — single post  
- API also exposes RSS at `/api/v1/blogs/rss.xml`

### 3.5 Marketing website (`Website/`)

A separate Vite application with marketing pages (home, mission, features, circles, FAQ, privacy, terms, and similar). Login/register pages exist in that site’s router; they are **not** the production member-app authentication flow. Production member authentication lives in the Next.js app.

### 3.6 Backend API

NestJS on port **3001** by default. Almost all routes use prefix `/api/v1`. Health checks live at `/health/live`, `/health/startup`, `/health/ready` without that prefix.

### 3.7 Worker

`apps/worker` polls `outbox_events` and also runs periodic jobs (scheduled blog publish, event reminders, daily analytics aggregate).

---

## 4. Technology stack

| Layer | Technology |
|-------|------------|
| Member / admin UI | Next.js 15, React 19, Tailwind CSS, Lucide icons |
| Marketing site | Vite, React, React Router |
| API | NestJS 11, Express, cookie-parser |
| Realtime messages | Socket.IO namespace `/messages` |
| Database | PostgreSQL 16 via Prisma |
| Auth secrets at rest | Argon2id password hashes |
| Session | HTTP cookies (`noh_access`, `noh_refresh`, `noh_csrf`) |
| Media | Local disk (`MEDIA_ROOT` or `.media`) |
| Payments (schema + APIs) | Stripe-oriented tables; current checkout is **dev/stub** unless configured (see integrations) |
| AI | Dev stub by default; optional OpenAI Chat Completions |
| Infra (local) | Docker Compose: PostgreSQL and Redis |

**Note:** Redis is started by Docker Compose but is **not referenced** in the API source. Session state is stored in PostgreSQL.

---

## 5. Communication pattern

The browser does **not** call NestJS directly for most member/admin actions. The Next.js app exposes same-origin routes under `/api/...` that forward cookies to `/api/v1/...` on the API.

```mermaid
sequenceDiagram
  participant Browser
  participant Next as Next.js BFF
  participant API as NestJS
  participant DB as PostgreSQL

  Browser->>Next: GET /api/feed
  Next->>API: GET /api/v1/feed (cookies)
  API->>DB: Query posts
  DB-->>API: Rows
  API-->>Next: JSON
  Next-->>Browser: JSON
```

Realtime chat uses Socket.IO from the browser to the API (`NEXT_PUBLIC_API_URL` or host port 3001), with a 15-second polling fallback if the socket is disconnected.

---

## 6. Data stores

| Store | Contents |
|-------|----------|
| PostgreSQL | Users, sessions, posts, circles, messages, notifications, wellness, events, resources, donations, blog, analytics, audit, outbox |
| Local disk | Uploaded images; account export files |
| Outbox table | Reliable hand-off of emails, exports, deletions, moderation evaluation |

---

## 7. Local development accounts

The seed script creates local demo users for development. Passwords and secrets are **not** repeated in this documentation package. Use the repository `README.md` only in a private development environment. Production must use unique credentials and must not rely on demo logins (`PHASE0_DEV_AUTH` is gated to non-production).

---

## 8. Related documents

- Architecture: [SYSTEM_ARCHITECTURE.md](./SYSTEM_ARCHITECTURE.md)
- Rules: [BUSINESS_LOGIC.md](./BUSINESS_LOGIC.md)
- Limitations: [KNOWN_LIMITATIONS.md](./KNOWN_LIMITATIONS.md)
