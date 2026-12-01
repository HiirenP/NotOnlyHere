import { forwardToApi, type Params } from '@/lib/bff';

const ACTIONS = new Set(['suspend', 'ban', 'restore']);

export async function POST(request: Request, { params }: Params<{ id: string; action: string }>) {
  const { id, action } = await params;
  if (!ACTIONS.has(action)) {
    return Response.json({ code: 'NOT_FOUND', message: 'Unknown action.' }, { status: 404 });
  }
  return forwardToApi(request, `/admin/users/${encodeURIComponent(id)}/${action}`);
}