import type { DashboardState } from "./view-model.ts";

export interface Note {
  at: number;
  text: string;
  outcome: "inserted" | "manual" | "unwritten";
}

export const DEFAULT_HISTORY_LIMIT = 100;
const MAX_HISTORY_LIMIT = 500;
const OUTCOMES = new Set<Note["outcome"]>(["inserted", "manual", "unwritten"]);

function isNote(value: unknown): value is Note {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Partial<Note>;
  return (
    typeof candidate.text === "string" &&
    Number.isFinite(candidate.at) &&
    (candidate.outcome === undefined || OUTCOMES.has(candidate.outcome))
  );
}

export function noteStore(state: DashboardState) {
  const notifyFailure = () =>
    $metrix.toast(state.zh ? "无法更新本机记录" : "Couldn’t update local history");

  function persist(notes: Note[]) {
    try {
      if (notes.length) localStorage.setItem("notes", JSON.stringify(notes));
      else localStorage.removeItem("notes");
      state.notes = notes;
      if (!notes.length) state.noteQuery = undefined;
      return true;
    } catch {
      notifyFailure();
      return false;
    }
  }

  function limit(value?: number) {
    state.limit =
      typeof value === "number" && Number.isInteger(value)
        ? Math.max(0, Math.min(MAX_HISTORY_LIMIT, value))
        : DEFAULT_HISTORY_LIMIT;
    if (state.notes.length > state.limit && persist(state.notes.slice(0, state.limit))) {
      if (state.page.kind === "detail" && !state.notes.includes(state.page.note)) {
        state.page = { kind: "home" };
      }
    }
  }

  return {
    limit,
    restore() {
      try {
        const data: unknown = JSON.parse(localStorage.getItem("notes") ?? "[]");
        if (Array.isArray(data)) {
          state.notes = data.filter(isNote).map((note) => ({
            at: note.at,
            text: note.text,
            outcome: note.outcome ?? "manual",
          }));
        }
      } catch {
        notifyFailure();
      }
    },
    remember(outcome: Note["outcome"]) {
      if (!state.limit || !state.text) return false;
      const entry: Note = { at: Date.now(), text: state.text, outcome };
      if (!persist([entry, ...state.notes.slice(0, state.limit - 1)])) return false;
      state.text = "";
      return true;
    },
    remove(note: Note) {
      return persist(state.notes.filter((item) => item !== note));
    },
    clearAll() {
      if (!persist([])) return false;
      state.notice = state.text = "";
      return true;
    },
  };
}

export function noteTime(at: number, zh: boolean) {
  const date = new Date(at);
  const now = new Date();
  const time = [date.getHours(), date.getMinutes()]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
  if (date.toDateString() === now.toDateString()) return time;
  const day = zh
    ? `${date.getMonth() + 1}月${date.getDate()}日`
    : `${date.getMonth() + 1}/${date.getDate()}`;
  return `${day} ${time}`;
}
