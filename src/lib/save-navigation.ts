export const adminHome = "/admin/barang";

const returnPages = new Set(["/", "/katalog", "/kontak", "/tentang", "/admin", adminHome, "/admin/stok", "/admin/detail", "/admin/pengaturan"]);
const noticeKey = "aeslux-save-notice";

export function saveDestination(source: string | null, current: URL, fallback: string) {
  if (!source || source.length > 2_048) return fallback;
  try {
    const target = new URL(source, current.origin);
    const path = target.pathname.replace(/\/$/, "") || "/";
    const currentPath = current.pathname.replace(/\/$/, "") || "/";
    if (target.origin !== current.origin || !returnPages.has(path) || path === currentPath) return fallback;
    if (path === "/admin/detail") {
      const id = target.searchParams.get("id");
      return id ? path + "?" + new URLSearchParams({ id }) : fallback;
    }
    return path + target.search + target.hash;
  } catch {
    return fallback;
  }
}

export function showSaveNotice(message: string, warning = false, kind?: "order" | "stock") {
  window.dispatchEvent(new CustomEvent(noticeKey, { detail: { message, warning, kind } }));
}

export function saveNoticeFor(destination: string, message: string) {
  return { path: destination.split("#")[0], message };
}

export { noticeKey };

