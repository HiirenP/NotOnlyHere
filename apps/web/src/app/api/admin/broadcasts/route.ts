import { forwardToApi } from '@/lib/bff';

export async function GET(request: Request) {
  return forwardToApi(request, '/admin/broadcasts', { withQuery: true });
}

export async function POST(request: Request) {
  return forwardToApi(request, '/admin/broadcasts', { method: 'POST', withBody: true });
}
