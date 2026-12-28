export const PAGE_SIZE = 10;

/** Sahifa raqamini xavfsiz butun songa keltiradi (noto'g'ri qiymat → 1). */
export function toPage(value: unknown): number {
  const page = Number(value);
  return Number.isInteger(page) && page >= 1 && page <= 100000 ? page : 1;
}

export function paginated<T>(
  message: string,
  records: T[],
  page: number,
  total_count: number,
  extra: object = {},
  page_size = PAGE_SIZE,
) {
  return {
    status: 200,
    message,
    data: {
      ...extra,
      records,
      pagination: {
        currentPage: page,
        total_pages: Math.ceil(total_count / page_size),
        total_count,
      },
    },
  };
}

/** `sort` bo'yicha o'sish tartibi; 0 yoki bo'sh qiymat oxiriga tushadi. */
export function sortWithZeroAtEnd(
  a: { sort?: number | null },
  b: { sort?: number | null },
) {
  const sortA = a.sort || 0;
  const sortB = b.sort || 0;
  if (sortA === sortB) return 0;
  if (sortA === 0) return 1;
  if (sortB === 0) return -1;
  return sortA - sortB;
}
