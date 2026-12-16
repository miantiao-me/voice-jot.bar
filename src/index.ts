import { dictation, inputStatus } from "./dictation.ts";
import { adaptWeights, learning } from "./learning.ts";
import { DEFAULT_HISTORY_LIMIT, noteStore } from "./notes.ts";
import type { Settings } from "./settings.ts";
import type { Actions, ViewState } from "./view-model.ts";
import { view } from "./view.ts";
import { vocabularyStore } from "./vocabulary-store.ts";

const scheme = typeof matchMedia === "function" ? matchMedia("(prefers-color-scheme: dark)") : null;
const invalidate = () => $metrix.invalidate();

const state: ViewState = {
  get phase() {
    return recorder.phase;
  },
  get holding() {
    return recorder.holding;
  },
  zh: false,
  progress: 0,
  levels: [],
  text: "",
  notice: "",
  shortcut: "",
  shortcutError: false,
  microphone: false,
  insertion: "disabled",
  notes: [],
  limit: DEFAULT_HISTORY_LIMIT,
  correction: false,
  personal: [],
  groups: [],
  selection: null,
  page: { kind: "home" },
};

let settings: Settings = {};
let registered = "";
let shortcutTask = Promise.resolve();
let live = false;

const vocabulary = vocabularyStore(state);
const notes = noteStore(state);
const terms = learning(state, () => settings, vocabulary.active, vocabulary.add);
const recorder = dictation(
  state,
  () => adaptWeights(vocabulary.active(), state.notes),
  () => settings,
  (outcome) => {
    notes.remember(outcome);
  },
);

const actions: Actions = {
  prepare: () => {
    void recorder.warm();
  },
  toggle: () => recorder.toggle(),
  cancel: () => recorder.cancel(),
  navigate(page) {
    state.page = page;
    invalidate();
  },
  clearTranscript() {
    state.text = "";
    state.notice = "";
    actions.navigate({ kind: "home" });
  },
  clearHistory() {
    notes.clearAll();
    actions.navigate({ kind: "home" });
  },
  deleteNote(note) {
    notes.remove(note);
    actions.navigate({ kind: "home" });
  },
  openNote(note) {
    if (!state.notes.includes(note)) return;
    state.notice = "";
    actions.navigate({ kind: "detail", note });
  },
  setNoteQuery(query) {
    state.noteQuery = query;
    invalidate();
  },
  setGroupQuery(query) {
    state.groupQuery = query;
    invalidate();
  },
  learn: terms.ask,
  extract: () => {
    void terms.run();
  },
  toggleSuggestion: terms.toggleSuggestion,
  dismissLearning: terms.exit,
  accept: terms.accept,
  access() {
    void $metrix.settings
      .openSystemPermission("accessibility")
      .catch(() => actions.settings("privacy"));
  },
  copy(value = state.text) {
    void navigator.clipboard.writeText(value).then(
      () => $metrix.toast(state.zh ? "已复制" : "Copied"),
      () => $metrix.toast(state.zh ? "复制失败" : "Couldn’t copy text"),
    );
  },
  settings(section) {
    void $metrix.settings
      .open({ section })
      .catch(() => $metrix.toast(state.zh ? "无法打开设置" : "Couldn’t open settings"));
  },
  ...vocabulary.actions,
  invalidate,
};

function syncShortcut() {
  shortcutTask = shortcutTask.then(applyShortcut);
  return shortcutTask;
}

async function applyShortcut() {
  const wanted = live ? state.shortcut : "";
  const hadError = state.shortcutError;
  state.shortcutError = false;
  if (registered === wanted) {
    if (hadError) invalidate();
    return;
  }
  if (registered) {
    await $metrix.unregisterShortcut(registered).catch(() => {});
    registered = "";
  }
  if (!wanted) {
    if (hadError) invalidate();
    return;
  }
  try {
    await $metrix.registerHoldShortcut(wanted);
    registered = wanted;
  } catch {
    state.shortcutError = true;
  }
  if (live) invalidate();
}

async function refresh() {
  [state.microphone, state.insertion] = await Promise.all([
    $metrix.caniuse("microphone.start"),
    inputStatus(),
  ]);
  invalidate();
}

async function start() {
  live = true;
  scheme?.addEventListener("change", invalidate);
  const locale = await $metrix.system("app.locale").catch(() => navigator.language);
  if (!live) return;
  state.zh = /^zh(?:$|[-_](?:hans|cn|sg)(?:[-_]|$))/i.test(locale);
  vocabulary.restore();
  notes.restore();
  if (settings.historyLimit !== undefined) notes.limit(settings.historyLimit);
  try {
    if (localStorage.getItem("prepared") === "1") void recorder.warm();
  } catch {
    /* Manual setup is still available without storage. */
  }
  await Promise.all([refresh(), syncShortcut()]);
}

interface Payload {
  accelerator?: string;
  id?: string;
  text?: string;
  open?: boolean;
  type?: string;
  token?: string;
  granted?: boolean;
  kind?: string;
  truncated?: boolean;
  inputs?: Settings;
}

export function scheduled(env: { inputs: Settings; reason: string }) {
  if (env.reason === "inputs-changed") {
    if (recorder.phase !== "loading") recorder.cancel();
    terms.exit();
  }
  settings = env.inputs;
  if (live) notes.limit(settings.historyLimit);
  state.shortcut = settings.shortcut?.trim() ?? "";
  state.correction = settings.correction === true;
  if (live) {
    invalidate();
    return syncShortcut();
  }
}

export function event(name: string, payload: Payload | string = {}) {
  if (name === "subscription") {
    if (payload === "free" && recorder.holding) recorder.cancel();
    if (payload === "plus" && live) return syncShortcut();
    return;
  }
  if (typeof payload === "string") return;

  switch (name) {
    case "lifecycle":
      if (payload.type === "start") return start();
      if (payload.type === "expand") return refresh();
      if (payload.type === "stop") {
        live = false;
        scheme?.removeEventListener("change", invalidate);
        recorder.cancel();
        vocabulary.dismiss();
        terms.exit();
        return syncShortcut();
      }
      return;
    case "inputs-changed":
      if (payload.inputs) return scheduled({ inputs: payload.inputs, reason: name });
      return;
    case "shortcut":
    case "shortcut-release":
      if (live && registered && payload.accelerator === registered) {
        if (name === "shortcut") terms.exit();
        recorder.hold(name === "shortcut");
      }
      return;
    case "selection-action":
      if (payload.id === "add-hotword")
        vocabulary.select(payload.truncated ? "" : (payload.text ?? ""));
      return;
    case "selectionPopover":
      if (payload.open === false) vocabulary.dismiss();
      return;
    case "inputPermission":
      if (payload.kind === "microphone" && !payload.granted) recorder.interrupt();
      if (payload.kind === "text-input" && !payload.granted) state.insertion = "disabled";
      return refresh();
    case "system":
      if (payload.type === "microphone.interrupted") recorder.interrupt(payload.token);
      return;
  }
}

export function render() {
  return view(state, actions, scheme?.matches ?? false);
}

export default { scheduled, event, render };
