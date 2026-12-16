/** Product photos load through our own server (/api/img/<id>), which fetches the official image
 *  and caches it, so image hosts that block other sites still show. Shared by server and client code. */
export const photoSrc = (p: { id: string; imageUrl: string | null }) => (p.imageUrl ? `/api/img/${encodeURIComponent(p.id)}` : null);

/** what a product's outbound link opens: an official press release, or the store's own site */
export const sourceLabel = (sourceUrl: string, storeName: string) =>
  /press-releases|newsroom/.test(sourceUrl) ? `${storeName} 공식 보도자료` : `${storeName} 공식 홈페이지`;

/** GS25 has no product pages on the web: its head office points shoppers to the 우리동네GS app */
export const GS25_APP_NOTE = 'GS25는 본사의 운영방침으로 우리동네GS앱에서 확인하실 수 있습니다.';
