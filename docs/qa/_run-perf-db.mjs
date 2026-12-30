const API = 'http://localhost:3001';
const WEB = 'http://localhost:3000';

async function login() {
  const r = await fetch(`${API}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'demo@notonlyhere.local', password: 'Demo1234!' }),
  });
  return (r.headers.getSetCookie() ?? []).map((c) => c.split(';')[0]).join('; ');
}

async function timed(label, fn) {
  const samples = [];
  for (let i = 0; i < 8; i += 1) {
    const t0 = Date.now();
    const status = await fn();
    samples.push({ ms: Date.now() - t0, status });
  }
  const times = samples.map((s) => s.ms).sort((a, b) => a - b);
  const avg = Math.round(times.reduce((a, b) => a + b, 0) / times.length);
  const p95 = times[Math.min(times.length - 1, Math.ceil(times.length * 0.95) - 1)];
  return { label, avg, p95, min: times[0], max: times[times.length - 1], statuses: [...new Set(samples.map((s) => s.status))] };
}

async function main() {
  const cookie = await login();
  const endpoints = [
    ['GET /health/ready', () => fetch(`${API}/health/ready`).then((r) => r.status)],
    ['GET /api/v1/feed', () => fetch(`${API}/api/v1/feed?mode=CHRONOLOGICAL`, { headers: { cookie } }).then((r) => r.status)],
    ['GET /api/v1/circles', () => fetch(`${API}/api/v1/circles`, { headers: { cookie } }).then((r) => r.status)],
    ['GET /api/v1/notifications', () => fetch(`${API}/api/v1/notifications`, { headers: { cookie } }).then((r) => r.status)],
    ['GET /api/v1/conversations', () => fetch(`${API}/api/v1/conversations`, { headers: { cookie } }).then((r) => r.status)],
    ['GET /login HTML', () => fetch(`${WEB}/login`).then((r) => r.status)],
    ['GET /app/feed HTML unauth', () => fetch(`${WEB}/app/feed`, { redirect: 'manual' }).then((r) => r.status)],
  ];
  const perf = [];
  for (const [label, fn] of endpoints) perf.push(await timed(label, fn));
  console.log(JSON.stringify({ perf }, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
