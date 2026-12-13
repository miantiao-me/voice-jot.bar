import { view } from "../src/view.ts";
import { expect, test, vi } from "vite-plus/test";
import type { Actions, ViewState } from "../src/view-model.ts";
import type { Node } from "../src/ui.ts";

function all(root: Node): Node[] {
  return [root, ...root.children.flatMap(all)];
}

function invoke(callback: unknown, ...args: unknown[]) {
  if (typeof callback !== "function") throw new Error("Missing control handler");
  callback(...args);
}

function click(root: Node, label: string) {
  invoke(all(root).find((n) => n.props.label === label)?.props.onClick);
}

function shortcut(root: Node, key: string) {
  const keys = all(root).find((n) => n.props.shortcuts)?.props.shortcuts as Record<string, unknown>;
  invoke(keys[key]);
}

function fixture(changes: Partial<ViewState> = {}) {
  const state: ViewState = {
    zh: false,
    holding: false,
    phase: "ready",
    progress: 0,
    levels: [],
    text: "",
    notice: "",
    shortcut: "Ctrl+Shift+D",
    shortcutError: false,
    microphone: true,
    insertion: "ready",
    notes: [],
    limit: 100,
    correction: false,
    selection: null,
    page: { kind: "home" },
    personal: [],
    groups: [{ name: "Design", enabled: false, entries: [] }],
    ...changes,
  };
  const actions = {
    prepare: vi.fn(),
    toggle: vi.fn(),
    cancel: vi.fn(),
    copy: vi.fn(),
    access: vi.fn(),
    openNote: vi.fn(),
    learn: vi.fn(),
    extract: vi.fn(),
    toggleSuggestion: vi.fn(),
    dismissLearning: vi.fn(),
    accept: vi.fn(),
    clearTranscript: vi.fn(),
    clearHistory: vi.fn(),
    deleteNote: vi.fn(),
    setNoteQuery(query) {
      state.noteQuery = query;
    },
    setGroupQuery(query) {
      state.groupQuery = query;
    },
    settings: vi.fn(),
    navigate(page) {
      state.page = page;
    },
    undo: vi.fn(),
    invalidate: vi.fn(),
    deleteGroup: vi.fn(() => true),
    updateGroup: vi.fn(),
    entries: vi.fn(() => "Metrix.Bar"),
    save: vi.fn(() => true),
  } satisfies Actions;
  const render = (dark = false) => view(state, actions, dark);
  const panel = () => render().panel;
  function find(type: string) {
    const node = all(panel()).find((n) => n.type === type);
    if (!node) throw new Error(`Missing ${type}`);
    return node.props;
  }
  return { state, actions, render, panel, find, press: (label: string) => click(panel(), label) };
}

test("setup requires an explicit download, then reports progress and supports cancellation", () => {
  const { state, actions, panel, press, find } = fixture({
    phase: "setup",
    microphone: false,
  });
  expect(JSON.stringify(panel())).toContain("Voice Jot");
  expect(actions.prepare).not.toHaveBeenCalled();
  press("Download Model · 169 MB");
  expect(actions.prepare).toHaveBeenCalledOnce();
  state.phase = "loading";
  state.progress = 0.62;
  expect(find("Progress").value).toBe(0.62);
  expect(JSON.stringify(panel())).not.toContain("Download Model");
  press("Cancel");
  expect(actions.cancel).toHaveBeenCalledOnce();
});

test("the microphone is required but insertion is optional and settings are reachable", () => {
  const { state, actions, press, panel } = fixture({ microphone: false, insertion: "disabled" });
  expect(all(panel()).some((n) => n.props.label === "Start")).toBe(false);
  press("Open Privacy Settings");
  expect(actions.settings).toHaveBeenCalledWith("privacy");
  state.microphone = true;
  press("Allow Text Insertion");
  expect(actions.settings).toHaveBeenLastCalledWith("privacy");
  state.shortcutError = true;
  state.correction = true;
  expect(JSON.stringify(panel())).toContain("Shortcut unavailable");
  expect(JSON.stringify(panel())).toContain("final text");
  press("Settings");
  expect(actions.settings).toHaveBeenCalledWith("inputs");
  press("Start");
  state.phase = "listening";
  press("Finish");
  expect(actions.toggle).toHaveBeenCalledTimes(2);
  for (const phase of ["starting", "listening", "finishing", "correcting"] as const) {
    state.phase = phase;
    press("Cancel");
  }
  expect(actions.cancel).toHaveBeenCalledTimes(4);
});

