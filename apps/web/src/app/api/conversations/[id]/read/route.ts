import { forwardToApi, type Params } from '@/lib/bff';

export async function POST(request: Request, { params }: Params<{ id: string }>) {
  const { id } = await params;
  return forwardToApi(request, `/conversations/${encodeURIComponent(id)}/read`, { withBody: false });
}