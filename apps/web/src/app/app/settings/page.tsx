import { requireAccount } from '@/lib/require-account';
import { SettingsScreen } from '@/design/screens/member/SettingsScreens';

export default async function SettingsPage() {
  const account = await requireAccount('/app/settings');
  return <SettingsScreen account={account} />;
}
