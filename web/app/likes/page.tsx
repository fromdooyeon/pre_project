import type { Metadata } from 'next';
import { SiteHeader } from '@/components/Chrome';
import { LikesView } from '@/components/ListViews';
import { getSiteData } from '@/lib/data';

export const revalidate = 1800;
export const metadata: Metadata = { title: '찜한 신상' };

export default async function LikesPage() {
  const data = await getSiteData();
  return (
    <>
      <SiteHeader />
      <main className="page" style={{ maxWidth: 1100 }}>
        <LikesView products={data.products} />
      </main>
    </>
  );
}