test("only the held overlay shows live speech and disappears on release", () => {
  const { state, render } = fixture({
    text: "private speech",
    holding: true,
    notice: "private error",
    selection: { status: "exists", word: "private word" },
  });
  for (const phase of [
    "setup",
    "loading",
    "ready",
    "starting",
    "listening",
    "finishing",
    "correcting",
  ] as const) {
    state.phase = phase;
    const { tray, overlay } = render();
    expect(JSON.stringify(tray)).not.toContain("private");
    expect(!!overlay).toBe(phase === "listening");
    if (!overlay) continue;
    expect(JSON.stringify(overlay)).toContain("private speech");
    expect(JSON.stringify(overlay)).not.toContain("private error");
    expect(JSON.stringify(overlay)).not.toContain("private word");
    expect(overlay.props.ignoreInput).toBe(true);
    for (const { props } of all(overlay)) {
      expect(Object.keys(props)).not.toContainEqual(
        expect.stringMatching(/^(on[A-Z]|inputRegion|focus|autoFocus|shortcuts)/),
      );
    }
  }
  state.phase = "listening";
  const silent = render().overlay;
  state.levels = [0.7, 1, 0.3];
  expect(render().overlay).not.toEqual(silent);
});

test("results are selectable, copy on request and clear only after confirmation", () => {
  const { state, actions, press, panel, find } = fixture({
    text: "测试文本".repeat(600),
    zh: true,
  });
  expect(all(panel()).find((n) => n.props.text === state.text)?.props.selectable).toBe(true);
  press("复制");
  expect(actions.copy).toHaveBeenCalledOnce();
  press("清空");
  const prompt = find("AlertDialog");
  expect(prompt.buttons).toEqual(["清空", "取消"]);
  invoke(prompt.onDismiss);
  expect(actions.clearTranscript).not.toHaveBeenCalled();
  press("清空");
  invoke(find("AlertDialog").onAction, 0);
  expect(actions.clearTranscript).toHaveBeenCalledOnce();
});

test("only new hotwords offer Undo beside the selection", () => {
  const { state, actions, render } = fixture({ zh: true });
  expect(render().selectionPopover).toBeUndefined();
  state.selection = { status: "added", entry: { word: "Sample", weight: 2, aliases: [] } };
  click(render(true).selectionPopover!, "撤销");
  expect(actions.undo).toHaveBeenCalledOnce();
  for (const selection of ["exists", "undone", "failed"] as const) {
    state.selection =
      selection === "exists" ? { status: selection, word: "Sample" } : { status: selection };
    const pop = render().selectionPopover!;
    expect(all(pop).some((n) => n.props.onClick)).toBe(false);
    if (selection === "failed") expect(JSON.stringify(pop)).not.toContain("Sample");
  }
});

test("industry switches and editors use original indices, with groups.length for a new group", () => {
  const { state, actions, press, panel, find } = fixture();
  press("Vocabulary");
  invoke(find("SwitchBase").onChange, true);
  expect(actions.updateGroup).toHaveBeenCalledWith(0, true);
  press("Edit Design");
  expect(actions.entries).toHaveBeenCalledWith(0);
  invoke(find("TextAreaBase").onChange, "SVG\nUI | 2 | u i");
  shortcut(panel(), "CmdOrCtrl+Enter");
  expect(actions.save).toHaveBeenCalledWith(0, "Design", "SVG\nUI | 2 | u i");
  press("New Group");
  press("Save");
  expect(actions.save).toHaveBeenCalledOnce();
  invoke(find("TextInputBase").onChange, " Finance ");
  invoke(find("TextAreaBase").onChange, "ETF");
  press("Save");
  expect(actions.save).toHaveBeenLastCalledWith(state.groups.length, "Finance", "ETF");
  shortcut(panel(), "Escape");
  press("Start");
  expect(actions.toggle).toHaveBeenCalledOnce();
});

test("the personal draft survives theme changes, a recording and rejected saves", () => {
  const { state, actions, render, panel, press, find } = fixture();
  press("Vocabulary");
  press("Personal Hotwords");
  expect(actions.entries).toHaveBeenCalledWith(-1);
  const raw = "Metrix.Bar\nOpenAI | 2 | open ai";
  invoke(find("TextAreaBase").onChange, raw);
  state.zh = true;
  const dark = render(true).panel;
  expect(dark.props.theme).toBe("dark");
  expect(all(dark).find((n) => n.type === "TextAreaBase")?.props.value).toBe(raw);
  state.phase = "listening";
  press("结束");
  state.phase = "ready";
  actions.save.mockReturnValueOnce(false);
  state.notice = "unrelated recording notice";
  press("保存");
  expect(JSON.stringify(panel())).not.toContain(state.notice);
  expect(actions.save).toHaveBeenCalledWith(-1, "", raw);
  expect(find("TextAreaBase").value).toBe(raw);
  shortcut(panel(), "Escape");
  invoke(find("AlertDialog").onAction, 1);
  expect(find("TextAreaBase").value).toBe(raw);
  press("保存");
  expect(actions.save).toHaveBeenCalledTimes(2);
});

