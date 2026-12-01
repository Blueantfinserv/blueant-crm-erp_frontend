import type { DashboardListItem } from './types/dashboard';

const pageSize = 10;

export function paginateMeetingStatusListItems(items: readonly DashboardListItem[], page: number) {
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const currentPage = Math.min(Math.max(0, page), totalPages - 1);
  const start = currentPage * pageSize;
  return {
    items: items.slice(start, start + pageSize),
    currentPage,
    totalPages,
    start: items.length ? start + 1 : 0,
    end: Math.min(start + pageSize, items.length),
  };
}
