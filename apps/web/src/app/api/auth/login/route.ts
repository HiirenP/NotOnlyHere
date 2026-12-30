import { NextResponse } from 'next/server';
import { forwardSetCookies, proxyToApi } from '@/lib/api-server';
import { redirectTo } from '@/lib/redirect';

type LoginPayload = {
  email: string;
  password: string;
  returnTo?: string;
};

async function parseLoginPayload(request: Request): Promise<LoginPayload> {
  const contentType = request.headers.get('content-type') ?? '';

  if (contentType.includes('application/json')) {
    const body = (await request.json().catch(() => ({}))) as Partial<LoginPayload>;
    return {
      email: body.email ?? '',
      password: body.password ?? '',
      returnTo: body.returnTo,
    };
  }

  const form = await request.formData();
  return {
    email: String(form.get('email') ?? ''),
    password: String(form.get('password') ?? ''),
    returnTo: String(form.get('returnTo') ?? '/app'),
  };
}

function wantsJsonResponse(request: Request) {
  const accept = request.headers.get('accept') ?? '';
  const contentType = request.headers.get('content-type') ?? '';
  return contentType.includes('application/json') || accept.includes('application/json');
}

export async function POST(request: Request) {
  const payload = await parseLoginPayload(request);
  const response = await proxyToApi('/api/v1/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    if (!wantsJsonResponse(request)) {
      const params = new URLSearchParams({ error: 'invalid' });
      if (payload.returnTo) params.set('returnTo', payload.returnTo);
      return redirectTo(`/login?${params.toString()}`, request);
    }
    return NextResponse.json(data, { status: response.status });
  }

  let returnTo = typeof data.returnTo === 'string' ? data.returnTo : '/app';

  // After login, send new members into the welcome guide instead of the feed.
  const setCookies = response.headers.getSetCookie?.() ?? [];
  const cookieHeader =
    setCookies.length > 0
      ? setCookies.map((c) => c.split(';')[0]).join('; ')
      : (response.headers.get('set-cookie')?.split(',').map((c) => c.split(';')[0].trim()).join('; ') ?? '');
  if (cookieHeader) {
    const accountRes = await proxyToApi('/api/v1/account', { cookieHeader });
    if (accountRes.ok) {
      const account = (await accountRes.json().catch(() => null)) as { onboardingCompletedAt?: string | null } | null;
      const goingToApp = returnTo === '/app' || returnTo.startsWith('/app/');
      const alreadyOnboarding = returnTo === '/app/onboarding' || returnTo.startsWith('/app/onboarding');
      if (goingToApp && !alreadyOnboarding && account && !account.onboardingCompletedAt) {
        returnTo = '/app/onboarding';
      }
    }
  }

  const next = redirectTo(returnTo, request);
  forwardSetCookies(response, next.headers);
  return next;
}
