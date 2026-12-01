import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { forwardSetCookies, proxyToApi } from '@/lib/api-server';

/**
 * Thin BFF passthrough: forwards session cookies, optional query string and body to the Nest API
 * and relays status + JSON payload (and any refreshed cookies) back to the browser.
 */
export async function forwardToApi(
  request: Request,
  apiPath: string,
  options: { method?: string; withQuery?: boolean; withBody?: boolean } = {},
) {
  const method = options.method ?? request.method;
  const cookieStore = await cookies();
  const query = options.withQuery ? new URL(request.url).searchParams.toString() : '';
  const hasBody = options.withBody ?? !['GET', 'HEAD', 'DELETE'].includes(method);
  const response = await proxyToApi(`/api/v1${apiPath}${query ? `?${query}` : ''}`, {
    method,
    cookieHeader: cookieStore.toString(),
    ...(hasBody ? { body: await request.text() } : {}),
  });
  const next = new NextResponse(await response.text(), {
    status: response.status,
    headers: { 'content-type': response.headers.get('content-type') ?? 'application/json' },
  });
  forwardSetCookies(response, next.headers);
  return next;
}

type Params<T> = { params: Promise<T> };
export type { Params };
