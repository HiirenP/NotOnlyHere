import { proxyMutate } from '@/lib/bff-route';

export async function POST(request: Request) {
  return proxyMutate('/stories', 'POST', await request.text());
}
