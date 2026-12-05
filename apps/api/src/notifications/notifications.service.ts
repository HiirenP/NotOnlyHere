import { createHash, randomUUID } from 'crypto';
import { Injectable, Optional, Inject, forwardRef } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { OutboxService } from '../outbox/outbox.service';
import { MessagingGateway } from '../messaging/messaging.gateway';
import { NOTIFICATION_EVENTS } from './notification-events';

export type CreateNotificationInput = {
  recipientUserId: string;
  eventType: string;
  titleKey: string;
  bodyKey: string;
  templateParams?: Record<string, unknown>;
  actorUserId?: string | null;
  postId?: string;
  commentId?: string;
  connectionId?: string;
  circleId?: string;
  circleInviteId?: string;
  conversationId?: string;
  eventId?: string;
  targetUserId?: string;
  sendEmail?: boolean;
  /** Skip creating if an identical social notification already exists in the window. */
  dedupeWindowMs?: number;
};

@Injectable()
export class NotificationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly outbox: OutboxService,
    @Optional()
    @Inject(forwardRef(() => MessagingGateway))
    private readonly gateway?: MessagingGateway,
  ) {}

  async create(input: CreateNotificationInput, tx?: Prisma.TransactionClient) {
    const client = tx ?? this.prisma;
    const notification = await client.notification.create({
      data: {
        id: randomUUID(),
        recipientUserId: input.recipientUserId,
        eventType: input.eventType,
        actorUserId: input.actorUserId ?? null,
        postId: input.postId ?? null,
        commentId: input.commentId ?? null,
        connectionId: input.connectionId ?? null,
        circleId: input.circleId ?? null,
        circleInviteId: input.circleInviteId ?? null,
        conversationId: input.conversationId ?? null,
        eventId: input.eventId ?? null,
        targetUserId: input.targetUserId ?? null,
        titleKey: input.titleKey,
        bodyKey: input.bodyKey,
        templateParams: (input.templateParams ?? {}) as Prisma.InputJsonValue,
      },
    });

    if (input.sendEmail !== false) {
      await this.outbox.emitNotificationEmail(notification.id, input.recipientUserId, input.eventType, tx);
    }

    if (!tx) {
      void this.emitRealtime(input.recipientUserId, notification.id, input.eventType);
    }

    return this.serialize(notification);
  }

  /**
   * Social create: skips self, skips blocked pairs, optional reaction-style dedupe.
   * Defaults sendEmail to false for high-volume reaction events.
   */
  async createSocial(input: CreateNotificationInput) {
    if (!input.recipientUserId) return null;
    if (input.actorUserId && input.actorUserId === input.recipientUserId) return null;

    if (input.actorUserId) {
      const blocked = await this.prisma.userBlock.findFirst({
        where: {
          OR: [
            { blockerId: input.recipientUserId, blockedId: input.actorUserId },
            { blockerId: input.actorUserId, blockedId: input.recipientUserId },
          ],
        },
        select: { blockerId: true },
      });
      if (blocked) return null;
    }

    const sendEmail =
      input.sendEmail ??
      (input.eventType === NOTIFICATION_EVENTS.POST_REACTION ? false : true);

    const windowMs = input.dedupeWindowMs ?? (input.eventType === NOTIFICATION_EVENTS.POST_REACTION ? 24 * 60 * 60 * 1000 : 0);
    if (windowMs > 0 && input.actorUserId) {
      const recent = await this.prisma.notification.findFirst({
        where: {
          recipientUserId: input.recipientUserId,
          eventType: input.eventType,
          actorUserId: input.actorUserId,
          ...(input.postId ? { postId: input.postId } : {}),
          ...(input.connectionId ? { connectionId: input.connectionId } : {}),
          ...(input.circleId ? { circleId: input.circleId } : {}),
          createdAt: { gt: new Date(Date.now() - windowMs) },
        },
        orderBy: { createdAt: 'desc' },
      });
      if (recent) {
        const updated = await this.prisma.notification.update({
          where: { id: recent.id },
          data: {
            templateParams: (input.templateParams ?? recent.templateParams ?? {}) as Prisma.InputJsonValue,
            readAt: null,
          },
        });
        void this.emitRealtime(input.recipientUserId, updated.id, input.eventType);
        return this.serialize(updated);
      }
    }

    return this.create({ ...input, sendEmail });
  }

  async unreadCount(userId: string) {
    const unreadCount = await this.prisma.notification.count({
      where: { recipientUserId: userId, readAt: null },
    });
    return { unreadCount };
  }

  async list(userId: string, options: { cursor?: string; limit?: number }) {
    const limit = Math.min(Math.max(options.limit ?? 20, 1), 50);
    let cursorDate: Date | undefined;
    let cursorId: string | undefined;
    if (options.cursor) {
      const [createdAt, id] = Buffer.from(options.cursor, 'base64url').toString('utf8').split('|');
      cursorDate = new Date(createdAt);
      cursorId = id;
    }

    const rows = await this.prisma.notification.findMany({
      where: {
        recipientUserId: userId,
        ...(cursorDate && cursorId
          ? {
              OR: [
                { createdAt: { lt: cursorDate } },
                { createdAt: cursorDate, id: { lt: cursorId } },
              ],
            }
          : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
    });

    const page = rows.slice(0, limit);
    const last = page[page.length - 1];
    const unreadCount = await this.prisma.notification.count({
      where: { recipientUserId: userId, readAt: null },
    });

    const actorIds = [...new Set(page.map((r) => r.actorUserId).filter(Boolean))] as string[];
    const actors = actorIds.length
      ? await this.prisma.profile.findMany({
          where: { userId: { in: actorIds } },
          select: { userId: true, username: true, displayName: true, avatarMediaId: true },
        })
      : [];
    const webUrl = process.env.WEB_URL ?? 'http://localhost:3000';
    const actorMap = new Map(
      actors.map((p) => [
        p.userId,
        {
          id: p.userId,
          username: p.username,
          displayName: p.displayName,
          avatarUrl: p.avatarMediaId ? `${webUrl}/api/media/${p.avatarMediaId}/file` : null,
        },
      ]),
    );

    return {
      unreadCount,
      items: page.map((row) => this.serialize(row, row.actorUserId ? actorMap.get(row.actorUserId) ?? null : null)),
      nextCursor:
        rows.length > limit && last
          ? Buffer.from(`${last.createdAt.toISOString()}|${last.id}`).toString('base64url')
          : null,
    };
  }

  async markRead(notificationId: string, userId: string) {
    const notification = await this.prisma.notification.findFirst({
      where: { id: notificationId, recipientUserId: userId },
    });
    if (!notification) return { ok: false };
    if (!notification.readAt) {
      await this.prisma.notification.update({
        where: { id: notificationId },
        data: { readAt: new Date() },
      });
    }
    const { unreadCount } = await this.unreadCount(userId);
    return { ok: true, unreadCount };
  }

  async markAllRead(userId: string) {
    await this.prisma.notification.updateMany({
      where: { recipientUserId: userId, readAt: null },
      data: { readAt: new Date() },
    });
    return { ok: true, unreadCount: 0 };
  }

  hashEmail(email: string) {
    return createHash('sha256').update(email.toLowerCase()).digest();
  }

  private async emitRealtime(userId: string, notificationId: string, eventType: string) {
    try {
      const { unreadCount } = await this.unreadCount(userId);
      this.gateway?.emitToUser(userId, 'notification:new', { id: notificationId, eventType, unreadCount });
    } catch {
      // realtime is best-effort
    }
  }

  private serialize(
    notification: {
      id: string;
      eventType: string;
      titleKey: string;
      bodyKey: string;
      templateParams: unknown;
      readAt: Date | null;
      createdAt: Date;
      actorUserId: string | null;
      postId: string | null;
      commentId: string | null;
      connectionId: string | null;
      circleId: string | null;
      conversationId: string | null;
      targetUserId: string | null;
      eventId?: string | null;
      circleInviteId?: string | null;
    },
    actor?: { id: string; username: string; displayName: string; avatarUrl: string | null } | null,
  ) {
    return {
      id: notification.id,
      eventType: notification.eventType,
      titleKey: notification.titleKey,
      bodyKey: notification.bodyKey,
      templateParams: (notification.templateParams ?? {}) as Record<string, unknown>,
      readAt: notification.readAt?.toISOString() ?? null,
      createdAt: notification.createdAt.toISOString(),
      actor: actor ?? null,
      targets: {
        actorUserId: notification.actorUserId,
        postId: notification.postId,
        commentId: notification.commentId,
        connectionId: notification.connectionId,
        circleId: notification.circleId,
        conversationId: notification.conversationId,
        targetUserId: notification.targetUserId,
        eventId: notification.eventId ?? null,
        circleInviteId: notification.circleInviteId ?? null,
      },
    };
  }
}
