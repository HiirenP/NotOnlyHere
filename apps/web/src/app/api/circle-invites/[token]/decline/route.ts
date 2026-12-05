import { proxyMutate } from '@/lib/bff-route';

export async function POST(_request: Request, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  return proxyMutate(`/circle-invites/${encodeURIComponent(token)}/decline`, 'POST');
}
