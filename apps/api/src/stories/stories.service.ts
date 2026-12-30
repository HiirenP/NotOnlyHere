import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { MediaService } from '../media/media.service';
import { PrismaService } from '../prisma/prisma.service';

const STORY_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_ACTIVE_STORIES = 30;
const MAX_CAPTION = 200;

@Injectable()
export class StoriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly media: MediaService,
  ) {}

  private activeWhere(now = new Date()) {
    return {
      deletedAt: null,
      expiresAt: { gt: now },
    };
  }

  private async acceptedPeerIds(userId: string) {
    const connections = await this.prisma.connection.findMany({
      where: {
        status: 'ACCEPTED',
        OR: [{ requesterId: userId }, { addresseeId: userId }],
      },
      select: { requesterId: true, addresseeId: true },
    });
    return connections.map((c) => (c.requesterId === userId ? c.addresseeId : c.requesterId));
  }

  private async assertCanViewAuthor(viewerId: string, authorId: string) {
    if (viewerId === authorId) return;
    const peerIds = await this.acceptedPeerIds(viewerId);
    if (!peerIds.includes(authorId)) {
      throw new ForbiddenException({ code: 'FORBIDDEN', message: 'You can only view stories from connections.' });
    }
  }

  async create(userId: string, input: { mediaId: string; caption?: string | null }) {
    await this.media.assertOwnedReadyMedia(userId, input.mediaId, 'STORY_IMAGE');

    const caption = input.caption?.trim() || null;
    if (caption && caption.length > MAX_CAPTION) {
      throw new BadRequestException({ code: 'CAPTION_TOO_LONG', message: `Caption must be ${MAX_CAPTION} characters or fewer.` });
    }

    const now = new Date();
    const activeCount = await this.prisma.story.count({
      where: { authorUserId: userId, ...this.activeWhere(now) },
    });
    if (activeCount >= MAX_ACTIVE_STORIES) {
      throw new BadRequestException({
        code: 'STORY_LIMIT',
        message: `You can have at most ${MAX_ACTIVE_STORIES} active stories.`,
      });
    }

    const story = await this.prisma.story.create({
      data: {
        authorUserId: userId,
        mediaId: input.mediaId,
        caption,
        expiresAt: new Date(now.getTime() + STORY_TTL_MS),
      },
    });

    return {
      id: story.id,
      mediaUrl: this.media.mediaUrl(story.mediaId)!,
      caption: story.caption,
      createdAt: story.createdAt.toISOString(),
      expiresAt: story.expiresAt.toISOString(),
      viewed: true,
    };
  }

  async delete(userId: string, storyId: string) {
    const story = await this.prisma.story.findUnique({ where: { id: storyId } });
    if (!story || story.deletedAt) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Story not found.' });
    }
    if (story.authorUserId !== userId) {
      throw new ForbiddenException({ code: 'FORBIDDEN', message: 'You can only delete your own stories.' });
    }
    await this.prisma.story.update({
      where: { id: storyId },
      data: { deletedAt: new Date() },
    });
    return { ok: true };
  }

  async markViewed(viewerId: string, storyId: string) {
    const story = await this.prisma.story.findUnique({ where: { id: storyId } });
    if (!story || story.deletedAt || story.expiresAt.getTime() <= Date.now()) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Story not found.' });
    }
    await this.assertCanViewAuthor(viewerId, story.authorUserId);

    await this.prisma.storyView.upsert({
      where: { storyId_viewerUserId: { storyId, viewerUserId: viewerId } },
      create: { storyId, viewerUserId: viewerId },
      update: { viewedAt: new Date() },
    });

    return { ok: true };
  }

  async listUserStories(viewerId: string, authorId: string) {
    await this.assertCanViewAuthor(viewerId, authorId);

    const now = new Date();
    const [author, stories] = await Promise.all([
      this.prisma.profile.findUnique({ where: { userId: authorId } }),
      this.prisma.story.findMany({
        where: { authorUserId: authorId, ...this.activeWhere(now) },
        include: {
          views: { where: { viewerUserId: viewerId }, select: { storyId: true } },
        },
        orderBy: { createdAt: 'asc' },
      }),
    ]);

    if (!author) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'User not found.' });
    }

    return {
      userId: authorId,
      username: author.username,
      displayName: author.displayName,
      avatarUrl: this.media.mediaUrl(author.avatarMediaId),
      stories: stories.map((story) => ({
        id: story.id,
        mediaUrl: this.media.mediaUrl(story.mediaId)!,
        caption: story.caption,
        createdAt: story.createdAt.toISOString(),
        expiresAt: story.expiresAt.toISOString(),
        viewed: story.views.length > 0,
      })),
    };
  }

  async rail(viewerId: string) {
    const now = new Date();
    const peerIds = await this.acceptedPeerIds(viewerId);
    const authorIds = [viewerId, ...peerIds];

    const stories = await this.prisma.story.findMany({
      where: {
        authorUserId: { in: authorIds },
        ...this.activeWhere(now),
      },
      include: {
        author: { include: { profile: true } },
        views: { where: { viewerUserId: viewerId }, select: { storyId: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    type Group = {
      userId: string;
      username: string;
      displayName: string;
      avatarUrl: string | null;
      previewUrl: string;
      hasUnseen: boolean;
      latestAt: string;
      isSelf: boolean;
      storyCount: number;
    };

    const groups = new Map<string, Group>();
    for (const story of stories) {
      const profile = story.author.profile;
      if (!profile) continue;
      const existing = groups.get(story.authorUserId);
      const viewed = story.views.length > 0;
      // Own stories: treat as seen for ring purposes only after explicit view records exist for this item.
      // For self, "hasUnseen" means there is at least one story the user hasn't opened in the viewer yet.
      const itemUnseen = story.authorUserId === viewerId ? !viewed : !viewed;

      if (!existing) {
        groups.set(story.authorUserId, {
          userId: story.authorUserId,
          username: profile.username,
          displayName: profile.displayName,
          avatarUrl: this.media.mediaUrl(profile.avatarMediaId),
          previewUrl: this.media.mediaUrl(story.mediaId)!,
          hasUnseen: itemUnseen,
          latestAt: story.createdAt.toISOString(),
          isSelf: story.authorUserId === viewerId,
          storyCount: 1,
        });
      } else {
        existing.storyCount += 1;
        if (itemUnseen) existing.hasUnseen = true;
      }
    }

    const items = [...groups.values()].sort((a, b) => {
      if (a.isSelf !== b.isSelf) return a.isSelf ? -1 : 1;
      if (a.hasUnseen !== b.hasUnseen) return a.hasUnseen ? -1 : 1;
      return new Date(b.latestAt).getTime() - new Date(a.latestAt).getTime();
    });

    return { items };
  }
}
