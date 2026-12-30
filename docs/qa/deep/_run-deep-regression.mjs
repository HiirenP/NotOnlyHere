/**
 * Reusable deep regression suite against local API.
 * Asserts intended secure/correct behavior. Exit 1 if any assertion fails.
 * Does not change product code. Cleans up records whose body/name starts with DEEP-REG-.
 */
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const API = process.env.API_URL ?? 'http://localhost:3001';
const PASS = 'Demo1234!';
const TAG = `DEEP-REG-${Date.now()}`;
const results = [];
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

function rec(id, name, status, detail) {
  results.push({ id, name, status, detail: String(detail ?? '') });
}
function csrfFrom(cookie) {
  return cookie?.split(';').map((p) => p.trim()).find((p) => p.startsWith('noh_csrf='))?.slice(9) ?? '';
}
async function req(method, path, { cookie, body, headers, raw } = {}) {
  const mutating = !['GET', 'HEAD'].includes(method);
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      ...(body !== undefined && !raw ? { 'content-type': 'application/json' } : {}),
      ...(cookie ? { cookie } : {}),
      ...(cookie && mutating ? { 'x-csrf-token': csrfFrom(cookie) } : {}),
      ...(headers ?? {}),
    },
    body: raw ? body : body !== undefined ? JSON.stringify(body) : undefined,
  });
  const buf = Buffer.from(await res.arrayBuffer());
  const text = buf.toString('utf8');
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { json = null; }
  return { status: res.status, json, text, buf, setCookie: res.headers.getSetCookie?.() ?? [] };
}
function cookiesFrom(res) {
  return res.setCookie.map((c) => c.split(';')[0]).join('; ');
}
async function login(email) {
  const res = await req('POST', '/api/v1/auth/login', { body: { email, password: PASS } });
  return { cookie: cookiesFrom(res), status: res.status };
}
async function uploadPng(cookie) {
  const intent = await req('POST', '/api/v1/media/uploads', {
    cookie,
    body: { purpose: 'POST_IMAGE', declaredMime: 'image/png', byteSize: PNG.length },
  });
  await req('PUT', `/api/v1/media/${intent.json.id}/binary`, {
    cookie, raw: true, body: PNG,
    headers: { 'content-type': 'image/png', 'x-upload-token': intent.json.uploadToken },
  });
  await req('POST', `/api/v1/media/${intent.json.id}/complete`, {
    cookie, body: { uploadToken: intent.json.uploadToken, detectedMime: 'image/png', width: 1, height: 1 },
  });
  return intent.json.id;
}

