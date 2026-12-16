import type { Metadata } from 'next';
import Link from 'next/link';
import { db, hasDb, isAdmin } from '@/lib/admin';
import { CATEGORIES } from '@/lib/categories';
import { STORES } from '@/lib/stores';
import { editProduct, reviewMention, reviewProduct, saveSettings, signIn, signOut } from './actions';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: '관리자', robots: { index: false } };

type Search = { searchParams: Promise<{ tab?: string; q?: string; error?: string }> };

interface Run { store: string; started_at: string; finished_at: string | null; ok: boolean | null; item_count: number | null; error: string | null }
interface MentionRow { id: string; source: string; url: string; body: string | null; match_confidence: number | null; product_id: string | null; products: { name: string } | null }
interface ProductRow { id: string; store: string; name: string; category: string; status: string; source_url: string | null; taste_tags: { kind: string; sweet: number; texture: number; spicy: number; purpose: string; confidence: number } | null; summaries: { text: string } | null }

export default async function Admin({ searchParams }: Search) {
  const { tab = 'status', q = '', error } = await searchParams;

  if (!process.env.ADMIN_PASSWORD) {
    return <main className="admin"><h1>관리자</h1><p>ADMIN_PASSWORD 환경변수를 설정해야 관리자 화면을 쓸 수 있어요.</p></main>;
  }
  if (!(await isAdmin())) {
    return (
      <main className="admin" style={{ maxWidth: 420 }}>
        <h1>관리자 로그인</h1>
        <form action={signIn} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <label>비밀번호 <input type="password" name="password" required autoComplete="current-password" style={{ width: '100%' }} /></label>
          {error && <p style={{ color: 'var(--pink-strong)' }}>비밀번호가 맞지 않아요.</p>}
          <button className="sm-btn sm-btn-primary" type="submit">로그인</button>
        </form>
      </main>
    );
  }
  if (!hasDb()) {
    return <main className="admin"><h1>관리자</h1><p>SUPABASE_URL과 SUPABASE_SERVICE_ROLE_KEY를 설정하면 데이터를 관리할 수 있어요.</p></main>;
  }

  const tabs = [
    ['status', '수집 상태'],
    ['review', '검수 큐'],
    ['products', '상품 수정'],
    ['settings', '순위 가중치 · 수집 방식'],
  ];

  return (
    <main className="admin">
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <h1 style={{ margin: 0 }}>관리자</h1>
        <form action={signOut} style={{ marginLeft: 'auto' }}><button className="sm-btn sm-btn-ghost" type="submit">로그아웃</button></form>
      </div>
      <nav>
        {tabs.map(([k, l]) => (
          <Link key={k} href={`/admin?tab=${k}`} style={tab === k ? { borderColor: 'var(--pink)', background: 'var(--pink-tint)' } : undefined}>{l}</Link>
        ))}
      </nav>
      {tab === 'status' && <Status />}
      {tab === 'review' && <Review />}
      {tab === 'products' && <Products q={q} />}
      {tab === 'settings' && <Settings />}
    </main>
  );
}

