import { forwardToApi, type Params } from '@/lib/bff';

export async function DELETE(request: Request, { params }: Params<{ userId: string; roleKey: string }>) {
  const { userId, roleKey } = await params;
  return forwardToApi(
    request,
    `/admin/roles/assign/${encodeURIComponent(userId)}/${encodeURIComponent(roleKey)}`,
  );
}