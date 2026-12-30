import { forwardToApi } from '@/lib/bff';

export async function GET(request: Request) {
  return forwardToApi(request, '/events', { withQuery: true });
}

export async function POST(request: Request) {
  return forwardToApi(request, '/events', { method: 'POST', withBody: true });
}
