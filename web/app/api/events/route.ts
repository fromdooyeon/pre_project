import { createHash } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { db, hasDb } from '@/lib/admin';

const TYPES = new Set(['view', 'like', 'outlink', 'taste_profile']);
const ID = /^[0-9a-f-]{36}$/i;

/** anonymous site signals for the popularity score. No personal data: a hash that changes every day. */
export async function POST(req: NextRequest) {
  if (!hasDb()) return new NextResponse(null, { status: 204 });
  let body: { productId?: unknown; type?: unknown; meta?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'bad json' }, { status: 400 });
  }
  const type = String(body.type ?? '');
  const productId = typeof body.productId === 'string' && ID.test(body.productId) ? body.productId : null;
  if (!TYPES.has(type) || (type !== 'taste_profile' && !productId)) return NextResponse.json({ error: 'bad event' }, { status: 400 });
  const meta = typeof body.meta === 'string' ? body.meta.slice(0, 120) : null;

  const day = new Date().toISOString().slice(0, 10);
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? '';
  const ua = req.headers.get('user-agent') ?? '';
  const session_hash = createHash('sha256').update(`${process.env.EVENTS_SALT ?? 'moa'}|${day}|${ip}|${ua}`).digest('hex').slice(0, 32);

  try {
    await db('events', { method: 'POST', body: JSON.stringify({ product_id: productId, type, session_hash, meta }), headers: { Prefer: 'return=minimal' } });
  } catch (e) {
    console.error('[events]', e);
  }
  return new NextResponse(null, { status: 204 });
}
