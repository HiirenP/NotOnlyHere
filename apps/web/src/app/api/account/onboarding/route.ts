import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { forwardSetCookies, proxyToApi } from '@/lib/api-server';

export async function PATCH() {
  const cookieStore = await cookies();
  const response = await proxyToApi('/api/v1/account/onboarding', {
    method: 'PATCH',
    cookieHeader: cookieStore.toString(),
    body: '{}',
  });
  const next = new NextResponse(await response.text(), {
    status: response.status,
    headers: { 'content-type': 'application/json' },
  });
  forwardSetCookies(response, next.headers);
  return next;
}
