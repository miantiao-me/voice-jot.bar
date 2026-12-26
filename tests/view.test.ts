import { afterEach, expect, test, vi } from "vite-plus/test";
import type { Node } from "../src/ui.ts";
import type { Actions, ViewState } from "../src/view-model.ts";
import { view } from "../src/view.ts";

afterEach(() => {
  vi.unstubAllGlobals();
});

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
  const keys = all(root).find((n) => {
    const map = n.props.shortcuts as Record<string, unknown> | undefined;
    return map && key in map;
  })?.props.shortcuts as Record<string, unknown>;
  invoke(keys[key]);
}

function dialogNode(root: Node): Node {
  const node = all(root).find((n) => n.type === "DialogBase");
  if (!node) throw new Error("Missing DialogBase");
  return node;
}

function dialogButtons(dialog: Node): Node[] {
  return all(dialog).filter((n) => n.type === "ButtonBase");
}

function dismissDialog(dialog: Node) {
  invoke(dialog.props.onOpenChange, false);
}

function confirmDialog(dialog: Node) {
  const buttons = dialogButtons(dialog);
  invoke(buttons[1]?.props.onClick);
}

function cancelDialog(dialog: Node) {
  const buttons = dialogButtons(dialog);
  invoke(buttons[0]?.props.onClick);
}

