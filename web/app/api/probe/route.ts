import { NextResponse } from 'next/server';

// TEMPORARY setup tool: lets the operator check, from Seoul, what the four stores' pages return,
// so crawler endpoints and image URLs can be verified. Locked to the store hosts and a secret key.
// Remove once the Seoul crawler is verified.
export const preferredRegion = 'icn1';
export const runtime = 'nodejs';

const HOSTS = ['cu.bgfretail.com', 'gs25.gsretail.com', 'www.gsretail.com', 'www.7-eleven.co.kr', '7-eleven.co.kr', 'www.emart24.co.kr', 'emart24.co.kr'];

export async function GET(req: Request) {
  const key = process.env.PROBE_KEY;
  const url = new URL(req.url);
  if (!key || url.searchParams.get('k') !== key) return new NextResponse('not found', { status: 404 });
  let target: URL;
  try {
    target = new URL(url.searchParams.get('u') ?? '');
  } catch {
    return new NextResponse('bad url', { status: 400 });
  }
  if (target.protocol !== 'https:' && target.protocol !== 'http:') return new NextResponse('bad url', { status: 400 });
  if (!HOSTS.includes(target.hostname)) return new NextResponse('host not allowed', { status: 403 });
  const method = url.searchParams.get('post') ? 'POST' : 'GET';
  try {
    const res = await fetch(target, {
      method,
      body: method === 'POST' ? url.searchParams.get('post')! : undefined,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; ShinsangMoaBot/0.1; +https://shinsangmoa.vercel.app)',
        ...(method === 'POST' ? { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8', 'X-Requested-With': 'XMLHttpRequest' } : {}),
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(10000),
      cache: 'no-store',
    });
    const text = (await res.text()).slice(0, 300_000);
    return new NextResponse(`status ${res.status} · final ${res.url}\n\n${text}`, { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
  } catch (e) {
    return new NextResponse(`fetch failed: ${(e as Error).message}`, { status: 502, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  }
}
