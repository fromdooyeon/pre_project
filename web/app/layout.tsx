import type { Metadata, Viewport } from 'next';
import './globals.css';
import ChatLauncher from '@/components/ChatLauncher';
import { SiteFooter, TabBar } from '@/components/Chrome';
import { getSiteData } from '@/lib/data';

export const metadata: Metadata = {
  title: { default: '편의점 신상모아 · 편의점 4사 신상 한눈에', template: '%s · 편의점 신상모아' },
  description: 'GS25·CU·세븐일레븐·이마트24 신상품을 매일 두 번 모아 보여주고, 내 입맛에 맞는 신상을 추천해요.',
  openGraph: { title: '편의점 신상모아', description: '편의점 4사 신상, 여기 다 모아뒀어요', images: ['/brand/wordmark.png'], locale: 'ko_KR', type: 'website' },
};

export const viewport: Viewport = { themeColor: '#ffffff', width: 'device-width', initialScale: 1, viewportFit: 'cover' };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const data = await getSiteData();
  return (
    <html lang="ko">
      <head>
        <link rel="preconnect" href="https://cdn.jsdelivr.net" crossOrigin="" />
        <link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css" />
      </head>
      <body>
        {children}
        <SiteFooter />
        <TabBar />
        <ChatLauncher products={data.products} />
      </body>
    </html>
  );
}
