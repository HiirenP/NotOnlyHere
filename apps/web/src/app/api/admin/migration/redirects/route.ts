import { forwardToApi } from '@/lib/bff';

export async function GET(request: Request) {
  return forwardToApi(request, '/admin/migration/redirects');
}

export async function POST(request: Request) {
  return forwardToApi(request, '/admin/migration/redirects', { method: 'POST', withBody: true });
}
