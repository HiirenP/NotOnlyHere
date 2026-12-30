import { requireAccount } from '@/lib/require-account';
import { SettingsProfileScreen } from '@/design/screens/member/SettingsScreens';

export default async function SettingsProfilePage() {
  const account = await requireAccount('/app/settings/profile');
  return <SettingsProfileScreen account={account} />;
}
