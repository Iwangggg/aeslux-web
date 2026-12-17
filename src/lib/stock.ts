export const defaultMinStock = 5;
export const maxStock = 9_999_999;

export const stockLabels = { safe: "Stok aman", low: "Perlu restock", empty: "Stok habis" };
export const catalogStockLabels = { safe: "Stok tersedia", low: "Stok terbatas", empty: "Stok habis" };

export function stockStatus(product: { stock: number; minStock?: number }) {
  if (product.stock === 0) return "empty";
  return product.stock <= (product.minStock ?? defaultMinStock) ? "low" : "safe";
}

export function catalogStockText(
  product: { stock: number; minStock?: number },
  t: (message: string, values?: Record<string, string | number>) => string,
) {
  const status = stockStatus(product);
  return status === "empty" ? t("Stok habis") : t("{status}: {count} unit", {
    status: t(catalogStockLabels[status]), count: product.stock,
  });
}

export function stockUpdateNotice(
  before: { stock: number; minStock?: number },
  after: { name: string; stock: number; minStock?: number },
  translate: (message: string, values?: Record<string, string>) => string,
) {
  const previous = stockStatus(before);
  const current = stockStatus(after);
  if (current !== "safe" && previous !== current) {
    const message = current === "empty" ? "Stok berhasil diperbarui. {name} habis." : "Stok berhasil diperbarui. {name} perlu direstok.";
    return { message: translate(message, { name: after.name }), warning: true };
  }
  return { message: translate("Stok berhasil diperbarui."), warning: false };
}
