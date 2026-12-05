import { requireAccount } from '@/lib/require-account';
import { CircleInviteScreen } from '@/design/screens/member/PeopleScreens';

export default async function CircleInvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const account = await requireAccount(`/app/circles/invites/${encodeURIComponent(token)}`);
  return <CircleInviteScreen account={account} token={token} />;
}
