export function parseRupiah(value: string): number | undefined {
  const match = /^(?:Rp\s*)?(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?$/i.exec(value.trim());
  if (!match) return;
  const amount = Number(match[1].replaceAll(".", "") + (match[2] ? "." + match[2] : ""));
  if (Number.isFinite(amount) && amount < 1e15) return amount;
}

export const rupiah = new Intl.NumberFormat("id-ID", {
  style: "currency", currency: "IDR", minimumFractionDigits: 0, maximumFractionDigits: 2,
});

const compactDecimal = new Intl.NumberFormat("id-ID", {
  maximumFractionDigits: 2,
});

export function formatRupiahInput(raw: string): { formatted: string; digits: string; amount: number | undefined } {
  const cleaned = raw.replace(/\D+/g, "").slice(0, 15);
  if (!cleaned) return { formatted: "", digits: "", amount: undefined };
  const normalized = cleaned.replace(/^0+(?=\d)/, "");
  const amount = Number(normalized);
  if (!Number.isFinite(amount)) return { formatted: "", digits: "", amount: undefined };
  const grouped = normalized.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return { formatted: `Rp ${grouped}`, digits: normalized, amount };
}

export function describeRupiahScale(amount: number | undefined): string {
  if (amount === undefined || !Number.isFinite(amount)) return "";
  if (amount === 0) return "Nol rupiah";
  if (amount < 10) return `Satuan (${amount} rupiah)`;
  if (amount < 100) return `Puluhan (${amount} rupiah)`;
  if (amount < 1_000) return `Ratusan (${amount} rupiah)`;
  if (amount < 10_000) return `Ribuan (${compactDecimal.format(amount / 1_000)} ribu rupiah)`;
  if (amount < 100_000) return `Puluhan ribu (${compactDecimal.format(amount / 1_000)} ribu rupiah)`;
  if (amount < 1_000_000) return `Ratusan ribu (${compactDecimal.format(amount / 1_000)} ribu rupiah)`;
  if (amount < 10_000_000) return `Jutaan (${compactDecimal.format(amount / 1_000_000)} juta rupiah)`;
  if (amount < 100_000_000) return `Puluhan juta (${compactDecimal.format(amount / 1_000_000)} juta rupiah)`;
  if (amount < 1_000_000_000) return `Ratusan juta (${compactDecimal.format(amount / 1_000_000)} juta rupiah)`;
  if (amount < 10_000_000_000) return `Miliaran (${compactDecimal.format(amount / 1_000_000_000)} miliar rupiah)`;
  if (amount < 100_000_000_000) return `Puluhan miliar (${compactDecimal.format(amount / 1_000_000_000)} miliar rupiah)`;
  if (amount < 1_000_000_000_000) return `Ratusan miliar (${compactDecimal.format(amount / 1_000_000_000)} miliar rupiah)`;
  return `Triliunan (${compactDecimal.format(amount / 1_000_000_000_000)} triliun rupiah)`;
}

export function attachRupiahInput(input: HTMLInputElement | null, hint?: HTMLElement | null) {
  if (!input) return () => {};

  function sync(preserveCaret = false) {
    if (!input) return;
    const caret = preserveCaret ? (input.selectionStart ?? input.value.length) : input.value.length;
    const digitsBeforeCaret = preserveCaret ? input.value.slice(0, caret).replace(/\D+/g, "").length : 0;

    const { formatted, amount } = formatRupiahInput(input.value);
    if (input.value !== formatted) {
      input.value = formatted;
      if (preserveCaret && document.activeElement === input) {
        let seenDigits = 0;
        let nextCaret = formatted.length;
        for (let i = 0; i < formatted.length; i += 1) {
          if (/\d/.test(formatted[i])) {
            seenDigits += 1;
            if (seenDigits === digitsBeforeCaret) {
              nextCaret = i + 1;
              break;
            }
          }
        }
        if (digitsBeforeCaret === 0) nextCaret = formatted ? 3 : 0;
        input.setSelectionRange(nextCaret, nextCaret);
      }
    }

    if (hint) {
      const label = describeRupiahScale(amount);
      hint.textContent = label;
      hint.hidden = !label;
    }
  }

  input.addEventListener("input", () => sync(true));
  input.addEventListener("blur", () => sync(false));
  sync(false);
  return () => sync(false);
}
