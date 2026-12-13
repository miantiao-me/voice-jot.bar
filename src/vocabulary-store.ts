import type { Actions, DashboardState } from "./view-model.ts";
import {
  activeEntries,
  defaults,
  formatEntries,
  parseEntries,
  selectHotword,
  upgradeGroups,
  type Entry,
  type Glossary,
} from "./vocabulary.ts";

export const PERSONAL_INDEX = -1;

type StoredVocabulary = { catalogVersion?: number; personal: Entry[]; groups: Glossary[] };

export function vocabularyStore(state: DashboardState) {
  let hideTimer: ReturnType<typeof setTimeout> | undefined;

  function restore() {
    try {
      const stored = localStorage.getItem("vocabulary");
      const data = stored ? (JSON.parse(stored) as StoredVocabulary) : null;
      if (data && Array.isArray(data.personal) && Array.isArray(data.groups)) {
        state.personal = data.personal;
        state.groups = data.catalogVersion ? data.groups : upgradeGroups(data.groups, state.zh);
        return;
      }
    } catch {
      state.notice = state.zh ? "无法读取本地词库" : "Couldn’t read vocabulary";
    }
    state.groups = defaults(state.zh);
  }

  function persist(entries: Entry[], groups: Glossary[]) {
    try {
      localStorage.setItem(
        "vocabulary",
        JSON.stringify({ catalogVersion: 1, personal: entries, groups }),
      );
    } catch {
      return false;
    }
    state.groups = groups;
    state.personal = entries;
    return true;
  }

  function dismiss() {
    clearTimeout(hideTimer);
    state.selection = null;
    $metrix.invalidate();
  }

  function popover(selection: NonNullable<DashboardState["selection"]>) {
    clearTimeout(hideTimer);
    state.selection = selection;
    $metrix.invalidate();
    hideTimer = setTimeout(
      () => {
        void $metrix.selectionPopover?.close().catch(() => {});
        dismiss();
      },
      selection.status === "added" ? 4500 : 1800,
    );
  }

  function select(raw: string) {
    const result = selectHotword(state.personal, raw);
    if (result.status === "added" && !persist([...state.personal, result.entry], state.groups))
      return popover({ status: "failed" });
    popover(result);
  }

  const actions: Pick<Actions, "undo" | "deleteGroup" | "updateGroup" | "entries" | "save"> = {
    undo(entry) {
      if (state.selection?.status !== "added" || state.selection.entry !== entry) return;
      const next = state.personal.filter((e) => e !== entry);
      const removed = next.length < state.personal.length && persist(next, state.groups);
      popover({ status: removed ? "undone" : "undoFailed" });
    },
    deleteGroup(index) {
      return persist(
        state.personal,
        state.groups.filter((_, i) => i !== index),
      );
    },
    updateGroup(index, enabled) {
      const groups = state.groups.map((group, i) => (i === index ? { ...group, enabled } : group));
      if (!persist(state.personal, groups))
        $metrix.toast(state.zh ? "无法保存词库" : "Couldn’t save vocabulary");
      $metrix.invalidate();
    },
    entries(index) {
      const list = index === PERSONAL_INDEX ? state.personal : (state.groups[index]?.entries ?? []);
      return formatEntries(list);
    },
    save(index, name, raw) {
      try {
        const entries = parseEntries(raw);
        if (index === PERSONAL_INDEX) return persist(entries, state.groups);
        if (!name || index < 0 || index > state.groups.length) return false;
        const groups = [...state.groups];
        groups[index] = { name, enabled: groups[index]?.enabled ?? true, entries };
        return persist(state.personal, groups);
      } catch {
        return false;
      }
    },
  };

  return {
    restore,
    select,
    dismiss,
    actions,
    add: (words: string[]) => {
      const next = [...state.personal];
      for (const word of words) {
        const selected = selectHotword(next, word);
        if (selected.status === "added") next.push(selected.entry);
      }
      return persist(next, state.groups);
    },
    active: () => activeEntries(state.personal, state.groups),
  };
}
