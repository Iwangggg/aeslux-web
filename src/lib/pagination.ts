export function readPage(value: string | null) {
  const page = Number(value);
  return Number.isSafeInteger(page) && page > 0 ? page : 1;
}

export function pageCount(items: number, size: number) {
  return Math.max(1, Math.ceil(items / size));
}

export function pageNumbers(current: number, count: number) {
  const start = Math.max(1, Math.min(current - 1, count - 2));
  return Array.from({ length: Math.min(3, count) }, (_, index) => start + index);
}
