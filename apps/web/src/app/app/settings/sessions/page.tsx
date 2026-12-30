import { requireAccount } from '@/lib/require-account';
import { SettingsSessionsScreen } from '@/design/screens/member/SettingsScreens';

export default async function SettingsSessionsPage() {
  const account = await requireAccount('/app/settings/sessions');
  return <SettingsSessionsScreen account={account} />;
}
