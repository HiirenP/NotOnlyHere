import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { FeedPolicyService } from './feed-policy.service';
import { PostsService } from './posts.service';

@Injectable()
export class BookmarksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly policy: FeedPolicyService,
    private readonly posts: PostsService,
  ) {}

  async save(postId: string, userId: string) {
    const post = await this.prisma.post.findFirst({
      where: { id: postId, deletedAt: null, status: 'ACTIVE' },
    });
    if (!post) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Post not found.' });
    const context = await this.policy.getViewerContext(userId);
    if (!this.policy.canViewPost(userId, post, context)) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Post not found.' });
    }

    await this.prisma.postBookmark.upsert({
      where: { userId_postId: { userId, postId } },
      update: {},
      create: { userId, postId },
    });
    return { ok: true, bookmarked: true };
  }

  async remove(postId: string, userId: string) {
    await this.prisma.postBookmark.deleteMany({ where: { userId, postId } });
    return { ok: true, bookmarked: false };
  }

  async list(userId: string, options: { cursor?: string; limit?: number }) {
    const limit = Math.min(Math.max(options.limit ?? 20, 1), 50);
    let cursorDate: Date | undefined;
    let cursorPostId: string | undefined;
    if (options.cursor) {
      const [createdAt, postId] = Buffer.from(options.cursor, 'base64url').toString('utf8').split('|');
      cursorDate = new Date(createdAt);
      cursorPostId = postId;
    }

    const rows = await this.prisma.postBookmark.findMany({
      where: {
        userId,
        ...(cursorDate && cursorPostId
          ? {
              OR: [
                { createdAt: { lt: cursorDate } },
                { createdAt: cursorDate, postId: { lt: cursorPostId } },
              ],
            }
          : {}),
        post: { deletedAt: null, status: 'ACTIVE' },
      },
      orderBy: [{ createdAt: 'desc' }, { postId: 'desc' }],
      take: limit + 1,
      include: {
        post: {
          include: {
            author: { include: { profile: true } },
            anonymousAuthor: true,
            media: { include: { media: true }, orderBy: { position: 'asc' } },
            linkPreview: true,
            reactions: true,
            _count: { select: { comments: true } },
          },
        },
      },
    });

    const page = rows.slice(0, limit);
    const context = await this.policy.getViewerContext(userId);
    const items = page
      .filter((row) => this.policy.canViewPost(userId, row.post, context))
      .map((row) => ({
        ...this.posts.serialize(row.post as never, userId, context),
        bookmarked: true,
        bookmarkedAt: row.createdAt.toISOString(),
      }));

    const last = page[page.length - 1];
    return {
      items,
      nextCursor:
        rows.length > limit && last
          ? Buffer.from(`${last.createdAt.toISOString()}|${last.postId}`).toString('base64url')
          : null,
    };
  }

  async isBookmarked(postId: string, userId: string) {
    const row = await this.prisma.postBookmark.findUnique({
      where: { userId_postId: { userId, postId } },
      select: { postId: true },
    });
    return Boolean(row);
  }

  async bookmarkedSet(userId: string, postIds: string[]) {
    if (!postIds.length) return new Set<string>();
    const rows = await this.prisma.postBookmark.findMany({
      where: { userId, postId: { in: postIds } },
      select: { postId: true },
    });
    return new Set(rows.map((r) => r.postId));
  }
}
