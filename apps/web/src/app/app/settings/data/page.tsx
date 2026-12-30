import { requireAccount } from '@/lib/require-account';
import { SettingsExportScreen } from '@/design/screens/member/SettingsScreens';

export default async function SettingsDataPage() {
  const account = await requireAccount('/app/settings/data');
  return <SettingsExportScreen account={account} />;
}
