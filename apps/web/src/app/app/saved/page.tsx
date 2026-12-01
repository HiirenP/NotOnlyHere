import { requireAccount } from '@/lib/require-account';
import { SavedPostsScreen } from '@/design/screens/member/CommunityScreens';

export default async function SavedPage() {
  const account = await requireAccount('/app/saved');
  return <SavedPostsScreen account={account} />;
}
