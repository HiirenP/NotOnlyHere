import { requireAccount } from '@/lib/require-account';
import { StoryComposerScreen } from '@/design/screens/member/StoryComposerScreen';

export default async function NewStoryPage() {
  const account = await requireAccount('/app/stories/new');
  return <StoryComposerScreen account={account} />;
}
