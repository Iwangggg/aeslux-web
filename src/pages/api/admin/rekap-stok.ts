import type { APIRoute } from "astro";
import { adminTranslator } from "../../../lib/admin-language";
import { database } from "#aeslux-database";
import { orderDate, orderNumber, orderStatusLabel, ordersForExport } from "../../../lib/orders";
import { listProducts } from "../../../lib/products";
import { stockExportEnabled } from "../../../lib/site-features";
import { stockLabels, stockStatus } from "../../../lib/stock";
import { stockReportRows, type ExportSheet, type StockExportRow } from "../../../lib/report-data";

function csvCell(value: string | number) {
  const text = String(value);
  const safe = typeof value === "string" && /^[\s\u0000-\u001f]*[=+@-]/u.test(text) ? "'" + text : text;
  return '"' + safe.replaceAll('"', '""') + '"';
}

export const GET: APIRoute = async ({ session, url, locals }) => {
  if (!(await session?.get("admin"))) return new Response(null, { status: 401, headers: { "Cache-Control": "no-store" } });
  if (!stockExportEnabled()) return new Response(null, { status: 404, headers: { "Cache-Control": "private, no-store" } });
  const t = adminTranslator(locals.adminLanguage);
  const date = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Jakarta" }).format(new Date());
  const columns = ["Kode", "Nama Barang", "Kategori", "Harga", "Stok (unit)", "Minimum Restock (unit)", "Status"];
  const products = await listProducts();
  const rows = products.map((product): StockExportRow => [
    product.id, product.name, product.category, product.price,
    product.stock, product.minStock, stockLabels[stockStatus(product)],
  ]);
  const filename = `Aesluxindo-Rekap-Stok-${date}`;
  const format = url.searchParams.get("format");
  if (format === "xlsx" || format === "pdf") {
    const { orders, items } = await ordersForExport();
    const available = new Map((await listProducts(true)).map((product) => [product.id, product.stock]));
    const held = new Map(products.map((product) => [product.id, product.stock - (available.get(product.id) ?? product.stock)]));
    const stockHeaders = [...columns.slice(0, 4), "Stok fisik", "Ditahan", "Stok tersedia", ...columns.slice(5)];
    const formatDate = (date: string | null) => date ? orderDate(date, locals.adminLanguage) : "";
    const db = await database();
    const moves = await db.query("SELECT * FROM stock_movements ORDER BY id DESC");
    const reviews = await db.query("SELECT date, name, company, rating, message FROM feedback ORDER BY date DESC, id DESC");
    const sheets: ExportSheet[] = [
      {
        name: "Pesanan", table: "TabelPesanan", columns: ["Nomor", "Pembeli atau referensi", "Kanal", "Status", "Unit", "Bukti bayar", "Tercatat", "Dibayar", "Dikirim", "Diterima", "Dibatalkan", "Resi"],
        widths: [20, 28, 17, 24, 12, 15, 23, 23, 23, 23, 23, 22],
        rows: orders.map((order) => [orderNumber(order.id), order.reference, t(order.channel), t(orderStatusLabel(order)),
          order.units, order.has_proof ? t("Tersimpan") : "—", formatDate(order.created_at), formatDate(order.paid_at),
          formatDate(order.shipped_at), formatDate(order.received_at), formatDate(order.cancelled_at), order.tracking]),
      },
      {
        name: "Rincian Pesanan", table: "TabelBarangPesanan", columns: ["Nomor pesanan", "Kode barang", "Nama barang", "Jumlah"],
        widths: [22, 20, 38, 15],
        rows: items.map((item) => [orderNumber(item.order_id), item.product_code, item.product_name, item.quantity]),
      },
      {
        name: "Mutasi Stok", table: "TabelMutasiStok", columns: ["Waktu", "Kode", "Barang", "Stok awal", "Stok akhir", "Perubahan"],
        widths: [23, 20, 34, 15, 15, 15],
        rows: moves.map((move) => [formatDate(String(move.happened_at)), String(move.product_code), String(move.product_name),
          Number(move.previous_stock), Number(move.new_stock), Number(move.new_stock) - Number(move.previous_stock)]),
      },
      {
        name: "Ulasan", table: "TabelUlasan", columns: ["Tanggal", "Nama", "Bisnis", "Penilaian", "Ulasan"],
        widths: [23, 24, 24, 12, 65],
        rows: reviews.map((review) => [formatDate(String(review.date)), String(review.name), String(review.company), Number(review.rating), String(review.message)]),
      },
    ];
    if (format === "pdf") {
      const { storeReportPdf } = await import("../../../lib/report-pdf");
      const pdf = await storeReportPdf([
        {
          name: "Rekap Stok", table: "TabelStokAesluxindo", columns: stockHeaders,
          widths: [16, 32, 27, 17, 16, 17, 21, 20, 18],
          rows: stockReportRows(rows, held, t).map(({ values }) => values.map((value, i) =>
            i === 3 && typeof value === "number" ? "Rp " + value.toLocaleString("id-ID") : value)),
        },
        ...sheets,
      ], date, t);
      return new Response(pdf, {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="${filename}.pdf"`,
          "Cache-Control": "private, no-store",
        },
      });
    }
    const { stockWorkbook } = await import("../../../lib/stock-export");
    const report = await stockWorkbook(stockHeaders, rows, date, held, sheets, t);
    return new Response(report, {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}.xlsx"`,
        "Cache-Control": "private, no-store",
      },
    });
  }
  return new Response("\uFEFF" + [columns.map((column) => t(column)), ...rows.map((row) => [...row.slice(0, 6), t(row[6])])].map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n", {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
};
