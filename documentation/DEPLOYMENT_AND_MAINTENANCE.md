# Deployment and Maintenance

This guide separates **verified repository behaviour** from **operational recommendations**.

---

## 1. Prerequisites (verified)

- Node.js **20 or newer**
- npm workspaces
- Docker (for local PostgreSQL and Redis)
- PostgreSQL 16

---

## 2. Local build and run (verified)

From the repository root:

```bash
cp .env.example .env
npm run setup
```

`setup` installs dependencies, generates Prisma client, starts Postgres/Redis, migrates, and seeds.

Then, in separate terminals:

```bash
npm run dev:api      # API on port 3001
npm run dev:web      # Web on port 3000
npm run dev:worker   # Outbox worker
```

Useful URLs:

| URL | Purpose |
|-----|---------|
| http://localhost:3000 | Next.js app |
| http://localhost:3000/register | Register |
| http://localhost:3000/login | Login |
| http://localhost:3000/app | Member app |
| http://localhost:3000/admin | Admin console |
| http://localhost:3000/blog | Public blog |
| http://localhost:3001/health/ready | API readiness |

Design preview (optional):

```bash
cd DesignApp && npm install && npm run dev
```

Marketing site (optional, separate):

```bash
cd Website && npm install && npm run dev
```

---

## 3. Environment variable names

Document **names only**. Never commit real secrets.

### Listed in `.env.example`

`DATABASE_URL`, `REDIS_URL`, `API_PORT`, `API_URL`, `NEXT_PUBLIC_API_URL`, `ALLOWED_DEV_ORIGINS`, `NODE_ENV`, `LOG_LEVEL`, `PHASE0_DEV_AUTH`, `COOKIE_SECRET`, `SESSION_ACCESS_TTL_MINUTES`, `SESSION_REFRESH_TTL_DAYS`, `OAUTH_GOOGLE_CLIENT_ID`, `OAUTH_GOOGLE_CLIENT_SECRET`, `OAUTH_APPLE_CLIENT_ID`

### Also read by API / worker code

`WEB_URL`, `STRIPE_MODE`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `AI_PROVIDER`, `AI_MODEL`, `OPENAI_API_KEY`, `AI_CONTENT_KEY`, `WELLNESS_NOTE_KEY`, `MEDIA_ROOT`, `EXPORT_STORAGE_DIR`, `WORKER_ID`, `WORKER_POLL_MS`

### Implementation notes

- Session TTLs used at runtime are **hardcoded** in `auth.constants.ts`. The `.env.example` TTL names are **not** applied by current code.
- `COOKIE_SECRET` is listed in the example file but is **not** used by current session code.
- `REDIS_URL` is unused by the API source.
- `PHASE0_DEV_AUTH` enables demo login **only** when not in production.

---

## 4. Database maintenance (verified commands)

| Task | Command |
|------|---------|
| Start DB | `npm run db:up` |
| Apply migrations | `npm run db:migrate` |
| Seed | `npm run db:seed` |
| Generate Prisma client | `npm run db:generate` |

Seed is intended for development. Do not run destructive seed against production data.

---

## 5. CI (verified)

`.github/workflows/ci.yml` runs on `main`, `cursor/**`, and pull requests:

1. Install  
2. Migrate and seed (CI Postgres)  
3. Type-check  
4. API tests  
5. Build contracts and API  

---

## 6. Health checks (verified)

| Path | Meaning |
|------|---------|
| `GET /health/live` | Process is up |
| `GET /health/startup` | Startup probe |
| `GET /health/ready` | Database `SELECT 1` |

---

## 7. Logging

- API: structured logger (`LOG_LEVEL`)
- Errors include `requestId`
- Worker: console logs, including development email payloads

**Recommendation:** add central log aggregation and alerting before production. Not present in application source.

---

## 8. Backups (recommendation)

The repository does not define backup jobs. For production:

1. Enable automated PostgreSQL backups and point-in-time recovery.
2. Back up `MEDIA_ROOT` and export storage (or move them to durable object storage).
3. Test restore regularly.
4. Protect encryption keys (`AI_CONTENT_KEY`, `WELLNESS_NOTE_KEY`) — losing them makes encrypted notes and Ava history unreadable.

---

## 9. Processes to keep running

| Process | If it stops |
|---------|-------------|
| API | App cannot load data |
| Web | Users cannot open the site |
| Worker | Emails, exports, deletions, moderation flags, scheduled blogs, and event reminders stall |
| PostgreSQL | Full outage |

---

## 10. Security operations (recommendations)

- Disable `PHASE0_DEV_AUTH` in production (`NODE_ENV=production` already gates it).
- Use HTTPS and secure cookie settings appropriate to the host.
- Rotate any keys that were used in development.
- Complete email, Stripe, OAuth, and shared media storage before public launch (see limitations).
- Restrict `/admin` to named staff accounts.

---

## 11. Known operational dependencies

- Node 20+
- PostgreSQL
- Disk space for media and exports
- Worker process
- Optional: OpenAI key for live Ava replies
- Optional: Stripe and OAuth credentials (integrations incomplete)

---

## 12. Related documents

- [SYSTEM_ARCHITECTURE.md](./SYSTEM_ARCHITECTURE.md)
- [KNOWN_LIMITATIONS.md](./KNOWN_LIMITATIONS.md)
- [THIRD_PARTY_INTEGRATIONS.md](./THIRD_PARTY_INTEGRATIONS.md)
