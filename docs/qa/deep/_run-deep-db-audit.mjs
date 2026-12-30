/**
 * Read-only local DB integrity inspection. Run from apps/api so Prisma resolves.
 */
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const findings = [];

function rec(id, name, status, detail) {
  findings.push({ id, name, status, detail });
}

async function main() {
  const disposable = await prisma.user.findUnique({
    where: { email: 'disposable@notonlyhere.local' },
    select: { id: true, status: true, deletedAt: true, emailVerifiedAt: true },
  });
  rec('DB-USER-DISP', 'disposable account status', disposable?.status === 'ACTIVE' ? 'PASS' : 'FAIL', disposable);

  const anonLeak = await prisma.post.count({ where: { isAnonymous: true, authorUserId: { not: null } } });
  rec('DB-ANON-POST', 'anonymous posts have null authorUserId', anonLeak === 0 ? 'PASS' : 'FAIL', { count: anonLeak });
  const anonMissing = await prisma.post.count({
    where: { isAnonymous: true, anonymousAuthor: null, status: 'ACTIVE' },
  });
  rec('DB-ANON-MAP', 'active anonymous posts have author map', anonMissing === 0 ? 'PASS' : 'FAIL', { count: anonMissing });
  const namedNull = await prisma.post.count({ where: { isAnonymous: false, authorUserId: null, status: 'ACTIVE' } });
  rec('DB-NAMED-AUTHOR', 'active named posts have authorUserId', namedNull === 0 ? 'PASS' : 'FAIL', { count: namedNull });

  const circles = await prisma.circle.findMany({ select: { id: true, name: true, memberCount: true, status: true } });
  const mismatches = [];
  for (const circle of circles) {
    const actual = await prisma.circleMember.count({ where: { circleId: circle.id, status: 'ACTIVE' } });
    if (actual !== circle.memberCount) mismatches.push({ id: circle.id, name: circle.name, stored: circle.memberCount, actual, status: circle.status });
  }
  rec('DB-CIRCLE-COUNT', 'circle.memberCount matches ACTIVE members', mismatches.length === 0 ? 'PASS' : 'FAIL', mismatches.slice(0, 20));

  const orphanComments = await prisma.$queryRaw`
    SELECT COUNT(*)::int AS count FROM comments c
    LEFT JOIN posts p ON p.id = c.post_id
    WHERE p.id IS NULL`;
  rec('DB-ORPHAN-CMT', 'no orphan comments', orphanComments[0].count === 0 ? 'PASS' : 'FAIL', orphanComments[0]);

  const orphanReactions = await prisma.$queryRaw`
    SELECT COUNT(*)::int AS count FROM post_reactions r
    LEFT JOIN posts p ON p.id = r.post_id
    WHERE p.id IS NULL`;
  rec('DB-ORPHAN-REACT', 'no orphan post reactions', orphanReactions[0].count === 0 ? 'PASS' : 'FAIL', orphanReactions[0]);

  const dupReactions = await prisma.$queryRaw`
    SELECT COUNT(*)::int AS count FROM (
      SELECT post_id, user_id FROM post_reactions GROUP BY post_id, user_id HAVING COUNT(*) > 1
    ) t`;
  rec('DB-DUP-REACT', 'no duplicate post reactions', dupReactions[0].count === 0 ? 'PASS' : 'FAIL', dupReactions[0]);

  const dupBookmarks = await prisma.$queryRaw`
    SELECT COUNT(*)::int AS count FROM (
      SELECT user_id, post_id FROM post_bookmarks GROUP BY user_id, post_id HAVING COUNT(*) > 1
    ) t`;
  rec('DB-DUP-BM', 'no duplicate bookmarks', dupBookmarks[0].count === 0 ? 'PASS' : 'FAIL', dupBookmarks[0]);

  const deadUnknown = await prisma.outboxEvent.groupBy({
    by: ['eventType', 'status'],
    _count: { _all: true },
    where: { eventType: { in: ['circle.membership_requested', 'circle.invite_received'] } },
  });
  rec(
    'DB-OUTBOX-CIRCLE',
    'circle outbox events handled or pending',
    deadUnknown.some((r) => r.status === 'DEAD') ? 'FAIL' : deadUnknown.length ? 'INFO' : 'PASS',
    deadUnknown,
  );

  const deadAll = await prisma.outboxEvent.groupBy({
    by: ['eventType', 'status', 'lastErrorCode'],
    _count: { _all: true },
    where: { status: 'DEAD' },
  });
  rec('DB-OUTBOX-DEAD', 'dead outbox inventory', deadAll.length ? 'INFO' : 'PASS', deadAll);

  const pendingStuck = await prisma.outboxEvent.count({
    where: { status: 'PROCESSING', lockedAt: { lt: new Date(Date.now() - 10 * 60 * 1000) } },
  });
  rec('DB-OUTBOX-STUCK', 'no long-stuck PROCESSING outbox rows', pendingStuck === 0 ? 'PASS' : 'FAIL', { pendingStuck });

  const sessionsExpiredActive = await prisma.session.count({
    where: { revokedAt: null, expiresAt: { lt: new Date() } },
  });
  rec('DB-SESS-EXP', 'expired sessions inventory', 'INFO', { sessionsExpiredActive });

  const deletedPostsActiveComments = await prisma.comment.count({
    where: { status: 'ACTIVE', post: { status: 'DELETED' } },
  });
  rec(
    'DB-CMT-ON-DELETED',
    'active comments remaining on deleted posts',
    deletedPostsActiveComments === 0 ? 'PASS' : 'INFO',
    { deletedPostsActiveComments },
  );

  const commentReactions = await prisma.commentReaction.count();
  rec('DB-CMT-REACT', 'comment_reactions row count (schema unused by API)', 'INFO', { commentReactions });

  const paid = await prisma.resource.findMany({
    where: { access: 'PAID_ONCE', status: 'PUBLISHED' },
    select: { id: true, slug: true, title: true },
  });
  rec('DB-PAID', 'published paid resources', 'INFO', paid);

  const entitlements = await prisma.resourceEntitlement.count({ where: { revokedAt: null } });
  rec('DB-ENT', 'active resource entitlements', 'INFO', { entitlements });

  const wellnessPlain = await prisma.$queryRaw`
    SELECT COUNT(*)::int AS count FROM wellness_checkins
    WHERE note_ciphertext IS NOT NULL AND note_nonce IS NULL`;
  rec('DB-WELL-NONCE', 'encrypted notes have nonce', wellnessPlain[0].count === 0 ? 'PASS' : 'FAIL', wellnessPlain[0]);

  const donationsNoPublic = await prisma.$queryRaw`SELECT COUNT(*)::int AS count FROM donations WHERE public_id IS NULL`;
  rec('DB-DON-PUBLIC', 'donations have publicId', donationsNoPublic[0].count === 0 ? 'PASS' : 'FAIL', donationsNoPublic[0]);

  const users = await prisma.user.groupBy({ by: ['status'], _count: { _all: true } });
  rec('DB-USERS', 'user status counts', 'INFO', users);

  const leftoverPosts = await prisma.post.count({ where: { body: { contains: 'DEEP-AUDIT-' }, status: 'ACTIVE' } });
  rec('DB-CLEAN-POSTS', 'deep-audit posts cleaned up', leftoverPosts === 0 ? 'PASS' : 'INFO', { leftoverPosts });
  const leftoverCircles = await prisma.circle.count({ where: { name: { contains: 'DEEP-' }, status: 'ACTIVE' } });
  rec('DB-CLEAN-CIRCLES', 'deep-audit circles archived', leftoverCircles === 0 ? 'PASS' : 'INFO', { leftoverCircles });

  const models = [
    'user', 'credential', 'profile', 'session', 'sessionFamily', 'post', 'comment', 'circle', 'circleMember',
    'conversation', 'message', 'notification', 'wellnessCheckin', 'event', 'resource', 'donation', 'blogPost',
    'story', 'mediaAsset', 'outboxEvent', 'analyticsEvent', 'contentReport', 'aiConversation',
  ];
  const counts = {};
  for (const model of models) counts[model] = await prisma[model].count();
  rec('DB-COUNTS', 'core model counts', 'INFO', counts);

  const summary = {
    generatedAt: new Date().toISOString(),
    totals: {
      pass: findings.filter((f) => f.status === 'PASS').length,
      fail: findings.filter((f) => f.status === 'FAIL').length,
      info: findings.filter((f) => f.status === 'INFO').length,
    },
    findings,
  };
  const out = join(dirname(fileURLToPath(import.meta.url)), 'deep-db-results.json');
  writeFileSync(out, JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary.totals));
  for (const row of findings.filter((f) => f.status === 'FAIL')) console.log(`FAIL ${row.id} ${row.name} :: ${JSON.stringify(row.detail)}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
