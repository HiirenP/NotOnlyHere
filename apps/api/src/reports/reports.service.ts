import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { takeDownContent } from '../moderation/takedown.util';
import { PrismaService } from '../prisma/prisma.service';

const REPORT_STATUSES = ['OPEN', 'REVIEWED', 'DISMISSED', 'ACTIONED'] as const;
type ReportStatus = (typeof REPORT_STATUSES)[number];

@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async create(
    reporterUserId: string,
    input: { targetType: string; targetId: string; reason: string; details?: string },
  ) {
    const targetType = input.targetType?.toLowerCase();
    if (!['post', 'comment', 'user'].includes(targetType)) {
      throw new BadRequestException({ code: 'INVALID_TARGET', message: 'Unsupported report target.' });
    }
    if (!input.targetId || !input.reason?.trim()) {
      throw new BadRequestException({ code: 'INVALID_REPORT', message: 'targetId and reason are required.' });
    }

    await this.assertTargetExists(targetType, input.targetId);

    if (targetType === 'user' && input.targetId === reporterUserId) {
      throw new BadRequestException({ code: 'INVALID_TARGET', message: 'You cannot report yourself.' });
    }

    const recent = await this.prisma.contentReport.findFirst({
      where: {
        reporterUserId,
        targetType,
        targetId: input.targetId,
        status: 'OPEN',
        createdAt: { gt: new Date(Date.now() - 24 * 60 * 60 * 1000) },
      },
    });
    if (recent) {
      return {
        id: recent.id,
        status: recent.status,
        createdAt: recent.createdAt.toISOString(),
        duplicate: true,
      };
    }

    const report = await this.prisma.contentReport.create({
      data: {
        reporterUserId,
        targetType,
        targetId: input.targetId,
        reason: input.reason.trim().slice(0, 120),
        details: input.details?.trim().slice(0, 2000) || null,
      },
    });

    return {
      id: report.id,
      status: report.status,
      createdAt: report.createdAt.toISOString(),
    };
  }

  async listMine(reporterUserId: string, limit = 50) {
    const take = Math.min(Math.max(limit, 1), 100);
    const rows = await this.prisma.contentReport.findMany({
      where: { reporterUserId },
      orderBy: { createdAt: 'desc' },
      take,
    });
    return rows.map((r) => this.serializeMember(r));
  }

  async listAdmin(opts: { status?: string; cursor?: string; limit?: number }) {
    const take = Math.min(Math.max(opts.limit ?? 50, 1), 100);
    const status = opts.status?.toUpperCase();
    const rows = await this.prisma.contentReport.findMany({
      where: {
        ...(status && REPORT_STATUSES.includes(status as ReportStatus) ? { status } : {}),
        ...(opts.cursor ? { createdAt: { lt: new Date(opts.cursor) } } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: take + 1,
      include: {
        reporter: { include: { profile: true } },
      },
    });

    const page = rows.slice(0, take);
    const items = await Promise.all(page.map((r) => this.serializeAdmin(r)));
    const nextCursor = rows.length > take ? page[page.length - 1]?.createdAt.toISOString() ?? null : null;
    return { items, nextCursor };
  }

  async updateAdmin(
    id: string,
    reviewerUserId: string,
    body: { status: string; resolutionNote?: string | null },
  ) {
    const status = body.status?.toUpperCase();
    if (!REPORT_STATUSES.includes(status as ReportStatus) || status === 'OPEN') {
      throw new BadRequestException({
        code: 'INVALID_STATUS',
        message: 'Status must be REVIEWED, DISMISSED, or ACTIONED.',
      });
    }

    const existing = await this.prisma.contentReport.findUnique({
      where: { id },
      include: { reporter: { include: { profile: true } } },
    });
    if (!existing) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Report not found.' });

    let tookDown = false;
    const updated = await this.prisma.$transaction(async (tx) => {
      if (status === 'ACTIONED' && (existing.targetType === 'post' || existing.targetType === 'comment')) {
        tookDown = await takeDownContent(tx, { type: existing.targetType, id: existing.targetId });
      }
      return tx.contentReport.update({
        where: { id },
        data: {
          status,
          reviewedByUserId: reviewerUserId,
          reviewedAt: new Date(),
          resolutionNote: body.resolutionNote?.trim().slice(0, 2000) || null,
        },
        include: { reporter: { include: { profile: true } } },
      });
    });

    await this.audit.record({
      actorUserId: reviewerUserId,
      action: `report.${status.toLowerCase()}`,
      targetType: 'content_report',
      targetId: id,
      result: 'SUCCESS',
      metadata: { reportedTargetType: existing.targetType, reportedTargetId: existing.targetId, tookDown },
    });

    return this.serializeAdmin(updated);
  }

  private async assertTargetExists(targetType: string, targetId: string) {
    if (targetType === 'post') {
      const post = await this.prisma.post.findFirst({ where: { id: targetId, deletedAt: null } });
      if (!post) throw new NotFoundException({ code: 'TARGET_NOT_FOUND', message: 'Post not found.' });
      return;
    }
    if (targetType === 'comment') {
      const comment = await this.prisma.comment.findFirst({ where: { id: targetId, deletedAt: null } });
      if (!comment) throw new NotFoundException({ code: 'TARGET_NOT_FOUND', message: 'Comment not found.' });
      return;
    }
    if (targetType === 'user') {
      const user = await this.prisma.user.findUnique({ where: { id: targetId } });
      if (!user) throw new NotFoundException({ code: 'TARGET_NOT_FOUND', message: 'User not found.' });
    }
  }

  private serializeMember(r: {
    id: string;
    targetType: string;
    targetId: string;
    reason: string;
    details: string | null;
    status: string;
    createdAt: Date;
    reviewedAt: Date | null;
    resolutionNote: string | null;
  }) {
    return {
      id: r.id,
      targetType: r.targetType,
      targetId: r.targetId,
      reason: r.reason,
      details: r.details,
      status: r.status,
      createdAt: r.createdAt.toISOString(),
      reviewedAt: r.reviewedAt?.toISOString() ?? null,
      resolutionNote: r.resolutionNote,
    };
  }

  private async serializeAdmin(r: {
    id: string;
    reporterUserId: string;
    targetType: string;
    targetId: string;
    reason: string;
    details: string | null;
    status: string;
    reviewedByUserId: string | null;
    reviewedAt: Date | null;
    resolutionNote: string | null;
    createdAt: Date;
    reporter?: { profile?: { username: string; displayName: string } | null } | null;
  }) {
    const target = await this.resolveTargetPreview(r.targetType, r.targetId);
    return {
      id: r.id,
      targetType: r.targetType,
      targetId: r.targetId,
      reason: r.reason,
      details: r.details,
      status: r.status,
      createdAt: r.createdAt.toISOString(),
      reviewedAt: r.reviewedAt?.toISOString() ?? null,
      resolutionNote: r.resolutionNote,
      reporter: {
        id: r.reporterUserId,
        username: r.reporter?.profile?.username ?? 'member',
        displayName: r.reporter?.profile?.displayName ?? 'Member',
      },
      target,
    };
  }

  private async resolveTargetPreview(targetType: string, targetId: string) {
    if (targetType === 'post') {
      const post = await this.prisma.post.findUnique({
        where: { id: targetId },
        select: { id: true, body: true, status: true, authorUserId: true },
      });
      if (!post) return null;
      return { type: 'post' as const, id: post.id, body: post.body.slice(0, 240), status: post.status, authorUserId: post.authorUserId };
    }
    if (targetType === 'comment') {
      const comment = await this.prisma.comment.findUnique({
        where: { id: targetId },
        select: { id: true, body: true, status: true, postId: true, authorUserId: true },
      });
      if (!comment) return null;
      return {
        type: 'comment' as const,
        id: comment.id,
        body: comment.body.slice(0, 240),
        status: comment.status,
        postId: comment.postId,
        authorUserId: comment.authorUserId,
      };
    }
    if (targetType === 'user') {
      const user = await this.prisma.user.findUnique({
        where: { id: targetId },
        include: { profile: true },
      });
      if (!user) return null;
      return {
        type: 'user' as const,
        id: user.id,
        username: user.profile?.username ?? 'member',
        displayName: user.profile?.displayName ?? 'Member',
        status: user.status,
      };
    }
    return null;
  }
}
