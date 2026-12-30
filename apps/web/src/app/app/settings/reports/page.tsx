import { requireAccount } from '@/lib/require-account';
import { SettingsReportsScreen } from '@/design/screens/member/SettingsScreens';

export default async function SettingsReportsPage() {
  const account = await requireAccount('/app/settings/reports');
  return <SettingsReportsScreen account={account} />;
}
