export type CatalogProduct = {
  id: string;
  name: string;
  category: string;
  price: string;
  stock: number;
  minStock: number;
  description: string;
  image: string;
  revision: number;
};

export async function loadProducts(availability: boolean | "featured" = false): Promise<CatalogProduct[]> {
  const query = availability === "featured" ? "?availability=1&featured=1" : availability ? "?availability=1" : "";
  const response = await fetch("/api/products" + query, { cache: "no-store" });
  if (!response.ok) throw new Error("Daftar produk belum dapat dimuat.");
  return response.json();
}

export function watchProducts(
  onProducts: (products: CatalogProduct[]) => void,
  onError?: () => void,
  availability: boolean | "featured" = false,
  canRefreshInBackground?: () => boolean,
) {
  let signature: string | undefined;
  let pending = false;
  let refreshAgain = false;

  async function refresh() {
    if (pending) {
      refreshAgain = true;
      return;
    }
    pending = true;
    try {
      const products = await loadProducts(availability);
      const nextSignature = JSON.stringify(products.map(({ id, revision, stock }) => [id, revision, stock]));
      if (signature !== nextSignature) {
        onProducts(products);
        signature = nextSignature;
      }
    } catch {
      if (signature === undefined) onError?.();
    } finally {
      pending = false;
      if (refreshAgain) {
        refreshAgain = false;
        void refresh();
      }
    }
  }

  function refreshIfActive() {
    if (document.visibilityState === "visible" || canRefreshInBackground?.()) void refresh();
  }

  void refresh();
  document.addEventListener("visibilitychange", refreshIfActive);
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) refreshIfActive();
  });
  window.addEventListener("aeslux:products-changed", refresh);
  window.setInterval(refreshIfActive, 15_000);
}

export async function saveProduct(fields: FormData | Record<string, string>, returnTo?: string) {
  const form = fields instanceof FormData ? fields : new FormData();
  if (!(fields instanceof FormData)) {
    for (const [name, value] of Object.entries(fields)) form.set(name, value);
  }
  if (returnTo) form.set("returnTo", returnTo);
  const response = await fetch("/api/admin/products", { method: "POST", body: form });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || (response.status === 413 ? "Ukuran foto maksimal 3 MB." : "Perubahan belum tersimpan. Silakan coba lagi."));
  if (returnTo && typeof result.returnTo === "string") window.location.replace(result.returnTo);
  else window.dispatchEvent(new Event("aeslux:products-changed"));
  return result as { id: string; product?: CatalogProduct; skipped?: boolean };
}
