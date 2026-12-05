import { forwardToApi } from '@/lib/bff';

export async function GET(request: Request) {
  return forwardToApi(request, '/events', { withQuery: true });
}

/** Staff-only on the API (`event.write`); non-staff receive the API's 403 unchanged. */
export async function POST(request: Request) {
  return forwardToApi(request, '/events');
}