import type { Entry } from "./vocabulary.ts";

export const links =
  /(?:https?:\/\/|www\.)[^\s<>"“”‘’，。！？；、（）]+|\b(?:[a-z0-9-]+\.)+[a-z]{2,}\b(?:[/?#:][^\s<>"“”‘’，。！？；、（）]*)?/gi;

export function termPattern(term: string): string {
  const literal = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const start = /^\w/.test(term) ? "(?<!\\w)" : "";
  const end = /\w$/.test(term) ? "(?!\\w)" : "";
  return start + literal + end;
}

export function matchTerms(text: string, entries: Entry[]) {
  const terms = new Map<string, string>();
  for (const { word, aliases } of entries) {
    for (const alias of [word, ...aliases]) {
      const key = alias.toLowerCase();
      if (key && !terms.has(key)) terms.set(key, word);
    }
  }

  if (!terms.size) return { text, words: [] };
  const words = new Set<string>();

  // Match once so a replacement cannot become the input of a second alias.
  const alternatives = [...terms.keys()].sort((a, b) => b.length - a.length).map(termPattern);
  const matcher = new RegExp(links.source + "|(" + alternatives.join("|") + ")", "gi");
  const result = text.replace(matcher, (match, term?: string) => {
    if (!term) return match;
    const word = terms.get(term.toLowerCase());
    if (!word) return match;
    words.add(word);
    return word;
  });
  return { text: result, words: [...words] };
}
