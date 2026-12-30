import { requireAccount } from '@/lib/require-account';
import { SettingsConnectionsScreen } from '@/design/screens/member/SettingsScreens';

export default async function SettingsConnectionsPage() {
  const account = await requireAccount('/app/settings/connections');
  return <SettingsConnectionsScreen account={account} />;
}
