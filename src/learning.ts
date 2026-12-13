import { extractTerms } from "./correction.ts";
import type { Note } from "./notes.ts";
import { aiOptions, type Settings } from "./settings.ts";
import type { DashboardState, OriginPage, Page } from "./view-model.ts";
import { links, termPattern } from "./vocabulary-match.ts";
import type { Entry } from "./vocabulary.ts";

const EXTRACTION_TIMEOUT_MS = 20_000;
const MAX_EXTRACT_NOTES = 10;
const MAX_SAMPLE_CHARS = 1200;
const MAX_SUGGESTIONS = 12;
const RECENT_BOOST_WINDOW = 20;

export type Learning = { origin: OriginPage } & (
  | { kind: "consent"; samples: string[]; provider: string }
  | { kind: "extracting"; job: AbortController }
  | { kind: "review"; terms: string[]; checked: Set<string> }
  | { kind: "failed" }
);

export function isLearningPage(page: Page): page is Learning {
  return (
    page.kind === "consent" ||
    page.kind === "extracting" ||
    page.kind === "review" ||
    page.kind === "failed"
  );
}

function parseProviderHost(raw?: string) {
  try {
    return new URL(raw ?? "").host;
  } catch {
    return "";
  }
}

// Recent usage only boosts known terms. Removing history restores their authored weights.
export function adaptWeights(entries: Entry[], notes: Note[]) {
  const recent = notes.slice(0, RECENT_BOOST_WINDOW);
  if (recent.length < 2) return entries;
  return entries.map((entry) => {
    if (!/\p{Script=Han}/u.test(entry.word)) return entry;
    let count = 0;
    for (const note of recent) if (note.text.includes(entry.word) && ++count === 4) break;
    return count < 2 ? entry : { ...entry, weight: entry.weight * (1 + count / 8) };
  });
}

export function suggestedTerms(raw: string, samples: string[], known: Entry[]) {
  const skip = new Set(known.flatMap((e) => [e.word, ...e.aliases]).map((w) => w.toLowerCase()));
  const sources = samples.map((sample) =>
    sample.replace(/[\w.+-]+@[\w.-]+/g, " ").replace(links, " "),
  );
  const terms: string[] = [];
  for (const line of raw.split(/\r?\n/)) {
    const word = line.trim();
    const key = word.toLowerCase();
    if (
      skip.has(key) ||
      !/^[\p{L}\p{N}][\p{L}\p{N} .+#_-]{1,31}$/u.test(word) ||
      !/[\p{L}]/u.test(word)
    )
      continue;
    const term = new RegExp(termPattern(word));
    if (!sources.some((text) => term.test(text))) continue;
    skip.add(key);
    terms.push(word);
    if (terms.length === MAX_SUGGESTIONS) break;
  }
  return terms;
}

export function learning(
  state: DashboardState,
  settings: () => Settings,
  active: () => Entry[],
  add: (terms: string[]) => boolean,
) {
  function exit() {
    if (!isLearningPage(state.page)) return;
    if (state.page.kind === "extracting") state.page.job.abort();
    const { origin } = state.page;
    state.page =
      origin.kind === "detail" && !state.notes.includes(origin.note) ? { kind: "home" } : origin;
    $metrix.invalidate();
  }

  function ask() {
    if (state.page.kind !== "home" && state.page.kind !== "detail") return;
    const origin: OriginPage =
      state.page.kind === "detail" ? { kind: "detail", note: state.page.note } : { kind: "home" };
    const sourceNotes =
      origin.kind === "detail"
        ? state.notes.includes(origin.note)
          ? [origin.note]
          : []
        : state.notes.slice(0, MAX_EXTRACT_NOTES);
    const samples = sourceNotes.map((note) => note.text.slice(0, MAX_SAMPLE_CHARS));
    if (!samples.length) return;
    const config = settings();
    const provider = parseProviderHost(config.baseUrl);
    state.page =
      provider && config.model?.trim()
        ? { kind: "consent", origin, samples, provider }
        : { kind: "failed", origin };
    $metrix.invalidate();
  }

  async function run() {
    const pending = state.page;
    if (pending.kind !== "consent") return;
    const job = new AbortController();
    const { origin } = pending;
    const request: Learning = { kind: "extracting", origin, job };
    state.page = request;
    $metrix.invalidate();
    const timer = setTimeout(() => job.abort(), EXTRACTION_TIMEOUT_MS);
    try {
      const config = settings();
      const result = await extractTerms(pending.samples, {
        ...aiOptions(config, job.signal),
        extractionPrompt: config.extractionPrompt,
      });
      if (state.page !== request) return;
      job.signal.throwIfAborted();
      const terms = suggestedTerms(result, pending.samples, active());
      state.page = { kind: "review", origin, terms, checked: new Set(terms) };
    } catch {
      if (state.page === request) state.page = { kind: "failed", origin };
    } finally {
      clearTimeout(timer);
      $metrix.invalidate();
    }
  }

  function toggleSuggestion(word: string) {
    if (state.page.kind !== "review") return;
    if (state.page.checked.has(word)) state.page.checked.delete(word);
    else state.page.checked.add(word);
    $metrix.invalidate();
  }

  function accept() {
    if (state.page.kind !== "review" || !state.page.checked.size) return;
    if (!add([...state.page.checked]))
      return $metrix.toast(state.zh ? "无法保存热词" : "Couldn’t save hotwords");
    $metrix.toast(state.zh ? "已加入个人热词" : "Added to personal hotwords");
    exit();
  }

  return { ask, run, toggleSuggestion, exit, accept };
}
