import { proxyMutate } from '@/lib/bff-route';

export async function DELETE(_request: Request, context: { params: Promise<{ id: string; userId: string }> }) {
  const { id, userId } = await context.params;
  return proxyMutate(`/circles/${encodeURIComponent(id)}/members/${encodeURIComponent(userId)}`, 'DELETE');
}
