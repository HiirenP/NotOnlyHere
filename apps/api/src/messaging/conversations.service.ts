import { Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { MessagingPolicyService } from './messaging-policy.service';
import { buildPairKey } from './messaging.constants';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ConversationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly policy: MessagingPolicyService,
  ) {}

  async list(userId: string) {
    const rows = await this.prisma.conversationParticipant.findMany({
      where: { userId, leftAt: null },
      include: {
        conversation: {
          include: {
            lastMessage: true,
            participants: { include: { user: { include: { profile: true } } } },
          },
        },
      },
      orderBy: { conversation: { lastMessageAt: 'desc' } },
    });

    const unreadCounts = await Promise.all(
      rows.map((row) => this.countUnread(row.conversationId, userId, row.lastReadAt ?? row.joinedAt)),
    );

    return rows.map((row, index) => {
      const other = row.conversation.participants.find((p) => p.userId !== userId);
      return {
        id: row.conversationId,
        unreadCount: unreadCounts[index],
        otherUser: other
          ? {
              id: other.userId,
              username: other.user.profile?.username ?? 'member',
              displayName: other.user.profile?.displayName ?? 'Member',
            }
          : null,
        lastMessage: row.conversation.lastMessage
          ? {
              id: row.conversation.lastMessage.id,
              body: row.conversation.lastMessage.body,
              createdAt: row.conversation.lastMessage.createdAt.toISOString(),
            }
          : null,
        updatedAt: row.conversation.lastMessageAt?.toISOString() ?? row.conversation.createdAt.toISOString(),
      };
    });
  }

  private countUnread(conversationId: string, userId: string, since: Date) {
    return this.prisma.message.count({
      where: {
        conversationId,
        status: 'ACTIVE',
        createdAt: { gt: since },
        senderUserId: { not: userId },
      },
    });
  }

  async unreadTotal(userId: string) {
    const rows = await this.prisma.conversationParticipant.findMany({
      where: { userId, leftAt: null },
      select: { conversationId: true, lastReadAt: true, joinedAt: true },
    });
    const counts = await Promise.all(
      rows.map((row) => this.countUnread(row.conversationId, userId, row.lastReadAt ?? row.joinedAt)),
    );
    return { unreadCount: counts.reduce((sum, n) => sum + n, 0) };
  }

  async markRead(conversationId: string, userId: string) {
    await this.policy.assertParticipant(conversationId, userId);
    await this.prisma.conversationParticipant.update({
      where: { conversationId_userId: { conversationId, userId } },
      data: { lastReadAt: new Date() },
    });
    return { ok: true };
  }

  async createOrGet(userId: string, otherUserId: string) {
    await this.policy.assertCanMessage(userId, otherUserId);
    const pairKey = buildPairKey(userId, otherUserId);
    const existing = await this.prisma.conversation.findUnique({ where: { pairKey } });
    if (existing) {
      await this.prisma.conversationParticipant.updateMany({
        where: { conversationId: existing.id, userId, leftAt: { not: null } },
        data: { leftAt: null, joinedAt: new Date() },
      });
      await this.policy.assertParticipant(existing.id, userId);
      return { id: existing.id, created: false };
    }

    const conversation = await this.prisma.$transaction(async (tx) => {
      const created = await tx.conversation.create({
        data: { pairKey, kind: 'DIRECT' },
      });
      await tx.conversationParticipant.createMany({
        data: [
          { conversationId: created.id, userId },
          { conversationId: created.id, userId: otherUserId },
        ],
      });
      return created;
    });

    return { id: conversation.id, created: true };
  }

  async leave(conversationId: string, userId: string) {
    await this.policy.assertParticipant(conversationId, userId);
    await this.prisma.conversationParticipant.update({
      where: { conversationId_userId: { conversationId, userId } },
      data: { leftAt: new Date() },
    });
    return { ok: true };
  }

  async get(conversationId: string, userId: string) {
    await this.policy.assertParticipant(conversationId, userId);
    const conversation = await this.prisma.conversation.findUniqueOrThrow({
      where: { id: conversationId },
      include: { participants: { include: { user: { include: { profile: true } } } } },
    });
    const other = conversation.participants.find((p) => p.userId !== userId);
    return {
      id: conversation.id,
      otherUser: other
        ? {
            id: other.userId,
            username: other.user.profile?.username ?? 'member',
            displayName: other.user.profile?.displayName ?? 'Member',
          }
        : null,
      lastMessageAt: conversation.lastMessageAt?.toISOString() ?? null,
    };
  }
}
