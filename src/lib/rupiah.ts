export function parseRupiah(value: string): number | undefined {
  const match = /^(?:Rp\s*)?(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?$/i.exec(value.trim());
  if (!match) return;
  const amount = Number(match[1].replaceAll(".", "") + (match[2] ? "." + match[2] : ""));
  if (Number.isFinite(amount) && amount < 1e13) return amount;
}

export const rupiah = new Intl.NumberFormat("id-ID", {
  style: "currency", currency: "IDR", minimumFractionDigits: 0, maximumFractionDigits: 2,
});
