import type { CategoryId } from './types';

export const CATEGORIES: { id: CategoryId; name: string }[] = [
  { id: 'lunchbox', name: '도시락·김밥' },
  { id: 'sandwich', name: '샌드위치·버거' },
  { id: 'bakery', name: '빵·디저트' },
  { id: 'snack', name: '과자·스낵' },
  { id: 'noodle', name: '라면·면' },
  { id: 'drink', name: '음료' },
  { id: 'icecream', name: '아이스크림' },
  { id: 'etc', name: '주류·기타' },
];

export const categoryName = (id: CategoryId) => CATEGORIES.find((c) => c.id === id)?.name ?? '기타';
