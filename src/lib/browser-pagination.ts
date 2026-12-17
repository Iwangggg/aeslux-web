import { browserAdminTranslator } from "./browser-language";
import { pageCount, pageNumbers, readPage } from "./pagination";

export function createPagination(nav: HTMLElement, results: HTMLElement, size: number, render: () => void) {
  const t = browserAdminTranslator();
  let page = readPage(new URL(location.href).searchParams.get("halaman"));

  function setPage(next: number) {
    const url = new URL(location.href);
    if (next > 1) url.searchParams.set("halaman", String(next));
    else url.searchParams.delete("halaman");
    if (url.href !== location.href) history.replaceState(history.state, "", url);
    page = next;
  }

  function navigate(next: number) {
    setPage(next);
    render();
    results.focus({ preventScroll: true });
    results.scrollIntoView({ block: "start" });
  }

  return {
    reset: () => setPage(1),
    visible<T>(items: T[]) {
      const count = pageCount(items.length, size);
      if (page > count) setPage(count);
      const summary = document.createElement("p");
      summary.textContent = t("Halaman {count} dari {total}", { count: page, total: count });
      const controls = document.createElement("div");
      controls.className = "pagination-controls";

      function control(label: string, target: number, description: string, arrow = false) {
        const current = !arrow && target === page;
        const element = document.createElement(current ? "span" : "button");
        element.className = arrow ? "filter-chip pagination-arrow" : "filter-chip";
        element.textContent = label;
        element.setAttribute("aria-label", description);
        if (current) element.setAttribute("aria-current", "page");
        if (element instanceof HTMLButtonElement) {
          element.type = "button";
          element.disabled = target < 1 || target > count;
          element.addEventListener("click", () => navigate(target));
        }
        controls.append(element);
      }

      control("‹", page - 1, t("Sebelumnya"), true);
      for (const number of pageNumbers(page, count)) {
        control(String(number), number, t("Halaman {count}", { count: number }));
      }
      control("›", page + 1, t("Berikutnya"), true);
      nav.replaceChildren(summary, controls);
      nav.hidden = false;
      return items.slice((page - 1) * size, page * size);
    },
  };
}