function assertButtonContracts(root: Node): number {
  expect(root.props.safeArea).toBeUndefined();
  expect(root.children[0]).toMatchObject({ type: "Column", props: { safeArea: true } });
  const buttons = all(root).filter((n) => n.type === "ButtonBase");
  const textButtons = buttons.filter((button) => all(button).some((n) => n.type === "Text"));
  const iconButtons = buttons.filter((button) => !all(button).some((n) => n.type === "Text"));
  for (const button of buttons) {
    expect(button.props.label).toBeTruthy();
    expect(button.props.focusRingColor).toBe("focus");
    expect(button.props.hover).not.toEqual(button.props.pressed);
  }
  for (const button of textButtons) {
    expect(button.props.tooltip).toBeUndefined();
  }
  for (const button of iconButtons) {
    expect(typeof button.props.tooltip).toBe("string");
    expect(String(button.props.tooltip).length).toBeGreaterThan(0);
  }
  return buttons.length;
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
    prepare: vi.fn<Actions["prepare"]>(),
    toggle: vi.fn<Actions["toggle"]>(),
    cancel: vi.fn<Actions["cancel"]>(),
    copy: vi.fn<Actions["copy"]>(),
    access: vi.fn<Actions["access"]>(),
    openNote: vi.fn<Actions["openNote"]>(),
    learn: vi.fn<Actions["learn"]>(),
    extract: vi.fn<Actions["extract"]>(),
    toggleSuggestion: vi.fn<Actions["toggleSuggestion"]>(),
    dismissLearning: vi.fn<Actions["dismissLearning"]>(),
    accept: vi.fn<Actions["accept"]>(),
    clearTranscript: vi.fn<Actions["clearTranscript"]>(),
    clearHistory: vi.fn<Actions["clearHistory"]>(),
    deleteNote: vi.fn<Actions["deleteNote"]>(),
    setNoteQuery(query) {
      state.noteQuery = query;
    },
    setGroupQuery(query) {
      state.groupQuery = query;
    },
    settings: vi.fn<Actions["settings"]>(),
    navigate(page) {
      state.page = page;
    },
    undo: vi.fn<Actions["undo"]>(),
    invalidate: vi.fn<Actions["invalidate"]>(),
    deleteGroup: vi.fn<Actions["deleteGroup"]>(() => true),
    updateGroup: vi.fn<Actions["updateGroup"]>(),
    entries: vi.fn<Actions["entries"]>(() => "Metrix.Bar"),
    save: vi.fn<Actions["save"]>(() => true),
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

test("results are selectable, copy on request and clear only after custom DialogBase confirmation", () => {
  const { state, actions, press, panel } = fixture({
    text: "测试文本".repeat(600),
    zh: true,
  });
  expect(all(panel()).find((n) => n.props.text === state.text)?.props.selectable).toBe(true);
  press("复制");
  expect(actions.copy).toHaveBeenCalledOnce();
  press("清空");
  const dialog = dialogNode(panel());
  const parts = all(dialog)
    .filter((n) => n.type === "Part")
    .map((n) => n.props.name);
  expect(parts).toEqual(["backdrop", "panel"]);
  const buttons = dialogButtons(dialog);
  expect(buttons.map((b) => b.props.label)).toEqual(["取消", "清空"]);
  expect(buttons[0]?.props.autoFocus).toBe(true);
  expect(buttons[1]?.props.background).toBe("danger");
  assertButtonContracts(panel());
  dismissDialog(dialog);
  expect(actions.clearTranscript).not.toHaveBeenCalled();

  // Escape also cancels the confirmation dialog.
  press("清空");
  shortcut(dialogNode(panel()), "Escape");
  expect(actions.clearTranscript).not.toHaveBeenCalled();

  press("清空");
  confirmDialog(dialogNode(panel()));
  expect(actions.clearTranscript).toHaveBeenCalledOnce();
});

test("consent confirmation uses accent primary tone while destructive prompts use danger tone", () => {
  const { panel, actions } = fixture({
    page: {
      kind: "consent",
      origin: { kind: "home" },
      provider: "example.com",
      samples: ["Sample"],
    },
  });
  const dialog = dialogNode(panel());
  const buttons = dialogButtons(dialog);
  expect(buttons.map((b) => b.props.label)).toEqual(["Cancel", "Extract"]);
  expect(buttons[0]?.props.autoFocus).toBe(true);
  expect(buttons[1]?.props.background).toBe("accent");
  assertButtonContracts(panel());
  cancelDialog(dialog);
  expect(actions.dismissLearning).toHaveBeenCalledOnce();
});

test("only new hotwords offer Undo beside the selection", () => {
  const { state, actions, render } = fixture({ zh: true });
  expect(render().selectionPopover).toBeUndefined();
  state.selection = { status: "added", entry: { word: "Sample", weight: 2, aliases: [] } };
  click(render(true).selectionPopover!, "撤销");
  expect(actions.undo).toHaveBeenCalledOnce();
  for (const selection of ["exists", "undone"] as const) {
    state.selection =
      selection === "exists" ? { status: selection, word: "Sample" } : { status: selection };
    const pop = render().selectionPopover!;
    expect(all(pop).some((n) => n.props.onClick)).toBe(false);
  }
  state.selection = { status: "failed" };
  const failedPop = render().selectionPopover!;
  expect(all(failedPop).some((n) => n.props.onClick)).toBe(false);
  expect(JSON.stringify(failedPop)).not.toContain("Sample");
});

test("industry switches and editors use original indices, standard monospace font and groups.length for new group", () => {
  const { state, actions, press, panel, find } = fixture();
  press("Vocabulary");
  invoke(find("SwitchBase").onChange, true);
  expect(actions.updateGroup).toHaveBeenCalledWith(0, true);
  press("Edit Design");
  expect(actions.entries).toHaveBeenCalledWith(0);
  const editorField = find("TextAreaBase");
  expect(editorField.font).toBe("monospace");
  expect(editorField.fontFamily).toBeUndefined();
  invoke(editorField.onChange, "SVG\nUI | 2 | u i");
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
  cancelDialog(dialogNode(panel()));
  expect(find("TextAreaBase").value).toBe(raw);
  press("保存");
  expect(actions.save).toHaveBeenCalledTimes(2);
});

test("an open draft cannot silently overwrite a hotword added from another app", () => {
  const { actions, press, find, panel } = fixture();
  press("Vocabulary");
  press("Personal Hotwords");
  invoke(find("TextAreaBase").onChange, "Metrix.Bar\nGitHub");
  actions.entries.mockReturnValue("Metrix.Bar\nNew hotword");
  press("Save");
  expect(actions.save).not.toHaveBeenCalled();
  dismissDialog(dialogNode(panel()));
  expect(find("TextAreaBase").value).toContain("GitHub");
});

test("emptying a vocabulary and discarding an edit require separate confirmation", () => {
  const { actions, find, press, panel } = fixture();
  press("Vocabulary");
  press("Edit Design");
  invoke(find("TextAreaBase").onChange, "");
  press("Save");
  expect(dialogButtons(dialogNode(panel())).map((b) => b.props.label)).toEqual(["Cancel", "Clear"]);
  dismissDialog(dialogNode(panel()));
  expect(actions.save).not.toHaveBeenCalled();
  shortcut(panel(), "Escape");
  expect(dialogButtons(dialogNode(panel())).map((b) => b.props.label)).toEqual([
    "Cancel",
    "Discard",
  ]);
  confirmDialog(dialogNode(panel()));
  press("Edit Design");
  expect(find("TextAreaBase").value).toBe("Metrix.Bar");
});

test("deleting an existing group requires confirmation", () => {
  const { actions, press, panel } = fixture();
  press("Vocabulary");
  press("Edit Design");
  press("Delete Group");
  dismissDialog(dialogNode(panel()));
  expect(actions.deleteGroup).not.toHaveBeenCalled();
  press("Delete Group");
  confirmDialog(dialogNode(panel()));
  expect(actions.deleteGroup).toHaveBeenCalledWith(0);
});

test("an old dialog cannot confirm a different destructive action", () => {
  const { actions, press, find, panel } = fixture();
  press("Vocabulary");
  press("Edit Design");
  invoke(find("TextAreaBase").onChange, "");
  press("Save");
  const clear = dialogNode(panel());
  dismissDialog(clear);
  press("Delete Group");
  confirmDialog(clear);
  expect(actions.deleteGroup).not.toHaveBeenCalled();
  expect(actions.save).not.toHaveBeenCalled();
  expect(dialogButtons(dialogNode(panel())).map((b) => b.props.label)).toEqual([
    "Cancel",
    "Delete",
  ]);
});

test("the displayed shortcut adapts to host platform, opens settings and explains where the result will go", () => {
  vi.stubGlobal("$metrix", { platform: "darwin" });
  const { state, actions, press, panel } = fixture({ shortcut: "CmdOrCtrl+RightAlt" });
  expect(JSON.stringify(panel())).toContain('"text":"⌘"');
  expect(JSON.stringify(panel())).toContain('"text":"Right Option"');
  expect(JSON.stringify(panel())).toContain("Release to insert");
  press("Change dictation key");
  expect(actions.settings).toHaveBeenCalledWith("inputs");

  vi.stubGlobal("$metrix", { platform: "windows" });
  expect(JSON.stringify(panel())).toContain('"text":"Ctrl"');
  expect(JSON.stringify(panel())).toContain('"text":"Right Alt"');

  vi.stubGlobal("$metrix", { platform: "linux" });
  state.zh = true;
  expect(JSON.stringify(panel())).toContain('"text":"Ctrl"');
  expect(JSON.stringify(panel())).toContain('"text":"右 Alt"');

  state.insertion = "disabled";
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

test("all ButtonBase controls retain labels, focus affordances and icon-only tooltips", () => {
  const { panel, state } = fixture({
    notes: [
      { at: 1000, text: "First", outcome: "manual" },
      { at: 2000, text: "Second", outcome: "inserted" },
    ],
  });
  for (const phase of ["ready", "listening"] as const) {
    state.phase = phase;
    expect(assertButtonContracts(panel())).toBeGreaterThan(0);
  }
  state.phase = "ready";
  state.page = { kind: "detail", note: state.notes[0] };
  expect(assertButtonContracts(panel())).toBeGreaterThan(0);
  state.page = { kind: "vocabulary" };
  expect(assertButtonContracts(panel())).toBeGreaterThan(0);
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

test("history uses one copy action per note, tabular detail time, and icon-only tooltips", () => {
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
  assertButtonContracts(panel());
  press("Copy");
  expect(actions.copy).toHaveBeenCalledWith(notes[0].text);
  expect(actions.openNote).not.toHaveBeenCalled();
  invoke(rows[1].props.onClick);
  expect(actions.openNote).toHaveBeenCalledWith(notes[1]);
  state.page = { kind: "detail", note: notes[1] };
  const detailMeta = all(panel()).find((item) =>
    String(item.props.text).includes("Panel recording"),
  );
  expect(detailMeta).toBeDefined();
  expect(detailMeta?.props.fontFeatures).toBe("tnum");
  assertButtonContracts(panel());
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
