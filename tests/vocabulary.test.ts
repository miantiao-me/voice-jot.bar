import assert from "node:assert/strict";
import { matchTerms } from "../src/vocabulary-match.ts";
import { test } from "vite-plus/test";
import {
  activeEntries,
  selectHotword,
  defaults,
  upgradeGroups,
  formatEntries,
  parseEntries,
} from "../src/vocabulary.ts";

test("reads bilingual lines, optional weights and aliases and round-trips the editor text", () => {
  const entries = parseEntries(
    " OpenAI API \r\n\n星河智联｜2.5｜星河制联， 星河智连、星河制联\rGitHub || git hub, 吉特哈布\n林晓枫 | 3 ",
  );
  assert.deepEqual(entries, [
    { word: "OpenAI API", weight: 2, aliases: [] },
    { word: "星河智联", weight: 2.5, aliases: ["星河制联", "星河智连"] },
    { word: "GitHub", weight: 2, aliases: ["git hub", "吉特哈布"] },
    { word: "林晓枫", weight: 3, aliases: [] },
  ]);
  assert.deepEqual(parseEntries(formatEntries(entries)), entries);
  assert.deepEqual(parseEntries("  "), []);
  assert.equal(formatEntries([]), "");
});

test("rejects malformed lines instead of silently losing personal vocabulary", () => {
  for (const line of ["| 2", "A|0", "A|-2", "A|NaN", "A|Infinity", "A|2|B|C"]) {
    assert.throws(() => parseEntries("有效词条\n" + line));
  }
});

test("built-in glossaries are opt-in, localized and independent", () => {
  const zh = defaults(true);
  const en = defaults(false);
  assert.ok(en.length >= 2);
  assert.deepEqual(activeEntries([], en), []);
  assert.deepEqual(activeEntries([], zh), []);
  for (const [i, group] of zh.entries()) {
    assert.notEqual(group.name, en[i].name);
    assert.deepEqual(group.entries, en[i].entries);
    assert.ok(group.entries.length);
  }
  zh[0].enabled = true;
  assert.deepEqual(activeEntries([], zh), zh[0].entries);
  assert.deepEqual(activeEntries([], defaults(true)), []);
});

test("personal spelling, weight and aliases take precedence over enabled groups", () => {
  const personal = parseEntries("OpenAI | 1.5 | open ai\n星河智联 || 星河制联");
  const group = {
    name: "AI",
    enabled: true,
    entries: parseEntries("OPENAI | 4 | 奥派\n星河直连 || 星河制联"),
  };
  const active = activeEntries(personal, [group, group]);
  assert.deepEqual(active, [...personal, group.entries[1]]);
  assert.equal(matchTerms("奥派和星河制联", active).text, "奥派和星河智联");
  assert.equal(group.entries[0].weight, 4);
});

test("replaces longest literal aliases once across English and Chinese without touching URLs or other words", () => {
  const entries = parseEntries(
    "AI || a i\nOpenAI || open a i\nC++ || c plus plus\n费用 || $&\n星河智联 || 星河制联\n其他 || 星河智联\n编程 || c++\n商店 || mart",
  );
  assert.equal(
    matchTerms("用OPEN A I和a i，星河制联 c plus plus，$&。mart smart mart2 _mart", entries).text,
    "用OpenAI和AI，星河智联 C++，费用。商店 smart mart2 _mart",
  );
  assert.equal(
    matchTerms("https://mart.test/mart?q=星河制联，www.mart.test", entries).text,
    "https://mart.test/mart?q=星河制联，www.mart.test",
  );
  assert.equal(matchTerms("C++", parseEntries("编程 || c++")).text, "编程");
  assert.equal(matchTerms("用AI", []).text, "用AI");
  assert.equal(matchTerms("use openai API", parseEntries("OpenAI")).text, "use OpenAI API");
});

test("distinguishes valid selections, duplicates and invalid text without changing the vocabulary", () => {
  const personal = parseEntries("Metrix.Bar | 3.5 | 麦特里克斯");
  for (const raw of ["", " \t ", "a\nb", "a\r", "a\u2028b", "a|3", "字".repeat(65)]) {
    assert.deepEqual(selectHotword(personal, raw), { status: "failed" });
  }
  assert.deepEqual(selectHotword(personal, " metrix.BAR "), {
    status: "exists",
    word: "metrix.BAR",
  });
  assert.deepEqual(selectHotword(personal, " OpenAI API "), {
    status: "added",
    entry: { word: "OpenAI API", weight: 2, aliases: [] },
  });
  assert.equal(selectHotword(personal, "𠀀".repeat(64)).status, "added");
  assert.deepEqual(personal, [{ word: "Metrix.Bar", weight: 3.5, aliases: ["麦特里克斯"] }]);
});

test("the catalog contains distinct bilingual terms and unambiguous aliases", () => {
  const groups = defaults(true);
  assert.equal(groups.length, 12);
  const terms = groups.flatMap((group) => group.entries);
  assert.equal(terms.length, 288);
  const names = terms
    .flatMap((entry) => [entry.word, ...entry.aliases])
    .map((name) => name.toLowerCase());
  assert.equal(new Set(names).size, names.length);
  assert.deepEqual(parseEntries(formatEntries(terms)), terms);
  assert.equal(
    matchTerms("cloud flare 上的 type script 和 open ai", terms).text,
    "Cloudflare 上的 TypeScript 和 OpenAI",
  );
});

test("upgrade preserves enabled state, user edits, deletions, and existing custom group names across locales", () => {
  const old = [
    { name: "软件开发", enabled: true, entries: defaults(true)[0].entries.slice(0, 7) },
    { name: "Finance", enabled: false, entries: parseEntries("ETF | 3 | e t f") },
    { name: "product & design", enabled: true, entries: parseEntries("Custom") },
  ];
  const next = upgradeGroups(old, true);
  assert.equal(old[0].entries.length, 7);
  assert.deepEqual(next[0], { ...defaults(true)[0], enabled: true });
  assert.deepEqual(next.slice(1, 3), old.slice(1));
  assert.ok(next.slice(3).every((group) => !group.enabled));
  assert.ok(!next.some((group) => ["人工智能", "产品与设计"].includes(group.name)));
  assert.ok(next.some((group) => group.name === "云计算与运维"));
});
