import { forwardToApi } from '@/lib/bff';

export async function GET(request: Request) {
  return forwardToApi(request, '/ai/conversations');
}

export async function POST(request: Request) {
  return forwardToApi(request, '/ai/conversations', { withBody: false });
}