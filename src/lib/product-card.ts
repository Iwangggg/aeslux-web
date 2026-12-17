import { browserAdminTranslator } from "./browser-language";
import { catalogStockLabels, stockStatus } from "./stock";
import { showSaveNotice } from "./save-navigation";
import { prepareWhatsappLink } from "./whatsapp-dialog";
import { parseRupiah, rupiah } from "./rupiah";
import type { CatalogProduct } from "./catalog-client";

type CardProduct = {
  id: string;
  name: string;
  image: string;
  category: string;
  description: string;
  price: string;
  stock: number;
  minStock?: number;
};

const entities: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" };
const escapeHtml = (value: string) => String(value ?? "").replace(/[&<>"']/g, (char) => entities[char]);

export function renderProductCard(product: CardProduct, options: { details: string; order?: string; featured?: boolean }) {
  const { details, order, featured = false } = options;
  const t = browserAdminTranslator();
  const status = stockStatus(product);
  return `
    <article class="product-card" data-product-id="${escapeHtml(product.id)}" tabindex="0" role="button"
      aria-label="${escapeHtml(t("Lihat detail {name}", { name: product.name }))}">
      <div class="product-media">
        ${product.image ? `<img src="${escapeHtml(product.image)}" alt="" loading="lazy" />` : `<span>${escapeHtml(t("Foto belum tersedia"))}</span>`}
      </div>
      <div class="product-body">
        <div class="product-meta">
          <span>${escapeHtml(product.category)}</span>
          ${featured ? "" : `<span class="product-code">${escapeHtml(product.id)}</span>`}
        </div>
        <h3>${escapeHtml(product.name)}</h3>
        ${status === "safe" ? "" : `<span class="product-stock">${escapeHtml(t(catalogStockLabels[status]))}</span>`}
        <p>${escapeHtml(product.description)}</p>
        <div class="product-foot">
          <strong class="product-price">${escapeHtml(product.price)}</strong>
          <span class="product-action">${escapeHtml(featured || status === "empty" ? details : order ?? details)} <span aria-hidden="true">→</span></span>
        </div>
      </div>
    </article>`;
}

export function setDetailPhoto(product: CatalogProduct) {
  const image = document.querySelector<HTMLImageElement>("#detailImage");
  const placeholder = document.getElementById("detailImagePlaceholder");
  if (!image) return;
  const showPhoto = (available: boolean) => {
    image.hidden = !available;
    if (placeholder) placeholder.hidden = available;
  };
  image.onload = () => showPhoto(Boolean(image.getAttribute("src")));
  image.onerror = () => showPhoto(false);
  image.alt = product.name;
  if (product.image && image.getAttribute("src") !== product.image) {
    image.src = product.image;
  } else if (!product.image) {
    image.removeAttribute("src");
  }
  showPhoto(Boolean(product.image) && !(image.complete && image.naturalWidth === 0));
}

export function bindProductOrder() {
  const t = browserAdminTranslator();
  const detail = document.querySelector<HTMLDialogElement>("#productDetailBackdrop");
  const dialog = document.querySelector<HTMLElement>("#orderChannelsDialog");
  const detailView = document.getElementById("productDetailView");
  const closeOrder = document.getElementById("closeOrderChannels");
  const open = document.querySelector<HTMLButtonElement>("#openOrderChannels");
  const quantity = document.querySelector<HTMLInputElement>("#detailQty");
  const whatsapp = document.querySelector<HTMLButtonElement>("#detailWaButton");
  const title = document.querySelector<HTMLElement>("#orderTitle");
  const subtitle = document.querySelector<HTMLElement>("#orderProduct");
  const name = document.querySelector<HTMLInputElement>("#orderReference");
  const fields = document.getElementById("orderRequestFields");
  const result = document.getElementById("orderResult");
  const feedback = document.getElementById("orderResultText");
  const followUp = document.querySelector<HTMLAnchorElement>("#orderFollowUp");
  const administrators = document.getElementById("orderWhatsappAdmins");
  const switchAdmin = document.getElementById("switchWhatsappAdmin");
  const estimate = document.getElementById("orderEstimate");
  const subtotal = document.getElementById("orderSubtotal");
  const amount = document.getElementById("orderSubtotalAmount");
  const adminNote = document.getElementById("orderAdminNote");
  if (!detail || !dialog || !open || !quantity || !whatsapp || !title || !subtitle || !administrators
    || !name || !fields || !result || !feedback || !followUp || !detailView || !closeOrder || !switchAdmin) return;

  let current: CatalogProduct | undefined;
  let draft: { payload: string; id: string } | undefined;
  let submitting = false;
  let productView = 0;
  type OrderStep = "channels" | "admins" | "receipt";
  let step: OrderStep = "channels";
  let receiptMessage: string | undefined;
  const adminLinks = administrators.querySelectorAll<HTMLAnchorElement>("a[data-whatsapp-admin]");

  function showSubtotal() {
    if (!subtotal || !amount) return;
    const price = current ? parseRupiah(current.price) : undefined;
    const count = quantity?.valueAsNumber ?? NaN;
    const value = price === undefined ? NaN : price * count;
    const valid = Number.isSafeInteger(count) && count > 0 && Number.isFinite(value) && value < 1e13;
    subtotal.hidden = !valid;
    if (valid) amount.textContent = rupiah.format(value);
  }

  function showStep(next: OrderStep) {
    if (!fields || !administrators || !result || !title || !closeOrder) return;
    step = next;
    fields.hidden = step !== "channels";
    administrators.hidden = step !== "admins";
    result.hidden = step !== "receipt";
    if (adminNote) adminNote.hidden = Boolean(receiptMessage) || Boolean(quantity?.disabled);
    title.textContent = step === "admins"
      ? t("Hubungi admin lewat WhatsApp")
      : (quantity?.disabled && step !== "receipt" ? title.dataset.stock : title.dataset.order) ?? "";
    closeOrder.setAttribute("aria-label", t(step === "admins" ? receiptMessage ? "Kembali ke ringkasan pesanan" : "Kembali ke cara pesan" : "Kembali ke detail produk"));
  }

  function validateOrder() {
    if (!quantity || !name || submitting || warnIfInsufficient() || !quantity.reportValidity()) return false;
    name.value = name.value.trim();
    return name.reportValidity();
  }

  function warnIfInsufficient() {
    if (!current || !quantity || quantity.disabled || quantity.valueAsNumber <= Number(quantity.max) || !quantity.value) return false;
    showSaveNotice(t("Stok {name} tersisa {count} unit.", { name: current.name, count: quantity.max }), true);
    return true;
  }

  const showOrder = (ordering: boolean) => {
    detailView.hidden = ordering;
    dialog.hidden = !ordering;
    detail.setAttribute("aria-labelledby", ordering ? "orderTitle" : "detailName");
  };
  const returnToDetail = () => {
    showOrder(false);
    open.focus({ preventScroll: true });
  };

  open.addEventListener("click", () => {
    showOrder(true);
    closeOrder.focus({ preventScroll: true });
  });
  const back = () => {
    if (step !== "admins") {
      returnToDetail();
      return;
    }
    showStep(receiptMessage ? "receipt" : "channels");
    (receiptMessage ? switchAdmin : whatsapp).focus({ preventScroll: true });
  };
  whatsapp.addEventListener("click", () => {
    if (!quantity.disabled && !validateOrder()) return;
    showStep("admins");
    closeOrder.focus({ preventScroll: true });
  });
  switchAdmin.addEventListener("click", () => {
    adminLinks.forEach((link) => prepareWhatsappLink(link, receiptMessage));
    showStep("admins");
    closeOrder.focus({ preventScroll: true });
  });
  closeOrder.addEventListener("click", back);
  detail.addEventListener("cancel", (event) => {
    if (dialog.hidden) return;
    event.preventDefault();
    back();
  });
  detail.addEventListener("click", (event) => {
    if (event.target !== detail) return;
    if (dialog.hidden) detail.close();
    else back();
  });
  quantity.addEventListener("input", showSubtotal);
  quantity.addEventListener("change", warnIfInsufficient);

  dialog.addEventListener("click", async (event) => {
    const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[data-channel]") : null;
    if (!link || !current || quantity.disabled || receiptMessage) return;
    event.preventDefault();
    if (!validateOrder()) return;

    const viewAtSubmit = productView;
    const channel = link.dataset.channel ?? "";
    const form = new URLSearchParams({ reference: name.value, product: current.id, quantity: quantity.value, channel });
    const payload = form.toString();
    if (draft?.payload !== payload) draft = { payload, id: crypto.randomUUID() };
    form.set("orderId", draft.id);
    if (link.dataset.whatsappAdmin) form.set("recipient", link.dataset.whatsappAdmin);
    submitting = true;
    dialog.setAttribute("data-sending", "");
    try {
      const response = await fetch("/api/order-request", { method: "POST", body: form });
      const receipt = await response.json();
      if (viewAtSubmit !== productView || !detail.open) {
        if (response.ok) window.dispatchEvent(new Event("aeslux:products-changed"));
        return;
      }
      if (!response.ok) {
        if (typeof receipt.available === "number") quantity.max = String(receipt.available);
        if (!dialog.hidden) showSaveNotice(typeof receipt.available === "number"
          ? t("Stok {name} tersisa {count} unit.", { name: current?.name ?? "", count: receipt.available })
          : t(receipt.error || "Pesanan belum tercatat."), true);
        return;
      }

      showStep("receipt");
      const time = new Intl.DateTimeFormat(document.documentElement.lang, { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" }).format(new Date(receipt.until));
      feedback.textContent = t("Pesanan {code} tercatat. Stok ditahan sampai {time} WIB.", { code: receipt.code, time });
      followUp.href = receipt.followUp;
      receiptMessage = channel === "WhatsApp" ? new URL(followUp.href).searchParams.get("text") ?? undefined : undefined;
      switchAdmin.hidden = !receiptMessage || adminLinks.length < 2;
      followUp.textContent = t("Lanjut ke {channel}", { channel });
      if (!dialog.hidden) followUp.focus({ preventScroll: true });
      window.dispatchEvent(new Event("aeslux:products-changed"));
    } catch {
      if (detail.open && !dialog.hidden && viewAtSubmit === productView) showSaveNotice(t("Pesanan belum dapat dikonfirmasi. Coba lagi saat koneksi stabil."), true);
    } finally {
      submitting = false;
      dialog.removeAttribute("data-sending");
    }
  });

  return (product: CatalogProduct, resetQuantity: boolean) => {
    current = product;
    const empty = stockStatus(product) === "empty";
    if (resetQuantity) {
      productView += 1;
      showOrder(false);
      quantity.value = "1";
      step = "channels";
      receiptMessage = undefined;
      switchAdmin.hidden = true;
    }
    quantity.disabled = empty;
    quantity.max = String(product.stock);
    if (estimate) estimate.hidden = empty;
    showSubtotal();
    quantity.closest("label")?.toggleAttribute("hidden", empty);
    name.closest("label")?.toggleAttribute("hidden", empty);
    open.textContent = (empty ? open.dataset.stock : open.dataset.order) ?? "";
    showStep(step);
    subtitle.textContent = product.name;
    dialog.querySelectorAll("[data-marketplace]").forEach((link) => link.toggleAttribute("hidden", empty));
    const stockMessage = empty ? `Halo Aesluxindo, kapan ${product.name} (${product.id}) tersedia kembali?` : undefined;
    adminLinks.forEach((link) => prepareWhatsappLink(link, receiptMessage ?? stockMessage));
  };
}
