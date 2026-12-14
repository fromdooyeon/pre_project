'use server';
import { revalidatePath, revalidateTag } from 'next/cache';
import { redirect } from 'next/navigation';
import { db, isAdmin, login, logout } from '@/lib/admin';

async function guard() {
  if (!(await isAdmin())) redirect('/admin');
}
const done = (tab: string) => {
  revalidateTag('site');
  revalidatePath('/admin');
  redirect(`/admin?tab=${tab}`);
};

export async function signIn(form: FormData) {
  const ok = await login(String(form.get('password') ?? ''));
  redirect(ok ? '/admin' : '/admin?error=1');
}

export async function signOut() {
  await logout();
  redirect('/admin');
}

/** approve / reject a mention the matcher was unsure about */
export async function reviewMention(form: FormData) {
  await guard();
  const id = String(form.get('id'));
  const decision = String(form.get('decision'));
  const productId = String(form.get('product_id') ?? '');
  const patch: Record<string, unknown> = { status: decision === 'approve' ? 'auto' : 'rejected' };
  if (decision === 'approve' && productId) patch.product_id = productId;
  await db(`mentions?id=eq.${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(patch) });
  done('review');
}

/** publish / hide a product candidate (press · SNS fallback) */
export async function reviewProduct(form: FormData) {
  await guard();
  const id = String(form.get('id'));
  const status = String(form.get('decision')) === 'approve' ? 'published' : 'hidden';
  await db(`products?id=eq.${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ status }) });
  done('review');
}

/** edit taste tags, summary, category or visibility; edited fields are locked against the crawler */
export async function editProduct(form: FormData) {
  await guard();
  const id = encodeURIComponent(String(form.get('id')));
  const num = (k: string) => Math.round(Number(form.get(k)));
  const locked = new Set<string>();
  const category = String(form.get('category'));
  const status = String(form.get('status'));
  await db(`products?id=eq.${id}`, { method: 'PATCH', body: JSON.stringify({ category, status }) });
  locked.add('category');
  if (form.get('kind')) {
    await db('taste_tags', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({ product_id: decodeURIComponent(id), kind: form.get('kind'), sweet: num('sweet'), texture: num('texture'), spicy: num('spicy'), purpose: form.get('purpose'), tagged_by: 'admin', confidence: 1 }),
    });
    locked.add('taste');
  }
  const summary = String(form.get('summary') ?? '').trim();
  if (summary) {
    await db('summaries', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({ product_id: decodeURIComponent(id), text: summary.slice(0, 40), type: 'intro', edited_by_admin: true, generated_at: new Date().toISOString() }),
    });
    locked.add('summary');
  }
  await db(`products?id=eq.${id}`, { method: 'PATCH', body: JSON.stringify({ locked_fields: [...locked] }) });
  done('products');
}

export async function saveSettings(form: FormData) {
  await guard();
  const w = { sns: Number(form.get('sns')), press: Number(form.get('press')), site: Number(form.get('site')) };
  const total = w.sns + w.press + w.site || 1;
  const weights = { sns: w.sns / total, press: w.press / total, site: w.site / total };
  const modes = Object.fromEntries(['gs25', 'cu', 'seven', 'emart24'].map((s) => [s, String(form.get(`mode_${s}`))]));
  const upsert = (key: string, value: unknown) =>
    db('settings', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ key, value }) });
  await upsert('rank_weights', weights);
  await upsert('source_mode', modes);
  done('settings');
}
