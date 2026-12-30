import { forwardToApi } from '@/lib/bff';

export async function GET(request: Request) {
  return forwardToApi(request, '/admin/analytics/dashboard', { withQuery: true });
}
