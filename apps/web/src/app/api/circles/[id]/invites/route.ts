import { proxyGet, proxyMutate } from '@/lib/bff-route';

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Ctx) {
  const { id } = await context.params;
  return proxyGet(`/circles/${encodeURIComponent(id)}/invites`);
}

export async function POST(request: Request, context: Ctx) {
  const { id } = await context.params;
  return proxyMutate(`/circles/${encodeURIComponent(id)}/invites`, 'POST', await request.text());
}
