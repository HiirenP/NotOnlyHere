import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { AuditService } from '../audit/audit.service';
import { AuthGuard } from '../auth/auth.guard';
import { PrismaService } from '../prisma/prisma.service';
import { AdminGuard, AdminPermission } from './admin.guard';

/** Design role name -> the AdminRole key that the UI assigns for it. */
const PRIMARY_ROLE_KEY: Record<string, string | null> = {
  Member: null,
  'Community Guide': 'STAFF',
  Moderator: 'MODERATOR',
  Admin: 'CONTENT_EDITOR',
  Owner: 'SUPER_ADMIN',
};

const DESIGN_ROLE_META: Record<
  string,
  { name: string; description: string; color: string; order: number }
> = {
  MEMBER: {
    name: 'Member',
    description: 'Participate in Circles, post, respond, invite, report, and block.',
    color: 'bg-[#f5f6f8] text-[#676a79]',
    order: 0,
  },
  STAFF: {
    name: 'Community Guide',
    description: 'Welcome members and guide conversations in assigned Circles.',
    color: 'bg-[#0cbc87]/10 text-[#087f60]',
    order: 1,
  },
  MODERATOR: {
    name: 'Moderator',
    description: 'Review reports, remove content, warn, restrict, suspend, and ban.',
    color: 'bg-[#f7c32e]/15 text-[#9b7900]',
    order: 2,
  },
  CONTENT_EDITOR: {
    name: 'Admin',
    description: 'Manage members, roles, Circles, moderation, content, and reports.',
    color: 'bg-[#6610f2]/10 text-[#6610f2]',
    order: 3,
  },
  ANALYST: {
    name: 'Admin',
    description: 'Manage members, roles, Circles, moderation, content, and reports.',
    color: 'bg-[#6610f2]/10 text-[#6610f2]',
    order: 3,
  },
  SUPER_ADMIN: {
    name: 'Owner',
    description: 'Full platform control, including owners and security settings.',
    color: 'bg-[#0f6fec]/10 text-[#0f6fec]',
    order: 4,
  },
};

const PERMISSION_MATRIX = [
  { label: 'Post, respond, invite & block', values: [true, true, true, true, true] },
  { label: 'Guide assigned Circles', values: [false, true, true, true, true] },
  { label: 'Review member reports', values: [false, false, true, true, true] },
  { label: 'Remove posts and comments', values: [false, false, true, true, true] },
  { label: 'Warn or restrict members', values: [false, false, true, true, true] },
  { label: 'Suspend or ban members', values: [false, false, true, true, true] },
  { label: 'Assign roles', values: [false, false, false, true, true] },
  { label: 'Manage admins and security', values: [false, false, false, false, true] },
];

