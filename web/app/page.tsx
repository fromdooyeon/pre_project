import { SiteHeader } from '@/components/Chrome';
import HomeView from '@/components/HomeView';
import { getSiteData } from '@/lib/data';
import { updatedLabel, weekLabel } from '@/lib/format';

export const revalidate = 1800;

export default async function Home() {
  const data = await getSiteData();
  return (
    <>
      <SiteHeader onHero />
      <main className="page">
        <section className="hero" aria-label="이번 주 신상 요약">
          <div className="hero-in">
            <span className="week-badge">
              <i />
              {weekLabel()}
            </span>
            <h1>
              편의점 4사 신상,
              <br />
              여기 다 모아뒀어요
            </h1>
            <div className="stat-card">
              <div>
                <span>이번 주 신상</span>
                <b>{data.products.length}개</b>
              </div>
              <div>
                <span>최종 업데이트</span>
                <b>{updatedLabel(data.lastUpdatedAt)}</b>
              </div>
            </div>
          </div>
        </section>
        <HomeView data={data} />
      </main>
    </>
  );
}
