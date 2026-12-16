import { NextResponse } from 'next/server';
import { getImageSource } from '@/lib/data';
import { STORES } from '@/lib/stores';

// Runs in Seoul: the stores' sites and image CDNs answer Korean addresses only.
export const preferredRegion = 'icn1';
export const runtime = 'nodejs';

const MAX_BYTES = 5 * 1024 * 1024;
const UA = 'Mozilla/5.0 (compatible; ShinsangMoaBot/0.1; +https://shinsangmoa.vercel.app)';

/** Streams a product's official image. Only URLs stored on a product are fetched (no open proxy). */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const found = await getImageSource(decodeURIComponent(id));
  const src = found?.url;
  if (!found || !src || !/^https?:\/\//.test(src)) return new NextResponse(null, { status: 404 });

  const store = STORES.find((s) => s.id === found.store);
  try {
    const res = await fetch(src, {
      headers: { 'User-Agent': UA, Accept: 'image/avif,image/webp,image/*,*/*;q=0.8', ...(store && new URL(src).hostname.endsWith(new URL(store.site).hostname.replace(/^www\./, '')) ? { Referer: store.site } : {}) },
      redirect: 'follow',
      signal: AbortSignal.timeout(8000),
      cache: 'no-store',
    });
    const type = res.headers.get('content-type') ?? '';
    if (!res.ok || !type.startsWith('image/')) return new NextResponse(null, { status: 502 });
    const body = await res.arrayBuffer();
    if (body.byteLength > MAX_BYTES) return new NextResponse(null, { status: 502 });
    return new NextResponse(body, {
      headers: {
        'Content-Type': type,
        'Cache-Control': 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400',
        'X-Image-Source': new URL(src).host,
      },
    });
  } catch {
    return new NextResponse(null, { status: 504 });
  }
}
