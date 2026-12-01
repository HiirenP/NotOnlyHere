import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { proxyToApi } from '@/lib/api-server';

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const cookieStore = await cookies();
  const response = await proxyToApi(`/api/v1/account/export/${encodeURIComponent(id)}/download`, {
    method: 'GET',
    cookieHeader: cookieStore.toString(),
  });
  const headers = new Headers();
  for (const name of ['content-type', 'content-disposition']) {
    const value = response.headers.get(name);
    if (value) headers.set(name, value);
  }
  return new NextResponse(await response.arrayBuffer(), { status: response.status, headers });
}
