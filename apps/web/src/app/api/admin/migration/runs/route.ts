import { forwardToApi } from '@/lib/bff';

export async function GET(request: Request) {
  return forwardToApi(request, '/admin/migration/runs', { withQuery: true });
}

export async function POST(request: Request) {
  return forwardToApi(request, '/admin/migration/runs', { method: 'POST', withBody: true });
}
