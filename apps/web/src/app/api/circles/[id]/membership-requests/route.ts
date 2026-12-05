import { proxyGet } from '@/lib/bff-route';

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return proxyGet(`/circles/${encodeURIComponent(id)}/membership-requests`);
}
