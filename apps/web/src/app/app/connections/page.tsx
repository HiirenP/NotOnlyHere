import { requireAccount } from '@/lib/require-account';
import { ConnectionsInboxScreen } from '@/design/screens/member/PeopleScreens';

export default async function ConnectionsPage() {
  const account = await requireAccount('/app/connections');
  return <ConnectionsInboxScreen account={account} />;
}
