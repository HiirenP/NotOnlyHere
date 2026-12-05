import { proxyMutate } from '@/lib/bff-route';

export async function DELETE(_request: Request, context: { params: Promise<{ id: string; inviteId: string }> }) {
  const { id, inviteId } = await context.params;
  return proxyMutate(`/circles/${encodeURIComponent(id)}/invites/${encodeURIComponent(inviteId)}`, 'DELETE');
}
