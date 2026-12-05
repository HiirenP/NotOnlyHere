import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { forwardSetCookies, proxyToApi } from '@/lib/api-server';

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const cookieStore = await cookies();
  const body = await request.text();
  const response = await proxyToApi(`/api/v1/media/${encodeURIComponent(id)}/complete`, {
    method: 'POST',
    cookieHeader: cookieStore.toString(),
    body,
  });
  const next = new NextResponse(await response.text(), { status: response.status });
  forwardSetCookies(response, next.headers);
  return next;
}
