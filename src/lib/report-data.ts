import type { adminTranslator } from "./admin-language";
import { parseRupiah } from "./rupiah";
import { stockLabels, stockStatus } from "./stock";

export type StockExportRow = [string, string, string, string, number, number, string];
export type ExportSheet = { name: string; table: string; columns: string[]; widths: number[]; rows: (string | number)[][] };

const priority = { empty: 0, low: 1, safe: 2 };

export function stockReportRows(products: StockExportRow[], held: Map<string, number>, t: ReturnType<typeof adminTranslator>) {
  return products.map(([id, name, category, price, stock, minimum]) => {
    const heldStock = held.get(id) ?? 0;
    const available = stock - heldStock;
    const level = stockStatus({ stock: available, minStock: minimum });
    return { level, values: [id, name, category, parseRupiah(price) ?? price, stock, heldStock, available, minimum, t(stockLabels[level])] };
  }).sort((first, second) => priority[first.level] - priority[second.level]);
}
