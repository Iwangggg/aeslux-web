import type { adminTranslator } from "./admin-language";
import ExcelJS from "exceljs";
import { stockReportRows, type StockExportRow, type ExportSheet } from "./report-data";

export async function stockWorkbook(headers: string[], products: StockExportRow[], date: string, held: Map<string, number>, sheets: ExportSheet[], t: ReturnType<typeof adminTranslator>) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(t("Rekap Stok").replace(/[\\/?*:[\]]/g, " ").slice(0, 31), {
    views: [{ state: "frozen", ySplit: 6, showGridLines: false }],
    pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: "1:6" },
  });
  const font = { name: "Helvetica Neue", size: 10, color: { argb: "FF182620" } };
  const green = "FF174634";
  const groups = { empty: 0, low: 0, safe: 0 };
  const widths = [2.83, 16, 32, 27, 17, 16, 17, 21, 20, 18];
  widths.forEach((width, index) => { sheet.getColumn(index + 1).width = width; });

  sheet.getCell("B2").value = t("Rekap Stok Aesluxindo");
  sheet.getCell("B2").font = { ...font, size: 14, bold: true, color: { argb: green } };
  sheet.getRow(2).height = 22;
  for (let column = 2; column <= widths.length; column++) {
    sheet.getRow(2).getCell(column).border = { bottom: { style: "thin", color: { argb: "FFDBE9DE" } } };
  }
  sheet.getCell("B3").value = sheet.name;
  sheet.getCell("B3").font = font;
  sheet.getCell("E3").value = new Date(`${date}T00:00:00Z`);
  sheet.getCell("E3").font = font;
  sheet.getCell("E3").numFmt = "[$-id-ID]dd mmm yyyy";

  const ordered = stockReportRows(products, held, t);
  for (const { level } of ordered) groups[level]++;

  sheet.getRow(4).height = 20;
  const summary = [["B4", "Jenis barang", "C4", products.length], ["D4", "Perlu restock", "E4", groups.low], ["G4", "Stok habis", "H4", groups.empty]] as const;
  for (const [label, text, cell, count] of summary) {
    const color = label !== "B4" && count > 0 ? "FFA52832" : green;
    for (const [address, value] of [[label, t(text)], [cell, count]] as const) {
      const metric = sheet.getCell(address);
      metric.value = value;
      metric.font = { ...font, bold: true, color: { argb: color } };
      metric.fill = { type: "pattern", pattern: "solid", fgColor: { argb: color === green ? "FFEDF5EF" : "FFFFECEB" } };
      metric.alignment = { vertical: "middle", horizontal: typeof value === "number" ? "center" : "left" };
    }
  }
  sheet.addTable({
    name: "TabelStokAesluxindo",
    ref: "B6",
    headerRow: true,
    columns: headers.map((name) => ({ name: t(name), filterButton: true })),
    style: { theme: "TableStyleMedium7", showRowStripes: true },
    rows: ordered.length ? ordered.map(({ values }) => values) : [headers.map(() => null)],
  });

  const header = sheet.getRow(6);
  header.height = 19;
  header.eachCell((cell) => {
    cell.font = { ...font, bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: green } };
    cell.alignment = { horizontal: "center", vertical: "middle" };
  });

  ordered.forEach(({ level, values }, index) => {
    const row = sheet.getRow(7 + index);
    const textLines = Math.max(1, ...values.map((value, column) => typeof value === "string"
      ? value.split(/\r?\n/).reduce((lines, line) => lines + Math.max(1, Math.ceil(line.length / (widths[column + 1] - 4))), 0)
      : 1));
    row.height = textLines * 16;
    for (let column = 2; column <= widths.length; column++) {
      const cell = row.getCell(column);
      cell.font = font;
      const horizontal = column === 10 ? "center" : column >= 5 ? "right" : "left";
      cell.alignment = { vertical: "middle", horizontal, wrapText: typeof cell.value === "string" };
      const alert = level !== "safe" && (column === 8 || column === 10);
      if (alert) cell.font = { ...font, bold: true, color: { argb: level === "empty" ? "FFA52832" : "FF764922" } };
      const fill = alert ? (level === "empty" ? "FFFFECEB" : "FFFFF1D9") : (index % 2 ? "FFF0F6F0" : "FFFFFFFF");
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: fill } };
    }
    const price = row.getCell(5);
    if (typeof price.value === "number") price.numFmt = Number.isInteger(price.value) ? '"Rp" #,##0' : '"Rp" #,##0.00';
    row.getCell(6).numFmt = "#,##0";
    row.getCell(7).numFmt = "#,##0";
    row.getCell(8).numFmt = "#,##0";
    row.getCell(9).numFmt = "#,##0";
  });

  for (const report of sheets) {
    const tab = workbook.addWorksheet(t(report.name).replace(/[\\/?*:[\]]/g, " ").slice(0, 31), {
      views: [{ state: "frozen", ySplit: 4, showGridLines: false }],
    });
    tab.getColumn(1).width = 2.83;
    report.widths.forEach((width, index) => { tab.getColumn(index + 2).width = width; });
    tab.getCell("B2").value = t(report.name) + " Aesluxindo";
    tab.getCell("B2").font = { ...font, size: 14, bold: true, color: { argb: green } };
    tab.getRow(2).height = 22;
    tab.addTable({
      name: report.table, ref: "B4", headerRow: true,
      columns: report.columns.map((name) => ({ name: t(name), filterButton: true })),
      style: { theme: "TableStyleMedium7", showRowStripes: true },
      rows: report.rows.length ? report.rows : [report.columns.map(() => null)],
    });
    tab.getRow(4).eachCell((cell) => {
      cell.font = { ...font, bold: true, color: { argb: "FFFFFFFF" } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: green } };
    });
    report.rows.forEach((values, index) => {
      const row = tab.getRow(index + 5);
      row.height = Math.min(144, 16 * Math.max(1, ...values.map((value, column) =>
        Math.ceil(String(value).length / (report.widths[column] - 4)))));
      row.eachCell((cell) => {
        cell.font = font;
        cell.alignment = { vertical: "middle", wrapText: typeof cell.value === "string" };
      });
    });
  }

  return new Uint8Array(await workbook.xlsx.writeBuffer());
}
