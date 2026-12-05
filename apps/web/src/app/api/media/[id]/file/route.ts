import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { forwardSetCookies, proxyToApi } from '@/lib/api-server';

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const cookieStore = await cookies();
  const response = await proxyToApi(`/api/v1/media/${encodeURIComponent(id)}/file`, {
    cookieHeader: cookieStore.toString(),
  });
  const buffer = Buffer.from(await response.arrayBuffer());
  const headers = new Headers();
  const contentType = response.headers.get('content-type');
  if (contentType) headers.set('content-type', contentType);
  const contentLength = response.headers.get('content-length');
  if (contentLength) headers.set('content-length', contentLength);
  headers.set('cache-control', 'private, max-age=3600');
  const next = new NextResponse(buffer, { status: response.status, headers });
  forwardSetCookies(response, next.headers);
  return next;
}
