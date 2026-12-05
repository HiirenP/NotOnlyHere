import { proxyMutate } from '@/lib/bff-route';

export async function POST(request: Request, context: { params: Promise<{ id: string; postId: string }> }) {
  const { id, postId } = await context.params;
  return proxyMutate(
    `/circles/${encodeURIComponent(id)}/posts/${encodeURIComponent(postId)}/remove`,
    'POST',
    await request.text(),
  );
}
