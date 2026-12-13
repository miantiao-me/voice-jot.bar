import type { Phase } from "./dictation.ts";
import type { Learning } from "./learning.ts";
import type { Note } from "./notes.ts";
import type { Entry, Glossary, HotwordSelection } from "./vocabulary.ts";

export type OriginPage = { kind: "home" } | { kind: "detail"; note: Note };

export interface Draft {
  kind: "editor";
  index: number;
  name: string;
  raw: string;
  originalName: string;
  originalRaw: string;
  problem?: "name" | "entries";
  prompt?: "delete" | "discard" | "replace" | "clear";
}

export type Page =
  | { kind: "home"; confirm?: "clear" | "erase" }
  | { kind: "detail"; note: Note; confirmClear?: boolean }
  | { kind: "vocabulary" }
  | Draft
  | Learning;

export interface DashboardState {
  zh: boolean;
  progress: number;
  levels: number[];
  text: string;
  notice: string;
  shortcut: string;
  shortcutError: boolean;
  microphone: boolean;
  insertion: "unsupported" | "disabled" | "needsAccess" | "ready";
  notes: Note[];
  noteQuery?: string;
  groupQuery?: string;
  limit: number;
  correction: boolean;
  personal: Entry[];
  groups: Glossary[];
  selection: HotwordSelection | { status: "undone" | "undoFailed" } | null;
  page: Page;
}

export type ViewState = DashboardState & { phase: Phase; holding: boolean };

export interface Actions {
  prepare(): void;
  toggle(): void;
  cancel(): void;
  copy(value?: string): void;
  openNote(note: Note): void;
  access(): void;
  learn(): void;
  extract(): void;
  toggleSuggestion(word: string): void;
  dismissLearning(): void;
  accept(): void;
  clearTranscript(): void;
  clearHistory(): void;
  deleteNote(note: Note): void;
  setNoteQuery(query?: string): void;
  setGroupQuery(query?: string): void;
  settings(section: "privacy" | "inputs"): void;
  navigate(page: Page): void;
  undo(entry: Entry): void;
  deleteGroup(index: number): boolean;
  updateGroup(index: number, enabled: boolean): void;
  entries(index: number): string;
  save(index: number, name: string, raw: string): boolean;
  invalidate(): void;
}
