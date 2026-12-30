import { forwardToApi, type Params } from '@/lib/bff';

export async function POST(request: Request, { params }: Params<{ id: string }>) {
  const { id } = await params;
  return forwardToApi(request, `/admin/circles/${encodeURIComponent(id)}/feature`, { method: 'POST', withBody: false });
}
