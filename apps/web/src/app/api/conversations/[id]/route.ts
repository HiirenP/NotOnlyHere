import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { forwardSetCookies, proxyToApi } from '@/lib/api-server';

type Params = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Params) {
  const { id } = await params;
  const cookieStore = await cookies();
  const response = await proxyToApi(`/api/v1/conversations/${encodeURIComponent(id)}`, {
    cookieHeader: cookieStore.toString(),
  });
  const payload = await response.text();
  const next = new NextResponse(payload, { status: response.status });
  forwardSetCookies(response, next.headers);
  return next;
}

export async function DELETE(request: Request, { params }: Params) {
  const { id } = await params;
  const cookieStore = await cookies();
  const response = await proxyToApi(`/api/v1/conversations/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    cookieHeader: cookieStore.toString(),
  });
  const payload = await response.text();
  const next = new NextResponse(payload, { status: response.status });
  forwardSetCookies(response, next.headers);
  return next;
}
