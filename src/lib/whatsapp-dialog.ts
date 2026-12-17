export function prepareWhatsappLink(link: HTMLAnchorElement, message?: string) {
  const url = new URL(link.dataset.contactUrl ?? link.href);
  if (message) url.searchParams.set("text", message);
  link.href = url.href;
}

export function openWhatsappDialog(message?: string) {
  const dialog = document.querySelector<HTMLDialogElement>("#whatsappContactDialog");
  if (!dialog || dialog.open) return;
  dialog.querySelectorAll<HTMLAnchorElement>("a[data-whatsapp-admin]").forEach((link) => prepareWhatsappLink(link, message));
  dialog.showModal();
}
