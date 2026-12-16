import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { SiteHeader } from '@/components/Chrome';
import { OutLink, TasteMatch, ViewTracker } from '@/components/DetailParts';
import { Badge, LikeButton, ProductCard, ProductPhoto } from '@/components/ui';
import { GS25_APP_NOTE, photoSrc, sourceLabel } from '@/lib/photo';
import { getProduct } from '@/lib/data';
import { categoryName } from '@/lib/categories';
import { isNew, updatedLabel, won } from '@/lib/format';
import { storeById } from '@/lib/stores';

export const revalidate = 1800;

type Params = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { id } = await params;
  const { product } = await getProduct(id);
  if (!product) return { title: '상품을 찾을 수 없어요' };
  return { title: `${product.name} (${storeById(product.store).name})`, description: product.summary ?? undefined };
}

export default async function ProductPage({ params }: Params) {
  const { id } = await params;
  const { product: p, data } = await getProduct(id);
  if (!p) notFound();
  const store = storeById(p.store);
  const rank = data.ranking.find((r) => r.product.id === p.id);
  const similar = data.products
    .filter((x) => x.id !== p.id && (x.category === p.category || x.taste?.kind === p.taste?.kind))
    .slice(0, 4);
  const released = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric' }).format(new Date(p.firstSeenAt));

  return (
    <>
      <SiteHeader />
      <ViewTracker id={p.id} />
      <main className="page">
        <div className="detail">
          <div className="detail-media">
            <ProductPhoto src={photoSrc(p)} alt={p.name} />
          </div>
          <div className="detail-info">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, paddingTop: 20 }}>
              <img src={store.logo} alt={store.name} style={{ height: 22 }} />
              {isNew(p.firstSeenAt) && <Badge tone="new">NEW</Badge>}
              {p.promo && <Badge tone="promo">{p.promo}</Badge>}
              {rank && (
                <Link href="/ranking" style={{ marginLeft: 'auto', fontSize: 13, fontWeight: 700, textDecoration: 'none' }}>
                  주간 TOP10 {rank.rank}위
                </Link>
              )}
            </div>
            <h1 style={{ margin: 0, fontSize: 24, lineHeight: '32px', fontWeight: 800, letterSpacing: '-0.02em' }}>{p.name}</h1>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
              <span style={{ fontSize: 24, fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>{won(p.price)}</span>
              <span className="muted">{released} 처음 수집 · {categoryName(p.category)}</span>
            </div>
            <p className="muted" style={{ margin: 0, lineHeight: '17px' }}>가격·행사·판매 여부는 매장과 시점에 따라 다를 수 있어요.</p>

            {p.summary && (
              <section className="summary-box" aria-label="한 줄 요약">
                <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--pink-strong)' }}>한 줄 요약</span>
                <b>{p.summary}</b>
                <span className="muted">
                  {p.summaryType === 'reaction' ? `SNS·기사 ${p.mentionCount}건 기반` : '상품 소개 기반'}
                  {p.summaryAt ? ` · ${updatedLabel(p.summaryAt)} 생성` : ''}
                </span>
              </section>
            )}

            {p.taste && (
              <section aria-label="입맛 정보" style={{ display: 'flex', flexDirection: 'column', gap: 14, paddingTop: 8 }}>
                <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>입맛 정보</h2>
                {[
                  { l: '짭짤', r: '달달', v: p.taste.sweet },
                  { l: '바삭', r: '부드러움', v: p.taste.texture },
                ].map((b) => (
                  <div key={b.l} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, fontWeight: 600 }}>
                      <span>{b.l}</span>
                      <span>{b.r}</span>
                    </div>
                    <div className="taste-bar" role="img" aria-label={`${b.l} ${100 - b.v} : ${b.r} ${b.v}`}>
                      <i style={{ left: `${b.v}%` }} />
                    </div>
                  </div>
                ))}
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13, fontWeight: 600 }}>
                  <span style={{ width: 64 }}>매운 정도</span>
                  <span style={{ display: 'flex', gap: 6 }} aria-hidden="true">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <span key={n} style={{ width: 22, height: 10, borderRadius: 999, background: n <= p.taste!.spicy ? 'var(--pink)' : 'var(--line)' }} />
                    ))}
                  </span>
                  <span className="muted">{p.taste.spicy} / 5</span>
                </div>
                <TasteMatch product={p} />
              </section>
            )}

            <div className="buy-bar">
              <LikeButton id={p.id} className="like-btn sm-press" />
              <OutLink id={p.id} href={store.stockUrl} className="btn-link">
                {store.stockLabel}에서 재고 확인 ↗
              </OutLink>
            </div>
            <p className="muted" style={{ margin: 0, lineHeight: '17px' }}>
              출처:{' '}
              {p.sourceUrl ? (
                <OutLink id={p.id} href={p.sourceUrl}>{sourceLabel(p.sourceUrl, store.name)} ↗</OutLink>
              ) : (
                `${store.name} 보도자료 · 공식 SNS`
              )}{' '}
              · 편의점 신상모아는 각 편의점과 제휴하지 않은 비공식 정보 서비스예요.
            </p>
            {p.store === 'gs25' && <p className="sm-card-note" style={{ margin: 0 }}>{GS25_APP_NOTE}</p>}
          </div>
        </div>

        {similar.length > 0 && (
          <section className="section" style={{ maxWidth: 960, margin: '32px auto 0' }}>
            <div className="section-head">
              <h2>비슷한 신상</h2>
            </div>
            <div className="grid-2" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))' }}>
              {similar.map((x) => (
                <ProductCard key={x.id} product={x} />
              ))}
            </div>
          </section>
        )}
      </main>
    </>
  );
}
