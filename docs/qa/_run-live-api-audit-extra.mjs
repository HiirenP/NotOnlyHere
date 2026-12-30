/**
 * Extra live local API checks. Seeded accounts only. No secrets printed.
 */
const API = process.env.API_URL ?? 'http://localhost:3001';
const WEB = process.env.WEB_URL ?? 'http://localhost:3000';
const results = [];

function rec(id, name, status, detail) {
  results.push({ id, name, status, detail: String(detail ?? '') });
}

async function req(base, method, path, { cookie, body, headers, raw, skipCsrf } = {}) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: {
      ...(body !== undefined && !raw ? { 'content-type': 'application/json' } : {}),
      ...(cookie ? { cookie } : {}),
      ...(cookie && !skipCsrf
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
    body: raw ? body : body !== undefined ? JSON.stringify(body) : undefined,
    redirect: 'manual',
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  return { status: res.status, json, text, setCookie: res.headers.getSetCookie?.() ?? [], headers: res.headers };
}

function cookiesFrom(res) {
  return (res.setCookie ?? []).map((c) => c.split(';')[0]).join('; ');
}

async function login(email) {
  const res = await req(API, 'POST', '/api/v1/auth/login', {
    body: { email, password: 'Demo1234!' },
  });
  return { ...res, cookie: cookiesFrom(res) };
}

async function main() {
  const member = await login('demo@notonlyhere.local');
  const member2 = await login('member2@notonlyhere.local');
  const admin = await login('admin@notonlyhere.local');

  rec('X-001', 'Member login for extra suite', member.status === 201 || member.status === 200 ? 'PASS' : 'FAIL', String(member.status));

  const cookieFlags = (member.setCookie || []).map((c) => {
    const name = c.split('=')[0];
    return {
      name,
      httpOnly: /httponly/i.test(c),
      secure: /;\s*secure/i.test(c),
      sameSite: (c.match(/samesite=([^;]+)/i) || [])[1] ?? null,
    };
  });
  const access = cookieFlags.find((c) => c.name === 'noh_access');
  rec(
    'X-002',
    'Access cookie HttpOnly',
    access?.httpOnly ? 'PASS' : 'FAIL',
    JSON.stringify(cookieFlags),
  );
  rec(
    'X-003',
    'CSRF cookie readable (not HttpOnly expected for double-submit)',
    cookieFlags.find((c) => c.name === 'noh_csrf') ? 'PASS' : 'FAIL',
    JSON.stringify(cookieFlags.find((c) => c.name === 'noh_csrf') ?? {}),
  );

  const badPost = await req(API, 'GET', '/api/v1/posts/not-a-uuid', { cookie: member.cookie });
  rec('X-004', 'Authenticated GET post invalid UUID', badPost.status >= 400 && badPost.status < 500 ? 'PASS' : 'FAIL', String(badPost.status));

  const badUser = await req(API, 'GET', '/api/v1/admin/users/not-a-uuid', { cookie: admin.cookie });
  rec('X-005', 'Admin GET user invalid UUID is 4xx', badUser.status >= 400 && badUser.status < 500 ? 'PASS' : 'FAIL', String(badUser.status));

  const emptyLogin = await req(API, 'POST', '/api/v1/auth/login', { body: {} });
  rec('X-006', 'Login empty object is 4xx', emptyLogin.status >= 400 && emptyLogin.status < 500 ? 'PASS' : 'FAIL', String(emptyLogin.status));

  const malformedHook = await req(API, 'POST', '/api/v1/payments/stripe/webhook', { body: { id: 'evt_qa', type: 'ping' } });
  rec('X-007', 'Malformed webhook is 4xx not 5xx', malformedHook.status >= 400 && malformedHook.status < 500 ? 'PASS' : 'FAIL', `${malformedHook.status} ${malformedHook.text.slice(0, 120)}`);

  const unsignedPing = await req(API, 'POST', '/api/v1/payments/stripe/webhook', {
    body: { id: `evt_unsigned_${Date.now()}`, type: 'ping', created: 1, data: { object: { id: 'cs_x' } } },
  });
  rec(
    'X-008',
    'Unsigned webhook in local development (secret unset)',
    unsignedPing.status < 500 ? 'INFO' : 'FAIL',
    `${unsignedPing.status} local unsigned allowed when non-production and secret missing`,
  );

  const convs = await req(API, 'GET', '/api/v1/conversations', { cookie: member.cookie });
  const firstConv = convs.json?.items?.[0]?.id ?? convs.json?.[0]?.id;
  rec('X-009', 'Member conversations list', convs.status === 200 ? 'PASS' : 'FAIL', `${convs.status} first=${firstConv ?? 'none'}`);
  if (firstConv) {
    const steal = await req(API, 'GET', `/api/v1/conversations/${firstConv}/messages`, { cookie: member2.cookie });
    rec('X-010', 'IDOR: member2 cannot read member conversation messages unless participant', steal.status === 200 ? 'INFO' : steal.status === 403 || steal.status === 404 ? 'PASS' : 'FAIL', String(steal.status));
  } else {
    rec('X-010', 'IDOR conversation messages', 'BLOCKED', 'no conversation id');
  }

  const feed = await req(API, 'GET', '/api/v1/feed?mode=CHRONOLOGICAL', { cookie: member.cookie });
  const postId = feed.json?.items?.[0]?.id;
  if (postId) {
    const del = await req(API, 'DELETE', `/api/v1/posts/${postId}`, { cookie: member2.cookie });
    rec('X-011', 'IDOR: member2 cannot delete member post', del.status === 403 || del.status === 404 ? 'PASS' : 'FAIL', String(del.status));
  } else {
    rec('X-011', 'IDOR delete post', 'BLOCKED', 'no feed post');
  }

  const csrfPost = await req(API, 'POST', '/api/v1/posts', {
    cookie: member.cookie,
    body: { body: `CSRF probe ${Date.now()}`, visibility: 'MEMBERS' },
    headers: { origin: 'http://evil.example' },
    skipCsrf: true,
  });
  rec(
    'X-012',
    'POST /posts with session cookie and no CSRF token',
    csrfPost.status === 403 ? 'PASS' : 'FAIL',
    String(csrfPost.status),
  );

  const lockEmail = `qa-lock-${Date.now()}@example.com`;
  // Use existing member2 with wrong passwords then restore by successful login
  let last = 0;
  for (let i = 0; i < 12; i += 1) {
    const bad = await req(API, 'POST', '/api/v1/auth/login', {
      body: { email: 'member2@notonlyhere.local', password: 'WrongPass1!' },
    });
    last = bad.status;
  }
  const afterWrong = await req(API, 'POST', '/api/v1/auth/login', {
    body: { email: 'member2@notonlyhere.local', password: 'Demo1234!' },
  });
  rec(
    'X-013',
    'Account lock after repeated failed logins',
    afterWrong.status === 401 ? 'PASS' : 'FAIL',
    `wrongLast=${last} goodAfter=${afterWrong.status}`,
  );

  const sus = await req(API, 'POST', '/api/v1/auth/login', {
    body: { email: 'suspended@notonlyhere.local', password: 'Demo1234!' },
  });
  rec('X-014', 'Suspended user cannot login', sus.status === 401 ? 'PASS' : 'FAIL', `${sus.status} ${sus.json?.code ?? ''}`);

  const ban = await req(API, 'POST', '/api/v1/auth/login', {
    body: { email: 'banned@notonlyhere.local', password: 'Demo1234!' },
  });
  rec('X-015', 'Banned user cannot login', ban.status === 401 ? 'PASS' : 'FAIL', `${ban.status} ${ban.json?.code ?? ''}`);

  const pending = await req(API, 'POST', '/api/v1/auth/login', {
    body: { email: 'pending@notonlyhere.local', password: 'Demo1234!' },
  });
  rec('X-016', 'Pending verification cannot login', pending.status === 401 ? 'PASS' : 'FAIL', `${pending.status} ${pending.json?.code ?? ''}`);

  const memberAdminHtml = await req(WEB, 'GET', '/admin', { cookie: member.cookie });
  rec('X-017', 'Member HTML /admin denied or redirected', memberAdminHtml.status === 302 || memberAdminHtml.status === 303 || memberAdminHtml.status === 307 || memberAdminHtml.status === 401 || memberAdminHtml.status === 403 ? 'PASS' : 'FAIL', `${memberAdminHtml.status} loc=${memberAdminHtml.headers.get('location')}`);

  const memberAdminBff = await req(WEB, 'GET', '/api/admin/users', { cookie: member.cookie });
  rec('X-018', 'Member BFF /api/admin/users forbidden', memberAdminBff.status === 403 || memberAdminBff.status === 401 ? 'PASS' : 'FAIL', String(memberAdminBff.status));

  const adminBff = await req(WEB, 'GET', '/api/admin/users', { cookie: admin.cookie });
  rec('X-019', 'Admin BFF /api/admin/users', adminBff.status === 200 ? 'PASS' : 'FAIL', String(adminBff.status));

  const unauthBff = await req(WEB, 'GET', '/api/admin/users');
  rec('X-020', 'Unauth BFF /api/admin/users', unauthBff.status === 401 || unauthBff.status === 403 ? 'PASS' : 'FAIL', String(unauthBff.status));

  const paid = await req(API, 'GET', '/api/v1/resources/deep-dive-workbook', { cookie: member.cookie });
  rec('X-021', 'Locked paid resource without entitlement', paid.status === 403 ? 'PASS' : paid.status === 200 ? 'INFO' : 'FAIL', String(paid.status));

  const xssPost = await req(API, 'POST', '/api/v1/posts', {
    cookie: member.cookie,
    body: { body: '<img src=x onerror=alert(1)>', visibility: 'MEMBERS' },
  });
  rec('X-022', 'API stores XSS payload (encoding checked in UI later)', xssPost.status === 201 || xssPost.status === 200 ? 'INFO' : 'FAIL', String(xssPost.status));

  const sql = await req(API, 'GET', "/api/v1/feed?q=' OR 1=1 --", { cookie: member.cookie });
  rec('X-023', 'Feed search SQL-like string no 500', sql.status < 500 ? 'PASS' : 'FAIL', String(sql.status));

  const registerWeak = await req(API, 'POST', '/api/v1/auth/register', {
    body: {
      displayName: 'QA Weak',
      username: `qaweak${Date.now().toString().slice(-6)}`,
      email: `qaweak${Date.now()}@example.com`,
      password: 'password',
      ageConfirmed: true,
      termsAccepted: true,
      privacyAccepted: true,
      guidelinesAccepted: true,
    },
  });
  rec('X-024', 'Weak password rejected', registerWeak.status === 400 ? 'PASS' : 'FAIL', String(registerWeak.status));

  const oauthApple = await req(API, 'GET', '/api/v1/auth/oauth/apple/start');
  rec('X-025', 'Apple OAuth start', oauthApple.status === 302 || oauthApple.status === 400 || oauthApple.status === 501 ? 'INFO' : 'FAIL', `${oauthApple.status} ${oauthApple.headers.get('location') ?? ''}`);

  const oauthGoogle = await req(API, 'GET', '/api/v1/auth/oauth/google/start');
  rec('X-026', 'Google OAuth start without credentials', 'INFO', `${oauthGoogle.status} ${oauthGoogle.headers.get('location') ?? oauthGoogle.text.slice(0, 80)}`);

  const powered = await req(API, 'GET', '/health/live');
  rec('X-027', 'API hides X-Powered-By', powered.headers.get('x-powered-by') ? 'FAIL' : 'PASS', powered.headers.get('x-powered-by') ?? 'absent');

  const webHeaders = await req(WEB, 'GET', '/login');
  rec(
    'X-028',
    'Web login has frame protection or CSP',
    webHeaders.headers.get('x-frame-options') || webHeaders.headers.get('content-security-policy') ? 'PASS' : 'FAIL',
    `xfo=${webHeaders.headers.get('x-frame-options')} csp=${Boolean(webHeaders.headers.get('content-security-policy'))}`,
  );

  const editor = await login('editor@notonlyhere.local');
  const editorUsers = await req(API, 'GET', '/api/v1/admin/users', { cookie: editor.cookie });
  rec('X-029', 'Editor denied users list', editorUsers.status === 403 ? 'PASS' : 'FAIL', String(editorUsers.status));
  const editorBlogs = await req(API, 'GET', '/api/v1/admin/blogs?limit=5', { cookie: editor.cookie });
  rec('X-030', 'Editor can list blogs', editorBlogs.status === 200 ? 'PASS' : 'FAIL', String(editorBlogs.status));

  const staff = await login('staff@notonlyhere.local');
  const staffDash = await req(API, 'GET', '/api/v1/admin/analytics/dashboard', { cookie: staff.cookie });
  rec('X-031', 'Staff analytics dashboard', staffDash.status === 200 || staffDash.status === 403 ? 'INFO' : 'FAIL', String(staffDash.status));

  const summary = {
    total: results.length,
    pass: results.filter((r) => r.status === 'PASS').length,
    fail: results.filter((r) => r.status === 'FAIL').length,
    info: results.filter((r) => r.status === 'INFO').length,
    blocked: results.filter((r) => r.status === 'BLOCKED').length,
    results,
  };
  console.log(JSON.stringify(summary, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
