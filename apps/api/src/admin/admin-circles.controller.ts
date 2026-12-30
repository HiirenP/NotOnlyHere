import { Controller, Get, NotFoundException, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuthGuard } from '../auth/auth.guard';
import { AdminGuard, AdminPermission } from './admin.guard';

@Controller('admin/circles')
@UseGuards(AuthGuard, AdminGuard)
export class AdminCirclesController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  @AdminPermission('user.read')
  async list(
    @Req() _req: Request & { user: { id: string } },
    @Query('q') q?: string,
    @Query('status') status?: string,
    @Query('limit') limitRaw?: string,
  ) {
    const limit = Math.min(Math.max(Number(limitRaw) || 50, 1), 100);
    const query = q?.trim();
    const statusFilter =
      status && ['PENDING', 'ACTIVE', 'ARCHIVED'].includes(status.toUpperCase())
        ? (status.toUpperCase() as 'PENDING' | 'ACTIVE' | 'ARCHIVED')
        : undefined;

    const rows = await this.prisma.circle.findMany({
      where: {
        ...(statusFilter ? { status: statusFilter } : {}),
        ...(query
          ? {
              OR: [
                { name: { contains: query, mode: 'insensitive' } },
                { slug: { contains: query, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: [{ createdAt: 'desc' }],
      take: limit,
      include: {
        createdBy: { include: { profile: true } },
      },
    });

    return {
      items: rows.map((circle) => ({
        id: circle.id,
        slug: circle.slug,
        name: circle.name,
        description: circle.description,
        visibility: circle.visibility,
        joinPolicy: circle.joinPolicy,
        status: circle.status,
        memberCount: circle.memberCount,
        adminFeatured: circle.adminFeatured,
        createdAt: circle.createdAt.toISOString(),
        createdBy: circle.createdBy?.profile
          ? {
              id: circle.createdByUserId,
              username: circle.createdBy.profile.username,
              displayName: circle.createdBy.profile.displayName,
            }
          : null,
      })),
    };
  }

  @Post(':id/archive')
  @AdminPermission('user.moderate')
  async archive(@Req() req: Request & { user: { id: string } }, @Param('id') id: string) {
    await this.updateCircle(id, { status: 'ARCHIVED' });
    await this.audit.record({
      actorUserId: req.user.id,
      action: 'circle.archive',
      targetType: 'circle',
      targetId: id,
      result: 'SUCCESS',
    });
    return { ok: true };
  }

  @Post(':id/activate')
  @AdminPermission('user.moderate')
  async activate(@Req() req: Request & { user: { id: string } }, @Param('id') id: string) {
    await this.updateCircle(id, { status: 'ACTIVE' });
    await this.audit.record({
      actorUserId: req.user.id,
      action: 'circle.activate',
      targetType: 'circle',
      targetId: id,
      result: 'SUCCESS',
    });
    return { ok: true };
  }

  @Post(':id/feature')
  @AdminPermission('user.moderate')
  async feature(@Req() req: Request & { user: { id: string } }, @Param('id') id: string) {
    await this.updateCircle(id, { adminFeatured: true });
    await this.audit.record({
      actorUserId: req.user.id,
      action: 'circle.feature',
      targetType: 'circle',
      targetId: id,
      result: 'SUCCESS',
    });
    return { ok: true, adminFeatured: true };
  }

  @Post(':id/unfeature')
  @AdminPermission('user.moderate')
  async unfeature(@Req() req: Request & { user: { id: string } }, @Param('id') id: string) {
    await this.updateCircle(id, { adminFeatured: false });
    await this.audit.record({
      actorUserId: req.user.id,
      action: 'circle.unfeature',
      targetType: 'circle',
      targetId: id,
      result: 'SUCCESS',
    });
    return { ok: true, adminFeatured: false };
  }

  private async updateCircle(id: string, data: { status?: 'ARCHIVED' | 'ACTIVE'; adminFeatured?: boolean }) {
    const existing = await this.prisma.circle.findUnique({ where: { id }, select: { id: true } });
    if (!existing) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Circle not found.' });
    await this.prisma.circle.update({
      where: { id },
      data: { ...data, version: { increment: 1 } },
    });
  }
}