test("an open draft cannot silently overwrite a hotword added from another app", () => {
  const { actions, press, find } = fixture();
  press("Vocabulary");
  press("Personal Hotwords");
  invoke(find("TextAreaBase").onChange, "Metrix.Bar\nGitHub");
  actions.entries.mockReturnValue("Metrix.Bar\nNew hotword");
  press("Save");
  expect(actions.save).not.toHaveBeenCalled();
  invoke(find("AlertDialog").onDismiss);
  expect(find("TextAreaBase").value).toContain("GitHub");
});

test("emptying a vocabulary and discarding an edit require separate confirmation", () => {
  const { actions, find, press, panel } = fixture();
  press("Vocabulary");
  press("Edit Design");
  invoke(find("TextAreaBase").onChange, "");
  press("Save");
  expect(find("AlertDialog").buttons).toEqual(["Clear", "Cancel"]);
  invoke(find("AlertDialog").onDismiss);
  expect(actions.save).not.toHaveBeenCalled();
  shortcut(panel(), "Escape");
  expect(find("AlertDialog").buttons).toEqual(["Discard", "Cancel"]);
  invoke(find("AlertDialog").onAction, 0);
  press("Edit Design");
  expect(find("TextAreaBase").value).toBe("Metrix.Bar");
});

test("deleting an existing group requires confirmation", () => {
  const { actions, press, find } = fixture();
  press("Vocabulary");
  press("Edit Design");
  press("Delete Group");
  invoke(find("AlertDialog").onDismiss);
  expect(actions.deleteGroup).not.toHaveBeenCalled();
  press("Delete Group");
  invoke(find("AlertDialog").onAction, 0);
  expect(actions.deleteGroup).toHaveBeenCalledWith(0);
});

test("an old dialog cannot confirm a different destructive action", () => {
  const { actions, press, find } = fixture();
  press("Vocabulary");
  press("Edit Design");
  invoke(find("TextAreaBase").onChange, "");
  press("Save");
  const clear = find("AlertDialog");
  invoke(clear.onDismiss);
  press("Delete Group");
  invoke(clear.onAction, 0);
  expect(actions.deleteGroup).not.toHaveBeenCalled();
  expect(actions.save).not.toHaveBeenCalled();
  expect(find("AlertDialog").buttons).toEqual(["Delete", "Cancel"]);
});

test("the displayed shortcut opens settings and explains where the result will go", () => {
  const { state, actions, press, panel } = fixture({ shortcut: "RightCtrl" });
  expect(JSON.stringify(panel())).toContain("Right Ctrl");
  expect(JSON.stringify(panel())).toContain("Release to insert");
  press("Change dictation key");
  expect(actions.settings).toHaveBeenCalledWith("inputs");
  state.insertion = "disabled";
  state.zh = true;
  state.shortcut = "Fn";
  expect(JSON.stringify(panel())).toContain("Fn / 地球键");
  expect(JSON.stringify(panel())).toContain("在这里复制");
  state.shortcut = "";
  press("设置听写键");
  expect(actions.settings).toHaveBeenCalledTimes(2);
});

test("record button keeps its text and live captions wrap without losing earlier words", () => {
  const { state, render } = fixture();
  const label = (name: string) =>
    all(render().panel)
      .find((node) => node.props.label === name)
      ?.children.at(-1)?.props.text;
  expect(label("Start")).toBe("Record");
  state.phase = "listening";
  expect(label("Finish")).toBe("Record");
  expect(render().overlay).toBeUndefined();
  state.text = "earlier words ".repeat(8) + "\n今天上午十点开会";
  state.holding = true;
  const overlay = render().overlay!;
  const subtitle = all(overlay).find((node) => node.type === "Text")!;
  expect(subtitle.props.text).toBe(state.text);
  expect(subtitle.props.wrap).toBe(true);
  expect(subtitle.props.singleLine).toBeUndefined();
  expect(all(overlay).some((node) => node.type === "Scroll" && node.props.followEnd)).toBe(true);
});

test("text controls retain labels and focus affordances without duplicate tooltips", () => {
  const { panel, state } = fixture();
  for (const phase of ["ready", "listening"] as const) {
    state.phase = phase;
    const buttons = all(panel()).filter((n) => n.type === "ButtonBase");
    for (const button of buttons) {
      expect(button.props.label).toBeTruthy();
      expect(button.props.focusRingColor).toBe("focus");
      if (all(button).some((n) => n.type === "Text")) expect(button.props.tooltip).toBeUndefined();
      expect(button.props.hover).not.toEqual(button.props.pressed);
    }
  }
});