@Controller('admin/roles')
@UseGuards(AuthGuard, AdminGuard)
export class AdminRolesController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  @Post('assign')
  @AdminPermission('role.assign')
  async assign(
    @Req() req: Request & { user: { id: string } },
    @Body() body: { userId?: string; email?: string; roleKey?: string; replaceRoleKey?: string | null },
  ) {
    const roleKey = body.roleKey?.trim();
    if (!roleKey) throw new BadRequestException({ code: 'INVALID_INPUT', message: 'roleKey is required.' });
    if (!body.userId && !body.email) {
      throw new BadRequestException({ code: 'INVALID_INPUT', message: 'userId or email is required.' });
    }

    const [role, target] = await Promise.all([
      this.prisma.adminRole.findUnique({ where: { key: roleKey } }),
      this.prisma.user.findFirst({
        where: body.userId
          ? { id: body.userId, deletedAt: null }
          : { email: { equals: body.email!.trim(), mode: 'insensitive' }, deletedAt: null },
        include: { adminUserRoles: { include: { role: true } } },
      }),
    ]);
    if (!role) throw new NotFoundException({ code: 'ROLE_NOT_FOUND', message: 'Role not found.' });
    if (!target) throw new NotFoundException({ code: 'NOT_FOUND', message: 'User not found.' });
    if (target.status !== 'ACTIVE') {
      throw new BadRequestException({ code: 'INVALID_STATE', message: 'Only active members can receive a role.' });
    }

    const replaceKey = body.replaceRoleKey ?? null;
    if (replaceKey && replaceKey !== roleKey) {
      await this.assertNotLastOwner(target.id, replaceKey, req.user.id);
    }

    await this.prisma.$transaction(async (tx) => {
      if (replaceKey && replaceKey !== roleKey) {
        const previous = await tx.adminRole.findUnique({ where: { key: replaceKey } });
        if (previous) {
          await tx.adminUserRole.deleteMany({ where: { userId: target.id, roleId: previous.id } });
        }
      }
      await tx.adminUserRole.upsert({
        where: { userId_roleId: { userId: target.id, roleId: role.id } },
        update: {},
        create: { userId: target.id, roleId: role.id },
      });
    });

    await this.audit.record({
      actorUserId: req.user.id,
      action: 'admin.role.assign',
      targetType: 'USER',
      targetId: target.id,
      result: 'SUCCESS',
      metadata: { roleKey, replacedRoleKey: replaceKey },
    });
    return { userId: target.id, roleKey };
  }

  @Delete('assign/:userId/:roleKey')
  @AdminPermission('role.assign')
  async remove(
    @Req() req: Request & { user: { id: string } },
    @Param('userId') userId: string,
    @Param('roleKey') roleKey: string,
  ) {
    const role = await this.prisma.adminRole.findUnique({ where: { key: roleKey } });
    if (!role) throw new NotFoundException({ code: 'ROLE_NOT_FOUND', message: 'Role not found.' });
    await this.assertNotLastOwner(userId, roleKey, req.user.id);

    const result = await this.prisma.adminUserRole.deleteMany({ where: { userId, roleId: role.id } });
    if (result.count === 0) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Role assignment not found.' });
    }
    await this.audit.record({
      actorUserId: req.user.id,
      action: 'admin.role.remove',
      targetType: 'USER',
      targetId: userId,
      result: 'SUCCESS',
      metadata: { roleKey },
    });
    return { userId, roleKey, removed: true };
  }

  /** Prevents lockout: the platform must always keep one owner, and owners cannot demote themselves. */
  private async assertNotLastOwner(userId: string, roleKey: string, actorId: string) {
    if (roleKey !== 'SUPER_ADMIN') return;
    if (userId === actorId) {
      throw new ForbiddenException({
        code: 'SELF_DEMOTION',
        message: 'You cannot remove your own Owner role. Ask another owner to do it.',
      });
    }
    const owners = await this.prisma.adminUserRole.count({ where: { role: { key: 'SUPER_ADMIN' } } });
    if (owners <= 1) {
      throw new ForbiddenException({ code: 'LAST_OWNER', message: 'At least one Owner is required.' });
    }
  }

  @Get()
  @AdminPermission('*')
  async list() {
    const [memberCount, roleRows, teamRows] = await Promise.all([
      this.prisma.user.count({ where: { status: 'ACTIVE', deletedAt: null } }),
      this.prisma.adminRole.findMany({
        include: {
          permissions: true,
          _count: { select: { userRoles: true } },
        },
        orderBy: { key: 'asc' },
      }),
      this.prisma.adminUserRole.findMany({
        include: {
          role: true,
          user: { include: { profile: true } },
        },
        orderBy: { grantedAt: 'asc' },
      }),
    ]);

    const byDesignName = new Map<
      string,
      { name: string; description: string; color: string; order: number; count: number; keys: string[]; permissions: string[] }
    >();

    byDesignName.set('Member', {
      ...DESIGN_ROLE_META.MEMBER,
      count: memberCount,
      keys: ['MEMBER'],
      permissions: [],
    });

    for (const role of roleRows) {
      const meta = DESIGN_ROLE_META[role.key] ?? {
        name: role.displayName,
        description: role.displayName,
        color: 'bg-[#f5f6f8] text-[#676a79]',
        order: 99,
      };
      const existing = byDesignName.get(meta.name);
      const permissions = role.permissions.map((p) => p.permission);
      if (existing) {
        existing.count += role._count.userRoles;
        existing.keys.push(role.key);
        existing.permissions = Array.from(new Set([...existing.permissions, ...permissions]));
      } else {
        byDesignName.set(meta.name, {
          ...meta,
          count: role._count.userRoles,
          keys: [role.key],
          permissions,
        });
      }
    }

    const roles = Array.from(byDesignName.values())
      .sort((a, b) => a.order - b.order)
      .map((role) => ({ ...role, primaryKey: PRIMARY_ROLE_KEY[role.name] ?? null }));

    const team = teamRows.map((row) => ({
      id: row.userId,
      name: row.user.profile?.displayName ?? 'Admin',
      email: row.user.email,
      username: row.user.profile?.username ?? 'admin',
      role: DESIGN_ROLE_META[row.role.key]?.name ?? row.role.displayName,
      roleKey: row.role.key,
    }));

    return {
      roles,
      permissions: PERMISSION_MATRIX,
      team,
    };
  }
}
