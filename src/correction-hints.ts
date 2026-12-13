import { pinyin } from "https://esm.sh/pinyin-pro@3.29.5?bundle&target=es2022";
import { links } from "./vocabulary-match.ts";
import type { Entry } from "./vocabulary.ts";

export const maxHints = 16;
const syllables = (word: string) => pinyin(word, { toneType: "none" });

// Keep syllable boundaries so e.g. "xi an" cannot match "xian".
export function relatedTerms(text: string, entries: Entry[], matched: string[]) {
  const room = maxHints - matched.length;
  if (room <= 0 || !entries.length) return [];
  let source = text.replace(links, " ");
  for (const word of matched) source = source.replaceAll(word, " ");
  const chinese = source.match(/\p{Script=Han}{2,}/gu) ?? [];
  const readings = chinese.map((part) => " " + syllables(part) + " ").join("|");
  const english = source.toLowerCase().match(/[a-z]{5,}/g) ?? [];
  const matchedSet = new Set(matched);
  const related: string[] = [];
  for (const { word } of entries) {
    if (matchedSet.has(word)) continue;
    if (readings && /^\p{Script=Han}{2,32}$/u.test(word)) {
      if (!readings.includes(" " + syllables(word) + " ")) continue;
    } else if (/^[a-z]{5,32}$/i.test(word)) {
      const spelling = word.toLowerCase();
      if (!english.some((term) => similar(term, spelling))) continue;
    } else continue;
    related.push(word);
    if (related.length === room) break;
  }
  return related;
}

function similar(term: string, spelling: string) {
  if (term.length !== spelling.length || term[0] !== spelling[0]) return false;
  let differences = 0;
  for (let i = 1; i < term.length; i++) {
    if (term[i] !== spelling[i] && ++differences > 1) return false;
  }
  return differences === 1;
}
