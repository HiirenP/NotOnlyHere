import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { ConnectionStatus } from '@notonlyhere/contracts';
import { BlockService } from './block.service';
import { ActivityService } from '../activity/activity.service';
import { MediaService } from '../media/media.service';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { NOTIFICATION_EVENTS, NOTIFICATION_KEYS } from '../notifications/notification-events';

@Injectable()
export class ConnectionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly blocks: BlockService,
    private readonly activity: ActivityService,
    private readonly notifications: NotificationsService,
    private readonly media: MediaService,
  ) {}

  private async findPairConnection(userA: string, userB: string) {
    return this.prisma.connection.findFirst({
      where: {
        OR: [
          { requesterId: userA, addresseeId: userB },
          { requesterId: userB, addresseeId: userA },
        ],
      },
      include: {
        requester: { include: { profile: true } },
        addressee: { include: { profile: true } },
      },
    });
  }

  async listConnections(userId: string, status?: ConnectionStatus) {
    const connections = await this.prisma.connection.findMany({
      where: {
        ...(status ? { status } : {}),
        OR: [{ requesterId: userId }, { addresseeId: userId }],
      },
      include: {
        requester: { include: { profile: true } },
        addressee: { include: { profile: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return connections.map((connection) => this.serialize(connection, userId));
  }

  async getConnectionContext(viewerId: string, targetUserId: string) {
    if (viewerId === targetUserId) {
      return {
        connectionStatus: null as ConnectionStatus | null,
        connectionId: null as string | null,
        isBlocked: false,
        isBlockedBy: false,
        canConnect: false,
        canMessage: false,
      };
    }

    const [connection, isBlockedEitherWay, hasBlocked, isBlockedBy] = await Promise.all([
      this.findPairConnection(viewerId, targetUserId),
      this.blocks.isBlockedEitherWay(viewerId, targetUserId),
      this.blocks.hasBlocked(viewerId, targetUserId),
      this.blocks.hasBlocked(targetUserId, viewerId),
    ]);

    const connectionStatus = connection?.status ?? null;
    const accepted = connectionStatus === 'ACCEPTED';

    return {
      connectionStatus,
      connectionId: connection?.id ?? null,
      isBlocked: isBlockedEitherWay,
      isBlockedBy,
      canConnect: !isBlockedEitherWay && !accepted && connectionStatus !== 'PENDING',
      canMessage: accepted && !isBlockedEitherWay,
    };
  }

  async sendRequest(requesterId: string, addresseeUsername: string) {
    const addressee = await this.prisma.user.findFirst({
      where: {
        status: 'ACTIVE',
        profile: { username: addresseeUsername.toLowerCase() },
      },
      include: { profile: true },
    });

    if (!addressee?.profile) {
      throw new NotFoundException({ code: 'USER_NOT_FOUND', message: 'Member not found.' });
    }

    if (addressee.id === requesterId) {
      throw new BadRequestException({
        code: 'SELF_CONNECTION',
        message: 'You cannot connect with yourself.',
      });
    }

    if (await this.blocks.isBlockedEitherWay(requesterId, addressee.id)) {
      throw new ForbiddenException({
        code: 'BLOCKED',
        message: 'Connection is not available.',
      });
    }

    const existing = await this.findPairConnection(requesterId, addressee.id);
    if (existing) {
      if (existing.status === 'ACCEPTED') {
        return this.serialize(existing, requesterId);
      }
      if (existing.status === 'PENDING') {
        if (existing.requesterId === addressee.id && existing.addresseeId === requesterId) {
          return this.acceptConnection(existing.id, requesterId);
        }
        return this.serialize(existing, requesterId);
      }
    }

    const created = await this.prisma.connection.create({
      data: {
        requesterId,
        addresseeId: addressee.id,
        status: 'PENDING',
      },
      include: {
        requester: { include: { profile: true } },
        addressee: { include: { profile: true } },
      },
    });

    await this.notifications.createSocial({
      recipientUserId: addressee.id,
      actorUserId: requesterId,
      eventType: NOTIFICATION_EVENTS.CONNECTION_REQUESTED,
      titleKey: NOTIFICATION_KEYS.connectionRequested.titleKey,
      bodyKey: NOTIFICATION_KEYS.connectionRequested.bodyKey,
      connectionId: created.id,
      templateParams: {
        actorDisplayName: created.requester.profile?.displayName ?? 'A member',
        actorUsername: created.requester.profile?.username ?? 'member',
      },
      sendEmail: true,
    });

    return this.serialize(created, requesterId);
  }

  async acceptConnection(connectionId: string, userId: string) {
    const connection = await this.prisma.connection.findUnique({
      where: { id: connectionId },
      include: {
        requester: { include: { profile: true } },
        addressee: { include: { profile: true } },
      },
    });

    if (!connection) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Connection not found.' });
    }
    if (connection.addresseeId !== userId) {
      throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Only the recipient can accept.' });
    }
    if (connection.status === 'ACCEPTED') {
      return this.serialize(connection, userId);
    }
    if (connection.status !== 'PENDING') {
      throw new BadRequestException({ code: 'INVALID_STATE', message: 'Connection cannot be accepted.' });
    }

    if (await this.blocks.isBlockedEitherWay(connection.requesterId, connection.addresseeId)) {
      throw new ForbiddenException({ code: 'BLOCKED', message: 'Connection is not available.' });
    }

    const now = new Date();
    const updated = await this.prisma.connection.update({
      where: { id: connection.id },
      data: { status: 'ACCEPTED', respondedAt: now },
      include: {
        requester: { include: { profile: true } },
        addressee: { include: { profile: true } },
      },
    });

    await Promise.all([
      this.activity.recordConnectionAccepted(updated.requesterId, updated.addressee.profile!.displayName),
      this.activity.recordConnectionAccepted(updated.addresseeId, updated.requester.profile!.displayName),
    ]);

    await this.notifications.createSocial({
      recipientUserId: updated.requesterId,
      actorUserId: updated.addresseeId,
      eventType: NOTIFICATION_EVENTS.CONNECTION_ACCEPTED,
      titleKey: NOTIFICATION_KEYS.connectionAccepted.titleKey,
      bodyKey: NOTIFICATION_KEYS.connectionAccepted.bodyKey,
      connectionId: updated.id,
      templateParams: {
        actorDisplayName: updated.addressee.profile?.displayName ?? 'A member',
        actorUsername: updated.addressee.profile?.username ?? 'member',
      },
      sendEmail: true,
    });

    return this.serialize(updated, userId);
  }

  async removeConnection(connectionId: string, userId: string) {
    const connection = await this.prisma.connection.findUnique({ where: { id: connectionId } });
    if (!connection) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Connection not found.' });
    }
    if (connection.requesterId !== userId && connection.addresseeId !== userId) {
      throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Not allowed.' });
    }

    await this.prisma.connection.delete({ where: { id: connectionId } });
    return { ok: true };
  }

  countAcceptedConnections(userId: string) {
    return this.prisma.connection.count({
      where: {
        status: 'ACCEPTED',
        OR: [{ requesterId: userId }, { addresseeId: userId }],
      },
    });
  }

  /**
   * Recent members the viewer can welcome: prefer shared-circle peers who are
   * not already connected (ACCEPTED/PENDING), then fall back to recent platform users.
   */
  async listPeopleToWelcome(viewerId: string, limit = 3) {
    const take = Math.min(Math.max(limit, 1), 12);

    const [connections, blocks, memberships] = await Promise.all([
      this.prisma.connection.findMany({
        where: {
          status: { in: ['ACCEPTED', 'PENDING'] },
          OR: [{ requesterId: viewerId }, { addresseeId: viewerId }],
        },
        select: { requesterId: true, addresseeId: true },
      }),
      this.prisma.userBlock.findMany({
        where: { OR: [{ blockerId: viewerId }, { blockedId: viewerId }] },
        select: { blockerId: true, blockedId: true },
      }),
      this.prisma.circleMember.findMany({
        where: { userId: viewerId, status: 'ACTIVE' },
        select: { circleId: true },
      }),
    ]);

    const excluded = new Set<string>([viewerId]);
    for (const c of connections) {
      excluded.add(c.requesterId);
      excluded.add(c.addresseeId);
    }
    for (const b of blocks) {
      excluded.add(b.blockerId);
      excluded.add(b.blockedId);
    }

    const circleIds = memberships.map((m) => m.circleId);
    const candidates: {
      userId: string;
      username: string;
      displayName: string;
      avatarMediaId: string | null;
      foundingMember: boolean;
      sharedCircle: string;
      joinedAt: Date;
    }[] = [];
    const seen = new Set<string>();

    if (circleIds.length > 0) {
      const peers = await this.prisma.circleMember.findMany({
        where: {
          circleId: { in: circleIds },
          status: 'ACTIVE',
          userId: { notIn: [...excluded] },
        },
        include: {
          circle: { select: { name: true } },
          user: {
            select: {
              id: true,
              status: true,
              isFoundingMember: true,
              profile: { select: { username: true, displayName: true, avatarMediaId: true } },
            },
          },
        },
        orderBy: [{ joinedAt: 'desc' }, { userId: 'desc' }],
        take: 40,
      });

      for (const peer of peers) {
        if (peer.user.status !== 'ACTIVE' || !peer.user.profile || seen.has(peer.userId)) continue;
        seen.add(peer.userId);
        candidates.push({
          userId: peer.userId,
          username: peer.user.profile.username,
          displayName: peer.user.profile.displayName,
          avatarMediaId: peer.user.profile.avatarMediaId,
          foundingMember: Boolean(peer.user.isFoundingMember),
          sharedCircle: peer.circle.name,
          joinedAt: peer.joinedAt ?? new Date(0),
        });
      }
    }

    if (candidates.length < take) {
      const recent = await this.prisma.user.findMany({
        where: {
          status: 'ACTIVE',
          id: { notIn: [...excluded, ...seen] },
          profile: { isNot: null },
        },
        select: {
          id: true,
          isFoundingMember: true,
          createdAt: true,
          profile: { select: { username: true, displayName: true, avatarMediaId: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: take * 3,
      });

      for (const user of recent) {
        if (!user.profile || seen.has(user.id)) continue;
        seen.add(user.id);
        candidates.push({
          userId: user.id,
          username: user.profile.username,
          displayName: user.profile.displayName,
          avatarMediaId: user.profile.avatarMediaId,
          foundingMember: Boolean(user.isFoundingMember),
          sharedCircle: 'Community',
          joinedAt: user.createdAt,
        });
        if (candidates.length >= take) break;
      }
    }

    return candidates.slice(0, take).map((person) => ({
      userId: person.userId,
      username: person.username,
      displayName: person.displayName,
      avatar: this.media.serializeMedia(person.avatarMediaId),
      sharedCircle: person.sharedCircle,
      foundingMember: person.foundingMember,
      joinedAt: person.joinedAt.toISOString(),
    }));
  }

  private serialize(
    connection: {
      id: string;
      status: ConnectionStatus;
      requesterId: string;
      addresseeId: string;
      createdAt: Date;
      respondedAt: Date | null;
      requester: {
        id: string;
        profile: { username: string; displayName: string; avatarMediaId?: string | null } | null;
      };
      addressee: {
        id: string;
        profile: { username: string; displayName: string; avatarMediaId?: string | null } | null;
      };
    },
    viewerId: string,
  ) {
    const direction =
      connection.status === 'ACCEPTED'
        ? ('connected' as const)
        : connection.requesterId === viewerId
          ? ('outgoing' as const)
          : ('incoming' as const);

    return {
      id: connection.id,
      status: connection.status,
      requester: {
        id: connection.requester.id,
        username: connection.requester.profile?.username ?? 'member',
        displayName: connection.requester.profile?.displayName ?? 'Member',
        avatar: this.media.serializeMedia(connection.requester.profile?.avatarMediaId),
      },
      addressee: {
        id: connection.addressee.id,
        username: connection.addressee.profile?.username ?? 'member',
        displayName: connection.addressee.profile?.displayName ?? 'Member',
        avatar: this.media.serializeMedia(connection.addressee.profile?.avatarMediaId),
      },
      createdAt: connection.createdAt.toISOString(),
      respondedAt: connection.respondedAt?.toISOString() ?? null,
      direction,
    };
  }
}
