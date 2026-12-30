# Third-Party Integrations

Only integrations **present in code** are listed. Secret **values** are never documented here.

---

## 1. PostgreSQL

| Item | Detail |
|------|--------|
| Purpose | Primary system of record |
| Where | Prisma `DATABASE_URL`; Docker Compose service `postgres` |
| Data | All application tables |
| Limitation | Local Compose uses development credentials; production must use managed secrets |

---

## 2. Redis

| Item | Detail |
|------|--------|
| Purpose | Started by Docker Compose; referenced in `.env.example` as `REDIS_URL` |
| Where | Infrastructure only |
| Actual use in API source | **Not referenced** |
| Limitation | Do not assume caching or queues use Redis today. Outbox and sessions use PostgreSQL |

---

## 3. Stripe

| Item | Detail |
|------|--------|
| Purpose | Donations and paid resource checkout |
| Where | `apps/api/src/payments/*`; tables `donations`, `donation_payments`, `resource_purchases`, `stripe_events` |
| Env names | `STRIPE_MODE`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` |
| How it works today | If `STRIPE_MODE=dev` or secret key is missing, checkout session ids are generated as `cs_dev_<uuid>` — **no Stripe SDK Checkout call** |
| Webhook | `POST /api/v1/payments/stripe/webhook`. Dev mode compares a signature string rather than full Stripe HMAC verification |
| Data exchanged (when live) | Amount, currency, frequency, checkout session id, payment intent / subscription ids |
| Member UI | **No donation checkout screen** in the Next.js member app |
| Admin UI | Read-only donation list |
| Limitation | Not production-ready until live Stripe Checkout, Customers, and signed webhooks are completed and tested |

---

## 4. Google / Apple OAuth

| Item | Detail |
|------|--------|
| Purpose | Optional social sign-in |
| Where | `apps/api/src/auth/oauth.service.ts`; login page buttons |
| Env names | `OAUTH_GOOGLE_CLIENT_ID`, `OAUTH_GOOGLE_CLIENT_SECRET`, `OAUTH_APPLE_CLIENT_ID`, `API_URL` |
| How it works | Start redirects to Google if client id is set. Apple redirects with `apple_pending`. Callback currently redirects to login with `oauth_linking_pending` — **token exchange and account linking are not implemented** |
| Limitation | Email/password is the working sign-in path |

---

## 5. OpenAI (Ava)

| Item | Detail |
|------|--------|
| Purpose | Generate Ava replies |
| Where | `apps/api/src/ai/ai-provider.service.ts` |
| Env names | `AI_PROVIDER`, `AI_MODEL`, `OPENAI_API_KEY`, `AI_CONTENT_KEY` |
| How it works | Default `AI_PROVIDER=dev` returns canned replies. If provider is `openai` and a key is set, the API calls Chat Completions over HTTP |
| Data exchanged | User message content and conversation history needed to generate a reply. Stored messages are encrypted at rest |
| Limitation | Without OpenAI configuration, members still see Ava but receive development replies. Ava is not a crisis or clinical service |

---

## 6. Email delivery

| Item | Detail |
|------|--------|
| Purpose | Verification, password reset, notification emails |
| Where | Outbox events + `apps/worker` |
| How it works | API writes outbox rows with URLs. Worker **logs** email events and records `email_deliveries`. **No SMTP / Resend / Nodemailer integration** was found |
| Limitation | Production email requires a mail provider to be added. Until then, verification links must be obtained from worker logs in development |

---

## 7. Local file storage

| Item | Detail |
|------|--------|
| Purpose | Avatars, covers, post images, exports |
| Env names | `MEDIA_ROOT`, `EXPORT_STORAGE_DIR` |
| How it works | Files written under a local directory; served through authenticated media routes |
| Limitation | Not S3/CDN. Multi-instance production needs shared storage |

---

## 8. Socket.IO

| Item | Detail |
|------|--------|
| Purpose | Push new chat messages |
| Where | NestJS gateway namespace `/messages`; web client `socket.io-client` |
| Auth | Session cookie on handshake |
| Fallback | 15-second HTTP polling |

---

## 9. Argon2

| Item | Detail |
|------|--------|
| Purpose | Password hashing |
| Where | `password.service.ts` |
| Algorithm | Argon2id |

---

## 10. Analytics ingest

| Item | Detail |
|------|--------|
| Purpose | Product event collection |
| API | `POST /api/v1/analytics/events` (public, optional session) |
| Storage | Allow-listed event definitions in the database |
| Admin | Overview, engagement, funnel, export |

---

## 11. Marketing site dependencies

`Website/` is a separate frontend. Dependencies declared there are **not** wired to the Nest API in this repository. Treat the marketing site as content/presentation unless a later integration is confirmed.

---

## 12. Related documents

- [KNOWN_LIMITATIONS.md](./KNOWN_LIMITATIONS.md)
- [DEPLOYMENT_AND_MAINTENANCE.md](./DEPLOYMENT_AND_MAINTENANCE.md)
