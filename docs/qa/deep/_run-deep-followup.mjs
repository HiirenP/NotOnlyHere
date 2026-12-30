/**
 * Follow-up deep tests that the first inventory pass blocked or mis-specified.
 */
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const API = 'http://localhost:3001';
const PASS = 'Demo1234!';
const TAG = `DEEP-FU-${Date.now()}`;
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
  return { ...res, cookie: cookiesFrom(res) };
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
  const jordan = await login('jordan@notonlyhere.local');
  rec('FU-LOGIN', 'relogin seed users', member.cookie && member2.cookie && admin.cookie ? 'PASS' : 'FAIL', '');

  const invalidJoin = await req('POST', '/api/v1/circles', {
    cookie: member.cookie,
    body: { name: `${TAG} badjoin`, description: 'd', guidelines: 'g', visibility: 'HIDDEN', joinPolicy: 'INVITE' },
  });
  rec('FU-CIR-ENUM', 'invalid circle joinPolicy returns 4xx not 500', invalidJoin.status >= 400 && invalidJoin.status < 500 ? 'PASS' : 'FAIL', invalidJoin.status);

  const hidden = await req('POST', '/api/v1/circles', {
    cookie: member.cookie,
    body: { name: `${TAG} Hidden Circle`, description: `${TAG} hidden-desc`, guidelines: 'Be kind', visibility: 'HIDDEN', joinPolicy: 'PRIVATE' },
  });
  rec('FU-CIR-001', 'create hidden private-join circle', hidden.status < 300 ? 'PASS' : 'FAIL', `${hidden.status} ${hidden.text.slice(0, 140)}`);

  if (hidden.json?.id) {
    const get = await req('GET', `/api/v1/circles/${hidden.json.id}`, { cookie: member2.cookie });
    rec('FU-CIR-002', 'non-member hidden circle detail 404', get.status === 404 ? 'PASS' : 'FAIL', get.status);
    const dir = await req('GET', '/api/v1/circles', { cookie: member2.cookie });
    rec('FU-CIR-003', 'hidden omitted from unfiltered directory', (dir.json?.items ?? []).some((c) => c.id === hidden.json.id) ? 'FAIL' : 'PASS', '');
    const search = await req('GET', `/api/v1/circles?q=${encodeURIComponent(TAG)}`, { cookie: member2.cookie });
    const hit = (search.json?.items ?? []).find((c) => c.id === hidden.json.id);
    rec('FU-CIR-004', 'hidden omitted from directory search', hit ? 'FAIL' : 'PASS', JSON.stringify((search.json?.items ?? []).map((c) => ({ id: c.id, name: c.name, visibility: c.visibility }))));

    const post = await req('POST', '/api/v1/posts', {
      cookie: member.cookie,
      body: { body: `${TAG} circle-secret-post`, visibility: 'MEMBERS', circleId: hidden.json.id },
    });
    rec('FU-CIR-005', 'circle member can post', post.status < 300 ? 'PASS' : 'FAIL', post.status);
    if (post.json?.id) {
      const leak = await req('GET', `/api/v1/posts/${post.json.id}`, { cookie: member2.cookie });
      rec('FU-CIR-006', 'non-member cannot GET circle post by id', leak.status === 404 ? 'PASS' : 'FAIL', `${leak.status} ${leak.json?.body ?? ''}`);
      const comments = await req('GET', `/api/v1/posts/${post.json.id}/comments`, { cookie: member2.cookie });
      rec('FU-CIR-007', 'non-member cannot list circle comments', comments.status === 404 ? 'PASS' : 'FAIL', comments.status);
      const write = await req('POST', `/api/v1/posts/${post.json.id}/comments`, { cookie: member2.cookie, body: { body: 'outsider' } });
      rec('FU-CIR-008', 'non-member cannot comment on circle post', write.status >= 400 ? 'PASS' : 'FAIL', write.status);
      const react = await req('PUT', `/api/v1/posts/${post.json.id}/reactions/SUPPORT`, { cookie: member2.cookie });
      rec('FU-CIR-009', 'non-member cannot react to circle post', react.status >= 400 ? 'PASS' : 'FAIL', react.status);
      const bm = await req('PUT', `/api/v1/posts/${post.json.id}/bookmark`, { cookie: member2.cookie });
      rec('FU-CIR-010', 'non-member cannot bookmark circle post', bm.status >= 400 ? 'PASS' : 'FAIL', bm.status);
      const s = await req('GET', `/api/v1/feed/search?q=${encodeURIComponent(`${TAG} circle-secret-post`)}`, { cookie: member2.cookie });
      rec('FU-CIR-011', 'circle post hidden from global search', (s.json?.items ?? []).some((p) => p.id === post.json.id) ? 'FAIL' : 'PASS', `hits=${s.json?.items?.length ?? 0}`);
      await req('DELETE', `/api/v1/posts/${post.json.id}`, { cookie: member.cookie });
    }

    const mediaId = await uploadPng(member.cookie);
    const imgPost = await req('POST', '/api/v1/posts', {
      cookie: member.cookie,
      body: { body: `${TAG} circle image`, visibility: 'MEMBERS', circleId: hidden.json.id, media: [{ mediaId, position: 0 }] },
    });
    const mediaLeak = await req('GET', `/api/v1/media/${mediaId}/file`, { cookie: member2.cookie });
    rec('FU-MED-CIR', 'non-member cannot read circle post image', [403, 404].includes(mediaLeak.status) ? 'PASS' : 'FAIL', mediaLeak.status);
    if (imgPost.json?.id) await req('DELETE', `/api/v1/posts/${imgPost.json.id}`, { cookie: member.cookie });

    const join = await req('POST', `/api/v1/circles/${hidden.json.id}/membership`, { cookie: member2.cookie });
    rec('FU-CIR-012', 'cannot join PRIVATE joinPolicy circle', join.status >= 400 ? 'PASS' : 'FAIL', join.status);
    await req('DELETE', `/api/v1/circles/${hidden.json.id}`, { cookie: member.cookie });
  }

  const publicPost = await req('POST', '/api/v1/posts', {
    cookie: member.cookie,
    body: { body: `${TAG} public visibility`, visibility: 'PUBLIC' },
  });
  rec('FU-POST-PUBLIC', 'PUBLIC visibility accepted by API', publicPost.status < 300 ? 'PASS' : 'FAIL', publicPost.status);
  const unauthPublic = publicPost.json?.id ? await req('GET', `/api/v1/posts/${publicPost.json.id}`) : { status: 0 };
  rec('FU-POST-PUBLIC-UNAUTH', 'PUBLIC post still requires auth', unauthPublic.status === 401 ? 'PASS' : 'FAIL', unauthPublic.status);
  if (publicPost.json?.id) await req('DELETE', `/api/v1/posts/${publicPost.json.id}`, { cookie: member.cookie });

  const donUnknown = await req('GET', '/api/v1/donations/00000000-0000-4000-8000-000000000099/status');
  rec('FU-DON-404', 'unknown donation uuid status', donUnknown.status === 404 ? 'PASS' : 'FAIL', donUnknown.status);

  const analytics = await req('POST', '/api/v1/analytics/events', {
    cookie: member.cookie,
    body: {
      dedupId: crypto.randomUUID(),
      eventKey: 'page.view',
      eventVersion: 1,
      occurredAt: new Date().toISOString(),
      source: 'web',
      properties: { path: '/app/feed' },
    },
  });
  rec('FU-ANL', 'valid page.view ingest', analytics.status < 300 ? 'PASS' : 'FAIL', `${analytics.status} ${analytics.text.slice(0, 140)}`);

  const beacon = await req('POST', '/api/v1/analytics/events', {
    body: {
      dedupId: crypto.randomUUID(),
      eventKey: 'page.view',
      eventVersion: 1,
      occurredAt: new Date().toISOString(),
      source: 'web',
      properties: { path: '/login' },
      anonymousId: crypto.randomUUID(),
    },
  });
  rec('FU-ANL-ANON', 'anonymous page.view ingest', beacon.status < 300 ? 'PASS' : 'FAIL', `${beacon.status} ${beacon.text.slice(0, 120)}`);

  const convos = await req('GET', '/api/v1/conversations', { cookie: member.cookie });
  const list = Array.isArray(convos.json) ? convos.json : convos.json?.items ?? [];
  rec('FU-MSG-LIST', 'conversations list shape', convos.status === 200 ? 'PASS' : 'FAIL', `count=${list.length} array=${Array.isArray(convos.json)}`);
  const convoId = list[0]?.id;
  if (convoId) {
    const own = await req('GET', `/api/v1/conversations/${convoId}/messages`, { cookie: member.cookie });
    rec('FU-MSG-OWN', 'participant lists messages', own.status === 200 ? 'PASS' : 'FAIL', own.status);
    const outsider = await req('GET', `/api/v1/conversations/${convoId}/messages`, { cookie: member2.cookie });
    rec('FU-MSG-IDOR', 'non-participant cannot list messages', [403, 404].includes(outsider.status) ? 'PASS' : 'FAIL', outsider.status);
    const send1 = await req('POST', `/api/v1/conversations/${convoId}/messages`, {
      cookie: member.cookie, body: { body: `${TAG} ping`, clientMessageId: `${TAG}-c1` },
    });
    const send2 = await req('POST', `/api/v1/conversations/${convoId}/messages`, {
      cookie: member.cookie, body: { body: `${TAG} ping`, clientMessageId: `${TAG}-c1` },
    });
    rec('FU-MSG-IDEMP', 'clientMessageId idempotent', send1.json?.id && send1.json.id === send2.json?.id ? 'PASS' : 'FAIL', `${send1.json?.id}/${send2.json?.id}`);
  }

  if (jordan.cookie) {
    const jordanAcct = await req('GET', '/api/v1/account', { cookie: jordan.cookie });
    const created = await req('POST', '/api/v1/conversations', { cookie: member.cookie, body: { userId: jordanAcct.json.id } });
    rec('FU-MSG-CREATE', 'connected users can open conversation', created.status < 300 ? 'PASS' : 'FAIL', created.status);
    const member2Acct = await req('GET', '/api/v1/account', { cookie: member2.cookie });
    const blocked = await req('POST', '/api/v1/conversations', { cookie: member.cookie, body: { userId: member2Acct.json.id } });
    rec('FU-MSG-NOTCONN', 'unconnected users cannot DM', blocked.status >= 400 ? 'PASS' : 'FAIL', blocked.status);
  }

  const prefsNo = await req('GET', '/api/v1/ai/preferences', { cookie: member.cookie });
  rec('FU-AI-PREF', 'preferences require personalization consent', prefsNo.status === 403 ? 'PASS' : 'INFO', prefsNo.status);

  const previewBad = await req('POST', '/api/v1/link-previews', { cookie: member.cookie, body: { url: 'http://localhost/secret' } });
  rec('FU-LINK-SSRF', 'link preview rejects localhost/http', previewBad.status >= 400 ? 'PASS' : 'FAIL', previewBad.status);
  const previewOk = await req('POST', '/api/v1/link-previews', { cookie: member.cookie, body: { url: 'https://example.com' } });
  rec('FU-LINK-OK', 'https preview accepted', previewOk.status < 300 ? 'PASS' : 'FAIL', `${previewOk.status} ${previewOk.text.slice(0, 80)}`);

  const forgotKnown = await req('POST', '/api/v1/auth/password/forgot', { body: { email: 'demo@notonlyhere.local' } });
  const forgotUnknown = await req('POST', '/api/v1/auth/password/forgot', { body: { email: 'nobody-deep@example.com' } });
  rec(
    'FU-AUTH-ENUM',
    'forgot password does not enumerate accounts',
    forgotKnown.status === forgotUnknown.status && forgotKnown.json?.message === forgotUnknown.json?.message ? 'PASS' : 'FAIL',
    `${forgotKnown.status}/${forgotUnknown.status}`,
  );

  const registerWeak = await req('POST', '/api/v1/auth/register', {
    body: { email: `deep-${Date.now()}@example.com`, password: 'short', username: `d${Date.now()}`.slice(0, 12), displayName: 'Deep' },
  });
  rec('FU-REG-WEAK', 'weak password rejected', registerWeak.status >= 400 ? 'PASS' : 'FAIL', registerWeak.status);

  const post = await req('POST', '/api/v1/posts', { cookie: member.cookie, body: { body: `${TAG} bookmark race`, visibility: 'MEMBERS' } });
  if (post.json?.id) {
    const races = await Promise.all(Array.from({ length: 5 }, () => req('PUT', `/api/v1/posts/${post.json.id}/bookmark`, { cookie: member2.cookie })));
    rec('FU-BM-RACE', 'concurrent bookmarks do not 500', races.every((r) => r.status < 500) ? 'PASS' : 'FAIL', races.map((r) => r.status).join(','));
    await req('DELETE', `/api/v1/posts/${post.json.id}/bookmark`, { cookie: member2.cookie });
    await req('DELETE', `/api/v1/posts/${post.json.id}`, { cookie: member.cookie });
  }

  const deleted = await req('POST', '/api/v1/posts', { cookie: member.cookie, body: { body: `${TAG} to-delete`, visibility: 'MEMBERS' } });
  if (deleted.json?.id) {
    await req('DELETE', `/api/v1/posts/${deleted.json.id}`, { cookie: member.cookie });
    const after = await req('GET', `/api/v1/posts/${deleted.json.id}`, { cookie: member2.cookie });
    rec('FU-DEL-POST', 'deleted post not readable', after.status === 404 ? 'PASS' : 'FAIL', after.status);
    const commentAfter = await req('POST', `/api/v1/posts/${deleted.json.id}/comments`, { cookie: member2.cookie, body: { body: 'late' } });
    rec('FU-DEL-CMT', 'cannot comment on deleted post', commentAfter.status >= 400 ? 'PASS' : 'FAIL', commentAfter.status);
  }

  const onlyMe = await req('POST', '/api/v1/posts', { cookie: member.cookie, body: { body: `${TAG} onlyme search`, visibility: 'ONLY_ME' } });
  const searchOnly = await req('GET', `/api/v1/feed/search?q=${encodeURIComponent(`${TAG} onlyme search`)}`, { cookie: member2.cookie });
  rec('FU-SEARCH-ONLYME', 'ONLY_ME post omitted from other member search', (searchOnly.json?.items ?? []).some((p) => p.id === onlyMe.json?.id) ? 'FAIL' : 'PASS', '');
  if (onlyMe.json?.id) await req('DELETE', `/api/v1/posts/${onlyMe.json.id}`, { cookie: member.cookie });

  const connections = await req('GET', '/api/v1/profiles/demo/activity', { cookie: member2.cookie });
  rec('FU-ACT', 'activity feed readable', connections.status < 500 ? 'PASS' : 'FAIL', connections.status);

  const oauthApple = await req('GET', '/api/v1/auth/oauth/apple/start');
  rec('FU-OAUTH-APPLE', 'apple oauth start handled', oauthApple.status < 500 ? 'PASS' : 'FAIL', oauthApple.status);

  const memberAdminExport = await req('POST', '/api/v1/admin/analytics/exports', { cookie: member.cookie, body: { metric: 'dau' } });
  rec('FU-ANL-EXPORT', 'member cannot export analytics', memberAdminExport.status === 403 ? 'PASS' : 'FAIL', memberAdminExport.status);

  const reveal = await req('POST', '/api/v1/admin/anonymous-authors/post/00000000-0000-4000-8000-000000000099/reveal', {
    cookie: member.cookie, body: { reason: 'deep' },
  });
  rec('FU-REVEAL-MEMBER', 'member cannot reveal anonymous author', reveal.status === 403 ? 'PASS' : 'FAIL', reveal.status);

  const refundPerm = await req('POST', '/api/v1/admin/donations/00000000-0000-4000-8000-000000000099/refund', { cookie: admin.cookie });
  rec('FU-REFUND-ADMIN', 'admin refund unknown id handled', refundPerm.status < 500 ? 'PASS' : 'FAIL', refundPerm.status);

  const paid = await req('POST', '/api/v1/resources', {
    cookie: admin.cookie,
    body: {
      title: `${TAG} paid`,
      summary: 'paid',
      kind: 'ARTICLE',
      access: 'PAID_ONCE',
      bodyPlain: 'paid-body-secret',
      priceMinor: 700,
      currency: 'USD',
      status: 'PUBLISHED',
    },
  });
  rec('FU-PAID-CREATE', 'create paid resource', paid.status < 300 ? 'PASS' : 'FAIL', paid.status);

  const purchase = paid.json?.id
    ? await req('POST', `/api/v1/resources/${paid.json.id}/purchase-session`, { cookie: member.cookie, body: { idempotencyKey: `${TAG}-buy` } })
    : { status: 0, text: '' };
  rec('FU-PAID-BUY', 'purchase session local', purchase.status < 500 ? 'PASS' : 'FAIL', `${purchase.status} ${String(purchase.text).slice(0, 120)}`);

  const out = join(dirname(fileURLToPath(import.meta.url)), 'deep-followup-results.json');
  const summary = {
    generatedAt: new Date().toISOString(),
    totals: {
      pass: results.filter((r) => r.status === 'PASS').length,
      fail: results.filter((r) => r.status === 'FAIL').length,
      info: results.filter((r) => r.status === 'INFO').length,
      blocked: results.filter((r) => r.status === 'BLOCKED').length,
    },
    paidResourceId: paid.json?.id ?? null,
    results,
  };
  writeFileSync(out, JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary.totals));
  for (const row of results.filter((r) => r.status === 'FAIL')) console.log(`FAIL ${row.id} ${row.name} :: ${row.detail}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
