/*
 * 편의점 신상모아 — store collector (runs in a browser on a computer in Korea).
 *
 * The stores' sites only answer Korean addresses, so this runs in the Claude desktop app's
 * built-in browser on the operator's computer, twice a day (10:00 and 16:00 KST, a scheduled task).
 * Open the store page named in each block, run that block in the page, and it posts the store's
 * new products (name, price, official thumbnail, promo) to Supabase `ingest_products`.
 *
 * INGEST_TOKEN: settings.ingest_token in Supabase (not in this repo). ANON_KEY: the public anon key.
 */
const SUPABASE = 'https://pxutktzpbcczoacloris.supabase.co';
const ANON_KEY = '<SUPABASE_ANON_KEY>';
const INGEST_TOKEN = '<INGEST_TOKEN>';

async function ingest(store, items) {
  const res = await fetch(`${SUPABASE}/rest/v1/rpc/ingest_products`, {
    method: 'POST',
    headers: { apikey: ANON_KEY, Authorization: `Bearer ${ANON_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_token: INGEST_TOKEN, p_store: store, p_items: items }),
  });
  return { status: res.status, body: await res.text() };
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/* Some store image hosts (세븐일레븐) answer Korean addresses only: fetch the thumbnail here and
 * keep a copy in the public 'product-images' bucket (Supabase edge function store-image). */
async function saveImage(store, src) {
  try {
    const b = await fetch(src).then((r) => (r.ok ? r.blob() : null));
    if (!b || !/^image\//.test(b.type)) return src;
    const data = await new Promise((res) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1]); fr.readAsDataURL(b); });
    const key = (src.split('/upload/product/')[1] || src.split('/').pop()).replace(/\//g, '_');
    const r = await fetch(`${SUPABASE}/functions/v1/store-image`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: ANON_KEY, Authorization: `Bearer ${ANON_KEY}` },
      body: JSON.stringify({ token: INGEST_TOKEN, store, key, type: b.type, data }),
    });
    return r.ok ? (await r.json()).url || src : src;
  } catch {
    return src;
  }
}

/* ---- CU — open https://cu.bgfretail.com/product/product.do?category=product&depth2=4&sf=N
 * Items carrying the NEW tag; newest first, stops at the first page without NEW. */
async function collectCU() {
  const SEC = { 10: '간편식사', 20: '즉석조리', 30: '과자류', 40: '아이스크림', 50: '식품', 60: '음료' };
  const items = [];
  for (const cat of Object.keys(SEC)) {
    for (let page = 1; page <= 10; page++) {
      const body = `pageIndex=${page}&searchMainCategory=${cat}&searchSubCategory=&listType=1&searchCondition=setA&searchUseYn=&gdIdx=0&codeParent=${cat}&user_id=&search1=&search2=&searchKeyword=`;
      const html = await fetch('/product/productAjax.do', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8', 'X-Requested-With': 'XMLHttpRequest' }, body }).then((r) => r.text());
      const d = new DOMParser().parseFromString(html, 'text/html');
      const lis = [...d.querySelectorAll('li.prod_list')];
      let fresh = 0;
      for (const li of lis) {
        if (!li.querySelector('.tag .new')) continue;
        fresh++;
        const id = (li.querySelector('[onclick*="view("]')?.getAttribute('onclick').match(/\d+/) || [])[0];
        const badge = li.querySelector('.badge span')?.className || '';
        items.push({
          name: li.querySelector('.name p')?.textContent.trim(),
          section: SEC[cat],
          price: (li.querySelector('.price strong')?.textContent || '').replace(/[^0-9]/g, ''),
          image: 'https:' + li.querySelector('img.prod_img')?.getAttribute('src'),
          promo: badge.includes('plus1') ? '1+1' : badge.includes('plus2') ? '2+1' : '',
          url: id ? `https://cu.bgfretail.com/product/view.do?category=product&gdIdx=${id}` : undefined,
        });
      }
      if (!lis.length || !fresh) break;
      await wait(500);
    }
  }
  // the NEW tag stays on for weeks; send the most recent 250 at most
  return ingest('cu', items.slice(0, 250));
}

/* ---- 세븐일레븐 — open https://www.7-eleven.co.kr/product/bestdosirakList.asp
 * 1) Fresh food (도시락·김밥 …) with the 신상품 tag on this page.
 * 2) The whole 신상품 tab (pTab=8) of https://www.7-eleven.co.kr/product/presentList.asp,
 *    read 10 at a time through listMoreAjax.asp like the site's "더보기" button (about 80 products).
 *    Many of these have no photo yet (the site shows its default picture): they are kept with
 *    image null, so the site shows "이미지 준비 중" until 7-Eleven adds one. */
