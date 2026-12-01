import { ingressRedirect } from '@/lib/navigation';

/** Convenience alias: invite links resolve to the authenticated member route. */
export default async function CircleInviteAliasPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  await ingressRedirect(`/app/circles/invites/${encodeURIComponent(token)}`);
}
