import { proxyGet } from '@/lib/bff-route';

export async function GET(request: Request) {
  return proxyGet('/stories/rail', request);
}
