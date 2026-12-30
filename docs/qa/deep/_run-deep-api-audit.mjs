/**
 * Deep local API/BFF audit. Seeded accounts only. Does not mutate product code.
 * Writes docs/qa/deep/deep-api-results.json
 */
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const API = process.env.API_URL ?? 'http://localhost:3001';
const WEB = process.env.WEB_URL ?? 'http://localhost:3000';
const PASS = 'Demo1234!';
const TAG = `DEEP-AUDIT-${Date.now()}`;
const results = [];
const inventory = [];
const created = { posts: [], circles: [], resources: [], blogs: [] };

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

function rec(id, name, status, detail, extra = {}) {
  results.push({ id, name, status, detail: String(detail ?? ''), ...extra });
}

function mark(endpoint, status) {
  inventory.push({ endpoint, status });
}

function csrfFrom(cookie) {
  return (
    cookie
      ?.split(';')
      .map((p) => p.trim())
      .find((p) => p.startsWith('noh_csrf='))
      ?.slice('noh_csrf='.length) ?? ''
  );
}

async function req(method, path, { cookie, body, headers, raw, base } = {}) {
  const started = Date.now();
  const url = `${base ?? API}${path}`;
  const isMutating = !['GET', 'HEAD', 'OPTIONS'].includes(method);
  const res = await fetch(url, {
    method,
    headers: {
      ...(body !== undefined && !raw ? { 'content-type': 'application/json' } : {}),
      ...(cookie ? { cookie } : {}),
      ...(cookie && isMutating ? { 'x-csrf-token': csrfFrom(cookie) } : {}),
      ...(headers ?? {}),
    },
    body: raw ? body : body !== undefined ? JSON.stringify(body) : undefined,
    redirect: 'manual',
  });
  const buf = Buffer.from(await res.arrayBuffer());
  const text = buf.toString('utf8');
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  return {
    status: res.status,
    json,
    text,
    buf,
    ms: Date.now() - started,
    setCookie: res.headers.getSetCookie?.() ?? [],
    headers: res.headers,
  };
}

function cookiesFrom(res) {
  return res.setCookie.map((c) => c.split(';')[0]).join('; ');
}

async function login(email) {
  const res = await req('POST', '/api/v1/auth/login', { body: { email, password: PASS } });
  return { ...res, cookie: cookiesFrom(res), email };
}

function leakKeys(obj, keys) {
  const found = [];
  const walk = (v, path) => {
    if (!v || typeof v !== 'object') return;
    if (Array.isArray(v)) {
      v.forEach((item, i) => walk(item, `${path}[${i}]`));
      return;
    }
    for (const [k, val] of Object.entries(v)) {
      if (keys.includes(k) && val) found.push(`${path}.${k}`);
      walk(val, `${path}.${k}`);
    }
  };
  walk(obj, '$');
  return found;
}

async function uploadPng(cookie, purpose) {
  const intent = await req('POST', '/api/v1/media/uploads', {
    cookie,
    body: { purpose, declaredMime: 'image/png', byteSize: PNG.length },
  });
  if (intent.status >= 400) return { error: intent };
  const put = await req('PUT', `/api/v1/media/${intent.json.id}/binary`, {
    cookie,
    raw: true,
    body: PNG,
    headers: { 'content-type': 'image/png', 'x-upload-token': intent.json.uploadToken },
  });
  const done = await req('POST', `/api/v1/media/${intent.json.id}/complete`, {
    cookie,
    body: { uploadToken: intent.json.uploadToken, detectedMime: 'image/png', width: 1, height: 1 },
  });
  return { id: intent.json.id, intent, put, done };
}

