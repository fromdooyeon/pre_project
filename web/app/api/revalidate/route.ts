import { timingSafeEqual } from 'node:crypto';
import { revalidatePath, revalidateTag } from 'next/cache';
import { NextResponse, type NextRequest } from 'next/server';

/** the crawler calls this after each run so the site shows the new data at once */
export async function POST(req: NextRequest) {
  const secret = process.env.REVALIDATE_SECRET;
  const got = req.headers.get('x-revalidate-secret') ?? '';
  if (!secret || got.length !== secret.length || !timingSafeEqual(Buffer.from(got), Buffer.from(secret))) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  revalidateTag('site');
  revalidatePath('/', 'layout');
  return NextResponse.json({ revalidated: true, at: new Date().toISOString() });
}
