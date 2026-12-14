import type { StoreId } from './types';

export interface StoreMeta {
  id: StoreId;
  name: string;
  logo: string;
  /** CU's speech-bubble logo is taller than the others */
  tallLogo?: boolean;
  site: string;
  /** where a shopper can check stock: the store's own app (stock is only shown there) */
  stockUrl: string;
  stockLabel: string;
}

export const STORES: StoreMeta[] = [
  { id: 'gs25', name: 'GS25', logo: '/brand/gs25.png', site: 'https://gs25.gsretail.com/', stockUrl: 'https://www.gsretail.com/', stockLabel: '우리동네GS 앱' },
  { id: 'cu', name: 'CU', logo: '/brand/cu.png', tallLogo: true, site: 'https://cu.bgfretail.com/', stockUrl: 'https://cu.bgfretail.com/', stockLabel: '포켓CU 앱' },
  { id: 'seven', name: '세븐일레븐', logo: '/brand/seven.png', site: 'https://www.7-eleven.co.kr/', stockUrl: 'https://www.7-eleven.co.kr/', stockLabel: '세븐일레븐 앱' },
  { id: 'emart24', name: '이마트24', logo: '/brand/emart24.png', site: 'https://www.emart24.co.kr/', stockUrl: 'https://www.emart24.co.kr/', stockLabel: '이마트24 앱' },
];

export const storeById = (id: StoreId): StoreMeta => STORES.find((s) => s.id === id)!;
