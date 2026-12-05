import { proxyMutate } from '@/lib/bff-route';

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return proxyMutate(`/account/sessions/${encodeURIComponent(id)}`, 'DELETE');
}
