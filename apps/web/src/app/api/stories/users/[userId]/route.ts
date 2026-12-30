import { proxyGet } from '@/lib/bff-route';

export async function GET(request: Request, context: { params: Promise<{ userId: string }> }) {
  const { userId } = await context.params;
  return proxyGet(`/stories/users/${encodeURIComponent(userId)}`, request);
}
