-- Ingest entry point for the store collectors that run in a browser on a computer in Korea
-- (the stores' sites only answer Korean addresses). The collector posts raw list rows; naming,
-- de-duplication, category, a first taste guess and promos are worked out here.
-- Guarded by a token kept in settings ('ingest_token'), which anon can't read.

create or replace function sm_clean_name(n text) returns text language sql immutable as $$
  select btrim(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(coalesce(n,''),
    '^\s*([가-힣A-Za-z0-9]{1,6}\)\s*)+', ''),
    '\s*\d+(\.\d+)?\s*(ml|mL|ML|l|L|g|G|kg|KG|입|개입|매|p|P|구)(?![가-힣A-Za-z])', '', 'g'),
    '\(\s*\)', '', 'g'),          -- "(4입)" -> "()" -> ""
    '_[A-Z]$', ''),                    -- 7-Eleven's "_H" suffix
    '\s+', ' ', 'g'), ' -_/')
$$;

-- toiletries and household goods: not food, never shown
create or replace function sm_is_household(n text) returns boolean language sql immutable as $$
  select coalesce(n,'') ~ '(라이너|생리대|울날|팬티|락스|세제|로션|바세린|가그린|치약|칫솔|샴푸|린스|물티슈|휴지|마스크|건전지|면도|탈취|방향제|섬유유연|_H$)'
$$;

create or replace function sm_name_norm(n text) returns text language sql immutable as $$
  select regexp_replace(regexp_replace(lower(sm_clean_name(n)), '[\(\[\{][^)\]\}]*[\)\]\}]', '', 'g'), '[^0-9a-z가-힣+]', '', 'g')
$$;

-- "연세)딸기라떼산도" -> "연세 딸기라떼산도"; store codes like "샌)", "도)" are dropped
create or replace function sm_display_name(n text) returns text language sql immutable as $$
  select case
    when n ~ '^\s*(샌|도|삼|김|햄|주|면|샐|핫|빅삼|컵|떡|초|PB)\)' then sm_clean_name(n)
    when n ~ '^\s*[가-힣A-Za-z0-9]{1,6}\)' then btrim(regexp_replace(substring(n from '^\s*([가-힣A-Za-z0-9]{1,6})\)'), '\s+', '', 'g') || ' ' || sm_clean_name(n))
    else sm_clean_name(n) end
$$;

create or replace function sm_category(n text, section text) returns text language sql immutable as $$
  select case
    when section ~ '아이스크림' then 'icecream'
    when n ~ '(맥주|하이볼|소주|와인|막걸리|위스키|칵테일|샴페인|사케|처음처럼|참이슬|칭따오|하얼빈|버드와이저|스텔라|페로니|까버네|멀롯|쉬라|샤르도네|알카|무알콜)' then 'etc'
    when section ~ '음료' and n !~ '(크래커|그래놀라)' then 'drink'
    when n ~ '(아이스크림|아이스바|아이스볼|아이스쿠키|찰떡아이스|빙수|젤라또|파르페|콘아이스|싸만코|붕어싸|메로나|월드콘|밀크콘|초코콘)' then 'icecream'
    when n ~ '(라면|우동|짬뽕|짜장|파스타|국수|냉면|쫄면|볶음면|컵면|누들|불닭면|너구리|마라탕)' then 'noodle'
    when n ~ '(샌드위치|버거|핫도그|토스트|브리또|또띠아|랩$)' then 'sandwich'
    when n ~ '(미니샌드|크림샌드)' then 'snack'
    when n ~ '(샌드)' then 'sandwich'
    when n ~ '(도시락|김밥|삼각|주먹밥|덮밥|볶음밥|비빔밥|떡볶이|라볶이|죽|만두|치킨|밥|플래터|닭강정|피자|고로케|크랩)' then 'lunchbox'
    when n ~ '(빵|케이크|케익|롤케|모찌|떡|쿠키|도넛|마카롱|푸딩|베이글|디저트|타르트|파이|카스테라|브라우니|슈크림|티라미수|마들렝|소보로|맘모스|머랭|보름달|팬케익|호빵|산도|포카치아)' then 'bakery'
    when n ~ '(과자|칩|스낵|팝콘|젤리|초콜릿|초코바|초코스틱|사탕|캔디|껌|크래커|프레첼|견과|아몬드|킷캣|솜사탕|오레오|자가비|감자스틱|치즈스틱|오란다|쥐포|오징어|육포|구운란|썬더|누룽지팝|말랑카우|카라무쵸|웨하스|비스킷|로아커|파티컵|계란이들었나바)' then 'snack'
    when n ~ '(음료|커피|라떼|우유|주스|에이드|아이스티|밀크티|콜라|사이다|스프라이트|탄산|스무디|요구르트|두유|생수|아메리카노|콤부차|도라지차|녹차|보리차|팩$|캔$)' then 'drink'
    when section ~ '(간편식사|도시락|김밥|즉석)' then 'lunchbox'
    when section ~ '(과자|스낵)' then 'snack'
    when section ~ '(빵|베이커리|디저트)' then 'bakery'
    else 'etc' end
