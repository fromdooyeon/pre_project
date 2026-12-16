'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const TABS = [
  { href: '/', label: '홈', icon: <path d="M4 10.5L12 4l8 6.5V20h-5v-6H9v6H4z" strokeLinejoin="round" /> },
  { href: '/ranking', label: '랭킹', icon: <path d="M5 20V12M12 20V5M19 20v-5" strokeLinecap="round" /> },
  { href: '/search', label: '검색', icon: <><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" strokeLinecap="round" /></> },
  { href: '/likes', label: '찜', icon: <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" strokeLinejoin="round" /> },
];

const isActive = (path: string, href: string) => (href === '/' ? path === '/' : path.startsWith(href));

export function SiteHeader({ onHero = false }: { onHero?: boolean }) {
  const path = usePathname();
  return (
    <header className={`site-header${onHero ? ' on-hero' : ''}`}>
      <div className="site-header-in">
        <Link href="/" className="logo" aria-label="편의점 신상모아 홈">
          <img src="/brand/wordmark.png" alt="편의점 신상모아" />
        </Link>
        <nav className="desk-nav" aria-label="주 메뉴">
          {TABS.map((t) => (
            <Link key={t.href} href={t.href} aria-current={isActive(path, t.href) ? 'page' : undefined}>
              {t.label}
            </Link>
          ))}
        </nav>
        <Link href="/search" className="search-btn" aria-label="검색">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-3.5-3.5" />
          </svg>
        </Link>
      </div>
    </header>
  );
}

export function TabBar() {
  const path = usePathname();
  if (path.startsWith('/admin') || path.startsWith('/chat')) return null;
  return (
    <nav className="tabbar" aria-label="하단 메뉴">
      {TABS.map((t) => {
        const on = isActive(path, t.href);
        return (
          <Link key={t.href} href={t.href} aria-current={on ? 'page' : undefined}>
            <svg viewBox="0 0 24 24" fill={on && t.href === '/' ? 'var(--pink)' : 'none'} stroke={on ? 'var(--pink)' : 'currentColor'} strokeWidth={on ? 2.25 : 1.75} aria-hidden="true">
              {t.icon}
            </svg>
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div>
        <span>편의점 신상모아는 GS25·CU·세븐일레븐·이마트24와 제휴하지 않은 비공식 정보 서비스예요.</span>
        <span>가격·행사·판매 여부는 매장과 시점에 따라 다를 수 있어요. 상품 이미지와 정보의 저작권은 각 편의점에 있어요.</span>
        <a href="mailto:contact@example.com?subject=%EA%B6%8C%EB%A6%AC%EC%9E%90%20%EC%9A%94%EC%B2%AD" style={{ marginLeft: 'auto' }}>권리자 요청</a>
        <Link href="/privacy">개인정보 처리방침</Link>
      </div>
    </footer>
  );
}
