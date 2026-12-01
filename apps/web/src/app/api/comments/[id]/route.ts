import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { forwardSetCookies, proxyToApi } from '@/lib/api-server';

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const cookieStore = await cookies();
  const body = await request.text();
  const response = await proxyToApi(`/api/v1/comments/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    cookieHeader: cookieStore.toString(),
    body,
  });
  const next = new NextResponse(await response.text(), { status: response.status });
  forwardSetCookies(response, next.headers);
  return next;
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const cookieStore = await cookies();
  const response = await proxyToApi(`/api/v1/comments/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    cookieHeader: cookieStore.toString(),
  });
  const next = new NextResponse(await response.text(), { status: response.status });
  forwardSetCookies(response, next.headers);
  return next;
}
