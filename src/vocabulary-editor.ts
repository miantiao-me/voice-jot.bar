import type { Actions, Draft, ViewState } from "./view-model.ts";
import { PERSONAL_INDEX } from "./vocabulary-store.ts";

export function editorActions(state: ViewState, actions: Actions, draft: Draft) {
  const close = () => actions.navigate({ kind: "vocabulary" });

  function back() {
    if (draft.name === draft.originalName && draft.raw === draft.originalRaw) return close();
    draft.prompt = "discard";
    actions.invalidate();
  }

  function save(confirmed = false) {
    const personal = draft.index === PERSONAL_INDEX;
    if (state.page !== draft) return;
    if (!personal && !draft.name.trim()) {
      draft.problem = "name";
    } else if (!confirmed && personal && actions.entries(PERSONAL_INDEX) !== draft.originalRaw) {
      draft.prompt = "replace";
    } else if (!confirmed && draft.originalRaw && !draft.raw.trim()) {
      draft.prompt = "clear";
    } else if (actions.save(draft.index, draft.name.trim(), draft.raw)) {
      return close();
    } else {
      draft.problem = "entries";
    }
    actions.invalidate();
  }

  function change(key: "name" | "raw", value: string) {
    draft[key] = value;
    draft.problem = undefined;
    actions.invalidate();
  }

  function remove() {
    draft.prompt = "delete";
    actions.invalidate();
  }

  const { prompt } = draft;
  function confirmPrompt(ok: boolean) {
    if (!prompt || state.page !== draft || draft.prompt !== prompt) return;
    draft.prompt = undefined;
    if (!ok) return actions.invalidate();
    if (prompt === "discard") return close();
    if (prompt === "delete") {
      if (actions.deleteGroup(draft.index)) return close();
      draft.problem = "entries";
      return actions.invalidate();
    }
    save(true);
  }

  return { back, save, change, remove, confirmPrompt };
}
