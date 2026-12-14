/** Product photos load through our own server (/api/img/<id>), which fetches the official image
 *  and caches it, so image hosts that block other sites still show. Shared by server and client code. */
export const photoSrc = (p: { id: string; imageUrl: string | null }) => (p.imageUrl ? `/api/img/${encodeURIComponent(p.id)}` : null);
