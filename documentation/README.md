# NotOnlyHere — Client Documentation Package

This folder is the **client-ready handover documentation** for the NotOnlyHere platform. It describes the **existing, implemented system** as verified against the source code. It does not describe planned work unless that work is clearly marked as a limitation.

**Documentation date:** based on the repository as analysed for handover.  
**Source of truth:** application source code under `apps/`, `packages/`, `Website/`, and `apps/api/prisma/schema.prisma`.

---

## How to use this package

| If you are… | Start here |
|-------------|------------|
| A client or product owner | [PROJECT_OVERVIEW.md](./PROJECT_OVERVIEW.md) then the member and admin user guides |
| A community member | [MEMBER_APP_GUIDE.md](./MEMBER_APP_GUIDE.md) — Part A |
| An operations / admin team member | [ADMIN_PANEL_GUIDE.md](./ADMIN_PANEL_GUIDE.md) — Part A |
| A developer or integrator | [SYSTEM_ARCHITECTURE.md](./SYSTEM_ARCHITECTURE.md), [BACKEND_API_DOCUMENTATION.md](./BACKEND_API_DOCUMENTATION.md), [DATABASE_DOCUMENTATION.md](./DATABASE_DOCUMENTATION.md) |
| Preparing go-live | [KNOWN_LIMITATIONS.md](./KNOWN_LIMITATIONS.md), [THIRD_PARTY_INTEGRATIONS.md](./THIRD_PARTY_INTEGRATIONS.md), [DEPLOYMENT_AND_MAINTENANCE.md](./DEPLOYMENT_AND_MAINTENANCE.md) |

---

## Document index

| File | Purpose |
|------|---------|
| [PROJECT_OVERVIEW.md](./PROJECT_OVERVIEW.md) | What the product is, who uses it, technology stack, and applications in the repository |
| [MEMBER_APP_GUIDE.md](./MEMBER_APP_GUIDE.md) | Member application: client user manual (Part A) and feature-by-feature documentation (Part B) |
| [ADMIN_PANEL_GUIDE.md](./ADMIN_PANEL_GUIDE.md) | Admin panel: client user manual (Part A) and module documentation (Part B) |
| [BACKEND_API_DOCUMENTATION.md](./BACKEND_API_DOCUMENTATION.md) | Backend architecture, authentication, and full API inventory |
| [DATABASE_DOCUMENTATION.md](./DATABASE_DOCUMENTATION.md) | PostgreSQL schema, enums, relationships |
| [FEATURE_WORKFLOWS.md](./FEATURE_WORKFLOWS.md) | End-to-end workflows with Mermaid diagrams |
| [BUSINESS_LOGIC.md](./BUSINESS_LOGIC.md) | Verified business rules, statuses, permissions, and limits |
| [THIRD_PARTY_INTEGRATIONS.md](./THIRD_PARTY_INTEGRATIONS.md) | Stripe, OAuth, OpenAI, email, media, and other integrations |
| [SYSTEM_ARCHITECTURE.md](./SYSTEM_ARCHITECTURE.md) | System architecture, data flow, auth flow |
| [DEPLOYMENT_AND_MAINTENANCE.md](./DEPLOYMENT_AND_MAINTENANCE.md) | Local run, environment variable **names**, CI, operations |
| [KNOWN_LIMITATIONS.md](./KNOWN_LIMITATIONS.md) | Verified incomplete features, stubs, and items requiring business confirmation |

---

## Product at a glance

NotOnlyHere is a **peer-support community platform**. Members join Circles, share posts, connect with others, message connections, check in on mood, attend events, use learning resources, and talk with **Ava**, an AI companion. Staff and administrators use a separate **admin console** to moderate users, review safety reports, publish blog content, and view analytics and donations.

```mermaid
flowchart LR
  Visitor[Visitor / Public]
  Member[Member]
  Admin[Administrator]
  Web[Next.js web app]
  API[NestJS API]
  Worker[Background worker]
  DB[(PostgreSQL)]

  Visitor --> Web
  Member --> Web
  Admin --> Web
  Web -->|BFF /api/*| API
  API --> DB
  Worker --> DB
```

| Surface | URL (local) | Audience |
|---------|-------------|----------|
| Next.js landing | `http://localhost:3000` | Public |
| Register / login | `/register`, `/login` | Public |
| Public blog | `/blog` | Public |
| Member app | `/app` | Signed-in members |
| Admin console | `/admin` | Users with an admin role |
| Nest API | `http://localhost:3001/api/v1` | Applications only |
| Marketing website | Separate Vite app in `Website/` | Public marketing |

---

## What this package does **not** do

- It does **not** change application behaviour.
- It does **not** include secret values, passwords, API keys, or tokens.
- It does **not** invent features that are only present in design files or unused mock screens.

Where the code is incomplete, see [KNOWN_LIMITATIONS.md](./KNOWN_LIMITATIONS.md). Where intended product behaviour cannot be decided from code alone, the documents mark **Requires Business Confirmation**.

---

## Cross-references

- Member features ↔ APIs: [MEMBER_APP_GUIDE.md](./MEMBER_APP_GUIDE.md) and [BACKEND_API_DOCUMENTATION.md](./BACKEND_API_DOCUMENTATION.md)
- Admin actions ↔ member impact: [ADMIN_PANEL_GUIDE.md](./ADMIN_PANEL_GUIDE.md) and [FEATURE_WORKFLOWS.md](./FEATURE_WORKFLOWS.md)
- Rules ↔ limits: [BUSINESS_LOGIC.md](./BUSINESS_LOGIC.md)
- Coverage after verification: [KNOWN_LIMITATIONS.md](./KNOWN_LIMITATIONS.md) — Documentation coverage checklist
