import { proxyMutate } from '@/lib/bff-route';

type Ctx = { params: Promise<{ id: string; userId: string }> };

export async function PUT(request: Request, context: Ctx) {
  const { id, userId } = await context.params;
  const body = (await request.text()) || '{}';
  return proxyMutate(`/circles/${encodeURIComponent(id)}/mutes/${encodeURIComponent(userId)}`, 'PUT', body);
}

export async function DELETE(_request: Request, context: Ctx) {
  const { id, userId } = await context.params;
  return proxyMutate(`/circles/${encodeURIComponent(id)}/mutes/${encodeURIComponent(userId)}`, 'DELETE');
}
