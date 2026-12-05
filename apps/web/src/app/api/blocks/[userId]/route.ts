import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { proxyToApi } from '@/lib/api-server';

export async function DELETE(_request: Request, context: { params: Promise<{ userId: string }> }) {
  const { userId } = await context.params;
  const cookieStore = await cookies();
  const response = await proxyToApi(`/api/v1/blocks/${encodeURIComponent(userId)}`, {
    method: 'DELETE',
    cookieHeader: cookieStore.toString(),
  });
  return new NextResponse(await response.text(), { status: response.status });
}
