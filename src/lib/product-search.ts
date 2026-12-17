type Product = { id: string; name: string; category: string };

function distance(left: string, right: string) {
  let older: number[] = [];
  let previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let i = 1; i <= left.length; i++) {
    const row = [i];
    for (let j = 1; j <= right.length; j++) {
      const replacement = previous[j - 1] + Number(left[i - 1] !== right[j - 1]);
      let edits = Math.min(row[j - 1] + 1, previous[j] + 1, replacement);
      if (i > 1 && j > 1 && left[i - 1] === right[j - 2] && left[i - 2] === right[j - 1]) {
        edits = Math.min(edits, older[j - 2] + 1);
      }
      row.push(edits);
    }
    older = previous;
    previous = row;
  }
  return previous[right.length];
}

function closestWord(word: string, vocabulary: Set<string>) {
  if (word.length < 4 || word.length > 25 || vocabulary.has(word)) return word;
  const limit = word.length < 5 ? 1 : 2;
  let best = word;
  let closest = limit + 1;
  for (const candidate of vocabulary) {
    if (candidate.length < 4 || Math.abs(candidate.length - word.length) > limit) continue;
    const edits = distance(word, candidate);
    if (edits <= limit && edits === closest) best = word;
    if (edits < closest) {
      best = candidate;
      closest = edits;
    }
  }
  return best;
}

export function searchProducts<T extends Product>(items: T[], query: string, exactOnly: boolean) {
  const input = query.trim().toLowerCase();
  if (!input) return { items };
  const exact = items.filter(({ id, name, category }) =>
    [id, name, category].some((value) => value.toLowerCase().includes(input)));
  if (exact.length || exactOnly || !/^[\p{L}]+(?:\s+[\p{L}]+){0,7}$/u.test(input)) return { items: exact };

  const words = input.split(/\s+/);
  const candidates = items.map((item) => ({
    item, words: `${item.name} ${item.category}`.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [],
  }));
  const vocabulary = new Set(candidates.flatMap((entry) => entry.words));
  const corrected = words.map((word) => closestWord(word, vocabulary)).join(" ");
  if (corrected === words.join(" ")) return { items: exact };

  const matchingWords = corrected.split(" ");
  const matches = candidates.filter(({ words }) =>
    matchingWords.every((search) => words.some((word) => word.startsWith(search))));
  return matches.length ? { items: matches.map(({ item }) => item), corrected } : { items: exact };
}

export function showSearchCorrection(
  notice: HTMLElement | null,
  query: string,
  corrected: string | undefined,
  translate: (message: string, values: Record<string, string>) => string,
) {
  if (!notice) return;
  notice.hidden = corrected === undefined;
  if (!corrected) return;
  const status = notice.querySelector("p");
  const original = notice.querySelector("button");
  if (status) status.textContent = translate("Ini adalah hasil untuk {query}.", { query: corrected });
  if (original) original.textContent = translate("Atau telusuri {query}", { query });
}
