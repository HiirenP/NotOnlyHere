/**
 * Isolated Stripe webhook HMAC check. Does not charge cards or call Stripe.
 * Uses an in-memory Prisma stub and local-only secret.
 */
import { createHmac } from 'node:crypto';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const require = createRequire(import.meta.url);
const tsx = pathToFileURL(require.resolve('tsx/cjs')).href;

async function loadService() {
  const mod = await import(
    pathToFileURL(resolve('apps/api/src/payments/stripe-webhook.service.ts')).href
  );
  return mod.StripeWebhookService;
}

function stubPrisma() {
  const store = new Map();
  return {
    stripeEvent: {
      findUnique: async ({ where }) => store.get(where.stripeEventId) ?? null,
      create: async ({ data }) => {
        store.set(data.stripeEventId, { ...data, processedAt: null });
        return data;
      },
      update: async ({ where, data }) => {
        const row = { ...(store.get(where.stripeEventId) ?? {}), ...data };
        store.set(where.stripeEventId, row);
        return row;
      },
    },
    donation: { findUnique: async () => null },
    resourcePurchase: { findUnique: async () => null },
  };
}

async function attempt(svc, payload, env, signature) {
  const previous = {
    NODE_ENV: process.env.NODE_ENV,
    STRIPE_MODE: process.env.STRIPE_MODE,
    STRIPE_WEBHOOK_SECRET: process.env.STRIPE_WEBHOOK_SECRET,
  };
  Object.assign(process.env, env);
  try {
    const result = await svc.handleRawBody(payload, signature);
    return { ok: true, result };
  } catch (err) {
    return {
      ok: false,
      status: err.status ?? err.getStatus?.() ?? null,
      code: err.response?.code ?? err.message,
    };
  } finally {
    process.env.NODE_ENV = previous.NODE_ENV;
    process.env.STRIPE_MODE = previous.STRIPE_MODE;
    if (previous.STRIPE_WEBHOOK_SECRET === undefined) delete process.env.STRIPE_WEBHOOK_SECRET;
    else process.env.STRIPE_WEBHOOK_SECRET = previous.STRIPE_WEBHOOK_SECRET;
  }
}

const StripeWebhookService = await loadService();
const svc = new StripeWebhookService(stubPrisma());
const secret = 'whsec_qa_local_only';
const payload = JSON.stringify({
  id: 'evt_hmac_1',
  type: 'ping',
  created: Math.floor(Date.now() / 1000),
  data: { object: { id: 'cs_hmac' } },
});
const ts = Math.floor(Date.now() / 1000);
const digest = createHmac('sha256', secret).update(`${ts}.${payload}`).digest('hex');
const env = { NODE_ENV: 'production', STRIPE_MODE: 'live', STRIPE_WEBHOOK_SECRET: secret };

const missing = await attempt(svc, payload, env, undefined);
const bad = await attempt(svc, payload, env, `t=${ts},v1=deadbeef`);
const good = await attempt(svc, payload, env, `t=${ts},v1=${digest}`);
const staleTs = ts - 10 * 60;
const staleDigest = createHmac('sha256', secret).update(`${staleTs}.${payload}`).digest('hex');
const stale = await attempt(svc, payload, env, `t=${staleTs},v1=${staleDigest}`);

const results = {
  missingRejected: missing.ok === false && missing.status === 401,
  badRejected: bad.ok === false && bad.status === 401,
  goodAccepted: good.ok === true && good.result?.ok === true,
  staleRejected: stale.ok === false && stale.status === 401,
  missing,
  bad,
  good,
  stale,
};
console.log(JSON.stringify(results, null, 2));
if (!results.missingRejected || !results.badRejected || !results.goodAccepted || !results.staleRejected) {
  process.exit(1);
}
void tsx;
