import { randomUUID } from 'crypto';
import type { PrismaClient } from '@prisma/client';

export type AdminSeedCtx = {
  now: Date;
  passwordHash: string;
  baseUser: {
    status: 'ACTIVE';
    emailVerifiedAt: Date;
    activatedAt: Date;
    ageAttestedAt: Date;
    termsVersion: string;
    privacyVersion: string;
    communityGuidelinesVersion: string;
    termsAcceptedAt: Date;
    privacyAcceptedAt: Date;
    communityGuidelinesAcceptedAt: Date;
  };
  adminUserId: string;
  demoUserId: string;
  member2UserId: string;
};

const DAY = 24 * 60 * 60 * 1000;

function daysAgo(d: number, now: Date) {
  return new Date(now.getTime() - d * DAY);
}

function dateOnly(d: Date) {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

async function ensurePermission(prisma: PrismaClient, roleKey: string, permission: string) {
  const role = await prisma.adminRole.findUnique({ where: { key: roleKey } });
  if (!role) return;
  await prisma.adminRolePermission.upsert({
    where: { roleId_permission: { roleId: role.id, permission } },
    update: {},
    create: { roleId: role.id, permission },
  });
}

async function upsertStaff(
  prisma: PrismaClient,
  ctx: AdminSeedCtx,
  id: string,
  email: string,
  username: string,
  displayName: string,
  roleKey: string,
) {
  await prisma.user.upsert({
    where: { id },
    update: {
      status: 'ACTIVE',
      isFoundingMember: true,
      onboardingCompletedAt: ctx.now,
      profile: { update: { username, displayName } },
    },
    create: {
      id,
      email,
      isFoundingMember: true,
      onboardingCompletedAt: ctx.now,
      ...ctx.baseUser,
      profile: { create: { username, displayName, bio: `${displayName} (seeded staff)` } },
      credential: { create: { passwordHash: ctx.passwordHash, passwordChangedAt: ctx.now } },
    },
  });
  await prisma.credential.upsert({
    where: { userId: id },
    update: { passwordHash: ctx.passwordHash, passwordChangedAt: ctx.now },
    create: { userId: id, passwordHash: ctx.passwordHash, passwordChangedAt: ctx.now },
  });
  const role = await prisma.adminRole.findUniqueOrThrow({ where: { key: roleKey } });
  await prisma.adminUserRole.upsert({
    where: { userId_roleId: { userId: id, roleId: role.id } },
    update: {},
    create: { userId: id, roleId: role.id },
  });
}

export async function seedAdminDemo(prisma: PrismaClient, ctx: AdminSeedCtx) {
  const { now, adminUserId, demoUserId, member2UserId } = ctx;

  // --- Permissions ---
  const superPerms = [
    'broadcast.create',
    'broadcast.read',
    'migration.read',
    'migration.write',
    'anonymous_identity.reveal',
    'blog.read',
    'blog.write',
    'blog.publish',
    'analytics.read',
    'analytics.export',
    'ai_flags.review',
    'member_reports.review',
    'event.write',
    'resource.write',
  ];
  for (const p of superPerms) await ensurePermission(prisma, 'SUPER_ADMIN', p);
  await ensurePermission(prisma, 'MODERATOR', 'anonymous_identity.reveal');
  await ensurePermission(prisma, 'MODERATOR', 'audit.read');
  await ensurePermission(prisma, 'CONTENT_EDITOR', 'event.write');
  await ensurePermission(prisma, 'STAFF', 'broadcast.create');
  await ensurePermission(prisma, 'STAFF', 'broadcast.read');
  await ensurePermission(prisma, 'ANALYST', 'audit.read');

  // --- Staff team ---
  await upsertStaff(prisma, ctx, '00000000-0000-4000-8000-000000000020', 'moderator@notonlyhere.local', 'modbot', 'Casey Moderator', 'MODERATOR');
  await upsertStaff(prisma, ctx, '00000000-0000-4000-8000-000000000021', 'editor@notonlyhere.local', 'editorbot', 'Riley Editor', 'CONTENT_EDITOR');
  await upsertStaff(prisma, ctx, '00000000-0000-4000-8000-000000000022', 'analyst@notonlyhere.local', 'analystbot', 'Quinn Analyst', 'ANALYST');
  await upsertStaff(prisma, ctx, '00000000-0000-4000-8000-000000000023', 'staff@notonlyhere.local', 'staffbot', 'Drew Staff', 'STAFF');

  // Extra members with varied statuses
  const suspendedId = '00000000-0000-4000-8000-000000000030';
  const bannedId = '00000000-0000-4000-8000-000000000031';
  const pendingId = '00000000-0000-4000-8000-000000000032';
  for (const [id, email, username, displayName, status] of [
    [suspendedId, 'suspended@notonlyhere.local', 'suspendedu', 'Suspended User', 'SUSPENDED'],
    [bannedId, 'banned@notonlyhere.local', 'bannedu', 'Banned User', 'BANNED'],
    [pendingId, 'pending@notonlyhere.local', 'pendingu', 'Pending User', 'PENDING_VERIFICATION'],
  ] as const) {
    await prisma.user.upsert({
      where: { id },
      update: { status },
      create: {
        id,
        email,
        status,
        isFoundingMember: false,
        emailVerifiedAt: status === 'PENDING_VERIFICATION' ? null : now,
        activatedAt: status === 'PENDING_VERIFICATION' ? null : now,
        ageAttestedAt: now,
        termsVersion: ctx.baseUser.termsVersion,
        privacyVersion: ctx.baseUser.privacyVersion,
        communityGuidelinesVersion: ctx.baseUser.communityGuidelinesVersion,
        termsAcceptedAt: now,
        privacyAcceptedAt: now,
        communityGuidelinesAcceptedAt: now,
        profile: { create: { username, displayName, bio: `${displayName} for admin tests` } },
        credential: { create: { passwordHash: ctx.passwordHash, passwordChangedAt: now } },
      },
    });
  }

  // Featured + archived circles
  const anxietyCircleId = '00000000-0000-5000-8000-000000000011';
  const griefCircleId = '00000000-0000-5000-8000-000000000013';
  await prisma.circle.updateMany({
    where: { id: { in: [anxietyCircleId, '00000000-0000-5000-8000-000000000001'] } },
    data: { adminFeatured: true },
  });
  await prisma.circle.updateMany({
    where: { id: griefCircleId },
    data: { status: 'ARCHIVED', adminFeatured: false },
  });

  const post1Id = '00000000-0000-6000-8000-000000000001';
  const post2Id = '00000000-0000-6000-8000-000000000002';
  const post3Id = '00000000-0000-6000-8000-000000000003';
  const jordanId = '00000000-0000-4000-8000-000000000010';
  const samId = '00000000-0000-4000-8000-000000000011';

  // Content reports
  const reports = [
    {
      id: '00000000-0000-d000-8000-000000000001',
      reporterUserId: samId,
      targetType: 'post',
      targetId: post2Id,
      reason: 'Self-harm concern',
      details: 'Language that may need immediate review.',
      status: 'OPEN',
    },
    {
      id: '00000000-0000-d000-8000-000000000002',
      reporterUserId: jordanId,
      targetType: 'post',
      targetId: post1Id,
      reason: 'Off-topic spam',
      details: 'Feels promotional.',
      status: 'OPEN',
    },
    {
      id: '00000000-0000-d000-8000-000000000003',
      reporterUserId: demoUserId,
      targetType: 'user',
      targetId: member2UserId,
      reason: 'Harassment',
      details: 'Reviewed sample.',
      status: 'DISMISSED',
      reviewedByUserId: adminUserId,
      reviewedAt: daysAgo(2, now),
      resolutionNote: 'No violation found.',
    },
  ] as const;

  for (const r of reports) {
    await prisma.contentReport.upsert({
      where: { id: r.id },
      update: {
        status: r.status,
        resolutionNote: 'resolutionNote' in r ? r.resolutionNote : null,
        reviewedByUserId: 'reviewedByUserId' in r ? r.reviewedByUserId : null,
        reviewedAt: 'reviewedAt' in r ? r.reviewedAt : null,
      },
      create: {
        id: r.id,
        reporterUserId: r.reporterUserId,
        targetType: r.targetType,
        targetId: r.targetId,
        reason: r.reason,
        details: r.details,
        status: r.status,
        reviewedByUserId: 'reviewedByUserId' in r ? r.reviewedByUserId : null,
        reviewedAt: 'reviewedAt' in r ? r.reviewedAt : null,
        resolutionNote: 'resolutionNote' in r ? r.resolutionNote : null,
      },
    });
  }

  // Extra AI flags
  await prisma.aiModFlag.upsert({
    where: { id: '00000000-0000-a000-8000-000000000003' },
    update: {},
    create: {
      id: '00000000-0000-a000-8000-000000000003',
      postId: post3Id,
      category: 'HARASSMENT',
      confidence: 0.66,
      status: 'DISMISSED',
      modelVersion: 'dev-mod-v1',
      rationaleCode: 'HARASSMENT_LANGUAGE',
      reviewedByUserId: adminUserId,
      reviewedAt: daysAgo(1, now),
      resolutionNote: 'False positive.',
    },
  });

  // Blogs
  const categoryId = '00000000-0000-e000-8000-000000000001';
  const tagId = '00000000-0000-e000-8000-000000000011';
  await prisma.blogCategory.upsert({
    where: { id: categoryId },
    update: { name: 'Community', slug: 'community', sortOrder: 1 },
    create: { id: categoryId, name: 'Community', slug: 'community', description: 'Community updates', sortOrder: 1 },
  });
  await prisma.blogTag.upsert({
    where: { id: tagId },
    update: { name: 'Wellness', slug: 'wellness' },
    create: { id: tagId, name: 'Wellness', slug: 'wellness' },
  });

  const blogs = [
    {
      id: '00000000-0000-e100-8000-000000000001',
      slug: 'welcome-to-notonlyhere',
      title: 'Welcome to NotOnlyHere',
      excerpt: 'How our community works.',
      status: 'PUBLISHED' as const,
      publishedAt: daysAgo(10, now),
      scheduledAt: null as Date | null,
    },
    {
      id: '00000000-0000-e100-8000-000000000002',
      slug: 'draft-safety-tips',
      title: 'Draft: Safety Tips',
      excerpt: 'Unpublished safety guidance.',
      status: 'DRAFT' as const,
      publishedAt: null,
      scheduledAt: null,
    },
    {
      id: '00000000-0000-e100-8000-000000000003',
      slug: 'scheduled-spring-update',
      title: 'Scheduled Spring Update',
      excerpt: 'Coming soon.',
      status: 'SCHEDULED' as const,
      publishedAt: null,
      scheduledAt: new Date(now.getTime() + 7 * DAY),
    },
    {
      id: '00000000-0000-e100-8000-000000000004',
      slug: 'archived-old-announcement',
      title: 'Archived Announcement',
      excerpt: 'Old news.',
      status: 'ARCHIVED' as const,
      publishedAt: daysAgo(60, now),
      scheduledAt: null,
    },
  ];

  for (const b of blogs) {
    await prisma.blogPost.upsert({
      where: { id: b.id },
      update: {
        title: b.title,
        excerpt: b.excerpt,
        status: b.status,
        publishedAt: b.publishedAt,
        scheduledAt: b.scheduledAt,
      },
      create: {
        id: b.id,
        slug: b.slug,
        title: b.title,
        excerpt: b.excerpt,
        bodyRich: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: b.excerpt }] }] },
        bodyPlain: b.excerpt,
        status: b.status,
        publishedAt: b.publishedAt,
        scheduledAt: b.scheduledAt,
        createdByUserId: adminUserId,
        updatedByUserId: adminUserId,
      },
    });
    await prisma.blogPostCategory.upsert({
      where: { blogPostId_categoryId: { blogPostId: b.id, categoryId } },
      update: {},
      create: { blogPostId: b.id, categoryId },
    });
    await prisma.blogPostTag.upsert({
      where: { blogPostId_tagId: { blogPostId: b.id, tagId } },
      update: {},
      create: { blogPostId: b.id, tagId },
    });
  }

  // Extra donations
  const donationExtras = [
    {
      id: '00000000-0000-9000-8000-000000000010',
      amount: 1500,
      frequency: 'MONTHLY' as const,
      status: 'ACTIVE' as const,
      succeededAt: daysAgo(5, now),
    },
    {
      id: '00000000-0000-9000-8000-000000000011',
      amount: 2000,
      frequency: 'ONE_TIME' as const,
      status: 'REFUNDED' as const,
      succeededAt: daysAgo(20, now),
      refundedAt: daysAgo(18, now),
    },
    {
      id: '00000000-0000-9000-8000-000000000012',
      amount: 750,
      frequency: 'ONE_TIME' as const,
      status: 'FAILED' as const,
    },
  ];
  for (const d of donationExtras) {
    await prisma.donation.upsert({
      where: { id: d.id },
      update: { status: d.status },
      create: {
        id: d.id,
        publicId: d.id,
        userId: demoUserId,
        donorReference: d.id,
        frequency: d.frequency,
        amountMinor: BigInt(d.amount),
        currency: 'USD',
        status: d.status,
        succeededAt: 'succeededAt' in d ? d.succeededAt ?? null : null,
        refundedAt: 'refundedAt' in d ? d.refundedAt ?? null : null,
      },
    });
  }
  await prisma.donationPayment.upsert({
    where: { id: '00000000-0000-9100-8000-000000000001' },
    update: {},
    create: {
      id: '00000000-0000-9100-8000-000000000001',
      donationId: '00000000-0000-9000-8000-000000000010',
      amountMinor: BigInt(1500),
      currency: 'USD',
      status: 'SUCCEEDED',
      paidAt: daysAgo(5, now),
      periodStart: daysAgo(5, now),
      periodEnd: daysAgo(-25, now),
    },
  });

  // Analytics daily aggregates (30 days)
  for (let i = 0; i < 30; i++) {
    const day = dateOnly(daysAgo(i, now));
    const metrics: { key: string; value: number; dimKey?: string; dimVal?: string }[] = [
      { key: 'dau', value: 120 + ((29 - i) % 7) * 8 + i },
      { key: 'mau', value: 2400 + (29 - i) * 12 },
      { key: 'signups', value: 8 + (i % 5) },
      { key: 'posts_created', value: 40 + (i % 11) },
      { key: 'engagement', value: 8000 + i * 35 },
      { key: 'profile_views', value: 2200 + i * 18 },
      { key: 'impressions', value: 28000 + i * 120 },
      { key: 'reach', value: 14000 + i * 90 },
      { key: 'device_share', value: 48 + (i % 3), dimKey: 'device', dimVal: 'mobile' },
      { key: 'device_share', value: 32 - (i % 2), dimKey: 'device', dimVal: 'web' },
      { key: 'device_share', value: 20, dimKey: 'device', dimVal: 'tablet' },
      { key: 'location_share', value: 84, dimKey: 'country', dimVal: 'US' },
      { key: 'location_share', value: 36, dimKey: 'country', dimVal: 'GB' },
      { key: 'location_share', value: 24, dimKey: 'country', dimVal: 'CA' },
      { key: 'age_share', value: 12, dimKey: 'age', dimVal: '13-17' },
      { key: 'age_share', value: 38, dimKey: 'age', dimVal: '18-24' },
      { key: 'age_share', value: 28, dimKey: 'age', dimVal: '25-34' },
      { key: 'age_share', value: 15, dimKey: 'age', dimVal: '35-44' },
      { key: 'organic_signups', value: 6 + (i % 4) },
      { key: 'paid_signups', value: 1 + (i % 2) },
      { key: 'churned', value: i % 3 === 0 ? 2 : 0 },
    ];
    for (const m of metrics) {
      await prisma.analyticsDailyAggregate.upsert({
        where: {
          metricDate_metricKey_dimensionKey_dimensionValue: {
            metricDate: day,
            metricKey: m.key,
            dimensionKey: m.dimKey ?? 'all',
            dimensionValue: m.dimVal ?? 'all',
          },
        },
        update: { valueNumeric: m.value, computedAt: now, sourceWindowEnd: day },
        create: {
          metricDate: day,
          metricKey: m.key,
          dimensionKey: m.dimKey ?? 'all',
          dimensionValue: m.dimVal ?? 'all',
          valueNumeric: m.value,
          computedAt: now,
          sourceWindowEnd: day,
        },
      });
    }
  }

  // Broadcast
  const broadcastId = '00000000-0000-b100-8000-000000000001';
  await prisma.adminBroadcast.upsert({
    where: { id: broadcastId },
    update: {},
    create: {
      id: broadcastId,
      createdByUserId: adminUserId,
      title: 'Welcome to a kinder week',
      body: 'Seeded broadcast: thank you for showing up for each other.',
      audienceType: 'ALL_ACTIVE',
      audienceFilter: {},
      status: 'SENT',
      idempotencyKey: 'seed-broadcast-1',
      startedAt: daysAgo(3, now),
      completedAt: daysAgo(3, now),
      recipientCount: 3,
      sentCount: 3,
      failedCount: 0,
    },
  });
  for (const userId of [demoUserId, jordanId, samId]) {
    await prisma.broadcastRecipient.upsert({
      where: { broadcastId_userId: { broadcastId, userId } },
      update: { status: 'SENT' },
      create: { broadcastId, userId, status: 'SENT' },
    });
  }

  // Migration run + maps + redirect
  const runId = '00000000-0000-f000-8000-000000000001';
  await prisma.migrationRun.upsert({
    where: { id: runId },
    update: {
      status: 'COMPLETED',
      counts: { USER: { IMPORTED: 12, FAILED: 0 }, POST: { IMPORTED: 40, FAILED: 1 } },
      completedAt: daysAgo(1, now),
    },
    create: {
      id: runId,
      sourceSystem: 'legacy-wordpress',
      dryRun: false,
      status: 'COMPLETED',
      counts: { USER: { IMPORTED: 12, FAILED: 0 }, POST: { IMPORTED: 40, FAILED: 1 } },
      startedByUserId: adminUserId,
      startedAt: daysAgo(2, now),
      completedAt: daysAgo(1, now),
    },
  });
  await prisma.migrationSourceMap.upsert({
    where: {
      sourceSystem_entityType_sourceId: {
        sourceSystem: 'legacy-wordpress',
        entityType: 'USER',
        sourceId: 'legacy-user-1',
      },
    },
    update: { status: 'IMPORTED', targetId: demoUserId, runId },
    create: {
      id: randomUUID(),
      runId,
      entityType: 'USER',
      sourceSystem: 'legacy-wordpress',
      sourceId: 'legacy-user-1',
      targetId: demoUserId,
      status: 'IMPORTED',
      checksum: 'seed',
    },
  });
  await prisma.legacyRedirect.upsert({
    where: { sourcePath: '/old-home' },
    update: { targetPath: '/app/feed', active: true, statusCode: 301 },
    create: { sourcePath: '/old-home', targetPath: '/app/feed', statusCode: 301, active: true },
  });

  // Draft event + draft resource for CMS
  await prisma.event.upsert({
    where: { id: '00000000-0000-5000-8000-000000000020' },
    update: { status: 'DRAFT' },
    create: {
      id: '00000000-0000-5000-8000-000000000020',
      creatorUserId: adminUserId,
      slug: 'draft-listening-circle',
      title: 'Draft Listening Circle',
      description: 'Unpublished event for admin CMS tests.',
      startsAt: new Date(now.getTime() + 21 * DAY),
      endsAt: new Date(now.getTime() + 21 * DAY + 2 * 60 * 60 * 1000),
      timeZone: 'UTC',
      locationName: 'Virtual',
      status: 'DRAFT',
      scheduleVersion: 1,
      scheduleVersions: {
        create: {
          scheduleVersion: 1,
          startsAt: new Date(now.getTime() + 21 * DAY),
          endsAt: new Date(now.getTime() + 21 * DAY + 2 * 60 * 60 * 1000),
          timeZone: 'UTC',
        },
      },
    },
  });
  await prisma.resource.upsert({
    where: { id: '00000000-0000-5000-8000-000000000021' },
    update: { status: 'DRAFT' },
    create: {
      id: '00000000-0000-5000-8000-000000000021',
      slug: 'draft-breathing-guide',
      kind: 'ARTICLE',
      access: 'MEMBER',
      title: 'Draft Breathing Guide',
      summary: 'Unpublished resource for admin CMS.',
      bodyPlain: 'Inhale. Hold. Exhale.',
      status: 'DRAFT',
      createdByUserId: adminUserId,
      updatedByUserId: adminUserId,
    },
  });

  // Sample audit logs
  const audits = [
    { action: 'user.suspend', targetType: 'user', targetId: suspendedId, metadata: { reason: 'Seeded suspend' } },
    { action: 'circle.archive', targetType: 'circle', targetId: griefCircleId, metadata: {} },
    { action: 'role.assign', targetType: 'user', targetId: '00000000-0000-4000-8000-000000000020', metadata: { roleKey: 'MODERATOR' } },
    { action: 'ai_flag.dismiss', targetType: 'ai_mod_flag', targetId: '00000000-0000-a000-8000-000000000003', metadata: {} },
    { action: 'broadcast.send', targetType: 'admin_broadcast', targetId: broadcastId, metadata: { audience: 'ALL_ACTIVE' } },
  ];
  for (const a of audits) {
    const existing = await prisma.auditLog.findFirst({
      where: { action: a.action, targetId: a.targetId, actorUserId: adminUserId },
    });
    if (!existing) {
      await prisma.auditLog.create({
        data: {
          actorUserId: adminUserId,
          actorType: 'ADMIN',
          action: a.action,
          targetType: a.targetType,
          targetId: a.targetId,
          result: 'SUCCESS',
          metadata: a.metadata,
          occurredAt: daysAgo(1, now),
        },
      });
    }
  }

  console.log(
    'Admin demo seeded: staff roles, reports, blogs, donations, analytics, broadcast, migration, audits.',
  );
}
