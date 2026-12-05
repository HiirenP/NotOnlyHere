import { forwardToApi } from '@/lib/bff';

export async function POST(request: Request) {
  return forwardToApi(request, '/admin/roles/assign');
}