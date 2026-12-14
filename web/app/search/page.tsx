import type { Metadata } from 'next';
import { Suspense } from 'react';
import { SiteHeader } from '@/components/Chrome';
import { SearchView } from '@/components/ListViews';
import { getSiteData } from '@/lib/data';

export const revalidate = 1800;
export const metadata: Metadata = { title: '신상 검색' };

export default async function SearchPage() {
  const data = await getSiteData();
  return (
    <>
      <SiteHeader />
      <main className="page" style={{ maxWidth: 1100 }}>
        <Suspense>
          <SearchView products={data.products} />
        </Suspense>
      </main>
    </>
  );
}
