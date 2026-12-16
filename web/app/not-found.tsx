import Link from 'next/link';
import { SiteHeader } from '@/components/Chrome';

export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main className="page">
        <div className="empty" style={{ paddingTop: 80 }}>
          <img src="/brand/moa-search.png" alt="" />
          <b style={{ color: 'var(--ink)', fontSize: 18 }}>찾는 신상이 없어요</b>
          판매가 끝났거나 목록에서 내려간 상품일 수 있어요.
          <Link href="/" className="sm-btn sm-btn-primary" style={{ display: 'inline-flex', alignItems: 'center', textDecoration: 'none', marginTop: 8 }}>이번 주 신상 보기</Link>
        </div>
      </main>
    </>
  );
}
