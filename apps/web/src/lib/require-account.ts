import { cookies } from 'next/headers';
import type { AccountResponse } from '@notonlyhere/contracts';
import { proxyToApi } from '@/lib/api-server';
import { ingressRedirect } from '@/lib/navigation';

export async function getAccount(): Promise<AccountResponse | null> {
  const cookieStore = await cookies();
  const response = await proxyToApi('/api/v1/account', { cookieHeader: cookieStore.toString() });
  if (!response.ok) return null;
  return response.json();
}

export async function requireAccount(
  returnTo: string,
  options?: { skipOnboardingGate?: boolean },
): Promise<AccountResponse> {
  const account = await getAccount();
  if (!account) {
    await ingressRedirect(`/login?returnTo=${encodeURIComponent(returnTo)}`);
    throw new Error('Redirecting to login');
  }

  const isOnboardingRoute = returnTo === '/app/onboarding' || returnTo.startsWith('/app/onboarding');
  const wantsApp = returnTo === '/app' || returnTo.startsWith('/app/');

  // New members must complete (or skip) the welcome guide before using the app.
  if (!options?.skipOnboardingGate && wantsApp && !isOnboardingRoute && !account.onboardingCompletedAt) {
    await ingressRedirect('/app/onboarding');
    throw new Error('Redirecting to onboarding');
  }

  // Already finished — don't keep them on the welcome wizard.
  if (isOnboardingRoute && account.onboardingCompletedAt) {
    await ingressRedirect('/app/feed');
    throw new Error('Redirecting to feed');
  }

  return account;
}

export async function requireAdmin(returnTo: string): Promise<AccountResponse> {
  const account = await requireAccount(returnTo);
  // Any admin role may open the console; the API enforces per-endpoint permissions.
  const isAdmin = ['SUPER_ADMIN', 'STAFF', 'MODERATOR', 'CONTENT_EDITOR', 'ANALYST'].some((role) =>
    account.roles.includes(role),
  );
  if (!isAdmin) {
    await ingressRedirect('/app');
    throw new Error('Redirecting to app');
  }
  return account;
}
