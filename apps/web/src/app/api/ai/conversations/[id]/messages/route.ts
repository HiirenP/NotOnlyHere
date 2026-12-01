import { forwardToApi, type Params } from '@/lib/bff';

export async function GET(request: Request, { params }: Params<{ id: string }>) {
  const { id } = await params;
  return forwardToApi(request, `/ai/conversations/${encodeURIComponent(id)}/messages`, { withQuery: true });
}

export async function POST(request: Request, { params }: Params<{ id: string }>) {
  const { id } = await params;
  return forwardToApi(request, `/ai/conversations/${encodeURIComponent(id)}/messages`);
}