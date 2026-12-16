import type { StoreId } from './types';

export interface StoreMeta {
  id: StoreId;
  name: string;
  logo: string;
  /** CU's speech-bubble logo is taller than the others */
  tallLogo?: boolean;
  site: string;
}

export const STORES: StoreMeta[] = [
  { id: 'gs25', name: 'GS25', logo: '/brand/gs25.png', site: 'https://gs25.gsretail.com/' },
  { id: 'cu', name: 'CU', logo: '/brand/cu.png', tallLogo: true, site: 'https://cu.bgfretail.com/' },
  { id: 'seven', name: '세븐일레븐', logo: '/brand/seven.png', site: 'https://www.7-eleven.co.kr/' },
  { id: 'emart24', name: '이마트24', logo: '/brand/emart24.png', site: 'https://www.emart24.co.kr/' },
];

export const storeById = (id: StoreId): StoreMeta => STORES.find((s) => s.id === id)!;
