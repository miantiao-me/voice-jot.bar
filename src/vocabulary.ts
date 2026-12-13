import { glossaries } from "./glossaries.ts";

export type Entry = { word: string; weight: number; aliases: string[] };
export type Glossary = { name: string; enabled: boolean; entries: Entry[] };

const defaultWeight = 2;
const lineBreak = /[\r\n\u2028\u2029]/;
const separator = /[|｜]/;

export function defaults(zh: boolean): Glossary[] {
  return glossaries.map((group) => ({
    name: zh ? group.zh : group.en,
    enabled: false,
    entries: parseEntries(group.legacy ? group.legacy + "\n" + group.entries : group.entries),
  }));
}

export function upgradeGroups(saved: Glossary[], zh: boolean): Glossary[] {
  const groups = [...saved];
  const presets = defaults(zh);
  for (const [i, { en, zh: chinese, legacy }] of glossaries.entries()) {
    const index = saved.findIndex(
      ({ name }) => name === chinese || name.toLowerCase() === en.toLowerCase(),
    );
    if (!legacy) {
      if (index === -1) groups.push(presets[i]);
    } else if (
      index !== -1 &&
      formatEntries(saved[index].entries) === formatEntries(parseEntries(legacy))
    ) {
      groups[index] = { ...saved[index], entries: presets[i].entries };
    }
  }
  return groups;
}

export function parseEntries(raw: string): Entry[] {
  const entries: Entry[] = [];
  for (const line of raw.split(lineBreak)) {
    if (!line.trim()) continue;
    const [word, score, names = "", extra] = line.split(separator).map((part) => part.trim());
    const weight = score ? Number(score) : defaultWeight;
    if (!word || !Number.isFinite(weight) || weight <= 0 || extra !== undefined) {
      throw new Error("Invalid vocabulary entry");
    }
    const aliases = names
      .split(/[,，、]/)
      .map((name) => name.trim())
      .filter(Boolean);
    entries.push({ word, weight, aliases: [...new Set(aliases)] });
  }
  return entries;
}

export function formatEntries(entries: Entry[]): string {
  return entries
    .map(({ word, weight, aliases }) => {
      if (aliases.length) return [word, weight, aliases.join(", ")].join(" | ");
      return weight === defaultWeight ? word : `${word} | ${weight}`;
    })
    .join("\n");
}

export function activeEntries(personal: Entry[], groups: Glossary[]): Entry[] {
  const seen = new Set<string>();
  const enabled = groups.flatMap((group) => (group.enabled ? group.entries : []));
  return personal.concat(enabled).filter(({ word }) => {
    const key = word.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export type HotwordSelection =
  | { status: "added"; entry: Entry }
  | { status: "exists"; word: string }
  | { status: "failed" };

export function selectHotword(personal: Entry[], raw: string): HotwordSelection {
  const word = raw.trim();
  if (lineBreak.test(raw) || separator.test(word) || !/^.{1,64}$/u.test(word))
    return { status: "failed" };
  const key = word.toLowerCase();
  if (personal.some((entry) => entry.word.toLowerCase() === key)) return { status: "exists", word };
  return { status: "added", entry: { word, weight: defaultWeight, aliases: [] } };
}
