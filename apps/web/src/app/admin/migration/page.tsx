import { requireAdmin } from '@/lib/require-account';
import { AdminMigrationScreen } from '@/design/screens/admin/AdminScreens';

export default async function AdminMigrationPage() {
  await requireAdmin('/admin/migration');
  return <AdminMigrationScreen />;
}
