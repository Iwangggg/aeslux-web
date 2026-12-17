import { PDFDocument, PageSizes, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import reportFont from "../assets/DejaVuSans.ttf?inline";
import type { adminTranslator } from "./admin-language";
import type { ExportSheet } from "./report-data";

const [height, width] = PageSizes.A4;
const margin = 30;
const lineHeight = 13;
const green = rgb(.09, .27, .20);
const ink = rgb(.09, .15, .13);
const stripe = rgb(.94, .97, .94);
const white = rgb(1, 1, 1);

function wrap(value: string | number, font: PDFFont, size: number, width: number) {
  const fits = (line: string) => font.widthOfTextAtSize(line, size) <= width;
  const result: string[] = [];
  for (const paragraph of String(value).split(/\r?\n/)) {
    let line = "";
    for (const word of paragraph.trim().split(/\s+/u)) {
      const joined = line ? line + " " + word : word;
      if (fits(joined)) {
        line = joined;
        continue;
      }
      if (line) result.push(line);
      line = "";
      for (const char of word) {
        if (line && !fits(line + char)) {
          result.push(line);
          line = "";
        }
        line += char;
      }
    }
    result.push(line);
  }
  return result;
}

export async function storeReportPdf(sheets: ExportSheet[], date: string, t: ReturnType<typeof adminTranslator>) {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const font = await pdf.embedFont(Buffer.from(reportFont.split(",")[1], "base64"), { subset: true });
  pdf.setTitle(t("Rekap Toko") + " Aesluxindo");
  pdf.setAuthor("Aesluxindo");
  for (const sheet of sheets) {
    const tableWidth = width - margin * 2;
    const total = sheet.widths.reduce((sum, col) => sum + col, 0);
    const columns = sheet.widths.map(col => col * tableWidth / total);
    const headers = sheet.columns.map((name, i) => wrap(t(name), font, 9, columns[i] - 12));
    let page: PDFPage;
    let y: number;

    function row(lines: string[][], length: number, fill = white, color = ink) {
      const rowHeight = length * lineHeight + 10;
      page.drawRectangle({ x: margin, y: y - rowHeight, width: tableWidth, height: rowHeight, color: fill });
      let x = margin;
      lines.forEach((cell, index) => {
        cell.forEach((line, rowIndex) => {
          page.drawText(line, { x: x + 6, y: y - 14 - rowIndex * lineHeight, font, size: 9, color });
        });
        x += columns[index];
      });
      y -= rowHeight;
    }

    function nextPage() {
      page = pdf.addPage([width, height]);
      y = height - margin;
      page.drawText("AESLUXINDO", { x: margin, y: y - 14, size: 16, color: green, font });
      page.drawText(date, { x: width - margin - font.widthOfTextAtSize(date, 10), y: y - 13, size: 10, color: ink, font });
      page.drawText(t(sheet.name), { x: margin, y: y - 39, size: 14, color: ink, font });
      y -= 55;
      row(headers, Math.max(...headers.map(cell => cell.length)), green, white);
    }

    nextPage();
    if (sheet.rows.length === 0) row([[t("Belum ada data.")]], 1, stripe);
    sheet.rows.forEach((values, index) => {
      const lines = values.map((value, col) => wrap(value ?? "", font, 9, columns[col] - 12));
      const count = Math.max(...lines.map(cell => cell.length));
      let printable = Math.floor((y! - margin - 18) / lineHeight);
      if (count > printable) {
        nextPage();
        printable = Math.floor((y! - margin - 18) / lineHeight);
      }
      for (let offset = 0; offset < count; offset += printable) {
        if (offset) nextPage();
        row(lines.map(cell => cell.slice(offset, offset + printable)), Math.min(printable, count - offset), index % 2 ? stripe : white);
      }
    });
  }
  const allPages = pdf.getPages();
  allPages.forEach((page, index) => {
    const number = `${index + 1} / ${allPages.length}`;
    page.drawText(number, { x: width - margin - font.widthOfTextAtSize(number, 9), y: 17, size: 9, color: ink, font });
  });
  return pdf.save();
}
