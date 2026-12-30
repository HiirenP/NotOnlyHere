/**
 * Live follow-up for hypotheses raised by the static explore reviews.
 * Local seeded accounts only. Restores blocks/mutes/connections it creates.
 */
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const API = 'http://localhost:3001';
const WEB = 'http://localhost:3000';
const PASS = 'Demo1234!';
const TAG = `DEEP-AG-${Date.now()}`;
const results = [];

function rec(id, name, status, detail) {
  results.push({ id, name, status, detail: String(detail ?? '') });
}
function csrfFrom(cookie) {
  return cookie?.split(';').map((p) => p.trim()).find((p) => p.startsWith('noh_csrf='))?.slice(9) ?? '';
}
async function req(method, path, { cookie, body, base } = {}) {
  const mutating = !['GET', 'HEAD'].includes(method);
  const res = await fetch(`${base ?? API}${path}`, {
    method,
    headers: {
      ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
      ...(cookie ? { cookie } : {}),
      ...(cookie && mutating ? { 'x-csrf-token': csrfFrom(cookie) } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    redirect: 'manual',
  });
  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { json = null; }
  return { status: res.status, json, text, setCookie: res.headers.getSetCookie?.() ?? [] };
}
function cookiesFrom(res) {
  return res.setCookie.map((c) => c.split(';')[0]).join('; ');
}
async function login(email) {
  const res = await req('POST', '/api/v1/auth/login', { body: { email, password: PASS } });
  return { cookie: cookiesFrom(res), status: res.status };
}

async function main() {
  const member = await login('demo@notonlyhere.local');
  const member2 = await login('member2@notonlyhere.local');
  const admin = await login('admin@notonlyhere.local');
  const jordan = await login('jordan@notonlyhere.local');
  const analyst = await login('analyst@notonlyhere.local');
  rec('AG-LOGIN', 'seed logins including analyst', member.cookie && member2.cookie && admin.cookie ? 'PASS' : 'FAIL', `analyst=${analyst.status}`);

  const demoAcct = await req('GET', '/api/v1/account', { cookie: member.cookie });
  const m2Acct = await req('GET', '/api/v1/account', { cookie: member2.cookie });
  const jordanAcct = jordan.cookie ? await req('GET', '/api/v1/account', { cookie: jordan.cookie }) : { json: null };

  const anonOnly = await req('POST', '/api/v1/posts', {
    cookie: member.cookie,
    body: { body: `${TAG} anon onlyme`, visibility: 'ONLY_ME', isAnonymous: true },
  });
  rec('AG-ANON-CREATE', 'create anonymous ONLY_ME post', anonOnly.status < 300 ? 'PASS' : 'FAIL', `${anonOnly.status} ${anonOnly.text.slice(0, 120)}`);
  if (anonOnly.json?.id) {
    const authorGet = await req('GET', `/api/v1/posts/${anonOnly.json.id}`, { cookie: member.cookie });
    rec('AG-ANON-GET', 'author can GET own anonymous ONLY_ME post', authorGet.status === 200 ? 'PASS' : 'FAIL', authorGet.status);
    const authorCmt = await req('POST', `/api/v1/posts/${anonOnly.json.id}/comments`, { cookie: member.cookie, body: { body: 'author comment' } });
    rec('AG-ANON-CMT', 'author can comment on own anonymous ONLY_ME post', authorCmt.status < 300 ? 'PASS' : 'FAIL', authorCmt.status);
    const authorReact = await req('PUT', `/api/v1/posts/${anonOnly.json.id}/reactions/SUPPORT`, { cookie: member.cookie });
    rec('AG-ANON-REACT', 'author can react to own anonymous ONLY_ME post', authorReact.status < 300 ? 'PASS' : 'FAIL', authorReact.status);
    const authorBm = await req('PUT', `/api/v1/posts/${anonOnly.json.id}/bookmark`, { cookie: member.cookie });
    rec('AG-ANON-BM', 'author can bookmark own anonymous ONLY_ME post', authorBm.status < 300 ? 'PASS' : 'FAIL', authorBm.status);
  }

  const anonMembers = await req('POST', '/api/v1/posts', {
    cookie: member.cookie,
    body: { body: `${TAG} anon members`, visibility: 'MEMBERS', isAnonymous: true },
  });
  if (anonMembers.json?.id && m2Acct.json?.id) {
    const blocked = await req('POST', '/api/v1/blocks', { cookie: member2.cookie, body: { userId: demoAcct.json.id } });
    rec('AG-BLOCK', 'member2 blocks demo', blocked.status < 300 ? 'PASS' : 'FAIL', blocked.status);
    const hiddenNamed = await req('GET', `/api/v1/feed/search?q=${encodeURIComponent(`${TAG} anon members`)}`, { cookie: member2.cookie });
    const stillVisible = (hiddenNamed.json?.items ?? []).some((p) => p.id === anonMembers.json.id);
    rec('AG-BLOCK-FEED', 'blocked viewer search hides anonymous post when mapping loaded', stillVisible ? 'FAIL' : 'PASS', `visible=${stillVisible}`);
    const cmt = await req('POST', `/api/v1/posts/${anonMembers.json.id}/comments`, { cookie: member2.cookie, body: { body: `${TAG} blocked comment` } });
    rec('AG-BLOCK-CMT', 'blocked viewer cannot comment on anonymous MEMBERS post', cmt.status >= 400 ? 'PASS' : 'FAIL', cmt.status);
    const react = await req('PUT', `/api/v1/posts/${anonMembers.json.id}/reactions/HUG`, { cookie: member2.cookie });
    rec('AG-BLOCK-REACT', 'blocked viewer cannot react to anonymous MEMBERS post', react.status >= 400 ? 'PASS' : 'FAIL', react.status);
    await req('DELETE', `/api/v1/blocks/${demoAcct.json.id}`, { cookie: member2.cookie });
  }

  const onlyMe = await req('POST', '/api/v1/posts', {
    cookie: member.cookie,
    body: { body: `${TAG} report onlyme`, visibility: 'ONLY_ME' },
  });
  const reportHidden = onlyMe.json?.id
    ? await req('POST', '/api/v1/reports', { cookie: member2.cookie, body: { targetType: 'post', targetId: onlyMe.json.id, reason: 'SPAM' } })
    : { status: 0 };
  rec('AG-REPORT-ORACLE', 'cannot report ONLY_ME post the reporter cannot view', reportHidden.status >= 400 ? 'PASS' : 'FAIL', reportHidden.status);
  const reportMissing = await req('POST', '/api/v1/reports', {
    cookie: member2.cookie,
    body: { targetType: 'post', targetId: '00000000-0000-4000-8000-000000000099', reason: 'SPAM' },
  });
  rec('AG-REPORT-MISSING', 'missing report target 404', reportMissing.status === 404 ? 'PASS' : 'FAIL', reportMissing.status);

  const circle = await req('POST', '/api/v1/circles', {
    cookie: member.cookie,
    body: { name: `${TAG} mute circle`, description: 'd', guidelines: 'g', visibility: 'PUBLIC', joinPolicy: 'OPEN' },
  });
  rec('AG-CIRCLE', 'create open circle', circle.status < 300 ? 'PASS' : 'FAIL', circle.status);
  if (circle.json?.id) {
    await req('POST', `/api/v1/circles/${circle.json.id}/membership`, { cookie: member2.cookie });
    const circlePost = await req('POST', '/api/v1/posts', {
      cookie: member.cookie,
      body: { body: `${TAG} circle named`, visibility: 'MEMBERS', circleId: circle.json.id },
    });
    const profilePosts = await req('GET', '/api/v1/profiles/demo/posts', { cookie: member2.cookie });
    const onProfile = (profilePosts.json?.items ?? []).some((p) => p.id === circlePost.json?.id);
    rec('AG-PROFILE-CIRCLE', 'non-member profile list omits circle posts they should not see', onProfile ? 'FAIL' : 'PASS', `found=${onProfile} status=${profilePosts.status}`);

    const mute = await req('PUT', `/api/v1/circles/${circle.json.id}/mutes/${m2Acct.json.id}`, {
      cookie: member.cookie, body: { reason: 'deep mute' },
    });
    rec('AG-MUTE', 'circle admin mutes member2', mute.status < 300 ? 'PASS' : 'FAIL', `${mute.status} ${mute.text.slice(0, 80)}`);
    const mutedPost = await req('POST', '/api/v1/posts', {
      cookie: member2.cookie,
      body: { body: `${TAG} muted post`, visibility: 'MEMBERS', circleId: circle.json.id },
    });
    rec('AG-MUTE-POST', 'muted member cannot create circle post', mutedPost.status >= 400 ? 'PASS' : 'FAIL', mutedPost.status);
    const mutedCmt = circlePost.json?.id
      ? await req('POST', `/api/v1/posts/${circlePost.json.id}/comments`, { cookie: member2.cookie, body: { body: `${TAG} muted comment` } })
      : { status: 0 };
    rec('AG-MUTE-CMT', 'muted member cannot comment on circle post', mutedCmt.status >= 400 ? 'PASS' : 'FAIL', mutedCmt.status);
    await req('DELETE', `/api/v1/circles/${circle.json.id}/mutes/${m2Acct.json.id}`, { cookie: member.cookie });
    if (circlePost.json?.id) await req('DELETE', `/api/v1/posts/${circlePost.json.id}`, { cookie: member.cookie });
    await req('DELETE', `/api/v1/circles/${circle.json.id}`, { cookie: member.cookie });
  }

  if (jordan.cookie && jordanAcct.json?.id) {
    const convo = await req('POST', '/api/v1/conversations', { cookie: member.cookie, body: { userId: jordanAcct.json.id } });
    await req('POST', '/api/v1/blocks', { cookie: member.cookie, body: { userId: jordanAcct.json.id } });
    const sendAfterBlock = await req('POST', `/api/v1/conversations/${convo.json.id}/messages`, {
      cookie: member.cookie,
      body: { body: `${TAG} after block`, clientMessageId: crypto.randomUUID() },
    });
    rec('AG-DM-BLOCK', 'cannot send DM after block', sendAfterBlock.status >= 400 ? 'PASS' : 'FAIL', sendAfterBlock.status);
    await req('DELETE', `/api/v1/blocks/${jordanAcct.json.id}`, { cookie: member.cookie });
    const reconnect = await req('POST', '/api/v1/connections/requests', { cookie: member.cookie, body: { username: 'jordanl' } });
    const incoming = await req('GET', '/api/v1/connections', { cookie: jordan.cookie });
    const pending = (Array.isArray(incoming.json) ? incoming.json : incoming.json?.items ?? []).find?.((c) => c.status === 'PENDING' || c.requester?.username === 'demo' || c.otherUser?.username === 'demo');
    rec('AG-RECONNECT', 'reconnect demo-jordan after block test', reconnect.status < 500 ? 'INFO' : 'FAIL', `${reconnect.status} ${reconnect.text.slice(0, 120)}`);
    if (reconnect.json?.id) {
      await req('POST', `/api/v1/connections/${reconnect.json.id}/accept`, { cookie: jordan.cookie });
    } else if (pending?.id) {
      await req('POST', `/api/v1/connections/${pending.id}/accept`, { cookie: jordan.cookie });
    }
  }

  const sessions = await req('GET', '/api/v1/account/sessions', { cookie: member.cookie });
  const sessionIds = (Array.isArray(sessions.json) ? sessions.json : []).map((s) => s.id);
  const accessId = member.cookie.split(';').map((p) => p.trim()).find((p) => p.startsWith('noh_access='))?.slice(11);
  rec('AG-SESS-ID', 'session list does not echo access cookie ids', sessionIds.includes(accessId) ? 'FAIL' : 'PASS', `echo=${sessionIds.includes(accessId)}`);

  const logoutGet = await req('GET', '/api/auth/logout', { cookie: member.cookie, base: WEB });
  rec('AG-LOGOUT-GET', 'BFF logout is POST-only', logoutGet.status === 405 || logoutGet.status === 404 ? 'PASS' : 'FAIL', logoutGet.status);
  const memberRelog = await login('demo@notonlyhere.local');

  const missing = await req('POST', '/api/v1/auth/register', {
    body: { password: 'Demo1234!', username: `ag${Date.now()}`.slice(0, 12), displayName: 'X', ageConfirmed: true, termsAccepted: true, privacyAccepted: true, guidelinesAccepted: true },
  });
  rec('AG-REG-MISSING', 'register missing email is 4xx not 500', missing.status >= 400 && missing.status < 500 ? 'PASS' : 'FAIL', missing.status);

  const taken = await req('POST', '/api/v1/auth/register', {
    body: {
      email: 'demo@notonlyhere.local',
      password: 'Demo1234!',
      username: `agx${Date.now()}`.slice(0, 12),
      displayName: 'X',
      ageConfirmed: true,
      termsAccepted: true,
      privacyAccepted: true,
      guidelinesAccepted: true,
    },
  });
  rec('AG-REG-ENUM', 'register does not reveal EMAIL_TAKEN', taken.status === 409 ? 'FAIL' : 'PASS', `${taken.status} ${taken.json?.code ?? ''}`);

  const badCursor = await req('GET', '/api/v1/feed/search?q=hello&cursor=not-a-cursor', { cookie: memberRelog.cookie });
  rec('AG-SEARCH-CURSOR', 'invalid search cursor is 4xx not 500', badCursor.status >= 400 && badCursor.status < 500 ? 'PASS' : 'FAIL', badCursor.status);

  const longPost = await req('POST', '/api/v1/posts', { cookie: memberRelog.cookie, body: { body: `${TAG} long`, visibility: 'MEMBERS' } });
  const longPatch = longPost.json?.id
    ? await req('PATCH', `/api/v1/posts/${longPost.json.id}`, { cookie: memberRelog.cookie, body: { body: 'x'.repeat(5001), version: 1 } })
    : { status: 0 };
  rec('AG-PATCH-MAX', 'post update enforces max body length', longPatch.status >= 400 ? 'PASS' : 'FAIL', longPatch.status);

  const anonCmtPost = await req('POST', '/api/v1/posts', { cookie: memberRelog.cookie, body: { body: `${TAG} for anon comment`, visibility: 'MEMBERS' } });
  const anonCmt = anonCmtPost.json?.id
    ? await req('POST', `/api/v1/posts/${anonCmtPost.json.id}/comments`, { cookie: memberRelog.cookie, body: { body: `${TAG} anon cmt`, isAnonymous: true } })
    : { status: 0, json: null };
  const patched = anonCmt.json?.id
    ? await req('PATCH', `/api/v1/comments/${anonCmt.json.id}`, { cookie: memberRelog.cookie, body: { body: `${TAG} anon cmt edit`, version: anonCmt.json.version ?? 1 } })
    : { status: 0, json: null };
  rec(
    'AG-CMT-LABEL',
    'anonymous comment edit keeps generated display label',
    patched.json?.author?.displayLabel && patched.json.author.displayLabel !== 'Anonymous' ? 'PASS' : 'FAIL',
    JSON.stringify(patched.json?.author ?? patched.status),
  );

  const exportCreate = await req('POST', '/api/v1/admin/analytics/exports', {
    cookie: admin.cookie,
    body: { reportType: 'engagement', idempotencyKey: `${TAG}-exp` },
  });
  rec('AG-EXPORT-CREATE', 'admin creates analytics export', exportCreate.status < 300 ? 'PASS' : 'INFO', `${exportCreate.status} ${exportCreate.text.slice(0, 100)}`);
  if (exportCreate.json?.id && analyst.cookie) {
    const analystGet = await req('GET', `/api/v1/admin/analytics/exports/${exportCreate.json.id}`, { cookie: analyst.cookie });
    rec('AG-EXPORT-ANALYST', 'analyst can read another user export by id', analystGet.status === 200 ? 'INFO' : 'PASS', analystGet.status);
  }

  const inviteCircle = await req('POST', '/api/v1/circles', {
    cookie: memberRelog.cookie,
    body: { name: `${TAG} invite`, description: 'd', guidelines: 'g', visibility: 'PRIVATE', joinPolicy: 'PRIVATE' },
  });
  if (inviteCircle.json?.id && m2Acct.json?.id) {
    const invite = await req('POST', `/api/v1/circles/${inviteCircle.json.id}/invites`, {
      cookie: memberRelog.cookie, body: { inviteeUserId: m2Acct.json.id },
    });
    rec('AG-INVITE', 'create circle invite', invite.status < 300 ? 'PASS' : 'FAIL', `${invite.status} ${invite.text.slice(0, 100)}`);
    await req('DELETE', `/api/v1/circles/${inviteCircle.json.id}`, { cookie: memberRelog.cookie });
  }

  const checkout = await req('POST', '/api/v1/donations/checkout-session', {
    cookie: memberRelog.cookie,
    body: { frequency: 'ONE_TIME', amountMinor: 600, currency: 'USD', idempotencyKey: `${TAG}-don` },
  });
  const sid = checkout.json?.checkoutSessionId;
  const publicId = checkout.json?.publicId;
  if (sid) {
    await fetch(`${API}/api/v1/payments/stripe/webhook`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id: `evt_${TAG}_1`, type: 'checkout.session.completed', created: Math.floor(Date.now() / 1000), data: { object: { id: sid, payment_intent: `pi_dev_${TAG}` } } }),
    });
    const adminList = await req('GET', '/api/v1/admin/donations?limit=50', { cookie: admin.cookie });
    const donation = (adminList.json?.items ?? []).find((d) => d.publicId === publicId);
    const refund = donation?.id
      ? await req('POST', `/api/v1/admin/donations/${donation.id}/refund`, { cookie: admin.cookie })
      : { status: 0, text: 'no donation' };
    rec('AG-REFUND', 'admin refund local donation', refund.status < 300 ? 'PASS' : 'INFO', `${refund.status} ${String(refund.text).slice(0, 100)}`);
    if (refund.status < 300) {
      await fetch(`${API}/api/v1/payments/stripe/webhook`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: `evt_${TAG}_2`, type: 'checkout.session.completed', created: Math.floor(Date.now() / 1000), data: { object: { id: sid, payment_intent: `pi_dev_${TAG}` } } }),
      });
      const status = await req('GET', `/api/v1/donations/${publicId}/status`);
      rec('AG-REFUND-REPLAY', 'replayed checkout webhook does not undo refund', status.json?.status === 'REFUNDED' ? 'PASS' : 'FAIL', status.json?.status);
    } else {
      rec('AG-REFUND-REPLAY', 'replayed checkout webhook does not undo refund', 'BLOCKED', 'refund did not succeed');
    }
  }

  for (const id of [anonOnly.json?.id, anonMembers.json?.id, onlyMe.json?.id, longPost.json?.id, anonCmtPost.json?.id].filter(Boolean)) {
    await req('DELETE', `/api/v1/posts/${id}`, { cookie: memberRelog.cookie });
  }

  const summary = {
    generatedAt: new Date().toISOString(),
    totals: {
      pass: results.filter((r) => r.status === 'PASS').length,
      fail: results.filter((r) => r.status === 'FAIL').length,
      info: results.filter((r) => r.status === 'INFO').length,
      blocked: results.filter((r) => r.status === 'BLOCKED').length,
    },
    results,
  };
  writeFileSync(join(dirname(fileURLToPath(import.meta.url)), 'deep-agent-followup-results.json'), JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary.totals));
  for (const row of results.filter((r) => r.status !== 'PASS')) console.log(`${row.status} ${row.id} ${row.name} :: ${row.detail}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