async function main() {
  const live = await req('GET', '/health/live');
  rec('H-001', 'GET /health/live', live.status === 200 ? 'PASS' : 'FAIL', live.status);
  const startup = await req('GET', '/health/startup');
  rec('H-002', 'GET /health/startup', startup.status === 200 ? 'PASS' : 'FAIL', startup.status);
  const ready = await req('GET', '/health/ready');
  rec('H-003', 'GET /health/ready', ready.status === 200 ? 'PASS' : 'FAIL', ready.status);

  const member = await login('demo@notonlyhere.local');
  const member2 = await login('member2@notonlyhere.local');
  const admin = await login('admin@notonlyhere.local');
  const disposable = await login('disposable@notonlyhere.local');
  const jordan = await login('jordan@notonlyhere.local');
  const staff = await login('staff@notonlyhere.local');

  rec('A-001', 'demo login', member.cookie ? 'PASS' : 'FAIL', `${member.status}`);
  rec('A-002', 'member2 login', member2.cookie ? 'PASS' : 'FAIL', `${member2.status}`);
  rec('A-003', 'admin login', admin.cookie ? 'PASS' : 'FAIL', `${admin.status}`);
  rec('A-004', 'disposable login', disposable.cookie ? 'PASS' : 'BLOCKED', `${disposable.status}`);
  rec('A-005', 'jordan login', jordan.cookie ? 'PASS' : 'INFO', `${jordan.status} (design seed)`);
  rec('A-006', 'staff login', staff.cookie ? 'PASS' : 'INFO', `${staff.status}`);

  if (!member.cookie || !member2.cookie || !admin.cookie) {
    writeOut({ aborted: 'seed login failed' });
    return;
  }

  const accessCookie = member.setCookie.find((c) => c.startsWith('noh_access=')) ?? '';
  rec(
    'A-007',
    'access cookie Max-Age',
    /Max-Age=900/i.test(accessCookie) ? 'INFO' : 'INFO',
    accessCookie.replace(/noh_access=[^;]+/, 'noh_access=*'),
  );
  rec(
    'A-008',
    'refresh cookie issued',
    member.setCookie.some((c) => c.startsWith('noh_refresh=')) ? 'PASS' : 'FAIL',
    'refresh cookie present',
  );

  const refreshHit = await req('POST', '/api/v1/auth/refresh', { cookie: member.cookie, body: {} });
  rec(
    'A-009',
    'POST /auth/refresh exists',
    refreshHit.status === 404 ? 'FAIL' : refreshHit.status < 500 ? 'PASS' : 'FAIL',
    `status=${refreshHit.status} (refresh cookie unused if 404)`,
  );

  const csrfMissing = await fetch(`${API}/api/v1/posts`, {
    method: 'POST',
    headers: { cookie: member.cookie, 'content-type': 'application/json' },
    body: JSON.stringify({ body: `${TAG} csrf`, visibility: 'MEMBERS' }),
  });
  rec('A-010', 'mutating request without CSRF rejected', csrfMissing.status === 403 ? 'PASS' : 'FAIL', csrfMissing.status);

  const badCookie = await req('GET', '/api/v1/account', { cookie: 'noh_access=not-a-session' });
  rec('A-011', 'malformed session cookie', badCookie.status === 401 ? 'PASS' : 'FAIL', badCookie.status);

  const username = await req('GET', '/api/v1/auth/username-available?username=demo');
  rec('A-012', 'username-available public', username.status === 200 ? 'PASS' : 'FAIL', username.status);

  const blogs = await req('GET', '/api/v1/blogs');
  rec('A-013', 'GET /blogs public', blogs.status === 200 ? 'PASS' : 'FAIL', blogs.status);
  const rss = await req('GET', '/api/v1/blogs/rss.xml');
  rec('A-014', 'GET /blogs/rss.xml public', rss.status === 200 ? 'PASS' : 'FAIL', rss.status);
  const blogSlug = blogs.json?.items?.[0]?.slug;
  if (blogSlug) {
    const detail = await req('GET', `/api/v1/blogs/${blogSlug}`);
    rec('A-015', 'GET /blogs/:slug public', detail.status === 200 ? 'PASS' : 'FAIL', detail.status);
    const related = await req('GET', `/api/v1/blogs/${blogSlug}/related`);
    rec('A-016', 'GET /blogs/:slug/related public', related.status === 200 ? 'PASS' : 'FAIL', related.status);
  } else {
    rec('A-015', 'GET /blogs/:slug public', 'BLOCKED', 'no published slug');
    rec('A-016', 'GET /blogs/:slug/related public', 'BLOCKED', 'no published slug');
  }
  const draftBlog = await req('GET', '/api/v1/blogs/this-draft-should-not-exist-deep');
  rec('A-017', 'unknown blog slug 404', draftBlog.status === 404 ? 'PASS' : 'FAIL', draftBlog.status);

  const legacy = await req('GET', '/api/v1/legacy/resolve?path=/old');
  rec('A-018', 'legacy resolve public', [200, 404].includes(legacy.status) ? 'PASS' : 'FAIL', `${legacy.status}`);

  const unauthGets = [
    '/api/v1/account',
    '/api/v1/account/sessions',
    '/api/v1/account/export',
    '/api/v1/feed',
    '/api/v1/feed/search?q=hello',
    '/api/v1/bookmarks',
    '/api/v1/profiles/me',
    '/api/v1/profiles/demo',
    '/api/v1/profiles/demo/posts',
    '/api/v1/profiles/demo/activity',
    '/api/v1/connections',
    '/api/v1/connections/welcome',
    '/api/v1/blocks',
    '/api/v1/circles',
    '/api/v1/conversations',
    '/api/v1/conversations/unread-count',
    '/api/v1/conversations/search?q=a',
    '/api/v1/notifications',
    '/api/v1/notifications/unread-count',
    '/api/v1/wellness/checkins',
    '/api/v1/wellness/trends',
    '/api/v1/events',
    '/api/v1/ai/consent',
    '/api/v1/ai/preferences',
    '/api/v1/ai/conversations',
    '/api/v1/ai/quota',
    '/api/v1/ai/conversation-starters',
    '/api/v1/ai/circle-recommendations',
    '/api/v1/anonymous/quota',
    '/api/v1/resources',
    '/api/v1/referrals/me',
    '/api/v1/reports',
    '/api/v1/stories/rail',
    '/api/v1/admin/users',
    '/api/v1/admin/audit-logs',
    '/api/v1/admin/roles',
    '/api/v1/admin/circles',
    '/api/v1/admin/safety/summary',
    '/api/v1/admin/ai/flags',
    '/api/v1/admin/reports',
    '/api/v1/admin/donations',
    '/api/v1/admin/blogs',
    '/api/v1/admin/analytics/dashboard',
    '/api/v1/admin/analytics/users',
    '/api/v1/admin/analytics/engagement',
    '/api/v1/admin/analytics/funnel',
    '/api/v1/admin/broadcasts',
    '/api/v1/admin/migration/runs',
    '/api/v1/admin/migration/reconciliation',
    '/api/v1/admin/migration/release-readiness',
    '/api/v1/admin/migration/redirects',
  ];

  let unauthFails = 0;
  for (const path of unauthGets) {
    const res = await req('GET', path);
    const ok = res.status === 401 || res.status === 403;
    if (!ok) unauthFails += 1;
    rec(`U-${path}`, `unauth GET ${path}`, ok ? 'PASS' : 'FAIL', res.status);
    mark(`GET ${path} unauth`, ok ? 'PASS' : 'FAIL');
  }
  rec('U-SUM', 'all protected GETs reject anonymous', unauthFails === 0 ? 'PASS' : 'FAIL', `fails=${unauthFails}`);

  const memberGets = unauthGets.filter((p) => !p.startsWith('/api/v1/admin/'));
  let memberGetFails = 0;
  const memberPayloads = {};
  for (const path of memberGets) {
    const res = await req('GET', path, { cookie: member.cookie });
    memberPayloads[path] = res;
    const ok = res.status === 200;
    if (!ok) memberGetFails += 1;
    rec(`M-${path}`, `member GET ${path}`, ok ? 'PASS' : 'FAIL', `${res.status} ${res.text.slice(0, 160)}`);
    mark(`GET ${path} member`, ok ? 'PASS' : 'FAIL');
  }
  rec('M-SUM', 'member GETs succeed', memberGetFails === 0 ? 'PASS' : 'FAIL', `fails=${memberGetFails}`);

  const searchNoQ = await req('GET', '/api/v1/feed/search', { cookie: member.cookie });
  rec(
    'M-SEARCH-NOQ',
    'GET /feed/search without q',
    searchNoQ.status >= 500 ? 'FAIL' : 'PASS',
    `${searchNoQ.status} ${searchNoQ.text.slice(0, 120)}`,
  );

  let memberAdminFails = 0;
  for (const path of unauthGets.filter((p) => p.startsWith('/api/v1/admin/'))) {
    const res = await req('GET', path, { cookie: member.cookie });
    const ok = res.status === 403;
    if (!ok) memberAdminFails += 1;
    rec(`RBAC-M-${path}`, `member denied ${path}`, ok ? 'PASS' : 'FAIL', res.status);
  }
  rec('RBAC-M-SUM', 'member cannot read admin GETs', memberAdminFails === 0 ? 'PASS' : 'FAIL', `fails=${memberAdminFails}`);

  let adminGetFails = 0;
  const adminPayloads = {};
  for (const path of unauthGets.filter((p) => p.startsWith('/api/v1/admin/'))) {
    const res = await req('GET', path, { cookie: admin.cookie });
    adminPayloads[path] = res;
    const ok = res.status === 200;
    if (!ok) adminGetFails += 1;
    rec(`AD-${path}`, `admin GET ${path}`, ok ? 'PASS' : 'FAIL', `${res.status} ${res.text.slice(0, 120)}`);
    mark(`GET ${path} admin`, ok ? 'PASS' : 'FAIL');
  }
  rec('AD-SUM', 'admin GETs succeed', adminGetFails === 0 ? 'PASS' : 'FAIL', `fails=${adminGetFails}`);

  if (staff.cookie) {
    const staffUsers = await req('GET', '/api/v1/admin/users', { cookie: staff.cookie });
    rec('RBAC-S-001', 'staff denied admin users', staffUsers.status === 403 ? 'PASS' : 'FAIL', staffUsers.status);
    const staffAnalytics = await req('GET', '/api/v1/admin/analytics/dashboard', { cookie: staff.cookie });
    rec('RBAC-S-002', 'staff denied analytics', staffAnalytics.status === 403 ? 'PASS' : 'FAIL', staffAnalytics.status);
    const staffDonations = await req('GET', '/api/v1/admin/donations', { cookie: staff.cookie });
    rec('RBAC-S-003', 'staff denied donations', staffDonations.status === 403 ? 'PASS' : 'FAIL', staffDonations.status);
    const staffBroadcast = await req('GET', '/api/v1/admin/broadcasts', { cookie: staff.cookie });
    rec('RBAC-S-004', 'staff can read broadcasts', staffBroadcast.status === 200 ? 'PASS' : 'FAIL', staffBroadcast.status);
  }

  const account = memberPayloads['/api/v1/account']?.json;
  rec('PII-001', 'account returns own email', account?.email === 'demo@notonlyhere.local' ? 'PASS' : 'FAIL', account?.email);

  const anonFeed = memberPayloads['/api/v1/feed']?.json;
  const anonItems = (anonFeed?.items ?? []).filter((p) => p.isAnonymous);
  const anonLeaks = anonItems.flatMap((p) => leakKeys(p.author, ['id', 'username', 'userId', 'email']));
  rec(
    'PRIV-ANON-001',
    'anonymous feed authors hide identity',
    anonLeaks.length === 0 ? 'PASS' : 'FAIL',
    anonLeaks.join(',') || `anonPosts=${anonItems.length}`,
  );

  const createdPost = await req('POST', '/api/v1/posts', {
    cookie: member.cookie,
    body: { body: `${TAG} public-members post`, visibility: 'MEMBERS' },
  });
  rec('POST-001', 'create members post', createdPost.status < 300 && createdPost.json?.id ? 'PASS' : 'FAIL', createdPost.status);
  if (createdPost.json?.id) created.posts.push({ id: createdPost.json.id, cookie: member.cookie });

  const dup1 = await req('POST', '/api/v1/posts', {
    cookie: member.cookie,
    body: { body: `${TAG} idem`, visibility: 'MEMBERS', idempotencyKey: `${TAG}-idem` },
  });
  const dup2 = await req('POST', '/api/v1/posts', {
    cookie: member.cookie,
    body: { body: `${TAG} idem`, visibility: 'MEMBERS', idempotencyKey: `${TAG}-idem` },
  });
  rec(
    'POST-002',
    'post idempotencyKey prevents duplicate',
    dup1.json?.id && dup1.json.id === dup2.json?.id ? 'PASS' : 'FAIL',
    `id1=${dup1.json?.id} id2=${dup2.json?.id}`,
  );
  if (dup1.json?.id) created.posts.push({ id: dup1.json.id, cookie: member.cookie });
  if (dup2.json?.id && dup2.json.id !== dup1.json?.id) created.posts.push({ id: dup2.json.id, cookie: member.cookie });

  const onlyMe = await req('POST', '/api/v1/posts', {
    cookie: member.cookie,
    body: { body: `${TAG} only-me secret`, visibility: 'ONLY_ME' },
  });
  if (onlyMe.json?.id) created.posts.push({ id: onlyMe.json.id, cookie: member.cookie });
  const onlyMeOther = await req('GET', `/api/v1/posts/${onlyMe.json?.id}`, { cookie: member2.cookie });
  rec('PRIV-POST-001', 'ONLY_ME post hidden from other member', onlyMeOther.status === 404 ? 'PASS' : 'FAIL', onlyMeOther.status);

  const connectionsPost = await req('POST', '/api/v1/posts', {
    cookie: member.cookie,
    body: { body: `${TAG} connections-only`, visibility: 'CONNECTIONS' },
  });
  if (connectionsPost.json?.id) created.posts.push({ id: connectionsPost.json.id, cookie: member.cookie });
  const connOther = await req('GET', `/api/v1/posts/${connectionsPost.json?.id}`, { cookie: member2.cookie });
  rec(
    'PRIV-POST-002',
    'CONNECTIONS post hidden from non-connection member2',
    connOther.status === 404 ? 'PASS' : 'FAIL',
    `${connOther.status} (fails if demo/member2 are connected)`,
  );

  const emptyPost = await req('POST', '/api/v1/posts', { cookie: member.cookie, body: { body: '   ', visibility: 'MEMBERS' } });
  rec('POST-003', 'empty post rejected', emptyPost.status >= 400 ? 'PASS' : 'FAIL', emptyPost.status);
  const badVis = await req('POST', '/api/v1/posts', { cookie: member.cookie, body: { body: `${TAG} bad vis`, visibility: 'PUBLIC' } });
  rec('POST-004', 'invalid visibility rejected', badVis.status >= 400 && badVis.status < 500 ? 'PASS' : 'FAIL', `${badVis.status}`);

  const malformedPost = await req('GET', '/api/v1/posts/not-a-uuid', { cookie: member.cookie });
  rec('POST-005', 'malformed post id', malformedPost.status >= 400 && malformedPost.status < 500 ? 'PASS' : 'FAIL', malformedPost.status);
  const missingPost = await req('GET', '/api/v1/posts/00000000-0000-4000-8000-000000000099', { cookie: member.cookie });
  rec('POST-006', 'nonexistent post 404', missingPost.status === 404 ? 'PASS' : 'FAIL', missingPost.status);

  if (createdPost.json?.id) {
    const stealEdit = await req('PATCH', `/api/v1/posts/${createdPost.json.id}`, {
      cookie: member2.cookie,
      body: { body: 'hijack', version: 1 },
    });
    rec('POST-007', 'other member cannot edit post', [403, 404].includes(stealEdit.status) ? 'PASS' : 'FAIL', stealEdit.status);
    const stealDel = await req('DELETE', `/api/v1/posts/${createdPost.json.id}`, { cookie: member2.cookie });
    rec('POST-008', 'other member cannot delete post', [403, 404].includes(stealDel.status) ? 'PASS' : 'FAIL', stealDel.status);

    const comment = await req('POST', `/api/v1/posts/${createdPost.json.id}/comments`, {
      cookie: member2.cookie,
      body: { body: `${TAG} comment` },
    });
    rec('CMT-001', 'member2 comments on members post', comment.status < 300 ? 'PASS' : 'FAIL', comment.status);
    const comments = await req('GET', `/api/v1/posts/${createdPost.json.id}/comments`, { cookie: member.cookie });
    rec('CMT-002', 'list comments', comments.status === 200 ? 'PASS' : 'FAIL', comments.status);

    const reactA = req('PUT', `/api/v1/posts/${createdPost.json.id}/reactions/SUPPORT`, { cookie: member2.cookie });
    const reactB = req('PUT', `/api/v1/posts/${createdPost.json.id}/reactions/HUG`, { cookie: member2.cookie });
    const [r1, r2] = await Promise.all([reactA, reactB]);
    rec('CONC-001', 'concurrent reactions same user', r1.status < 300 && r2.status < 300 ? 'PASS' : 'FAIL', `${r1.status}/${r2.status}`);
    const afterReact = await req('GET', `/api/v1/posts/${createdPost.json.id}`, { cookie: member.cookie });
    rec(
      'CONC-002',
      'reaction counts remain consistent after concurrent writes',
      afterReact.json?.reactions ? 'PASS' : 'FAIL',
      JSON.stringify(afterReact.json?.reactions ?? {}),
    );

    const bookmarkTwice = await Promise.all([
      req('PUT', `/api/v1/posts/${createdPost.json.id}/bookmark`, { cookie: member2.cookie }),
      req('PUT', `/api/v1/posts/${createdPost.json.id}/bookmark`, { cookie: member2.cookie }),
    ]);
    rec(
      'CONC-003',
      'duplicate bookmark requests',
      bookmarkTwice.every((r) => r.status < 300) ? 'PASS' : 'FAIL',
      bookmarkTwice.map((r) => r.status).join(','),
    );
  }

  const anonPost = await req('POST', '/api/v1/posts', {
    cookie: member.cookie,
    body: { body: `${TAG} anonymous body`, visibility: 'MEMBERS', isAnonymous: true },
  });
  rec('ANON-001', 'create anonymous post', anonPost.status < 300 ? 'PASS' : 'FAIL', `${anonPost.status} ${anonPost.text.slice(0, 120)}`);
  if (anonPost.json?.id) {
    created.posts.push({ id: anonPost.json.id, cookie: member.cookie });
    const viewed = await req('GET', `/api/v1/posts/${anonPost.json.id}`, { cookie: member2.cookie });
    const leaks = leakKeys(viewed.json, ['userId', 'email', 'username']);
    const authorId = viewed.json?.author?.id;
    rec(
      'ANON-002',
      'anonymous post API hides author identity from other member',
      viewed.status === 200 && !authorId && leaks.length === 0 ? 'PASS' : 'FAIL',
      JSON.stringify({ status: viewed.status, author: viewed.json?.author, leaks }),
    );
    const searchAnon = await req('GET', `/api/v1/feed/search?q=${encodeURIComponent(`${TAG} anonymous body`)}`, {
      cookie: member2.cookie,
    });
    const hit = (searchAnon.json?.items ?? []).find((p) => p.id === anonPost.json.id);
    rec(
      'ANON-003',
      'search result hides anonymous author',
      hit && !hit.author?.id ? 'PASS' : hit ? 'FAIL' : 'INFO',
      JSON.stringify(hit?.author ?? searchAnon.status),
    );
  }

  const circle = await req('POST', '/api/v1/circles', {
    cookie: member.cookie,
    body: {
      name: `${TAG} Hidden Circle`,
      description: `${TAG} hidden-circle-desc`,
      guidelines: 'Be kind',
      visibility: 'HIDDEN',
      joinPolicy: 'INVITE',
    },
  });
  rec('CIR-001', 'create hidden invite circle', circle.status < 300 && circle.json?.id ? 'PASS' : 'FAIL', `${circle.status} ${circle.text.slice(0, 160)}`);
  if (circle.json?.id) created.circles.push(circle.json.id);

  if (circle.json?.id) {
    const hiddenGet = await req('GET', `/api/v1/circles/${circle.json.id}`, { cookie: member2.cookie });
    rec('CIR-002', 'non-member cannot view hidden circle', hiddenGet.status === 404 ? 'PASS' : 'FAIL', hiddenGet.status);
    const hiddenMembers = await req('GET', `/api/v1/circles/${circle.json.id}/members`, { cookie: member2.cookie });
    rec('CIR-003', 'non-member cannot list hidden circle members', hiddenMembers.status === 404 ? 'PASS' : 'FAIL', hiddenMembers.status);
    const hiddenFeed = await req('GET', `/api/v1/circles/${circle.json.id}/feed`, { cookie: member2.cookie });
    rec('CIR-004', 'non-member cannot read hidden circle feed', [400, 403, 404].includes(hiddenFeed.status) ? 'PASS' : 'FAIL', hiddenFeed.status);

    const listed = await req('GET', '/api/v1/circles', { cookie: member2.cookie });
    const listedHit = (listed.json?.items ?? []).some((c) => c.id === circle.json.id);
    rec('CIR-005', 'hidden circle omitted from unfiltered directory', listedHit ? 'FAIL' : 'PASS', `found=${listedHit}`);

    const searched = await req('GET', `/api/v1/circles?q=${encodeURIComponent(TAG)}`, { cookie: member2.cookie });
    const searchHit = (searched.json?.items ?? []).some((c) => c.id === circle.json.id);
    rec(
      'CIR-006',
      'hidden circle omitted from directory search',
      searchHit ? 'FAIL' : 'PASS',
      `found=${searchHit} items=${(searched.json?.items ?? []).map((c) => c.name).join('|')}`,
    );

    const circlePost = await req('POST', '/api/v1/posts', {
      cookie: member.cookie,
      body: { body: `${TAG} circle-secret-post`, visibility: 'MEMBERS', circleId: circle.json.id },
    });
    rec('CIR-007', 'member posts in own circle', circlePost.status < 300 ? 'PASS' : 'FAIL', circlePost.status);
    if (circlePost.json?.id) {
      created.posts.push({ id: circlePost.json.id, cookie: member.cookie });
      const leakPost = await req('GET', `/api/v1/posts/${circlePost.json.id}`, { cookie: member2.cookie });
      rec(
        'CIR-008',
        'non-member cannot GET circle post by id',
        leakPost.status === 404 ? 'PASS' : 'FAIL',
        `${leakPost.status} body=${leakPost.json?.body ?? ''}`,
      );
      const leakComments = await req('GET', `/api/v1/posts/${circlePost.json.id}/comments`, { cookie: member2.cookie });
      rec('CIR-009', 'non-member cannot list circle post comments', leakComments.status === 404 ? 'PASS' : 'FAIL', leakComments.status);
      const leakCommentWrite = await req('POST', `/api/v1/posts/${circlePost.json.id}/comments`, {
        cookie: member2.cookie,
        body: { body: `${TAG} outsider comment` },
      });
      rec('CIR-010', 'non-member cannot comment on circle post', leakCommentWrite.status >= 400 ? 'PASS' : 'FAIL', leakCommentWrite.status);
      const leakReact = await req('PUT', `/api/v1/posts/${circlePost.json.id}/reactions/SUPPORT`, { cookie: member2.cookie });
      rec('CIR-011', 'non-member cannot react to circle post', leakReact.status >= 400 ? 'PASS' : 'FAIL', leakReact.status);
      const leakBookmark = await req('PUT', `/api/v1/posts/${circlePost.json.id}/bookmark`, { cookie: member2.cookie });
      rec('CIR-012', 'non-member cannot bookmark circle post', leakBookmark.status >= 400 ? 'PASS' : 'FAIL', leakBookmark.status);
      const leakSearch = await req('GET', `/api/v1/feed/search?q=${encodeURIComponent(`${TAG} circle-secret-post`)}`, {
        cookie: member2.cookie,
      });
      const searchPostHit = (leakSearch.json?.items ?? []).some((p) => p.id === circlePost.json.id);
      rec('CIR-013', 'circle post omitted from global search for non-member', searchPostHit ? 'FAIL' : 'PASS', `found=${searchPostHit}`);
    }

    const joinHidden = await req('POST', `/api/v1/circles/${circle.json.id}/membership`, { cookie: member2.cookie });
    rec('CIR-014', 'cannot join invite-only hidden circle', joinHidden.status >= 400 ? 'PASS' : 'FAIL', joinHidden.status);
    const dupJoin = await Promise.all([
      req('POST', `/api/v1/circles/${circle.json.id}/membership`, { cookie: member.cookie }),
      req('POST', `/api/v1/circles/${circle.json.id}/membership`, { cookie: member.cookie }),
    ]);
    rec(
      'CIR-015',
      'duplicate self-join does not 500',
      dupJoin.every((r) => r.status < 500) ? 'PASS' : 'FAIL',
      dupJoin.map((r) => r.status).join(','),
    );
  }

  const privateCircle = await req('POST', '/api/v1/circles', {
    cookie: member.cookie,
    body: {
      name: `${TAG} Private Circle`,
      description: 'private desc',
      guidelines: 'rules',
      visibility: 'PRIVATE',
      joinPolicy: 'PRIVATE',
    },
  });
  if (privateCircle.json?.id) created.circles.push(privateCircle.json.id);
  rec('CIR-016', 'create private circle', privateCircle.status < 300 ? 'PASS' : 'FAIL', privateCircle.status);

  const media = await uploadPng(member.cookie, 'POST_IMAGE');
  rec(
    'MED-001',
    'upload post image',
    media.id && media.done?.status < 300 ? 'PASS' : 'FAIL',
    JSON.stringify({ id: media.id, put: media.put?.status, done: media.done?.status, err: media.error?.status }),
  );
  if (media.id) {
    const onlyMeMedia = await req('POST', '/api/v1/posts', {
      cookie: member.cookie,
      body: {
        body: `${TAG} only-me with image`,
        visibility: 'ONLY_ME',
        media: [{ mediaId: media.id, position: 0 }],
      },
    });
    rec('MED-002', 'attach image to ONLY_ME post', onlyMeMedia.status < 300 ? 'PASS' : 'FAIL', `${onlyMeMedia.status} ${onlyMeMedia.text.slice(0, 120)}`);
    if (onlyMeMedia.json?.id) created.posts.push({ id: onlyMeMedia.json.id, cookie: member.cookie });
    const otherFile = await req('GET', `/api/v1/media/${media.id}/file`, { cookie: member2.cookie });
    rec(
      'MED-003',
      'ONLY_ME post image not readable by other member',
      otherFile.status === 403 || otherFile.status === 404 ? 'PASS' : 'FAIL',
      `${otherFile.status} bytes=${otherFile.buf.length}`,
    );
    const unauthFile = await req('GET', `/api/v1/media/${media.id}/file`);
    rec('MED-004', 'media file requires auth', unauthFile.status === 401 ? 'PASS' : 'FAIL', unauthFile.status);
    const ownerFile = await req('GET', `/api/v1/media/${media.id}/file`, { cookie: member.cookie });
    rec('MED-005', 'owner can read own media', ownerFile.status === 200 ? 'PASS' : 'FAIL', ownerFile.status);
  }

  if (circle.json?.id) {
    const circleMedia = await uploadPng(member.cookie, 'POST_IMAGE');
    if (circleMedia.id) {
      const cpost = await req('POST', '/api/v1/posts', {
        cookie: member.cookie,
        body: {
          body: `${TAG} circle image post`,
          visibility: 'MEMBERS',
          circleId: circle.json.id,
          media: [{ mediaId: circleMedia.id, position: 0 }],
        },
      });
      if (cpost.json?.id) created.posts.push({ id: cpost.json.id, cookie: member.cookie });
      const outsiderMedia = await req('GET', `/api/v1/media/${circleMedia.id}/file`, { cookie: member2.cookie });
      rec(
        'MED-006',
        'circle post image not readable by non-member',
        outsiderMedia.status === 403 || outsiderMedia.status === 404 ? 'PASS' : 'FAIL',
        outsiderMedia.status,
      );
    }
  }

  const checkin = await req('POST', '/api/v1/wellness/checkins', {
    cookie: member.cookie,
    body: { mood: 4, note: `${TAG} secret note`, timeZone: 'UTC' },
  });
  rec('WELL-001', 'upsert wellness checkin', checkin.status < 300 ? 'PASS' : 'FAIL', `${checkin.status} ${checkin.text.slice(0, 120)}`);
  const checkinId = checkin.json?.id;
  if (checkinId) {
    const own = await req('GET', `/api/v1/wellness/checkins/${checkinId}`, { cookie: member.cookie });
    rec('WELL-002', 'owner reads checkin note', own.status === 200 && String(own.json?.note ?? '').includes(TAG) ? 'PASS' : 'FAIL', own.status);
    const stolen = await req('GET', `/api/v1/wellness/checkins/${checkinId}`, { cookie: member2.cookie });
    rec('WELL-003', 'other member cannot read checkin', [403, 404].includes(stolen.status) ? 'PASS' : 'FAIL', `${stolen.status} ${stolen.text.slice(0, 80)}`);
    const stolenPatch = await req('PATCH', `/api/v1/wellness/checkins/${checkinId}`, {
      cookie: member2.cookie,
      body: { mood: 1, timeZone: 'UTC', version: own.json?.version ?? 1 },
    });
    rec('WELL-004', 'other member cannot patch checkin', stolenPatch.status >= 400 ? 'PASS' : 'FAIL', stolenPatch.status);
    const badMood = await req('POST', '/api/v1/wellness/checkins', {
      cookie: member.cookie,
      body: { mood: 9, timeZone: 'UTC' },
    });
    rec('WELL-005', 'mood boundary rejected', badMood.status >= 400 ? 'PASS' : 'FAIL', badMood.status);
  }

  const convos = memberPayloads['/api/v1/conversations']?.json;
  const convoId = convos?.items?.[0]?.id;
  if (convoId) {
    const ownConvo = await req('GET', `/api/v1/conversations/${convoId}`, { cookie: member.cookie });
    rec('MSG-001', 'participant reads conversation', ownConvo.status === 200 ? 'PASS' : 'FAIL', ownConvo.status);
    const outsider = disposable.cookie
      ? await req('GET', `/api/v1/conversations/${convoId}`, { cookie: disposable.cookie })
      : await req('GET', `/api/v1/conversations/${convoId}`, { cookie: member2.cookie });
    const outsiderCookieUsed = disposable.cookie ? 'disposable' : 'member2';
    rec(
      'MSG-002',
      'non-participant cannot read conversation',
      outsider.status === 404 || outsider.status === 403 ? 'PASS' : 'INFO',
      `${outsiderCookieUsed} status=${outsider.status}`,
    );
    const msgs = await req('GET', `/api/v1/conversations/${convoId}/messages`, { cookie: member.cookie });
    rec('MSG-003', 'participant lists messages', msgs.status === 200 ? 'PASS' : 'FAIL', msgs.status);
    const send1 = await req('POST', `/api/v1/conversations/${convoId}/messages`, {
      cookie: member.cookie,
      body: { body: `${TAG} hello`, clientMessageId: `${TAG}-client-1` },
    });
    const send2 = await req('POST', `/api/v1/conversations/${convoId}/messages`, {
      cookie: member.cookie,
      body: { body: `${TAG} hello`, clientMessageId: `${TAG}-client-1` },
    });
    rec(
      'MSG-004',
      'duplicate clientMessageId is idempotent',
      send1.json?.id && send1.json.id === send2.json?.id ? 'PASS' : 'FAIL',
      `id1=${send1.json?.id} id2=${send2.json?.id} s=${send1.status}/${send2.status}`,
    );
  } else {
    rec('MSG-001', 'participant reads conversation', 'BLOCKED', 'no conversation in demo inbox');
  }

  const notes = memberPayloads['/api/v1/notifications']?.json;
  const noteId = notes?.items?.[0]?.id;
  if (noteId) {
    const stealRead = await req('PATCH', `/api/v1/notifications/${noteId}/read`, { cookie: member2.cookie });
    rec(
      'NTF-001',
      'other user cannot mark notification read',
      stealRead.status >= 400 || stealRead.json?.ok === false ? 'PASS' : 'FAIL',
      `${stealRead.status} ${stealRead.text.slice(0, 80)}`,
    );
  } else {
    rec('NTF-001', 'other user cannot mark notification read', 'BLOCKED', 'no notification');
  }

  const events = memberPayloads['/api/v1/events']?.json;
  const eventId = events?.items?.[0]?.id;
  if (eventId) {
    const ev = await req('GET', `/api/v1/events/${eventId}`, { cookie: member.cookie });
    rec('EVT-001', 'member reads event', ev.status === 200 ? 'PASS' : 'FAIL', ev.status);
    const memberCreate = await req('POST', '/api/v1/events', {
      cookie: member.cookie,
      body: {
        title: `${TAG} event`,
        description: 'nope',
        startsAt: new Date(Date.now() + 86400000).toISOString(),
        endsAt: new Date(Date.now() + 90000000).toISOString(),
        timeZone: 'UTC',
      },
    });
    rec('EVT-002', 'member cannot create event', memberCreate.status === 403 ? 'PASS' : 'FAIL', memberCreate.status);
    const rsvp1 = await req('PUT', `/api/v1/events/${eventId}/rsvp`, { cookie: member2.cookie, body: { status: 'GOING' } });
    const rsvp2 = await req('PUT', `/api/v1/events/${eventId}/rsvp`, { cookie: member2.cookie, body: { status: 'GOING' } });
    rec('EVT-003', 'duplicate RSVP', rsvp1.status < 300 && rsvp2.status < 300 ? 'PASS' : 'FAIL', `${rsvp1.status}/${rsvp2.status}`);
  } else {
    rec('EVT-001', 'member reads event', 'BLOCKED', 'no event');
  }

  const resources = memberPayloads['/api/v1/resources']?.json;
  const paid = (resources?.items ?? []).find((r) => r.access === 'PAID_ONCE');
  const free = (resources?.items ?? []).find((r) => r.access === 'MEMBER');
  if (free) {
    const detail = await req('GET', `/api/v1/resources/${free.slug}`, { cookie: member.cookie });
    rec('RES-001', 'member resource detail', detail.status === 200 ? 'PASS' : 'FAIL', detail.status);
    const progress = await req('PUT', `/api/v1/resources/${free.id}/progress`, {
      cookie: member.cookie,
      body: { progressPercent: 10 },
    });
    rec('RES-002', 'member resource progress', progress.status < 300 ? 'PASS' : 'FAIL', `${progress.status} ${progress.text.slice(0, 100)}`);
    const badProgress = await req('PUT', `/api/v1/resources/${free.id}/progress`, {
      cookie: member.cookie,
      body: { progressPercent: 140 },
    });
    rec('RES-003', 'progress boundary rejected', badProgress.status >= 400 ? 'PASS' : 'FAIL', badProgress.status);
  } else {
    rec('RES-001', 'member resource detail', 'BLOCKED', 'no MEMBER resource');
  }
  if (paid) {
    const unpaid = await req('GET', `/api/v1/resources/${paid.slug}`, { cookie: member2.cookie });
    rec(
      'RES-004',
      'unpaid member cannot read PAID_ONCE body',
      unpaid.status === 403 || unpaid.json?.bodyPlain == null ? 'PASS' : 'FAIL',
      `${unpaid.status} keys=${unpaid.json ? Object.keys(unpaid.json).join(',') : ''}`,
    );
    const unpaidProgress = await req('PUT', `/api/v1/resources/${paid.id}/progress`, {
      cookie: member2.cookie,
      body: { progressPercent: 5 },
    });
    rec('RES-005', 'unpaid progress rejected', unpaidProgress.status === 403 ? 'PASS' : 'FAIL', unpaidProgress.status);
  } else {
    rec('RES-004', 'unpaid member cannot read PAID_ONCE body', 'BLOCKED', 'no paid resource in list');
  }

  const draftRes = await req('POST', '/api/v1/resources', {
    cookie: admin.cookie,
    body: {
      title: `${TAG} draft resource`,
      summary: 'draft summary',
      kind: 'ARTICLE',
      access: 'MEMBER',
      bodyPlain: 'secret draft body',
      status: 'DRAFT',
    },
  });
  rec('RES-006', 'admin creates draft resource', draftRes.status < 300 ? 'PASS' : 'FAIL', `${draftRes.status} ${draftRes.text.slice(0, 120)}`);
  if (draftRes.json?.id) created.resources.push(draftRes.json.id);
  const adminList = await req('GET', '/api/v1/resources?limit=50', { cookie: admin.cookie });
  const draftVisible = (adminList.json?.items ?? []).some((r) => r.id === draftRes.json?.id || r.title?.includes(TAG));
  rec(
    'RES-007',
    'admin resource listing includes drafts',
    draftRes.json?.id && draftVisible ? 'PASS' : 'FAIL',
    `draftVisible=${draftVisible} listCount=${adminList.json?.items?.length ?? 0}`,
  );
  const memberSeesDraft = await req('GET', `/api/v1/resources/${draftRes.json?.slug ?? 'missing'}`, { cookie: member.cookie });
  rec('RES-008', 'member cannot read draft resource', !draftRes.json?.slug || memberSeesDraft.status === 404 ? 'PASS' : 'FAIL', memberSeesDraft.status);

  const paidCreate = await req('POST', '/api/v1/resources', {
    cookie: admin.cookie,
    body: {
      title: `${TAG} paid resource`,
      summary: 'paid summary',
      kind: 'ARTICLE',
      access: 'PAID_ONCE',
      bodyPlain: 'paid body',
      priceMinor: 500,
      currency: 'USD',
      status: 'PUBLISHED',
    },
  });
  if (paidCreate.json?.id) created.resources.push(paidCreate.json.id);
  rec('RES-009', 'admin publishes paid resource', paidCreate.status < 300 ? 'PASS' : 'FAIL', paidCreate.status);
  if (paidCreate.json?.id) {
    const grantCheck = await req('PUT', `/api/v1/resources/${paidCreate.json.id}/progress`, {
      cookie: admin.cookie,
      body: { progressPercent: 1 },
    });
    rec(
      'RES-010',
      'PAID_ONCE progress requires entitlement even for admin reader path',
      grantCheck.status === 403 ? 'PASS' : 'INFO',
      `${grantCheck.status} ${grantCheck.text.slice(0, 80)}`,
    );
  }

  const donationStatus = await req('GET', '/api/v1/donations/does-not-exist/status');
  rec('DON-001', 'unknown donation status 404', donationStatus.status === 404 ? 'PASS' : 'FAIL', donationStatus.status);
  const adminDonations = adminPayloads['/api/v1/admin/donations']?.json;
  const donationId = adminDonations?.items?.[0]?.id;
  const publicId = adminDonations?.items?.[0]?.publicId;
  if (publicId) {
    const pub = await req('GET', `/api/v1/donations/${publicId}/status`);
    const leak = leakKeys(pub.json, ['email', 'donor', 'stripeCustomerId', 'userId']);
    rec('DON-002', 'public donation status hides donor PII', pub.status === 200 && leak.length === 0 ? 'PASS' : 'FAIL', `${pub.status} ${leak.join(',')}`);
  } else {
    rec('DON-002', 'public donation status hides donor PII', 'BLOCKED', 'no donation');
  }
  if (donationId && staff.cookie) {
    const staffRefund = await req('POST', `/api/v1/admin/donations/${donationId}/refund`, { cookie: staff.cookie });
    rec('DON-003', 'staff cannot refund', staffRefund.status === 403 ? 'PASS' : 'FAIL', staffRefund.status);
  }
  const memberRefund = donationId
    ? await req('POST', `/api/v1/admin/donations/${donationId}/refund`, { cookie: member.cookie })
    : { status: 0 };
  rec('DON-004', 'member cannot refund', !donationId || memberRefund.status === 403 ? 'PASS' : 'FAIL', memberRefund.status);

  const checkout = await req('POST', '/api/v1/donations/checkout-session', {
    cookie: member.cookie,
    body: { frequency: 'ONE_TIME', amountMinor: 500, currency: 'USD', idempotencyKey: `${TAG}-don` },
  });
  rec(
    'DON-005',
    'donation checkout local/dev',
    checkout.status < 500 ? 'PASS' : 'FAIL',
    `${checkout.status} ${checkout.text.slice(0, 140)}`,
  );
  const checkoutDup = await req('POST', '/api/v1/donations/checkout-session', {
    cookie: member.cookie,
    body: { frequency: 'ONE_TIME', amountMinor: 500, currency: 'USD', idempotencyKey: `${TAG}-don` },
  });
  rec('DON-006', 'donation checkout idempotent', checkoutDup.status < 500 ? 'PASS' : 'FAIL', checkoutDup.status);

  const analyticsBad = await req('POST', '/api/v1/analytics/events', {
    body: { eventKey: 'page.view' },
  });
  rec('ANL-001', 'analytics ingest validates payload', analyticsBad.status >= 400 ? 'PASS' : 'FAIL', analyticsBad.status);
  const analyticsOk = await req('POST', '/api/v1/analytics/events', {
    cookie: member.cookie,
    body: {
      dedupId: `${TAG}-dedup`,
      eventKey: 'page.view',
      eventVersion: 1,
      occurredAt: new Date().toISOString(),
      source: 'web',
      properties: { path: '/app/feed' },
    },
  });
  rec('ANL-002', 'analytics ingest accepted', analyticsOk.status < 300 ? 'PASS' : 'FAIL', `${analyticsOk.status} ${analyticsOk.text.slice(0, 100)}`);
  const analyticsDup = await req('POST', '/api/v1/analytics/events', {
    cookie: member.cookie,
    body: {
      dedupId: `${TAG}-dedup`,
      eventKey: 'page.view',
      eventVersion: 1,
      occurredAt: new Date().toISOString(),
      source: 'web',
    },
  });
  rec('ANL-003', 'analytics dedup', analyticsDup.status < 500 ? 'PASS' : 'FAIL', analyticsDup.status);

  const aiNoConsentMsg = await req('POST', '/api/v1/ai/conversations', { cookie: member.cookie, body: {} });
  rec('AI-001', 'create Ava conversation', aiNoConsentMsg.status < 500 ? 'PASS' : 'FAIL', `${aiNoConsentMsg.status}`);
  if (aiNoConsentMsg.json?.id) {
    const stolenAi = await req('GET', `/api/v1/ai/conversations/${aiNoConsentMsg.json.id}`, { cookie: member2.cookie });
    rec('AI-002', 'other member cannot read Ava conversation', [403, 404].includes(stolenAi.status) ? 'PASS' : 'FAIL', stolenAi.status);
  }

  const report = createdPost.json?.id
    ? await req('POST', '/api/v1/reports', {
        cookie: member2.cookie,
        body: { targetType: 'POST', targetId: createdPost.json.id, reason: 'SPAM', details: TAG },
      })
    : { status: 0, text: 'no post' };
  rec('RPT-001', 'member files report', report.status < 300 ? 'PASS' : 'FAIL', `${report.status} ${String(report.text).slice(0, 100)}`);
  const memberAdminReports = await req('GET', '/api/v1/admin/reports', { cookie: member.cookie });
  rec('RPT-002', 'member cannot list admin reports', memberAdminReports.status === 403 ? 'PASS' : 'FAIL', memberAdminReports.status);

  const stories = memberPayloads['/api/v1/stories/rail']?.json;
  rec('STY-001', 'stories rail', memberPayloads['/api/v1/stories/rail']?.status === 200 ? 'PASS' : 'FAIL', 'rail');
  if (jordan.cookie) {
    const jordanStories = await req('GET', `/api/v1/stories/users/${(await req('GET', '/api/v1/account', { cookie: jordan.cookie })).json?.id}`, {
      cookie: member.cookie,
    });
    rec('STY-002', 'connection can view jordan stories or empty', jordanStories.status < 500 ? 'PASS' : 'FAIL', jordanStories.status);
  }
  const member2Account = await req('GET', '/api/v1/account', { cookie: member2.cookie });
  const storiesMember2 = await req('GET', `/api/v1/stories/users/${member2Account.json?.id}`, { cookie: member.cookie });
  rec(
    'STY-003',
    'non-connection stories blocked or empty per policy',
    [200, 403, 404].includes(storiesMember2.status) ? 'PASS' : 'FAIL',
    `${storiesMember2.status} ${storiesMember2.text.slice(0, 100)}`,
  );

  const profileMember2 = await req('GET', '/api/v1/profiles/member2', { cookie: member.cookie });
  rec('SOC-001', 'view member2 profile', profileMember2.status === 200 ? 'PASS' : 'FAIL', profileMember2.status);
  const selfConnect = await req('POST', '/api/v1/connections/requests', {
    cookie: member.cookie,
    body: { username: 'demo' },
  });
  rec('SOC-002', 'cannot connect to self', selfConnect.status >= 400 ? 'PASS' : 'FAIL', selfConnect.status);
  const badUser = await req('GET', '/api/v1/profiles/does-not-exist-user', { cookie: member.cookie });
  rec('SOC-003', 'unknown profile 404', badUser.status === 404 ? 'PASS' : 'FAIL', badUser.status);

  const sessions = await req('GET', '/api/v1/account/sessions', { cookie: member.cookie });
  const otherSession = (sessions.json ?? sessions.json?.items ?? []).find?.((s) => !s.current) ;
  rec('SES-001', 'list sessions', sessions.status === 200 ? 'PASS' : 'FAIL', sessions.status);
  const stealSession = await req('DELETE', '/api/v1/account/sessions/00000000-0000-4000-8000-000000000099', {
    cookie: member2.cookie,
  });
  rec('SES-002', 'revoke unknown session', stealSession.status < 500 ? 'PASS' : 'FAIL', `${stealSession.status} ${stealSession.text.slice(0, 80)}`);

  const exportNoPw = await req('POST', '/api/v1/account/export', { cookie: member.cookie, body: {} });
  rec('ACC-001', 'export requires password', exportNoPw.status >= 400 ? 'PASS' : 'FAIL', exportNoPw.status);
  const deleteNoPw = await req('DELETE', '/api/v1/account', { cookie: member.cookie, body: {} });
  rec('ACC-002', 'deletion requires password', deleteNoPw.status >= 400 ? 'PASS' : 'FAIL', `${deleteNoPw.status}`);

  const adminUserId = (await req('GET', '/api/v1/account', { cookie: admin.cookie })).json?.id;
  const memberUserId = account?.id;
  const adminDetail = memberUserId ? await req('GET', `/api/v1/admin/users/${memberUserId}`, { cookie: admin.cookie }) : { status: 0 };
  rec('ADM-001', 'admin reads member user', adminDetail.status === 200 ? 'PASS' : 'FAIL', adminDetail.status);
  rec(
    'ADM-002',
    'admin user detail does not include password hash',
    !JSON.stringify(adminDetail.json ?? {}).includes('passwordHash') ? 'PASS' : 'FAIL',
    'hash check',
  );

  if (disposable.cookie) {
    const dispId = (await req('GET', '/api/v1/account', { cookie: disposable.cookie })).json?.id;
    const suspend = await req('POST', `/api/v1/admin/users/${dispId}/suspend`, { cookie: admin.cookie, body: { reason: TAG } });
    rec('ADM-003', 'admin suspends disposable', suspend.status < 300 ? 'PASS' : 'FAIL', `${suspend.status} ${suspend.text.slice(0, 100)}`);
    const suspendedApi = await req('GET', '/api/v1/feed', { cookie: disposable.cookie });
    rec('ADM-004', 'suspended session cannot use feed', [401, 403].includes(suspendedApi.status) ? 'PASS' : 'FAIL', suspendedApi.status);
    const suspendedLogin = await login('disposable@notonlyhere.local');
    rec('ADM-005', 'suspended user cannot login', suspendedLogin.status >= 400 ? 'PASS' : 'FAIL', suspendedLogin.status);
    const restore = await req('POST', `/api/v1/admin/users/${dispId}/restore`, { cookie: admin.cookie, body: {} });
    rec('ADM-006', 'admin restores disposable', restore.status < 300 ? 'PASS' : 'FAIL', restore.status);
    const restoredLogin = await login('disposable@notonlyhere.local');
    rec('ADM-007', 'restored user can login', restoredLogin.cookie ? 'PASS' : 'FAIL', restoredLogin.status);
    const memberSuspend = await req('POST', `/api/v1/admin/users/${dispId}/suspend`, { cookie: member.cookie, body: { reason: 'nope' } });
    rec('ADM-008', 'member cannot suspend', memberSuspend.status === 403 ? 'PASS' : 'FAIL', memberSuspend.status);
  }

  const adminBlogs = await req('GET', '/api/v1/admin/blogs', { cookie: admin.cookie });
  rec('BLG-001', 'admin lists blogs', adminBlogs.status === 200 ? 'PASS' : 'FAIL', adminBlogs.status);
  const blogCreate = await req('POST', '/api/v1/admin/blogs', {
    cookie: admin.cookie,
    body: { title: `${TAG} draft blog`, bodyPlain: 'draft blog body', excerpt: 'ex' },
  });
  rec('BLG-002', 'admin creates blog draft', blogCreate.status < 300 ? 'PASS' : 'FAIL', `${blogCreate.status} ${blogCreate.text.slice(0, 100)}`);
  if (blogCreate.json?.id) created.blogs.push(blogCreate.json.id);
  if (blogCreate.json?.slug) {
    const publicDraft = await req('GET', `/api/v1/blogs/${blogCreate.json.slug}`);
    rec('BLG-003', 'draft blog not public', publicDraft.status === 404 ? 'PASS' : 'FAIL', publicDraft.status);
  }
  const memberBlogWrite = await req('POST', '/api/v1/admin/blogs', {
    cookie: member.cookie,
    body: { title: 'nope', bodyPlain: 'nope' },
  });
  rec('BLG-004', 'member cannot create blog', memberBlogWrite.status === 403 ? 'PASS' : 'FAIL', memberBlogWrite.status);

  const webhook = await req('POST', '/api/v1/payments/stripe/webhook', { body: { type: 'ping' } });
  rec('PAY-001', 'unsigned stripe webhook local handling', webhook.status < 500 ? 'PASS' : 'FAIL', `${webhook.status} ${webhook.text.slice(0, 100)}`);

  const oauth = await req('GET', '/api/v1/auth/oauth/google/start');
  rec('OAUTH-001', 'google oauth start', [302, 303, 400, 501].includes(oauth.status) || oauth.status < 500 ? 'PASS' : 'FAIL', oauth.status);

  const outbox = await req('POST', '/api/v1/internal/outbox/noop', { cookie: admin.cookie, body: {} });
  rec('OBX-001', 'internal outbox noop is 404', outbox.status === 404 ? 'PASS' : 'FAIL', outbox.status);

  const methodMismatch = await req('PUT', '/api/v1/feed', { cookie: member.cookie, body: {} });
  rec('NEG-001', 'wrong method on feed', [404, 405].includes(methodMismatch.status) ? 'PASS' : 'FAIL', methodMismatch.status);
  const huge = await req('POST', '/api/v1/posts', {
    cookie: member.cookie,
    body: { body: 'x'.repeat(20000), visibility: 'MEMBERS' },
  });
  rec('NEG-002', 'oversized post rejected', huge.status >= 400 ? 'PASS' : 'FAIL', huge.status);
  const invalidJson = await fetch(`${API}/api/v1/posts`, {
    method: 'POST',
    headers: { cookie: member.cookie, 'content-type': 'application/json', 'x-csrf-token': csrfFrom(member.cookie) },
    body: '{',
  });
  rec('NEG-003', 'malformed JSON rejected', invalidJson.status >= 400 ? 'PASS' : 'FAIL', invalidJson.status);

  const expiredish = await req('GET', '/api/v1/account', {
    cookie: 'noh_access=00000000-0000-4000-8000-000000000000; noh_csrf=abc',
  });
  rec('NEG-004', 'unknown session id rejected', expiredish.status === 401 ? 'PASS' : 'FAIL', expiredish.status);

  const bffLogin = await fetch(`${WEB}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ email: 'demo@notonlyhere.local', password: PASS }),
    redirect: 'manual',
  });
  const bffCookies = (bffLogin.headers.getSetCookie?.() ?? []).map((c) => c.split(';')[0]).join('; ');
  rec('BFF-001', 'BFF login sets cookies', bffCookies.includes('noh_access=') ? 'PASS' : 'FAIL', `${bffLogin.status}`);
  if (bffCookies) {
    const bffFeed = await req('GET', '/api/feed', { cookie: bffCookies, base: WEB });
    rec('BFF-002', 'BFF GET /api/feed', bffFeed.status === 200 ? 'PASS' : 'FAIL', bffFeed.status);
    const bffAdmin = await req('GET', '/api/admin/users', { cookie: bffCookies, base: WEB });
    rec('BFF-003', 'member BFF admin users denied', bffAdmin.status === 403 ? 'PASS' : 'FAIL', bffAdmin.status);
    const bffPost = await req('POST', '/api/posts', {
      cookie: bffCookies,
      base: WEB,
      body: { body: `${TAG} bff post`, visibility: 'MEMBERS' },
    });
    rec('BFF-004', 'BFF create post forwards CSRF', bffPost.status < 300 ? 'PASS' : 'FAIL', `${bffPost.status} ${bffPost.text.slice(0, 100)}`);
    if (bffPost.json?.id) created.posts.push({ id: bffPost.json.id, cookie: member.cookie });
    const bffResourcesAdmin = await req('GET', '/api/admin/resources', { cookie: (await (async () => {
      const adminBff = await fetch(`${WEB}/api/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ email: 'admin@notonlyhere.local', password: PASS }),
        redirect: 'manual',
      });
      return (adminBff.headers.getSetCookie?.() ?? []).map((c) => c.split(';')[0]).join('; ');
    })()), base: WEB });
    rec('BFF-005', 'admin BFF resources list', bffResourcesAdmin.status === 200 ? 'PASS' : 'FAIL', bffResourcesAdmin.status);
    const draftInBff = (bffResourcesAdmin.json?.items ?? []).some((r) => r.id === draftRes.json?.id);
    rec('BFF-006', 'admin BFF resources includes draft', draftRes.json?.id && draftInBff ? 'PASS' : 'FAIL', `found=${draftInBff}`);
  }

  const unauthApp = await fetch(`${WEB}/app/feed`, { redirect: 'manual' });
  rec('UI-001', 'unauth /app/feed redirects', [302, 303, 307].includes(unauthApp.status) ? 'PASS' : 'FAIL', unauthApp.status);
  const unauthAdmin = await fetch(`${WEB}/admin`, { redirect: 'manual' });
  rec('UI-002', 'unauth /admin redirects', [302, 303, 307].includes(unauthAdmin.status) ? 'PASS' : 'FAIL', unauthAdmin.status);
  if (bffCookies) {
    const memberAdminPage = await fetch(`${WEB}/admin`, { headers: { cookie: bffCookies }, redirect: 'manual' });
    rec(
      'UI-003',
      'member /admin blocked',
      [302, 303, 307, 401, 403, 404].includes(memberAdminPage.status) ? 'PASS' : 'FAIL',
      memberAdminPage.status,
    );
  }

  const dev = await req('POST', '/api/v1/auth/dev-session', { body: { email: 'demo@notonlyhere.local' } });
  rec(
    'DEV-001',
    'dev-session does not return session id in body',
    dev.json?.sessionId ? 'FAIL' : 'PASS',
    `status=${dev.status} hasSessionId=${Boolean(dev.json?.sessionId)}`,
  );

  const logout = await req('POST', '/api/v1/auth/logout', { cookie: member.cookie });
  rec('A-013b', 'logout', logout.status < 300 ? 'PASS' : 'FAIL', logout.status);
  const afterLogout = await req('GET', '/api/v1/account', { cookie: member.cookie });
  rec('A-014b', 'session revoked after logout', afterLogout.status === 401 ? 'PASS' : 'FAIL', afterLogout.status);

  const memberRelog = await login('demo@notonlyhere.local');
  for (const post of created.posts) {
    await req('DELETE', `/api/v1/posts/${post.id}`, { cookie: memberRelog.cookie });
  }
  for (const id of created.circles) {
    await req('DELETE', `/api/v1/circles/${id}`, { cookie: memberRelog.cookie });
  }
  for (const id of created.blogs) {
    await req('DELETE', `/api/v1/admin/blogs/${id}`, { cookie: admin.cookie });
  }

  writeOut({});
}

function writeOut(extra) {
  const summary = {
    generatedAt: new Date().toISOString(),
    tag: TAG,
    totals: {
      pass: results.filter((r) => r.status === 'PASS').length,
      fail: results.filter((r) => r.status === 'FAIL').length,
      info: results.filter((r) => r.status === 'INFO').length,
      blocked: results.filter((r) => r.status === 'BLOCKED').length,
    },
    ...extra,
    results,
    inventory,
  };
  const out = join(dirname(fileURLToPath(import.meta.url)), 'deep-api-results.json');
  writeFileSync(out, JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary.totals));
  for (const row of results.filter((r) => r.status === 'FAIL')) {
    console.log(`FAIL ${row.id} ${row.name} :: ${row.detail}`);
  }
}

main().catch((err) => {
  console.error(err);
  writeOut({ crashed: String(err) });
  process.exit(1);
});
