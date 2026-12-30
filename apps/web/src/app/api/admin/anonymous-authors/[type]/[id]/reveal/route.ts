import { forwardToApi, type Params } from '@/lib/bff';

export async function POST(request: Request, { params }: Params<{ type: string; id: string }>) {
  const { type, id } = await params;
  return forwardToApi(request, `/admin/anonymous-authors/${encodeURIComponent(type)}/${encodeURIComponent(id)}/reveal`, {
    method: 'POST',
    withBody: true,
  });
}
