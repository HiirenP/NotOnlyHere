import { requireAccount } from '@/lib/require-account';
import { SettingsDeleteScreen } from '@/design/screens/member/SettingsScreens';

export default async function SettingsDeletePage() {
  const account = await requireAccount('/app/settings/delete');
  return <SettingsDeleteScreen account={account} />;
}
