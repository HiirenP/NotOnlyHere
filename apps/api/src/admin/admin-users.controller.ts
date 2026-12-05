import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Prisma, UserStatus } from '@prisma/client';
import type { Request } from 'express';
import { AuditService } from '../audit/audit.service';
import { AuthGuard } from '../auth/auth.guard';
import { PrismaService } from '../prisma/prisma.service';
import { AdminGuard, AdminPermission } from './admin.guard';
import { AdminPermissionsService } from './admin-permissions.service';

type AuthedRequest = Request & { user: { id: string } };

const ROLE_LABEL: Record<string, string> = {
  STAFF: 'Community Guide',
  MODERATOR: 'Moderator',
  CONTENT_EDITOR: 'Admin',
  ANALYST: 'Admin',
  SUPER_ADMIN: 'Owner',
};
const ROLE_RANK: Record<string, number> = { Member: 0, 'Community Guide': 1, Moderator: 2, Admin: 3, Owner: 4 };

const LISTABLE_STATUSES: UserStatus[] = ['ACTIVE', 'SUSPENDED', 'BANNED', 'PENDING_VERIFICATION', 'DELETION_PENDING'];

function encodeCursor(createdAt: Date, id: string) {
  return Buffer.from(`${createdAt.toISOString()}|${id}`).toString('base64url');
}

function decodeCursor(cursor?: string) {
  if (!cursor) return null;
  const [createdAt, id] = Buffer.from(cursor, 'base64url').toString('utf8').split('|');
  const date = new Date(createdAt);
  if (!id || Number.isNaN(date.getTime())) {
    throw new BadRequestException({ code: 'INVALID_CURSOR', message: 'Invalid cursor.' });
  }
  return { createdAt: date, id };
}

