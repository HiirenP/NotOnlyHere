import { forwardToApi, type Params } from '@/lib/bff';

export async function GET(request: Request, { params }: Params<{ id: string }>) {
  const { id } = await params;
  return forwardToApi(request, `/admin/blogs/${encodeURIComponent(id)}`);
}

export async function PATCH(request: Request, { params }: Params<{ id: string }>) {
  const { id } = await params;
  return forwardToApi(request, `/admin/blogs/${encodeURIComponent(id)}`);
}

export async function DELETE(request: Request, { params }: Params<{ id: string }>) {
  const { id } = await params;
  return forwardToApi(request, `/admin/blogs/${encodeURIComponent(id)}`);
}