test("group search matches aliases and keeps the original target for editing and switching", () => {
  const { state, press, panel, find, actions } = fixture({ page: { kind: "vocabulary" } });
  state.groups.push({
    name: "Development",
    enabled: false,
    entries: [{ word: "GitHub", weight: 2, aliases: ["git hub"] }],
  });
  press("Search groups, terms or aliases");
  invoke(find("TextInputBase").onChange, "  GiT HuB  ");
  expect(JSON.stringify(panel())).toContain("GitHub");
  expect(JSON.stringify(panel())).not.toContain("Edit Design");
  invoke(find("SwitchBase").onChange, true);
  expect(actions.updateGroup).toHaveBeenCalledWith(1, true);
  press("Edit Development");
  expect(actions.entries).toHaveBeenCalledWith(1);
  press("Back");
  invoke(find("TextInputBase").onChange, "unknown");
  expect(JSON.stringify(panel())).toContain("No matching groups");
  press("Close search");
  press("Edit Design");
  expect(actions.entries).toHaveBeenCalledWith(0);
});

test("local history search keeps whole transcripts, with bulk actions hidden while filtering", () => {
  const text = "a".repeat(200) + "macOS";
  const { press, find, actions, panel } = fixture({
    notes: [
      { at: 100, text, outcome: "manual" },
      { at: 50, text: "Unrelated", outcome: "inserted" },
    ],
  });
  press("Search transcripts");
  invoke(find("TextInputBase").onChange, "MACOS");
  expect(JSON.stringify(panel())).not.toMatch(/Unrelated|Clear history|Extract hotwords/);
  expect(JSON.stringify(panel())).toContain("macOS");
  press("Copy");
  expect(actions.copy).toHaveBeenCalledWith(text);
  invoke(find("TextInputBase").onChange, "missing");
  expect(JSON.stringify(panel())).toContain("No matching transcripts");
  shortcut(panel(), "Escape");
  expect(JSON.stringify(panel())).toContain("Unrelated");
});

test("personal hotwords can be located by alias even without industry groups", () => {
  const { press, find, panel } = fixture({
    page: { kind: "vocabulary" },
    groups: [],
    personal: [{ word: "Voice Jot", weight: 2, aliases: ["voice jotter"] }],
  });
  press("Search groups, terms or aliases");
  invoke(find("TextInputBase").onChange, "jotter");
  expect(JSON.stringify(panel())).toContain("Voice Jot");
  expect(JSON.stringify(panel())).not.toContain("No matching groups");
  shortcut(panel(), "Escape");
  press("Personal Hotwords");
  expect(find("TextAreaBase").value).toBe("Metrix.Bar");
});

test("history uses one copy action per note and keeps outcome metadata accessible", () => {
  const notes = (["unwritten", "manual", "inserted"] as const).map((outcome, i) => ({
    at: 1000 + i,
    text: "Entry " + i,
    outcome,
  }));
  const { panel, actions, press, state } = fixture({ notes, correction: true });
  const items = all(panel());
  expect(items.filter((item) => item.props.label === "Copy")).toHaveLength(3);
  const rows = items.filter((n) => String(n.props.label).startsWith("Open transcript"));
  expect(rows.map((item) => String(item.props.label).split(" · ").at(-1))).toEqual([
    "Not inserted",
    "Panel recording",
    "Inserted",
  ]);
  expect(
    items.filter((item) => item.type === "Icon" && item.props.name === "ri:file-copy-line"),
  ).toHaveLength(3);
  expect(
    items
      .filter((item) => item.type === "Text")
      .map((n) => n.props.text)
      .join(" "),
  ).not.toMatch(/Ready to copy|Record here to copy/);
  expect(items.filter((item) => item.type === "Divider")).toHaveLength(1);
  expect(items.filter((item) => item.props.tooltip).map((item) => item.props.label)).toEqual([
    "Privacy Settings",
    "Clear history",
  ]);
  press("Copy");
  expect(actions.copy).toHaveBeenCalledWith(notes[0].text);
  expect(actions.openNote).not.toHaveBeenCalled();
  invoke(rows[1].props.onClick);
  expect(actions.openNote).toHaveBeenCalledWith(notes[1]);
  state.page = { kind: "detail", note: notes[1] };
  expect(all(panel()).some((item) => String(item.props.text).includes("Panel recording"))).toBe(
    true,
  );
  expect(all(panel()).some((item) => item.props.tooltip)).toBe(false);
});

test("disabling history keeps access to insertion settings and correction disclosure", () => {
  const { panel, press, actions } = fixture({
    limit: 0,
    text: "local result",
    insertion: "needsAccess",
    correction: true,
  });
  press("System Settings");
  expect(actions.access).toHaveBeenCalledOnce();
  expect(JSON.stringify(panel())).toContain("Fees may apply");
  press("Copy");
  expect(actions.copy).toHaveBeenCalledOnce();
});
