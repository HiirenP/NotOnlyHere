import { forwardToApi, type Params } from '@/lib/bff';

export async function POST(request: Request, { params }: Params<{ id: string }>) {
  const { id } = await params;
  return forwardToApi(request, `/admin/donations/${encodeURIComponent(id)}/refund`, { method: 'POST' });
}
