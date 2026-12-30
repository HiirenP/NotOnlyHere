import { requireAccount } from '@/lib/require-account';
import { SettingsSecurityScreen } from '@/design/screens/member/SettingsScreens';

export default async function SettingsSecurityPage() {
  const account = await requireAccount('/app/settings/security');
  return <SettingsSecurityScreen account={account} />;
}
