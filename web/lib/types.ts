export type StoreId = 'gs25' | 'cu' | 'seven' | 'emart24';

export type CategoryId =
  | 'lunchbox'
  | 'sandwich'
  | 'bakery'
  | 'snack'
  | 'noodle'
  | 'drink'
  | 'icecream'
  | 'etc';

/** taste "kind" matches the chatbot's first question */
export type TasteKind = 'bread' | 'snack' | 'sandwich' | 'noodle' | 'rice' | 'etc';
export type Purpose = 'meal' | 'snack' | 'both';
export type Promo = '1+1' | '2+1' | '할인';

export interface Taste {
  kind: TasteKind;
  /** 100 = sweet, 0 = salty */
  sweet: number;
  /** 0 = crispy, 100 = soft */
  texture: number;
  /** 0..5 */
  spicy: number;
  purpose: Purpose;
}

export interface Product {
  id: string;
  store: StoreId;
  name: string;
  price: number | null;
  /** sale price when promo is '할인' and the store lists both prices; price is then the regular price */
  salePrice?: number | null;
  imageUrl: string | null;
  sourceUrl: string | null;
  category: CategoryId;
  firstSeenAt: string;
  promo: Promo | null;
  taste: Taste | null;
  summary: string | null;
  summaryType: 'reaction' | 'intro' | null;
  mentionCount: number;
  summaryAt: string | null;
  /** 0..1, relative popularity this week (used by recommendations) */
  popularity: number;
}

export type RankDelta = number | 'new';

export interface RankEntry {
  rank: number;
  product: Product;
  delta: RankDelta;
}

export interface Keyword {
  word: string;
  count: number;
}

export interface SiteData {
  products: Product[];
  ranking: RankEntry[];
  keywords: Keyword[];
  lastUpdatedAt: string;
  /** true when the site runs on the bundled sample data (no Supabase configured) */
  sample: boolean;
}
