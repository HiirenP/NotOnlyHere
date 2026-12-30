import { requireAccount } from '@/lib/require-account';
import { SettingsAvaScreen } from '@/design/screens/member/SettingsScreens';

export default async function SettingsAvaPage() {
  const account = await requireAccount('/app/settings/ava');
  return <SettingsAvaScreen account={account} />;
}