async function Status() {
  const runs = await db<Run[]>('crawl_runs?select=*&order=started_at.desc&limit=40');
  return (
    <section>
      <h2>수집 상태</h2>
      <p className="muted">편의점별 최근 실행. 건수가 최근 평균의 30% 아래로 떨어지면 수집기가 슬랙으로 알려요.</p>
      <table>
        <thead><tr><th>편의점</th><th>시작</th><th>결과</th><th>건수</th><th>오류</th></tr></thead>
        <tbody>
          {runs.map((r, i) => (
            <tr key={i}>
              <td>{r.store}</td>
              <td>{new Date(r.started_at).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' })}</td>
              <td>{r.ok === null ? '진행 중' : r.ok ? '성공' : '실패'}</td>
              <td>{r.item_count ?? '-'}</td>
              <td style={{ maxWidth: 360, wordBreak: 'break-all' }}>{r.error ?? ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

async function Review() {
  const [mentions, candidates, lowTags] = await Promise.all([
    db<MentionRow[]>('mentions?select=id,source,url,body,match_confidence,product_id,products(name)&status=eq.review&order=created_at.desc&limit=50'),
    db<ProductRow[]>('products?select=id,store,name,category,status,source_url,taste_tags(*),summaries(text)&status=eq.review&order=first_seen_at.desc&limit=50'),
    db<{ product_id: string; confidence: number; products: { name: string } | null }[]>('taste_tags?select=product_id,confidence,products(name)&confidence=lt.0.7&tagged_by=eq.llm&limit=50'),
  ]);
  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      <div>
        <h2>신상 후보 ({candidates.length})</h2>
        <p className="muted">웹 수집이 안 되는 편의점의 보도자료·공식 SNS에서 뽑은 후보예요. 승인하면 사이트에 올라가요.</p>
        <table>
          <tbody>
            {candidates.map((p) => (
              <tr key={p.id}>
                <td>{p.store}</td>
                <td>{p.name}{p.source_url && <> · <a href={p.source_url} target="_blank" rel="noreferrer">출처</a></>}</td>
                <td>
                  <form action={reviewProduct} style={{ display: 'flex', gap: 6 }}>
                    <input type="hidden" name="id" value={p.id} />
                    <button className="sm-btn sm-btn-primary" name="decision" value="approve" type="submit">승인</button>
                    <button className="sm-btn" name="decision" value="reject" type="submit">숨김</button>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div>
        <h2>매칭 확인 ({mentions.length})</h2>
        <p className="muted">SNS·기사 언급이 어느 상품 이야기인지 확신도가 0.6~0.85인 것들이에요.</p>
        <table>
          <tbody>
            {mentions.map((m) => (
              <tr key={m.id}>
                <td>{m.source}</td>
                <td style={{ maxWidth: 420 }}>{(m.body ?? '').slice(0, 140)} <a href={m.url} target="_blank" rel="noreferrer">원문</a></td>
                <td>{m.products?.name ?? '-'} ({(m.match_confidence ?? 0).toFixed(2)})</td>
                <td>
                  <form action={reviewMention} style={{ display: 'flex', gap: 6 }}>
                    <input type="hidden" name="id" value={m.id} />
                    <input type="hidden" name="product_id" value={m.product_id ?? ''} />
                    <button className="sm-btn sm-btn-primary" name="decision" value="approve" type="submit">맞음</button>
                    <button className="sm-btn" name="decision" value="reject" type="submit">아님</button>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div>
        <h2>입맛 태그 확인 ({lowTags.length})</h2>
        <p className="muted">자동 태깅 확신도가 0.7 미만이에요. 상품 수정 탭에서 고쳐 주세요.</p>
        <ul>{lowTags.map((t) => <li key={t.product_id}><Link href={`/admin?tab=products&q=${encodeURIComponent(t.products?.name ?? '')}`}>{t.products?.name}</Link> ({t.confidence.toFixed(2)})</li>)}</ul>
      </div>
    </section>
  );
}

async function Products({ q }: { q: string }) {
  const filter = q ? `&name=ilike.*${encodeURIComponent(q)}*` : '';
  const rows = await db<ProductRow[]>(`products?select=id,store,name,category,status,source_url,taste_tags(*),summaries(text)${filter}&order=first_seen_at.desc&limit=30`);
  return (
    <section>
      <h2>상품 수정</h2>
      <form method="get" style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
        <input type="hidden" name="tab" value="products" />
        <input name="q" defaultValue={q} placeholder="상품명 검색" />
        <button className="sm-btn" type="submit">검색</button>
      </form>
      <p className="muted">고친 값은 잠겨서 다음 자동 수집 때 덮어쓰지 않아요.</p>
      {rows.map((p) => (
        <form key={p.id} action={editProduct} style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', padding: '12px 0', borderBottom: '1px solid var(--line)' }}>
          <input type="hidden" name="id" value={p.id} />
          <b style={{ minWidth: 200 }}>{p.store} · {p.name}</b>
          <select name="category" defaultValue={p.category}>{CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          <select name="status" defaultValue={p.status}><option value="published">게시</option><option value="review">검수 대기</option><option value="hidden">숨김</option></select>
          <select name="kind" defaultValue={p.taste_tags?.kind ?? 'snack'}>{['bread', 'snack', 'sandwich', 'noodle', 'rice', 'etc'].map((k) => <option key={k}>{k}</option>)}</select>
          <label>단맛 <input name="sweet" type="number" min={0} max={100} defaultValue={p.taste_tags?.sweet ?? 50} style={{ width: 64 }} /></label>
          <label>부드러움 <input name="texture" type="number" min={0} max={100} defaultValue={p.taste_tags?.texture ?? 50} style={{ width: 64 }} /></label>
          <label>매움 <input name="spicy" type="number" min={0} max={5} defaultValue={p.taste_tags?.spicy ?? 0} style={{ width: 48 }} /></label>
          <select name="purpose" defaultValue={p.taste_tags?.purpose ?? 'snack'}><option value="meal">식사</option><option value="snack">간식</option><option value="both">둘 다</option></select>
          <input name="summary" maxLength={40} defaultValue={p.summaries?.text ?? ''} placeholder="한 줄 요약 (40자)" style={{ flex: '1 1 260px' }} />
          <button className="sm-btn sm-btn-primary" type="submit">저장</button>
        </form>
      ))}
    </section>
  );
}

async function Settings() {
  const rows = await db<{ key: string; value: Record<string, unknown> }[]>('settings?select=key,value&key=in.(rank_weights,source_mode)');
  const w = (rows.find((r) => r.key === 'rank_weights')?.value ?? { sns: 0.4, press: 0.2, site: 0.4 }) as Record<string, number>;
  const m = (rows.find((r) => r.key === 'source_mode')?.value ?? {}) as Record<string, string>;
  return (
    <section>
      <h2>순위 가중치</h2>
      <form action={saveSettings} style={{ display: 'flex', flexDirection: 'column', gap: 12, maxWidth: 480 }}>
        <label>SNS 언급 <input name="sns" type="number" step="0.05" min={0} defaultValue={w.sns} /></label>
        <label>보도자료 <input name="press" type="number" step="0.05" min={0} defaultValue={w.press} /></label>
        <label>사이트 내부(조회·찜·클릭) <input name="site" type="number" step="0.05" min={0} defaultValue={w.site} /></label>
        <p className="muted">합이 1이 되도록 자동으로 맞춰 저장돼요. 다음 수집 때부터 반영돼요.</p>
        <h2>편의점별 수집 방식</h2>
        {STORES.map((s) => (
          <label key={s.id}>{s.name}{' '}
            <select name={`mode_${s.id}`} defaultValue={m[s.id] ?? 'web'}>
              <option value="web">공식 홈페이지 수집</option>
              <option value="press_sns">보도자료 · 공식 SNS에서 추출 (검수 필요)</option>
            </select>
          </label>
        ))}
        <button className="sm-btn sm-btn-primary" type="submit">저장</button>
      </form>
    </section>
  );
}
