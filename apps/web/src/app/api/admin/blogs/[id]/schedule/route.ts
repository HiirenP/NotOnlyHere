import { forwardToApi, type Params } from '@/lib/bff';

export async function POST(request: Request, { params }: Params<{ id: string }>) {
  const { id } = await params;
  return forwardToApi(request, `/admin/blogs/${encodeURIComponent(id)}/schedule`, { method: 'POST', withBody: true });
}
