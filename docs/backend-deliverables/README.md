# NotOnlyHere Backend Deliverables

Client handoff package for the backend phase (NestJS API, Phases 0–18).

## Contents

### Postman collections (`postman/`)

| File | Domain |
|------|--------|
| `NotOnlyHere-Health.postman_collection.json` | Health |
| `NotOnlyHere-Auth.postman_collection.json` | Auth |
| `NotOnlyHere-Account.postman_collection.json` | Account |
| `NotOnlyHere-Profiles.postman_collection.json` | Profiles |
| `NotOnlyHere-Feed.postman_collection.json` | Feed |
| `NotOnlyHere-Anonymous.postman_collection.json` | Anonymous |
| `NotOnlyHere-Circles.postman_collection.json` | Circles |
| `NotOnlyHere-Messaging.postman_collection.json` | Messaging |
| `NotOnlyHere-Ava.postman_collection.json` | Ava |
| `NotOnlyHere-Notifications.postman_collection.json` | Notifications |
| `NotOnlyHere-Wellness.postman_collection.json` | Wellness |
| `NotOnlyHere-Events.postman_collection.json` | Events |
| `NotOnlyHere-Resources.postman_collection.json` | Resources |
| `NotOnlyHere-Payments.postman_collection.json` | Payments |
| `NotOnlyHere-Blog.postman_collection.json` | Blog |
| `NotOnlyHere-Analytics.postman_collection.json` | Analytics |
| `NotOnlyHere-Moderation.postman_collection.json` | Moderation |
| `NotOnlyHere-Admin-Tools.postman_collection.json` | Admin Tools |
| `NotOnlyHere-Migration.postman_collection.json` | Migration |
| `NotOnlyHere-Internal.postman_collection.json` | Internal |
| `NotOnlyHere-All-APIs.postman_collection.json` | Master collection (all domains) |

**Base URL:** `http://localhost:3001` (override `{{baseUrl}}` in collection variables)

**Authentication:** Session cookies (`noh_access`, `noh_refresh`). After `POST /api/v1/auth/login` or `POST /api/v1/auth/dev-session`, copy the `Set-Cookie` header value into the `{{sessionCookie}}` variable.

**Demo credentials (after `npm run db:seed`):**
- Email: `demo@notonlyhere.local`
- Password: `Demo1234!`

### Database schema (`database/`)

| File | Description |
|------|-------------|
| `schema.prisma` | Canonical Prisma schema (50+ models) |
| `schema.sql` | Merged PostgreSQL DDL from all 19 phase migrations |

## API overview

- **Prefix:** `/api/v1` (health endpoints at `/health/*` without prefix)
- **Stack:** NestJS + PostgreSQL 16 + Prisma + Redis
- **Auth:** HttpOnly session cookies; admin routes require RBAC permissions
- **Total endpoints:** ~120 REST routes across 20 domains

## Local setup

```bash
docker compose up -d          # PostgreSQL + Redis
npm install
npm run db:migrate
npm run db:seed
npm run dev:api               # http://localhost:3001
```

## Notes for client review

- Socket.IO realtime messaging is specified but not yet implemented (REST messaging is available).
- OpenAPI/Swagger generation is planned but not included in this package.
- Some admin endpoints from the tech design (user management dashboard, audit log browser) are not yet implemented.
