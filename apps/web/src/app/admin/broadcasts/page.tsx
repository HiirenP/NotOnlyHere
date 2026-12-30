import { requireAdmin } from '@/lib/require-account';
import { AdminBroadcastsScreen } from '@/design/screens/admin/AdminScreens';

export default async function AdminBroadcastsPage() {
  await requireAdmin('/admin/broadcasts');
  return <AdminBroadcastsScreen />;
}
