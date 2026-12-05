import { requireAccount } from '@/lib/require-account';
import { InviteScreen } from '@/design/screens/member/InviteScreen';

export default async function InvitePage() {
  const account = await requireAccount('/app/invite');
  return <InviteScreen account={account} />;
}
