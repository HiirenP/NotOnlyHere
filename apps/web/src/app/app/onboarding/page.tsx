import { requireAccount } from '@/lib/require-account';
import { OnboardingScreen } from '@/design/screens/member/OnboardingScreen';

export default async function OnboardingPage() {
  const account = await requireAccount('/app/onboarding');
  return <OnboardingScreen account={account} />;
}