async function main() {
  const member = await login('demo@notonlyhere.local');
  const member2 = await login('member2@notonlyhere.local');
  const admin = await login('admin@notonlyhere.local');
  rec('REG-LOGIN', 'seed logins', member.cookie && member2.cookie && admin.cookie ? 'PASS' : 'FAIL', '');

  const unauth = await req('GET', '/api/v1/feed');
  rec('REG-AUTH', 'feed requires auth', unauth.status === 401 ? 'PASS' : 'FAIL', unauth.status);

  const memberAdmin = await req('GET', '/api/v1/admin/users', { cookie: member.cookie });
  rec('REG-RBAC', 'member cannot list admin users', memberAdmin.status === 403 ? 'PASS' : 'FAIL', memberAdmin.status);

  const onlyMe = await req('POST', '/api/v1/posts', {
    cookie: member.cookie,
    body: { body: `${TAG} only-me`, visibility: 'ONLY_ME' },
  });
  const onlyMeGet = await req('GET', `/api/v1/posts/${onlyMe.json?.id}`, { cookie: member2.cookie });
  rec('REG-ONLYME', 'ONLY_ME hidden from other member', onlyMeGet.status === 404 ? 'PASS' : 'FAIL', onlyMeGet.status);

  const mediaId = await uploadPng(member.cookie);
  const onlyMeMedia = await req('POST', '/api/v1/posts', {
    cookie: member.cookie,
    body: { body: `${TAG} only-me media`, visibility: 'ONLY_ME', media: [{ mediaId, position: 0 }] },
  });
  const mediaLeak = await req('GET', `/api/v1/media/${mediaId}/file`, { cookie: member2.cookie });
  rec('REG-MEDIA-ONLYME', 'ONLY_ME image hidden from other member', [403, 404].includes(mediaLeak.status) ? 'PASS' : 'FAIL', mediaLeak.status);

  const hidden = await req('POST', '/api/v1/circles', {
    cookie: member.cookie,
    body: { name: `${TAG} Hidden`, description: `${TAG} desc`, guidelines: 'kind', visibility: 'HIDDEN', joinPolicy: 'PRIVATE' },
  });
  rec('REG-CIRCLE-CREATE', 'create hidden circle', hidden.status < 300 ? 'PASS' : 'FAIL', hidden.status);
  const searchHidden = await req('GET', `/api/v1/circles?q=${encodeURIComponent(TAG)}`, { cookie: member2.cookie });
  rec(
    'REG-CIRCLE-SEARCH',
    'hidden circle omitted from directory search',
    (searchHidden.json?.items ?? []).some((c) => c.id === hidden.json?.id) ? 'FAIL' : 'PASS',
    '',
  );
  const circlePost = await req('POST', '/api/v1/posts', {
    cookie: member.cookie,
    body: { body: `${TAG} circle-secret`, visibility: 'MEMBERS', circleId: hidden.json?.id },
  });
  const leakPost = await req('GET', `/api/v1/posts/${circlePost.json?.id}`, { cookie: member2.cookie });
  rec('REG-CIRCLE-POST', 'non-member cannot read circle post by id', leakPost.status === 404 ? 'PASS' : 'FAIL', leakPost.status);
  const leakComment = await req('POST', `/api/v1/posts/${circlePost.json?.id}/comments`, {
    cookie: member2.cookie, body: { body: 'nope' },
  });
  rec('REG-CIRCLE-COMMENT', 'non-member cannot comment on circle post', leakComment.status >= 400 ? 'PASS' : 'FAIL', leakComment.status);
  const leakSearch = await req('GET', `/api/v1/feed/search?q=${encodeURIComponent(`${TAG} circle-secret`)}`, { cookie: member2.cookie });
  rec(
    'REG-CIRCLE-FEEDSEARCH',
    'circle post omitted from global search for non-member',
    (leakSearch.json?.items ?? []).some((p) => p.id === circlePost.json?.id) ? 'FAIL' : 'PASS',
    '',
  );

  const badJoin = await req('POST', '/api/v1/circles', {
    cookie: member.cookie,
    body: { name: `${TAG} bad`, description: 'd', guidelines: 'g', visibility: 'PUBLIC', joinPolicy: 'INVITE' },
  });
  rec('REG-ENUM', 'invalid joinPolicy is 4xx', badJoin.status >= 400 && badJoin.status < 500 ? 'PASS' : 'FAIL', badJoin.status);

  const searchNoQ = await req('GET', '/api/v1/feed/search', { cookie: member.cookie });
  rec('REG-SEARCH-Q', 'search without q is 4xx not 500', searchNoQ.status >= 400 && searchNoQ.status < 500 ? 'PASS' : 'FAIL', searchNoQ.status);

  const idem1 = await req('POST', '/api/v1/posts', {
    cookie: member.cookie,
    body: { body: `${TAG} idem`, visibility: 'MEMBERS', idempotencyKey: `${TAG}-k` },
  });
  const idem2 = await req('POST', '/api/v1/posts', {
    cookie: member.cookie,
    body: { body: `${TAG} idem`, visibility: 'MEMBERS', idempotencyKey: `${TAG}-k` },
  });
  rec('REG-IDEM', 'post idempotencyKey returns same id', idem1.json?.id && idem1.json.id === idem2.json?.id ? 'PASS' : 'FAIL', `${idem1.json?.id}/${idem2.json?.id}`);

  const racePost = await req('POST', '/api/v1/posts', {
    cookie: member.cookie, body: { body: `${TAG} race`, visibility: 'MEMBERS' },
  });
  const races = await Promise.all(Array.from({ length: 4 }, () => req('PUT', `/api/v1/posts/${racePost.json.id}/bookmark`, { cookie: member2.cookie })));
  rec('REG-BOOKMARK-RACE', 'concurrent bookmarks do not 500', races.every((r) => r.status < 500) ? 'PASS' : 'FAIL', races.map((r) => r.status).join(','));

  const paid = await req('GET', '/api/v1/resources/deep-dive-workbook', { cookie: member.cookie });
  if (paid.status === 200) {
    rec('REG-PAID-DETAIL-PROGRESS', 'paid detail includes numeric progressPercent', Number.isFinite(paid.json?.viewer?.progressPercent) ? 'PASS' : 'FAIL', JSON.stringify(paid.json?.viewer));
    const progress = await req('PUT', `/api/v1/resources/${paid.json.id}/progress`, {
      cookie: member.cookie, body: { progressPercent: 20 },
    });
    rec('REG-PAID-PROGRESS', 'entitled member can update paid resource progress', progress.status < 300 ? 'PASS' : 'FAIL', progress.status);
  } else {
    rec('REG-PAID-DETAIL-PROGRESS', 'paid detail includes numeric progressPercent', 'BLOCKED', `detail status ${paid.status}`);
    rec('REG-PAID-PROGRESS', 'entitled member can update paid resource progress', 'BLOCKED', 'member not entitled in this environment');
  }

  const refresh = await req('POST', '/api/v1/auth/refresh', { cookie: member.cookie, body: {} });
  rec('REG-REFRESH', 'session refresh endpoint exists', refresh.status !== 404 ? 'PASS' : 'FAIL', refresh.status);

  const anonOnly = await req('POST', '/api/v1/posts', {
    cookie: member.cookie,
    body: { body: `${TAG} anon onlyme`, visibility: 'ONLY_ME', isAnonymous: true },
  });
  const authorCmt = anonOnly.json?.id
    ? await req('POST', `/api/v1/posts/${anonOnly.json.id}/comments`, { cookie: member.cookie, body: { body: 'author' } })
    : { status: 0 };
  rec('REG-ANON-ONLYME-CMT', 'author can comment on own anonymous ONLY_ME post', authorCmt.status < 300 ? 'PASS' : 'FAIL', authorCmt.status);

  const onlyMeReport = await req('POST', '/api/v1/posts', {
    cookie: member.cookie, body: { body: `${TAG} report`, visibility: 'ONLY_ME' },
  });
  const report = onlyMeReport.json?.id
    ? await req('POST', '/api/v1/reports', { cookie: member2.cookie, body: { targetType: 'post', targetId: onlyMeReport.json.id, reason: 'SPAM' } })
    : { status: 0 };
  rec('REG-REPORT-ORACLE', 'cannot report unseen ONLY_ME post', report.status >= 400 ? 'PASS' : 'FAIL', report.status);

  const missingEmail = await req('POST', '/api/v1/auth/register', {
    body: { password: 'Demo1234!', username: `rg${Date.now()}`.slice(0, 12), displayName: 'X', ageConfirmed: true, termsAccepted: true, privacyAccepted: true, guidelinesAccepted: true },
  });
  rec('REG-MISSING-EMAIL', 'register missing email is 4xx', missingEmail.status >= 400 && missingEmail.status < 500 ? 'PASS' : 'FAIL', missingEmail.status);

  const badCursor = await req('GET', '/api/v1/feed/search?q=hello&cursor=not-a-cursor', { cookie: member.cookie });
  rec('REG-SEARCH-CURSOR', 'invalid search cursor is 4xx', badCursor.status >= 400 && badCursor.status < 500 ? 'PASS' : 'FAIL', badCursor.status);

  const wellness = await req('POST', '/api/v1/wellness/checkins', {
    cookie: member.cookie, body: { mood: 3, timeZone: 'UTC' },
  });
  const stolen = wellness.json?.id
    ? await req('GET', `/api/v1/wellness/checkins/${wellness.json.id}`, { cookie: member2.cookie })
    : { status: 0 };
  rec('REG-WELLNESS', 'other member cannot read check-in', [403, 404].includes(stolen.status) ? 'PASS' : 'FAIL', stolen.status);

  const jordan = await login('jordan@notonlyhere.local');
  if (jordan.cookie) {
    const acct = await req('GET', '/api/v1/account', { cookie: jordan.cookie });
    const convo = await req('POST', '/api/v1/conversations', { cookie: member.cookie, body: { userId: acct.json.id } });
    const outsider = await req('GET', `/api/v1/conversations/${convo.json?.id}/messages`, { cookie: member2.cookie });
    rec('REG-DM-IDOR', 'non-participant cannot read DM', [403, 404].includes(outsider.status) ? 'PASS' : 'FAIL', outsider.status);
  }

  for (const id of [onlyMe.json?.id, onlyMeMedia.json?.id, circlePost.json?.id, idem1.json?.id, idem2.json?.id, racePost.json?.id, anonOnly.json?.id, onlyMeReport.json?.id].filter(Boolean)) {
    await req('DELETE', `/api/v1/posts/${id}`, { cookie: member.cookie });
  }
  if (hidden.json?.id) await req('DELETE', `/api/v1/circles/${hidden.json.id}`, { cookie: member.cookie });

  const summary = {
    generatedAt: new Date().toISOString(),
    totals: {
      pass: results.filter((r) => r.status === 'PASS').length,
      fail: results.filter((r) => r.status === 'FAIL').length,
      blocked: results.filter((r) => r.status === 'BLOCKED').length,
    },
    results,
  };
  writeFileSync(join(dirname(fileURLToPath(import.meta.url)), 'deep-regression-results.json'), JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary.totals));
  for (const row of results.filter((r) => r.status !== 'PASS')) console.log(`${row.status} ${row.id} ${row.name} :: ${row.detail}`);
  if (summary.totals.fail) process.exitCode = 1;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
