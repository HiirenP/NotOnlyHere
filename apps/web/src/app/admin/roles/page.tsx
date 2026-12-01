import { requireAdmin } from '@/lib/require-account';
import { AdminRolesScreen } from '@/design/screens/admin/AdminScreens';

export default async function AdminRolesPage() {
  await requireAdmin('/admin/roles');
  return <AdminRolesScreen />;
}
