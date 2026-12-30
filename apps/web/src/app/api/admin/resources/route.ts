import { forwardToApi } from '@/lib/bff';

export async function GET(request: Request) {
  return forwardToApi(request, '/resources', { withQuery: true });
}

export async function POST(request: Request) {
  return forwardToApi(request, '/resources', { method: 'POST', withBody: true });
}