@Controller('admin/users')
@UseGuards(AuthGuard, AdminGuard)
export class AdminUsersController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly permissions: AdminPermissionsService,
  ) {}

  @Get()
  @AdminPermission('user.read')
  async list(
    @Query('q') q?: string,
    @Query('status') status?: string,
    @Query('cursor') cursor?: string,
    @Query('limit') limitRaw?: string,
  ) {
    const limit = Math.min(Math.max(Number(limitRaw) || 25, 1), 100);
    const decoded = decodeCursor(cursor);
    const term = q?.trim();

    const where: Prisma.UserWhereInput = {
      deletedAt: null,
      ...(status && LISTABLE_STATUSES.includes(status as UserStatus) ? { status: status as UserStatus } : {}),
      ...(term
        ? {
            OR: [
              { email: { contains: term, mode: 'insensitive' } },
              { profile: { username: { contains: term, mode: 'insensitive' } } },
              { profile: { displayName: { contains: term, mode: 'insensitive' } } },
            ],
          }
        : {}),
      ...(decoded
        ? {
            AND: [
              {
                OR: [
                  { createdAt: { lt: decoded.createdAt } },
                  { createdAt: decoded.createdAt, id: { lt: decoded.id } },
                ],
              },
            ],
          }
        : {}),
    };

    const rows = await this.prisma.user.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      include: {
        profile: true,
        adminUserRoles: { include: { role: true } },
        _count: { select: { posts: true } },
      },
    });

    const page = rows.slice(0, limit);
    const last = page[page.length - 1];
    return {
      items: page.map((row) => {
        const labels = row.adminUserRoles.map((entry) => ROLE_LABEL[entry.role.key] ?? entry.role.displayName);
        const role = labels.sort((a, b) => (ROLE_RANK[b] ?? 0) - (ROLE_RANK[a] ?? 0))[0] ?? 'Member';
        return {
          id: row.id,
          email: row.email,
          username: row.profile?.username ?? null,
          displayName: row.profile?.displayName ?? null,
          status: row.status,
          role,
          roleKeys: row.adminUserRoles.map((entry) => entry.role.key),
          postCount: row._count.posts,
          joinedAt: row.createdAt.toISOString(),
          lastLoginAt: row.lastLoginAt?.toISOString() ?? null,
        };
      }),
      nextCursor: rows.length > limit && last ? encodeCursor(last.createdAt, last.id) : null,
    };
  }

  @Get(':id')
  @AdminPermission('user.read')
  async get(@Param('id') id: string) {
    const row = await this.prisma.user.findFirst({
      where: { id, deletedAt: null },
      include: {
        profile: true,
        adminUserRoles: { include: { role: true } },
        _count: { select: { posts: true } },
      },
    });
    if (!row) throw new NotFoundException({ code: 'NOT_FOUND', message: 'User not found.' });

    const history = await this.prisma.auditLog.findMany({
      where: { targetType: 'USER', targetId: id, action: { startsWith: 'admin.' } },
      orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
      take: 20,
      include: { actor: { include: { profile: true } } },
    });

    const labels = row.adminUserRoles.map((entry) => ROLE_LABEL[entry.role.key] ?? entry.role.displayName);
    const role = labels.sort((a, b) => (ROLE_RANK[b] ?? 0) - (ROLE_RANK[a] ?? 0))[0] ?? 'Member';
    return {
      id: row.id,
      email: row.email,
      username: row.profile?.username ?? null,
      displayName: row.profile?.displayName ?? null,
      status: row.status,
      role,
      roleKeys: row.adminUserRoles.map((entry) => entry.role.key),
      postCount: row._count.posts,
      joinedAt: row.createdAt.toISOString(),
      lastLoginAt: row.lastLoginAt?.toISOString() ?? null,
      history: history.map((entry) => ({
        id: entry.id,
        occurredAt: entry.occurredAt.toISOString(),
        action: entry.action,
        actor: entry.actor?.profile?.displayName ?? entry.actor?.email ?? entry.actorType,
        reason: (entry.metadata as { reason?: string } | null)?.reason ?? null,
      })),
    };
  }

  @Post(':id/suspend')
  @AdminPermission('user.moderate')
  suspend(@Req() req: AuthedRequest, @Param('id') id: string, @Body() body: { reason?: string }) {
    return this.transition(req, id, 'SUSPENDED', 'admin.user.suspend', body.reason);
  }

  @Post(':id/ban')
  @AdminPermission('user.moderate')
  ban(@Req() req: AuthedRequest, @Param('id') id: string, @Body() body: { reason?: string }) {
    return this.transition(req, id, 'BANNED', 'admin.user.ban', body.reason);
  }

  @Post(':id/restore')
  @AdminPermission('user.moderate')
  restore(@Req() req: AuthedRequest, @Param('id') id: string, @Body() body: { reason?: string }) {
    return this.transition(req, id, 'ACTIVE', 'admin.user.restore', body.reason);
  }

  private async transition(
    req: AuthedRequest,
    targetId: string,
    nextStatus: 'SUSPENDED' | 'BANNED' | 'ACTIVE',
    action: string,
    reasonRaw?: string,
  ) {
    const reason = reasonRaw?.trim();
    if (!reason || reason.length < 3) {
      throw new BadRequestException({ code: 'REASON_REQUIRED', message: 'A reason is required for this action.' });
    }
    if (targetId === req.user.id) {
      throw new ForbiddenException({ code: 'SELF_ACTION', message: 'You cannot moderate your own account.' });
    }

    const target = await this.prisma.user.findUnique({
      where: { id: targetId },
      include: { profile: true, adminUserRoles: true },
    });
    if (!target || target.deletedAt) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'User not found.' });
    }
    if (target.adminUserRoles.length > 0 && !(await this.permissions.hasPermission(req.user.id, '*'))) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Only owners can moderate members who hold admin roles.',
      });
    }
    if (!['ACTIVE', 'SUSPENDED', 'BANNED'].includes(target.status)) {
      throw new BadRequestException({
        code: 'INVALID_STATE',
        message: 'This account cannot be changed from its current status.',
      });
    }

    const requestId = (req as Request & { id?: string }).id ?? (req.headers['x-request-id'] as string | undefined);
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: targetId },
        data: { status: nextStatus, version: { increment: 1 } },
      });
      if (nextStatus !== 'ACTIVE') {
        await tx.sessionFamily.updateMany({
          where: { userId: targetId, revokedAt: null },
          data: { revokedAt: new Date(), revocationReason: `admin_${nextStatus.toLowerCase()}` },
        });
      }
    });

    await this.audit.record({
      actorUserId: req.user.id,
      action,
      targetType: 'USER',
      targetId,
      result: 'SUCCESS',
      requestId,
      metadata: { reason, previousStatus: target.status, nextStatus },
    });

    return { id: targetId, status: nextStatus };
  }
}

@Controller('admin/audit-logs')
@UseGuards(AuthGuard, AdminGuard)
export class AdminAuditController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @AdminPermission('audit.read')
  async list(
    @Query('cursor') cursor?: string,
    @Query('limit') limitRaw?: string,
    @Query('action') action?: string,
    @Query('targetType') targetType?: string,
  ) {
    const limit = Math.min(Math.max(Number(limitRaw) || 50, 1), 100);
    const decoded = decodeCursor(cursor);

    const rows = await this.prisma.auditLog.findMany({
      where: {
        ...(action ? { action: { startsWith: action } } : {}),
        ...(targetType ? { targetType } : {}),
        ...(decoded
          ? {
              OR: [
                { occurredAt: { lt: decoded.createdAt } },
                { occurredAt: decoded.createdAt, id: { lt: decoded.id } },
              ],
            }
          : {}),
      },
      orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      include: { actor: { include: { profile: true } } },
    });

    const page = rows.slice(0, limit);
    const last = page[page.length - 1];
    return {
      items: page.map((row) => ({
        id: row.id,
        occurredAt: row.occurredAt.toISOString(),
        actor: row.actor?.profile?.displayName ?? row.actor?.email ?? row.actorType,
        actorUserId: row.actorUserId,
        actorType: row.actorType,
        action: row.action,
        targetType: row.targetType,
        targetId: row.targetId,
        result: row.result,
        metadata: row.metadata,
      })),
      nextCursor: rows.length > limit && last ? encodeCursor(last.occurredAt, last.id) : null,
    };
  }
}
