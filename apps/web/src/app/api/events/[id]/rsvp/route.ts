import { forwardToApi, type Params } from '@/lib/bff';

export async function PUT(request: Request, { params }: Params<{ id: string }>) {
  const { id } = await params;
  return forwardToApi(request, `/events/${encodeURIComponent(id)}/rsvp`);
}

export async function DELETE(request: Request, { params }: Params<{ id: string }>) {
  const { id } = await params;
  return forwardToApi(request, `/events/${encodeURIComponent(id)}/rsvp`);
}