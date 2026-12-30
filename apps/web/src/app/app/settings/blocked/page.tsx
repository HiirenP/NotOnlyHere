import { requireAccount } from '@/lib/require-account';
import { BlockedAccountsScreen } from '@/design/screens/member/SettingsScreens';

export default async function BlockedAccountsPage() {
  const account = await requireAccount('/app/settings/blocked');
  return <BlockedAccountsScreen account={account} />;
}