async function collectSeven() {
  for (let i = 0; i < 12; i++) {
    const before = document.querySelectorAll('li img[src*="/upload/product"]').length;
    try { fncMore(''); } catch { break; }
    await wait(1300);
    if (document.querySelectorAll('li img[src*="/upload/product"]').length === before) break;
  }
  // each product's own page: fresh food → bestdosirakView.asp, 신상품 tab → presentView.asp
  const viewUrl = (page, li) => {
    const id = (li.querySelector('a[href*="fncGoView"]')?.getAttribute('href').match(/'(\d+)'/) || [])[1];
    return id ? `https://www.7-eleven.co.kr/product/${page}.asp?pCd=${id}` : undefined;
  };
  const digits = (el) => (el?.textContent || '').replace(/[^0-9]/g, '');
  const prices = (li) => {
    const regular = digits(li.querySelector('.price_list del')), now = digits(li.querySelector('.price span'));
    return regular && regular !== now ? { price: regular, price_after: now } : { price: now };
  };
  const promoOf = (tags) => tags.find((t) => t === '1+1' || t === '2+1') || (tags.includes('할인') ? '할인' : '');
  const fresh = [...document.querySelectorAll('li')]
    .filter((li) => li.querySelector('img[src*="/upload/product"]') && li.querySelector('.name'))
    .map((li) => ({ li, tags: [...li.querySelectorAll('[class*=tag] li')].map((t) => t.textContent.trim()) }))
    .filter((x) => x.tags.includes('신상품'))
    .map(({ li, tags }) => ({
      name: li.querySelector('.name').textContent.trim(),
      url: viewUrl('bestdosirakView', li),
      section: '간편식사',
      ...prices(li),
      image: 'https://www.7-eleven.co.kr' + li.querySelector('img').getAttribute('src'),
      promo: promoOf(tags),
    }));

  const post = (url, body) => fetch(url, { method: 'POST', body: new URLSearchParams(body), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }).then((r) => r.text());
  const readTab = (html) => [...new DOMParser().parseFromString(`<ul>${html}</ul>`, 'text/html').querySelectorAll('a[href*="fncGoView"]')]
    .map((a) => {
      const li = a.closest('li');
      // .name is cut short on long names; .txt_product holds the whole name
      const name = (li.querySelector('.txt_product') || li.querySelector('.name'))?.textContent.trim();
      const src = li.querySelector('.pic_product img')?.getAttribute('src') || '';
      const tags = [...li.querySelectorAll('.tag_list_01 li')].map((t) => t.textContent.trim());
      return name && {
        name,
        url: viewUrl('presentView', li),
        section: '',
        // a discounted product lists the regular price struck through (<del>) next to the sale price
        ...prices(li),
        image: src.includes('/upload/product') ? 'https://www.7-eleven.co.kr' + src : null,
        promo: promoOf(tags),
      };
    })
    .filter(Boolean);
  const tab = readTab(await post('/product/presentList.asp', { pTab: '8' }));
  for (let page = 1; page <= 30; page++) {
    const got = readTab(await post('/product/listMoreAjax.asp', { intPageSize: '10', intCurrPage: String(page), cateCd1: '', cateCd2: '', cateCd3: '', pTab: '8' }));
    if (!got.length) break;
    tab.push(...got);
    await wait(300);
  }

  // the same product can appear twice (first page and "더보기" page): keep the copy that has the regular price
  const byName = new Map();
  for (const x of [...fresh, ...tab]) {
    if (x.name === '디폴트 이미지') continue;
    const had = byName.get(x.name);
    if (!had || (!had.price_after && x.price_after)) byName.set(x.name, had ? { ...had, ...x, image: had.image || x.image } : x);
  }
  const items = [...byName.values()];
  for (const it of items) if (it.image) it.image = await saveImage('seven', it.image);
  return ingest('seven', items);
}

/* ---- 이마트24 — open https://emart24.co.kr/goods/pl
 * Each product links to the store's list searched by its name (the site has no product pages).
 * Items whose NEW label is shown (the site hides it with opacity:0 on the others). */
async function collectEmart24() {
  const items = [];
  for (const base of ['/goods/pl', '/goods/ff', '/goods/event']) {
    for (let p = 1; p <= 70; p++) {
      const d = new DOMParser().parseFromString(await fetch(`${base}?page=${p}`).then((r) => r.text()), 'text/html');
      const wraps = [...d.querySelectorAll('.itemWrap')];
      if (!wraps.length) break;
      for (const e of wraps) {
        const tag = e.querySelector('.itemTit .floatL');
        if (!(tag && /NEW/.test(tag.textContent) && !/opacity:\s*0/.test(tag.getAttribute('style') || ''))) continue;
        const promo = (e.querySelector('.itemTit .floatR')?.textContent || '').trim();
        const name = e.querySelector('.itemtitle a')?.textContent.trim();
        items.push({
          name,
          // 이마트24 has no product pages: this opens its own list filtered to this one product
          url: name ? `https://emart24.co.kr${base}?search=${encodeURIComponent(name)}` : undefined,
          section: base === '/goods/ff' ? '간편식사' : '',
          price: (e.querySelector('.price')?.textContent || '').replace(/[^0-9]/g, ''),
          image: e.querySelector('.itemSpImg img')?.getAttribute('src'),
          promo: promo === '1+1' || promo === '2+1' ? promo : promo === '세일' ? '할인' : '',
        });
      }
      await wait(300);
    }
  }
  const seen = new Set();
  return ingest('emart24', items.filter((x) => x.image && !seen.has(x.image) && seen.add(x.image)));
}
