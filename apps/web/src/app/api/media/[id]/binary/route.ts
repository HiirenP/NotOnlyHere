import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { forwardSetCookies, proxyToApi } from '@/lib/api-server';

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const cookieStore = await cookies();
  const bytes = Buffer.from(await request.arrayBuffer());
  const contentType = request.headers.get('content-type') ?? 'application/octet-stream';
  const uploadToken = request.headers.get('x-upload-token') ?? '';

  const response = await proxyToApi(`/api/v1/media/${encodeURIComponent(id)}/binary`, {
    method: 'PUT',
    cookieHeader: cookieStore.toString(),
    headers: {
      'content-type': contentType,
      'x-upload-token': uploadToken,
    },
    body: bytes,
  });
  const next = new NextResponse(await response.text(), { status: response.status });
  forwardSetCookies(response, next.headers);
  return next;
}
