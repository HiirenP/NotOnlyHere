import { proxyMutate } from '@/lib/bff-route';

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return proxyMutate(`/stories/${encodeURIComponent(id)}/view`, 'POST');
}
