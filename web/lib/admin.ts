import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';

const URL_ = process.env.SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;

export const hasDb = () => !!URL_ && !!SERVICE_KEY;

/** Supabase REST with the service role key: server only, never sent to the browser */
export async function db<T = unknown>(path: string, init: RequestInit = {}): Promise<T> {
  if (!hasDb()) throw new Error('SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are not set');
  const res = await fetch(`${URL_}/rest/v1/${path}`, {
    ...init,
    cache: 'no-store',
    headers: {
      apikey: SERVICE_KEY!,
      Authorization: `Bearer ${SERVICE_KEY}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
      ...(init.headers ?? {}),
    },
  });
  if (!res.ok) throw new Error(`Supabase ${init.method ?? 'GET'} ${path}: ${res.status} ${await res.text()}`);
  const text = await res.text();
  return (text ? JSON.parse(text) : null) as T;
}

// ---- admin session: a cookie holding an HMAC of a fixed message, keyed by ADMIN_PASSWORD
const COOKIE = 'moa_admin';
const sign = () => createHmac('sha256', ADMIN_PASSWORD ?? '').update('shinsangmoa-admin-v1').digest('hex');

export async function isAdmin(): Promise<boolean> {
  if (!ADMIN_PASSWORD) return false;
  const v = (await cookies()).get(COOKIE)?.value;
  if (!v) return false;
  const a = Buffer.from(v);
  const b = Buffer.from(sign());
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function login(password: string): Promise<boolean> {
  if (!ADMIN_PASSWORD) return false;
  const a = Buffer.from(password);
  const b = Buffer.from(ADMIN_PASSWORD);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return false;
  (await cookies()).set(COOKIE, sign(), { httpOnly: true, secure: true, sameSite: 'strict', path: '/admin', maxAge: 60 * 60 * 12 });
  return true;
}

export async function logout() {
  (await cookies()).delete(COOKIE);
}
