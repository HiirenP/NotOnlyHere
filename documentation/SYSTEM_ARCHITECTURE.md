# System Architecture

## 1. High-level architecture

```mermaid
flowchart TB
  subgraph Clients
    Browser[Web browser]
  end

  subgraph Next["apps/web — Next.js :3000"]
    Pages[Pages: auth, /app, /admin, /blog]
    BFF[BFF routes /api/*]
  end

  subgraph API["apps/api — NestJS :3001"]
    REST["REST /api/v1"]
    WS["Socket.IO /messages"]
    Guards[AuthGuard / AdminGuard]
  end

  subgraph Data
    PG[(PostgreSQL)]
    Disk[Local media and exports]
  end

  Worker["apps/worker"]

  Browser --> Pages
  Pages --> BFF
  BFF -->|cookies forwarded| REST
  Browser -->|realtime chat| WS
  REST --> Guards
  Guards --> PG
  REST --> Disk
  Worker --> PG
  Worker --> Disk
```

The marketing site in `Website/` is a **separate** static/Vite application and is not on this request path.

---

## 2. Request path

1. Browser loads a Next.js page.
2. Member and admin pages call `requireAccount` or `requireAdmin`, which proxies `GET /api/v1/account`.
3. Client components call same-origin `/api/...`.
4. Next.js BFF forwards the cookie header to NestJS.
5. NestJS `AuthGuard` resolves the session from cookies and loads the user.
6. Services read/write PostgreSQL through Prisma.
7. Side effects that must not be lost (email, export, deletion, moderation) are written to `outbox_events`.
8. The worker claims pending outbox rows and processes them.

---

## 3. Authentication architecture

```mermaid
sequenceDiagram
  participant U as Browser
  participant W as Next.js
  participant A as NestJS
  participant D as PostgreSQL

  U->>W: POST /api/auth/login
  W->>A: POST /api/v1/auth/login
  A->>D: Verify Argon2id hash, user ACTIVE
  A->>D: Create session family + session
  A-->>W: Set-Cookie noh_access, noh_refresh, noh_csrf
  W-->>U: Redirect to /app or returnTo

  U->>W: GET /app/feed
  W->>A: GET /api/v1/account
  A->>D: Resolve session
  A-->>W: Account + roles
```

- Passwords are hashed with **Argon2id**.
- Sessions are server-side rows (`session_families`, `sessions`).
- Admin routes additionally use `AdminGuard` and `@AdminPermission`.

---

## 4. Authorization layers

| Layer | Check |
|-------|--------|
| Next.js member pages | Must be signed in |
| Next.js admin pages | Signed in **and** any admin role |
| API member endpoints | `AuthGuard` |
| API admin endpoints | `AuthGuard` + `AdminGuard` + permission string |
| Circle admin actions | Active membership with `ADMIN` role (plus platform rules) |
| Feed / circle / message policies | Visibility, membership, mute, block, connection |

---

## 5. Frontend structure

| Area | Location |
|------|----------|
| App Router pages | `apps/web/src/app` |
| BFF | `apps/web/src/app/api` |
| Member screens | `apps/web/src/design/screens/member` |
| Admin screens | `apps/web/src/design/screens/admin` |
| Shell / nav | `apps/web/src/design/layouts/Shells.tsx` |
| Account gate | `apps/web/src/lib/require-account.ts` |

---

## 6. Backend structure

| Area | Location |
|------|----------|
| Bootstrap | `apps/api/src/main.ts` |
| Modules | Feature folders under `apps/api/src` (auth, feed, circles, messaging, …) |
| Prisma | `apps/api/prisma/schema.prisma` |
| Worker | `apps/worker/src/index.ts` |

Global behaviour:

- Prefix `/api/v1` (health excluded)
- CORS limited to `WEB_URL`
- Request ID middleware
- RFC 7807-style error JSON with `requestId`
- Raw body parser for media binary uploads (6 MB)

---

## 7. Realtime messaging

```mermaid
flowchart LR
  Sender[Sender browser]
  API[MessagesService]
  GW[Messaging gateway /messages]
  Recv[Recipient browser]

  Sender -->|POST message| API
  API -->|persist| DB[(messages)]
  API -->|emit message:new| GW
  GW --> Recv
```

The gateway is **push-only** (no client `@SubscribeMessage` handlers). Handshake requires a valid session cookie. If the socket is down, the messages screen polls about every 15 seconds.

---

## 8. Worker and outbox

```mermaid
flowchart TD
  API[API writes business row + outbox event]
  Poll[Worker polls PENDING outbox]
  Job{Event type}
  API --> Poll --> Job
  Job --> Email[Log verification / reset emails in development]
  Job --> Export[Build account export JSON]
  Job --> Delete[Anonymise after grace]
  Job --> Mod[Regex moderation flags]
  Job --> Notify[Record notification email delivery]
```

Periodic jobs on each worker tick: publish scheduled blogs, send due event reminders, compute daily active-user aggregate.

---

## 9. Media pipeline

1. `POST /media/uploads` — create intent, return upload token  
2. `PUT /media/:id/binary` — upload bytes  
3. `POST /media/:id/complete` — mark READY  
4. `GET /media/:id/file` — stream file if the viewer is allowed  

Files are stored on disk, not in object storage.

---

## 10. Deployment view (as identifiable from the repo)

The repository does **not** include production Kubernetes, Terraform, or hosted environment definitions. Identifiable pieces:

| Piece | Evidence |
|-------|----------|
| Local DB/cache containers | `docker-compose.yml` (Postgres + Redis) |
| CI | `.github/workflows/ci.yml` (install, migrate, seed, type-check, API tests, builds) |
| Web marketing deploy hint | `Website/vercel.json` |
| Processes | API, web, worker as separate Node processes |

Production hosting, TLS, backups, and secret management are **operational recommendations**, not implemented infrastructure in this repo. See [DEPLOYMENT_AND_MAINTENANCE.md](./DEPLOYMENT_AND_MAINTENANCE.md).

---

## 11. Logging and errors

- API uses `StructuredLogger`.
- Unhandled errors become JSON with `status`, `code`, `detail`, `errors`, `requestId`.
- Worker logs processing to the console (including development email events).
- No third-party APM/Sentry integration was found in application source.

---

## 12. Related documents

- APIs: [BACKEND_API_DOCUMENTATION.md](./BACKEND_API_DOCUMENTATION.md)
- Data model: [DATABASE_DOCUMENTATION.md](./DATABASE_DOCUMENTATION.md)
- Workflows: [FEATURE_WORKFLOWS.md](./FEATURE_WORKFLOWS.md)
