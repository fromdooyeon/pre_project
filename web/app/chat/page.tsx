import type { Metadata } from 'next';
import MoaChat from '@/components/MoaChat';
import { getSiteData } from '@/lib/data';

export const revalidate = 1800;
export const metadata: Metadata = { title: '모아의 입맛 찾기' };

export default async function ChatPage() {
  const data = await getSiteData();
  return (
    <main style={{ height: '100dvh', maxWidth: 520, margin: '0 auto', display: 'flex', flexDirection: 'column' }}>
      <MoaChat products={data.products} />
    </main>
  );
}
