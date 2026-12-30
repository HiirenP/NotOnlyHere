import type { Prisma } from '@prisma/client';

export const MODERATION_REMOVED_BODY = '[removed by moderation]';

/**
 * Soft-deletes a post or comment as part of a moderation ACTIONED disposition.
 * Must be called with the transaction client so it commits atomically with the flag/report update.
 * Returns true when a row was actually taken down (false if missing or already deleted).
 */
export async function takeDownContent(
  tx: Prisma.TransactionClient,
  target: { type: 'post' | 'comment'; id: string },
): Promise<boolean> {
  const data = {
    status: 'DELETED' as const,
    deletedAt: new Date(),
    body: MODERATION_REMOVED_BODY,
    version: { increment: 1 },
  };
  const result =
    target.type === 'post'
      ? await tx.post.updateMany({ where: { id: target.id, status: 'ACTIVE' }, data })
      : await tx.comment.updateMany({ where: { id: target.id, status: 'ACTIVE' }, data });
  return result.count > 0;
}
