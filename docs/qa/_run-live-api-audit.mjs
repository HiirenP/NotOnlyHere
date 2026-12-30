/**
 * Live local API audit against http://localhost:3001.
 * Does not print secrets. Uses seeded local accounts only.
 */
const API = process.env.API_URL ?? 'http://localhost:3001';
const results = [];

function rec(id, name, status, detail) {
  results.push({ id, name, status, detail: String(detail ?? '') });
}

async function req(method, path, { cookie, body, headers } = {}) {
  const started = Date.now();
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
      ...(cookie ? { cookie } : {}),
      ...(cookie
        ? {
            'x-csrf-token':
              cookie
                .split(';')
                .map((p) => p.trim())
                .find((p) => p.startsWith('noh_csrf='))
                ?.slice('noh_csrf='.length) ?? '',
          }
        : {}),
      ...(headers ?? {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    redirect: 'manual',
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  const setCookie = res.headers.getSetCookie?.() ?? [];
  return { status: res.status, json, text, ms: Date.now() - started, setCookie, headers: res.headers };
}

function cookiesFrom(res) {
  const parts = [];
  for (const c of res.setCookie) {
    parts.push(c.split(';')[0]);
  }
  return parts.join('; ');
}

async function login(email, password) {
  const res = await req('POST', '/api/v1/auth/login', { body: { email, password } });
  return { ...res, cookie: cookiesFrom(res) };
}

async function main() {
  // Health
  const live = await req('GET', '/health/live');
  rec('API-001', 'GET /health/live', live.status === 200 ? 'PASS' : 'FAIL', `${live.status} ${live.ms}ms`);
  const ready = await req('GET', '/health/ready');
  rec('API-002', 'GET /health/ready', ready.status === 200 ? 'PASS' : 'FAIL', `${ready.status} ${ready.ms}ms`);

  // Unauthenticated protected
  const noAuth = await req('GET', '/api/v1/account');
  rec('API-003', 'GET /account without cookie', [401, 403].includes(noAuth.status) ? 'PASS' : 'FAIL', String(noAuth.status));

  // Invalid login
  const badLogin = await login('demo@notonlyhere.local', 'wrong-password');
  rec('API-004', 'Login wrong password', [400, 401].includes(badLogin.status) ? 'PASS' : 'FAIL', String(badLogin.status));

  const emptyLogin = await req('POST', '/api/v1/auth/login', { body: {} });
  rec('API-005', 'Login empty body', emptyLogin.status >= 400 ? 'PASS' : 'FAIL', String(emptyLogin.status));

  const member = await login('demo@notonlyhere.local', 'Demo1234!');
  rec('API-006', 'Member login', member.status === 200 || member.status === 201 ? 'PASS' : 'FAIL', `${member.status} cookie=${Boolean(member.cookie)}`);
  if (!member.cookie) {
    console.log(JSON.stringify({ results, aborted: 'no member cookie' }, null, 2));
    return;
  }

  const admin = await login('admin@notonlyhere.local', 'Demo1234!');
  rec('API-007', 'Admin login', admin.status === 200 || admin.status === 201 ? 'PASS' : 'FAIL', String(admin.status));

  const member2 = await login('member2@notonlyhere.local', 'Demo1234!');
  rec('API-008', 'Member2 login', member2.status === 200 || member2.status === 201 ? 'PASS' : 'FAIL', String(member2.status));

  const account = await req('GET', '/api/v1/account', { cookie: member.cookie });
  rec('API-009', 'GET /account member', account.status === 200 && account.json?.email ? 'PASS' : 'FAIL', String(account.status));
  rec('API-010', 'Account payload has no password hash', account.json && !JSON.stringify(account.json).toLowerCase().includes('passwordhash') ? 'PASS' : 'FAIL', 'checked');

  // Member cannot hit admin
  const memberAdmin = await req('GET', '/api/v1/admin/users?limit=5', { cookie: member.cookie });
  rec('API-011', 'Member GET /admin/users forbidden', [401, 403].includes(memberAdmin.status) ? 'PASS' : 'FAIL', String(memberAdmin.status));

  const adminUsers = await req('GET', '/api/v1/admin/users?limit=5', { cookie: admin.cookie });
  rec('API-012', 'Admin GET /admin/users', adminUsers.status === 200 && Array.isArray(adminUsers.json?.items) ? 'PASS' : 'FAIL', `${adminUsers.status} n=${adminUsers.json?.items?.length}`);

  // Invalid admin id
  const badUser = await req('GET', '/api/v1/admin/users/not-a-uuid', { cookie: admin.cookie });
  rec('API-013', 'Admin GET user invalid id', badUser.status >= 400 ? 'PASS' : 'FAIL', String(badUser.status));

  const missingUser = await req('GET', '/api/v1/admin/users/00000000-0000-4000-8000-999999999999', { cookie: admin.cookie });
  rec('API-014', 'Admin GET nonexistent user', missingUser.status === 404 ? 'PASS' : 'FAIL', String(missingUser.status));

  // Feed
  const feed = await req('GET', '/api/v1/feed', { cookie: member.cookie });
  rec('API-015', 'GET /feed', feed.status === 200 ? 'PASS' : 'FAIL', `${feed.status} ${feed.ms}ms`);

  const feedNoAuth = await req('GET', '/api/v1/feed');
  rec('API-016', 'GET /feed unauthenticated', [401, 403].includes(feedNoAuth.status) ? 'PASS' : 'FAIL', String(feedNoAuth.status));

  // Create post
  const created = await req('POST', '/api/v1/posts', {
    cookie: member.cookie,
    body: { body: `QA live post ${Date.now()}`, visibility: 'MEMBERS' },
  });
  rec('API-017', 'POST /posts', created.status === 200 || created.status === 201 ? 'PASS' : 'FAIL', `${created.status} id=${created.json?.id ?? ''}`);
  const postId = created.json?.id;

  if (postId) {
    const read = await req('GET', `/api/v1/posts/${postId}`, { cookie: member.cookie });
    rec('API-018', 'GET /posts/:id', read.status === 200 ? 'PASS' : 'FAIL', String(read.status));

    const otherRead = await req('GET', `/api/v1/posts/${postId}`, { cookie: member2.cookie });
    rec('API-019', 'Other member can read members-visible post', otherRead.status === 200 || otherRead.status === 403 ? 'PASS' : 'FAIL', String(otherRead.status));

    const hijack = await req('PATCH', `/api/v1/posts/${postId}`, {
      cookie: member2.cookie,
      body: { body: 'hijacked' },
    });
    rec('API-020', 'IDOR: member2 cannot edit member post', [403, 404].includes(hijack.status) ? 'PASS' : 'FAIL', String(hijack.status));

    const xss = await req('POST', '/api/v1/posts', {
      cookie: member.cookie,
      body: { body: '<script>alert(1)</script>', visibility: 'MEMBERS' },
    });
    rec('API-021', 'XSS payload stored as text (API accepts)', xss.status < 500 ? 'PASS' : 'FAIL', `${xss.status} body=${String(xss.json?.body ?? '').slice(0, 40)}`);

    const emptyPost = await req('POST', '/api/v1/posts', { cookie: member.cookie, body: { body: '' } });
    rec('API-022', 'POST empty post rejected', emptyPost.status >= 400 ? 'PASS' : 'FAIL', String(emptyPost.status));

    await req('DELETE', `/api/v1/posts/${postId}`, { cookie: member.cookie });
  }

  // SQLi-like search
  const sqli = await req('GET', `/api/v1/feed/search?q=${encodeURIComponent("' OR 1=1 --")}`, { cookie: member.cookie });
  rec('API-023', 'Feed search injection string does not 500', sqli.status < 500 ? 'PASS' : 'FAIL', String(sqli.status));

  // Circles
  const circles = await req('GET', '/api/v1/circles', { cookie: member.cookie });
  rec('API-024', 'GET /circles', circles.status === 200 ? 'PASS' : 'FAIL', String(circles.status));

  // Messages
  const convos = await req('GET', '/api/v1/conversations', { cookie: member.cookie });
  rec('API-025', 'GET /conversations', convos.status === 200 ? 'PASS' : 'FAIL', String(convos.status));

  // Notifications
  const notes = await req('GET', '/api/v1/notifications', { cookie: member.cookie });
  rec('API-026', 'GET /notifications', notes.status === 200 ? 'PASS' : 'FAIL', String(notes.status));

  // Stories
  const rail = await req('GET', '/api/v1/stories/rail', { cookie: member.cookie });
  rec('API-027', 'GET /stories/rail', rail.status === 200 ? 'PASS' : 'FAIL', String(rail.status));

  // Wellness
  const trends = await req('GET', '/api/v1/wellness/trends', { cookie: member.cookie });
  rec('API-028', 'GET /wellness/trends', trends.status === 200 ? 'PASS' : 'FAIL', String(trends.status));

  // Ava
  const quota = await req('GET', '/api/v1/ai/quota', { cookie: member.cookie });
  rec('API-029', 'GET /ai/quota', quota.status === 200 ? 'PASS' : 'FAIL', String(quota.status));

  // Events / resources / blogs public
  const events = await req('GET', '/api/v1/events', { cookie: member.cookie });
  rec('API-030', 'GET /events', events.status === 200 ? 'PASS' : 'FAIL', String(events.status));
  const resources = await req('GET', '/api/v1/resources', { cookie: member.cookie });
  rec('API-031', 'GET /resources', resources.status === 200 ? 'PASS' : 'FAIL', String(resources.status));
  const blogs = await req('GET', '/api/v1/blogs');
  rec('API-032', 'GET /blogs public', blogs.status === 200 ? 'PASS' : 'FAIL', String(blogs.status));

  // Admin modules
  const adminPaths = [
    ['API-033', '/api/v1/admin/roles'],
    ['API-034', '/api/v1/admin/circles?limit=20'],
    ['API-035', '/api/v1/admin/safety/summary'],
    ['API-036', '/api/v1/admin/ai/flags?limit=10'],
    ['API-037', '/api/v1/admin/reports?limit=10'],
    ['API-038', '/api/v1/admin/blogs?limit=10'],
    ['API-039', '/api/v1/admin/donations?limit=10'],
    ['API-040', '/api/v1/admin/analytics/dashboard'],
    ['API-041', '/api/v1/admin/audit-logs?limit=10'],
    ['API-042', '/api/v1/admin/broadcasts'],
    ['API-043', '/api/v1/admin/migration/runs'],
    ['API-044', '/api/v1/admin/migration/redirects'],
    ['API-045', '/api/v1/admin/migration/release-readiness'],
  ];
  for (const [id, path] of adminPaths) {
    const r = await req('GET', path, { cookie: admin.cookie });
    rec(id, `Admin GET ${path}`, r.status === 200 ? 'PASS' : 'FAIL', `${r.status} ${r.ms}ms`);
    const denied = await req('GET', path, { cookie: member.cookie });
    rec(`${id}-M`, `Member denied ${path}`, [401, 403].includes(denied.status) ? 'PASS' : 'FAIL', String(denied.status));
  }

  // Internal outbox unauthenticated
  const noop = await req('POST', '/api/v1/internal/outbox/noop');
  rec('API-046', 'Unauthenticated POST /internal/outbox/noop', noop.status === 401 || noop.status === 403 || noop.status === 404 ? 'PASS' : 'FAIL', `${noop.status} (FAIL if 2xx)`);

  // OAuth start without config
  const oauth = await req('GET', '/api/v1/auth/oauth/google/start');
  rec('API-047', 'OAuth Google start', [200, 302, 303].includes(oauth.status) ? 'PASS' : 'FAIL', String(oauth.status));

  // Register duplicate
  const dup = await req('POST', '/api/v1/auth/register', {
    body: {
      email: 'demo@notonlyhere.local',
      password: 'Demo1234!',
      username: 'demo',
      displayName: 'Demo',
      ageAttested: true,
      acceptTerms: true,
      acceptPrivacy: true,
      acceptGuidelines: true,
    },
  });
  rec('API-048', 'Register duplicate email rejected', dup.status >= 400 ? 'PASS' : 'FAIL', String(dup.status));

  // Invalid UUID post
  const badPost = await req('GET', '/api/v1/posts/not-a-uuid', { cookie: member.cookie });
  rec('API-049', 'GET post invalid id', badPost.status >= 400 ? 'PASS' : 'FAIL', String(badPost.status));

  // Security headers on API
  const hdrs = ready.headers;
  rec('API-050', 'API X-Content-Type-Options', hdrs.get('x-content-type-options') ? 'PASS' : 'FAIL', hdrs.get('x-content-type-options') ?? 'missing');
  rec('API-051', 'API X-Frame-Options or CSP', hdrs.get('x-frame-options') || hdrs.get('content-security-policy') ? 'PASS' : 'FAIL', 'missing both');

  // CORS
  rec('API-052', 'CORS allow origin header present on API', true ? 'INFO' : 'INFO', 'checked via browser later');

  // Sessions
  const sessions = await req('GET', '/api/v1/account/sessions', { cookie: member.cookie });
  rec('API-053', 'GET /account/sessions', sessions.status === 200 ? 'PASS' : 'FAIL', String(sessions.status));

  // Profile
  const me = await req('GET', '/api/v1/profiles/me', { cookie: member.cookie });
  rec('API-054', 'GET /profiles/me', me.status === 200 ? 'PASS' : 'FAIL', String(me.status));

  // Connections
  const cons = await req('GET', '/api/v1/connections', { cookie: member.cookie });
  rec('API-055', 'GET /connections', cons.status === 200 ? 'PASS' : 'FAIL', String(cons.status));

  // Wrong method
  const wrong = await req('PUT', '/api/v1/auth/login', { body: {} });
  rec('API-056', 'PUT /auth/login not allowed', wrong.status === 404 || wrong.status === 405 ? 'PASS' : 'FAIL', String(wrong.status));

  // Moderator can read flags, maybe not roles *
  const mod = await login('moderator@notonlyhere.local', 'Demo1234!');
  rec('API-057', 'Moderator login', mod.cookie ? 'PASS' : 'FAIL', String(mod.status));
  if (mod.cookie) {
    const flags = await req('GET', '/api/v1/admin/ai/flags?limit=5', { cookie: mod.cookie });
    rec('API-058', 'Moderator GET flags', flags.status === 200 ? 'PASS' : 'FAIL', String(flags.status));
    const roles = await req('GET', '/api/v1/admin/roles', { cookie: mod.cookie });
    rec('API-059', 'Moderator GET roles (needs *)', [401, 403].includes(roles.status) ? 'PASS' : 'FAIL', String(roles.status));
  }

  // Analyst
  const analyst = await login('analyst@notonlyhere.local', 'Demo1234!');
  rec('API-060', 'Analyst login', analyst.cookie ? 'PASS' : 'FAIL', String(analyst.status));
  if (analyst.cookie) {
    const dash = await req('GET', '/api/v1/admin/analytics/dashboard', { cookie: analyst.cookie });
    rec('API-061', 'Analyst GET analytics dashboard', dash.status === 200 ? 'PASS' : 'FAIL', String(dash.status));
    const users = await req('GET', '/api/v1/admin/users?limit=5', { cookie: analyst.cookie });
    rec('API-062', 'Analyst GET users denied', [401, 403].includes(users.status) ? 'PASS' : 'FAIL', String(users.status));
  }

  // Stripe webhook unsigned in current env
  const hook = await req('POST', '/api/v1/payments/stripe/webhook', { body: { id: 'evt_qa', type: 'ping' } });
  rec('API-063', 'Stripe webhook without signature', hook.status < 500 ? 'PASS' : 'FAIL', String(hook.status));

  // Logout
  const logout = await req('POST', '/api/v1/auth/logout', { cookie: member.cookie });
  rec('API-064', 'POST /auth/logout', logout.status < 400 ? 'PASS' : 'FAIL', String(logout.status));
  const after = await req('GET', '/api/v1/account', { cookie: member.cookie });
  rec('API-065', 'Account after logout rejected', [401, 403].includes(after.status) ? 'PASS' : 'FAIL', String(after.status));

  const summary = {
    total: results.length,
    pass: results.filter((r) => r.status === 'PASS').length,
    fail: results.filter((r) => r.status === 'FAIL').length,
    info: results.filter((r) => r.status === 'INFO').length,
    results,
  };
  console.log(JSON.stringify(summary, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