$$;

create or replace function ingest_products(p_token text, p_store text, p_items jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  it jsonb; raw text; nm text; nn text; cat text; pid uuid; inserted boolean;
  n_new int := 0; n_seen int := 0; kind text; sw int; tx int; sp int; pu text;
  home text := case p_store when 'cu' then 'https://cu.bgfretail.com/' when 'gs25' then 'https://gs25.gsretail.com/'
                            when 'seven' then 'https://www.7-eleven.co.kr/' else 'https://www.emart24.co.kr/' end;
begin
  if p_token is null or p_token <> (select value #>> '{}' from settings where key = 'ingest_token') then
    raise exception 'not allowed';
  end if;
  if p_store not in ('gs25', 'cu', 'seven', 'emart24') then raise exception 'unknown store'; end if;
  if jsonb_array_length(p_items) > 600 then raise exception 'too many items'; end if;

  for it in select * from jsonb_array_elements(p_items) loop
    raw := it->>'name';
    nn := sm_name_norm(raw);
    if nn is null or length(nn) < 2 then continue; end if;
    nm := left(sm_display_name(raw), 80);
    cat := sm_category(sm_clean_name(raw), coalesce(it->>'section', ''));
    if cat = 'etc' and coalesce(it->>'section','') ~ '생활용품' then continue; end if;
    if sm_is_household(raw) then continue; end if;

    insert into products (store, name, name_norm, price, image_url, source_url, category, raw_category, source_mode)
    values (p_store, nm, nn, nullif(it->>'price','')::int, it->>'image', coalesce(it->>'url', home), cat, it->>'section', 'web')
    on conflict (store, name_norm) do update
      set last_seen_at = now(), is_active = true,
          price = coalesce(excluded.price, products.price),
          -- a product's own page on the store site replaces the store's home page
          source_url = case when excluded.source_url is distinct from home then excluded.source_url else products.source_url end,
          image_url = case when 'image_url' = any(products.locked_fields) then products.image_url else coalesce(excluded.image_url, products.image_url) end
    returning id, (xmax = 0) into pid, inserted;
    if inserted then n_new := n_new + 1; else n_seen := n_seen + 1; end if;

    -- first taste guess from the name (the crawler's AI tagging refines it later)
    kind := case cat when 'lunchbox' then 'rice' when 'sandwich' then 'sandwich' when 'bakery' then 'bread'
                     when 'snack' then 'snack' when 'noodle' then 'noodle' else 'etc' end;
    sw := 50 + 12 * (select count(*) from unnest(array['초코','크림','딸기','바닐라','카라멜','꿀','허니','케이크','케익','푸딩','마카롱','모찌','달콤','흑당','우유','젤리','아이스크림','빵','고구마','캔디']) w where nm like '%'||w||'%')
             - 12 * (select count(*) from unnest(array['치즈','버터갈릭','짭짤','소금','김','라면','김치','불고기','치킨','햄','참치','볶음밥','도시락','김밥','어묵','제육','먹태']) w where nm like '%'||w||'%');
    tx := 50 - 15 * (select count(*) from unnest(array['칩','스낵','바삭','크런치','쿠키','팝콘','튀김','과자','치킨','프레첼','크래커','강정']) w where nm like '%'||w||'%')
             + 15 * (select count(*) from unnest(array['모찌','푸딩','크림','케이크','롤','떡','카스테라','젤리','우유','라떼','죽','아이스크림','빵']) w where nm like '%'||w||'%');
    sp := case when nm ~ '(불닭|핵불닭|극강|청양|크레이지핫)' then 4 when nm ~ '(매운|매콤|마라|짬뽕|떡볶이|라볶이|고추|핫허니)' then 3
               when nm ~ '(김치|제육)' then 1 else 0 end;
    pu := case when cat in ('lunchbox','noodle') then 'meal' when cat = 'sandwich' then 'both' else 'snack' end;
    insert into taste_tags (product_id, kind, sweet, texture, spicy, purpose, tagged_by, confidence)
    values (pid, kind, greatest(5, least(95, sw)), greatest(5, least(95, tx)), sp, pu, 'llm', 0.4)
    on conflict (product_id) do nothing;

    if coalesce(it->>'promo','') in ('1+1','2+1','할인') then
      delete from promos where product_id = pid;
      insert into promos (product_id, store, type, price_after, starts_on, ends_on)
      values (pid, p_store, it->>'promo', case when it->>'promo' = '할인' then nullif(it->>'price_after','')::int end,
              current_date, (date_trunc('month', current_date) + interval '1 month - 1 day')::date);
    end if;
  end loop;

  insert into crawl_runs (store, finished_at, ok, item_count) values (p_store, now(), true, n_new + n_seen);
  update settings set value = to_jsonb(now()) where key = 'last_updated_at';
  return jsonb_build_object('new', n_new, 'seen', n_seen);
end $$;

revoke all on function ingest_products(text, text, jsonb) from public;
grant execute on function ingest_products(text, text, jsonb) to anon;
