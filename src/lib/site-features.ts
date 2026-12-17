export function stockExportEnabled() {
  return process.env.AESLUX_STOCK_EXPORT !== "0";
}
