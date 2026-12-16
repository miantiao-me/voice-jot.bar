import { beforeEach, afterEach, expect, test, vi } from "vite-plus/test";
import { prepare } from "../src/asr.ts";
import { correct, extractTerms } from "../src/correction.ts";
import { adaptWeights, suggestedTerms } from "../src/learning.ts";
import { noteTime } from "../src/notes.ts";
import type { Node } from "../src/ui.ts";

vi.mock("../src/asr.ts", () => ({
  prepare: vi.fn<() => Promise<void>>(async () => {}),
  openStream: () => ({
    push: () => "星河",
    finish: () => "星河制联",
    close: vi.fn<() => void>(),
  }),
}));
vi.mock("../src/correction.ts", () => ({
  correct: vi.fn<(...args: unknown[]) => Promise<string>>(),
  extractTerms: vi.fn<(...args: unknown[]) => Promise<string>>(),
}));

let board: typeof import("../src/index.ts");
let stored: Map<string, string>;
let stop: () => void;
const invalidate = vi.fn<() => void>();
const toast = vi.fn<(message: string) => void>();
const calls: string[] = [];
const written: string[] = [];
const system = vi.fn<(command: string, args?: { text?: string }) => Promise<unknown>>(
  async (command: string, args?: { text?: string }) => {
    calls.push(command);
    switch (command) {
      case "app.locale":
        return "zh-SG";
      case "input.captureTarget":
        return "field";
      case "microphone.start":
        return "rec";
      case "microphone.read":
        return new Promise((resolve) => {
          stop = () => resolve(null);
        });
      case "microphone.stop":
      case "microphone.cancel":
        stop?.();
        return;
      case "input.insertText":
        written.push(args!.text!);
        return;
    }
  },
);

function find(node: Node, label: string): Node | undefined {
  if (node.props.label === label) return node;
  for (const child of node.children) {
    const match = find(child, label);
    if (match) return match;
  }
}

function click(label: string, node = board.render().panel) {
  const fn = find(node, label)?.props.onClick;
  if (typeof fn !== "function") throw new Error("Missing " + label);
  fn();
}
async function launch(correction = false) {
  vi.resetModules();
  board = await import("../src/index.ts");
  await board.scheduled({
    inputs: {
      shortcut: "Ctrl+D",
      correction,
      correctionPrompt: "保留产品名\n保留数字",
      extractionPrompt: "优先项目名\n保留缩写",
      baseUrl: "https://example.com/v1",
      model: "demo",
      thinkingMode: "ollama_no_think",
    },
    reason: "initial",
  });
  await board.event("lifecycle", { type: "start" });
}
beforeEach(async () => {
  vi.clearAllMocks();
  calls.length = written.length = 0;
  stored = new Map();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => stored.get(k),
    removeItem: (k: string) => stored.delete(k),
    setItem: (k: string, v: string) => stored.set(k, v),
  });
  vi.stubGlobal("$metrix", {
    caniuse: async () => true,
    registerHoldShortcut: async () => {},
    unregisterShortcut: async () => {},
    system,
    invalidate,
    secret: () => "test",
    toast,
  });
  await launch();
});
afterEach(async () => {
  vi.useRealTimers();
  await board.event("lifecycle", { type: "stop" });
  vi.unstubAllGlobals();
});

test("selection is local, reversible and persistent, including before downloading the model", async () => {
  const add = (text: string, truncated = false) =>
    board.event("selection-action", { id: "add-hotword", text, truncated });
  await add("a\nb");
  await add("truncated", true);
  expect(stored.size).toBe(0);
  await add(" OpenAI API ");
  expect(stored.get("vocabulary")).toContain("OpenAI API");
  click("撤销", board.render().selectionPopover!);
  expect(stored.get("vocabulary")).not.toContain("OpenAI API");
  await add("Metrix.Bar");
  const before = stored.get("vocabulary");
  await board.event("lifecycle", { type: "stop" });
  await launch();
  await add("metrix.bar");
  expect(stored.get("vocabulary")).toBe(before);
  expect(JSON.stringify(board.render().selectionPopover)).toContain("热词已存在");
  expect(prepare).not.toHaveBeenCalled();
  expect(correct).not.toHaveBeenCalled();
  expect(calls).toEqual([
    "app.locale",
    "input.textPermission",
    "app.locale",
    "input.textPermission",
  ]);
});

async function ready() {
  click("下载模型 · 169 MB");
  await vi.waitFor(() => expect(find(board.render().panel, "开始")).toBeDefined());
}

async function record() {
  if (!find(board.render().panel, "开始")) await ready();
  const start = calls.length;
  void board.event("shortcut", { accelerator: "Ctrl+D" });
  expect(calls.slice(start)).toEqual(
    $metrix.platform === "linux"
      ? ["microphone.start"]
      : ["input.captureTarget", "microphone.start"],
  );
  await vi.waitFor(() => expect(calls.slice(start)).toContain("microphone.read"));
  void board.event("shortcut-release", { accelerator: "Ctrl+D" });
}
test("one shortcut gesture starts both operations and only the final aliased text is inserted", async () => {
  stored.set(
    "vocabulary",
    JSON.stringify({
      personal: [{ word: "星河智联", aliases: ["星河制联"], weight: 2 }],
      groups: [],
    }),
  );
  await launch();
  await record();
  await vi.waitFor(() => expect(written).toEqual(["星河智联"]));
  expect(correct).not.toHaveBeenCalled();
  expect(stored.size).toBe(3);
  expect(JSON.stringify(board.render().tray)).not.toContain("星河");
});

test("a panel session never captures focus or writes to another app", async () => {
  await ready();
  click("开始");
  await vi.waitFor(() => expect(calls).toContain("microphone.read"));
  click("结束");
  await vi.waitFor(() => expect(JSON.stringify(board.render().panel)).toContain("星河制联"));
  expect(calls.filter((c) => c.startsWith("input.") && c !== "input.textPermission")).toEqual([]);
});

test("failed correction falls back to the local transcript with the configured reasoning switch", async () => {
  await launch(true);
  vi.mocked(correct).mockRejectedValueOnce(new Error("offline"));
  await record();
  await vi.waitFor(() => expect(written).toEqual(["星河制联"]));
  expect(correct).toHaveBeenCalledWith(
    "星河制联",
    [],
    expect.objectContaining({
      thinkingMode: "ollama_no_think",
      apiKey: "test",
      correctionPrompt: "保留产品名\n保留数字",
    }),
  );
  expect(JSON.stringify(board.render().panel)).toContain("纠错失败");
});

test("cancel discards a delayed service response and releases its target", async () => {
  await launch(true);
  const deferred = Promise.withResolvers<string>();
  vi.mocked(correct).mockReturnValueOnce(deferred.promise);
  await record();
  await vi.waitFor(() => expect(correct).toHaveBeenCalledOnce());
  click("取消");
  deferred.resolve("late");
  await deferred.promise;
  expect(calls).toContain("input.releaseTarget");
  expect(written).toEqual([]);
  expect(JSON.stringify(board.render().panel)).not.toContain("late");
});

test("revocation discards a pending read without inserting", async () => {
  await ready();
  void board.event("shortcut", { accelerator: "Ctrl+D" });
  await vi.waitFor(() => expect(calls).toContain("microphone.read"));
  await board.event("inputPermission", { kind: "microphone", granted: false });
  expect(calls).toContain("microphone.cancel");
  expect(calls).toContain("input.releaseTarget");
  expect(written).toEqual([]);
});

test("an unavailable click-through overlay never opens a focusable window", async () => {
  const open = vi.fn<() => Promise<void>>();
  Object.assign($metrix, {
    overlay: { open },
    caniuse: async (name: string) => name !== "overlay.clickThrough",
  });
  await record();
  await vi.waitFor(() => expect(written).toEqual(["星河制联"]));
  expect(open).not.toHaveBeenCalled();
});

test("a rejected write is never retried or copied automatically", async () => {
  const copy = vi.fn<(text: string) => Promise<void>>(async () => {});
  vi.stubGlobal("navigator", { clipboard: { writeText: copy } });
  const original = system.getMockImplementation()!;
  system.mockImplementation(async (command, args) => {
    if (command === "input.insertText") throw new Error("focus changed");
    return original(command, args);
  });
  try {
    await record();
    await vi.waitFor(() => expect(JSON.stringify(board.render().panel)).toContain("复制结果"));
    expect(system.mock.calls.filter(([cmd]) => cmd === "input.insertText")).toHaveLength(1);
    expect(copy).not.toHaveBeenCalled();
    click("复制");
    expect(copy).toHaveBeenCalledWith("星河制联");
  } finally {
    system.mockImplementation(original);
  }
});

test("cancelling during the focus check releases the pending insertion", async () => {
  const pending = Promise.withResolvers<void>();
  const original = system.getMockImplementation()!;
  system.mockImplementation(async (command, args) => {
    if (command === "input.insertText") {
      calls.push(command);
      return pending.promise;
    }
    return original(command, args);
  });
  try {
    await record();
    await vi.waitFor(() => expect(calls).toContain("input.insertText"));
    click("取消");
    expect(calls).toContain("input.releaseTarget");
    expect(JSON.stringify(board.render().panel)).not.toContain("星河制联");
  } finally {
    pending.resolve();
    system.mockImplementation(original);
  }
});

test("a late overlay from an earlier recording cannot close the current one", async () => {
  const first = Promise.withResolvers<void>();
  const events: string[] = [];
  Object.assign($metrix, {
    overlay: {
      async open() {
        events.push("open");
        if (events.length === 1) await first.promise;
      },
      async close() {
        events.push("close");
      },
    },
  });
  await ready();
  void board.event("shortcut", { accelerator: "Ctrl+D" });
  await vi.waitFor(() => expect(events).toEqual(["open"]));
  click("取消");
  void board.event("shortcut", { accelerator: "Ctrl+D" });
  await vi.waitFor(() => expect(calls.filter((c) => c === "microphone.read")).toHaveLength(2));
  first.resolve();
  await vi.waitFor(() => expect(events).toEqual(["open", "close", "open"]));
  click("取消");
  await vi.waitFor(() => expect(events.at(-1)).toBe("close"));
});

test("correction only receives terms matched in the original speech", async () => {
  stored.set(
    "vocabulary",
    JSON.stringify({
      personal: [
        { word: "PrivateTerm", aliases: ["星河智联"], weight: 2 },
        { word: "星河智联", aliases: ["星河制联"], weight: 2 },
      ],
      groups: [],
    }),
  );
  await launch(true);
  vi.mocked(correct).mockResolvedValueOnce("星河智联。");
  await record();
  await vi.waitFor(() => expect(written).toEqual(["星河智联。"]));
  expect(correct).toHaveBeenCalledWith("星河智联", ["星河智联"], expect.anything());
});

test("an outdated Undo button cannot remove a later hotword", async () => {
  const add = (text: string) => board.event("selection-action", { id: "add-hotword", text });
  await add("First");
  const first = board.render().selectionPopover!;
  await add("Second");
  click("撤销", first);
  expect(stored.get("vocabulary")).toContain("Second");
  click("撤销", board.render().selectionPopover!);
  expect(stored.get("vocabulary")).not.toContain("Second");
  expect(stored.get("vocabulary")).toContain("First");
});

test("cancellation closes the overlay before a delayed recognition task finishes", async () => {
  const pending = Promise.withResolvers<void>();
  const open = vi.fn<() => Promise<void>>(async () => {});
  const close = vi.fn<() => Promise<void>>(async () => {});
  Object.assign($metrix, { overlay: { open, close } });
  await ready();
  vi.mocked(prepare).mockReturnValueOnce(pending.promise);
  void board.event("shortcut", { accelerator: "Ctrl+D" });
  await vi.waitFor(() => expect(open).toHaveBeenCalledOnce());
  click("取消");
  await vi.waitFor(() => expect(close).toHaveBeenCalledOnce());
  void board.event("shortcut", { accelerator: "Ctrl+D" });
  await vi.waitFor(() => expect(open).toHaveBeenCalledTimes(2));
  pending.resolve();
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(close).toHaveBeenCalledOnce();
});

test("stopping while a shortcut is registering still unregisters it", async () => {
  const registration = Promise.withResolvers<void>();
  const registerHoldShortcut = vi.fn<() => Promise<void>>(() => registration.promise);
  const unregisterShortcut = vi.fn<(shortcut: string) => Promise<void>>(async () => {});
  Object.assign($metrix, { registerHoldShortcut, unregisterShortcut });
  const changing = board.event("inputs-changed", { inputs: { shortcut: "Ctrl+M" } });
  await vi.waitFor(() => expect(registerHoldShortcut).toHaveBeenCalledWith("Ctrl+M"));
  const stopping = board.event("lifecycle", { type: "stop" });
  registration.resolve();
  await Promise.all([changing, stopping]);
  expect(unregisterShortcut.mock.calls).toEqual([["Ctrl+D"], ["Ctrl+M"]]);
});

test("a delayed model download cannot finish a cancelled setup", async () => {
  const pending = Promise.withResolvers<void>();
  vi.mocked(prepare).mockReturnValueOnce(pending.promise);
  click("下载模型 · 169 MB");
  click("取消");
  pending.resolve();
  await pending.promise;
  expect(stored.has("prepared")).toBe(false);
  await ready();
  expect(stored.get("prepared")).toBe("1");
});

test.each(["cancel", "release"])(
  "%s during startup releases late grants without reading audio",
  async (gesture) => {
    const microphone = Promise.withResolvers<string>();
    const target = Promise.withResolvers<string>();
    const original = system.getMockImplementation()!;
    system.mockImplementation(async (command, args) => {
      if (command === "microphone.start") return microphone.promise;
      if (command === "input.captureTarget") return target.promise;
      return original(command, args);
    });
    try {
      await ready();
      void board.event("shortcut", { accelerator: "Ctrl+D" });
      if (gesture === "cancel") click("取消");
      else void board.event("shortcut-release", { accelerator: "Ctrl+D" });
      target.resolve("late-field");
      microphone.resolve("late-mic");
      await vi.waitFor(() =>
        expect(system).toHaveBeenCalledWith("input.releaseTarget", { token: "late-field" }),
      );
      expect(system).toHaveBeenCalledWith("microphone.cancel", { token: "late-mic" });
      expect(calls).not.toContain("microphone.read");
    } finally {
      system.mockImplementation(original);
    }
  },
);

test("holding the chosen key ignores repeat, stale release and extra key-up events", async () => {
  await board.event("inputs-changed", { inputs: { shortcut: "RightCtrl" } });
  await ready();
  const key = { accelerator: "RightCtrl" };
  void board.event("shortcut", key);
  await vi.waitFor(() => expect(calls).toContain("microphone.read"));
  void board.event("shortcut", key);
  void board.event("shortcut-release", { accelerator: "Ctrl+D" });
  expect(calls).not.toContain("microphone.stop");
  expect(board.render().overlay).toBeDefined();
  void board.event("shortcut-release", key);
  void board.event("shortcut-release", key);
  await vi.waitFor(() => expect(written).toEqual(["星河制联"]));
  expect(calls.filter((c) => c === "microphone.start")).toHaveLength(1);
  expect(calls.filter((c) => c === "microphone.stop")).toHaveLength(1);
  expect(JSON.stringify(board.render().panel)).toContain("已写入");
});

test("a key release cannot stop a panel recording", async () => {
  await ready();
  click("开始");
  await vi.waitFor(() => expect(calls).toContain("microphone.read"));
  void board.event("shortcut", { accelerator: "Ctrl+D" });
  void board.event("shortcut-release", { accelerator: "Ctrl+D" });
  expect(calls).not.toContain("microphone.stop");
  click("结束");
  await vi.waitFor(() => expect(find(board.render().panel, "复制")).toBeDefined());
  expect(written).toEqual([]);
});

function allNodes(node: Node): Node[] {
  return [node, ...node.children.flatMap(allNodes)];
}

function dialogAction(node: Node, action: number): boolean {
  const dialog = allNodes(node).find((n) => n.type === "DialogBase");
  if (!dialog) return false;
  const buttons = allNodes(dialog).filter((n) => n.type === "ButtonBase");
  // Cancel is on the left (autoFocus), confirm action is on the right.
  const target = action === 0 ? buttons[1] : buttons[0];
  if (typeof target?.props.onClick !== "function") return false;
  target.props.onClick();
  return true;
}

test("system accessibility is checked separately from dashboard permission on each panel open", async () => {
  await ready();
  system.mockResolvedValueOnce("denied");
  await board.event("lifecycle", { type: "expand" });
  expect(find(board.render().panel, "打开系统设置")).toBeDefined();
  system.mockResolvedValueOnce("granted");
  await board.event("lifecycle", { type: "expand" });
  expect(find(board.render().panel, "打开系统设置")).toBeUndefined();
  expect(JSON.stringify(board.render().panel)).toContain("松开后");
});

test("turning off history purges the existing transcript without touching personal hotwords", async () => {
  await board.event("selection-action", { id: "add-hotword", text: "声笺" });
  await record();
  await vi.waitFor(() => expect(stored.has("notes")).toBe(true));
  await board.event("inputs-changed", { inputs: { shortcut: "Ctrl+D", historyLimit: 0 } });
  expect(stored.has("notes")).toBe(false);
  expect(stored.get("vocabulary")).toContain("声笺");
  expect(JSON.stringify(board.render().panel)).not.toContain("星河制联");
});

test("history is limited to 100 completed notes, persists locally and can be disabled", async () => {
  const notes = Array.from({ length: 100 }, (_, i) => ({
    text: "Sample " + i,
    at: 1780000000000 - i * 60000,
    outcome: "manual",
  }));
  stored.set("notes", JSON.stringify(notes));
  await launch();
  await record();
  await vi.waitFor(() => expect(written).toHaveLength(1));
  const saved = JSON.parse(stored.get("notes")!);
  expect(saved).toHaveLength(100);
  expect(saved[0]).toMatchObject({ text: "星河制联", outcome: "inserted" });
  expect(saved[99]).toEqual(notes[98]);
  await board.event("inputs-changed", { inputs: { shortcut: "Ctrl+D", historyLimit: 2 } });
  expect(JSON.parse(stored.get("notes")!)).toHaveLength(2);
  click("清空记录");
  expect(dialogAction(board.render().panel, 1)).toBe(true);
  expect(JSON.parse(stored.get("notes")!)).toHaveLength(2);
  click("清空记录");
  expect(dialogAction(board.render().panel, 0)).toBe(true);
  expect(stored.has("notes")).toBe(false);
  await board.event("inputs-changed", { inputs: { shortcut: "Ctrl+D", historyLimit: 0 } });
  await record();
  await vi.waitFor(() => expect(written).toHaveLength(2));
  expect(stored.has("notes")).toBe(false);
  expect(JSON.stringify(board.render().panel)).toContain("星河制联");
});

test("extracting terms requires consent and only selected terms from the recent notes are saved", async () => {
  const samples = Array.from({ length: 12 }, (_, i) => ({
    text: "声笺和 WebKit " + i,
    at: Date.now() - 60000 * i,
    outcome: "manual",
  }));
  stored.set("notes", JSON.stringify(samples));
  await launch();
  await ready();
  vi.mocked(extractTerms).mockResolvedValue("声笺\nWebKit\nWebKit\nInvented\n声笺 | 9\n123");
  click("提取热词");
  expect(extractTerms).not.toHaveBeenCalled();
  expect(JSON.stringify(board.render().panel)).toContain("example.com");
  expect(dialogAction(board.render().panel, 1)).toBe(true);
  expect(extractTerms).not.toHaveBeenCalled();
  click("提取热词");
  expect(dialogAction(board.render().panel, 0)).toBe(true);
  await vi.waitFor(() => expect(find(board.render().panel, "加入热词")).toBeDefined());
  expect(extractTerms).toHaveBeenCalledWith(
    samples.slice(0, 10).map((n) => n.text),
    expect.objectContaining({ thinkingMode: "ollama_no_think" }),
  );
  expect(stored.has("vocabulary")).toBe(false);
  click("WebKit");
  click("加入热词");
  expect(JSON.parse(stored.get("vocabulary")!).personal).toEqual([
    { word: "声笺", aliases: [], weight: 2 },
  ]);
});

test("suggestions ignore existing aliases, and frequency only boosts known Chinese terms temporarily", () => {
  const entries = [{ word: "声笺", weight: 2, aliases: ["声签"] }];
  const notes = Array.from({ length: 6 }, () => ({
    text: "声笺",
    at: 1,
    outcome: "inserted" as const,
  }));
  expect(adaptWeights(entries, notes)[0].weight).toBe(3);
  expect(adaptWeights(entries, [])[0].weight).toBe(2);
  expect(
    suggestedTerms("声签\n声笺\nMail\nMail\n1234\nMissing", ["声签 声笺 Mail 1234"], entries),
  ).toEqual(["Mail"]);
});

test("a released hold dismisses its overlay before the recognition engine finishes", async () => {
  const pending = Promise.withResolvers<void>();
  const close = vi.fn<() => Promise<void>>(async () => {});
  const open = vi.fn<() => Promise<void>>(async () => {});
  Object.assign($metrix, { overlay: { open, close } });
  await ready();
  vi.mocked(prepare).mockReturnValueOnce(pending.promise);
  void board.event("shortcut", { accelerator: "Ctrl+D" });
  await vi.waitFor(() => expect(open).toHaveBeenCalledOnce());
  void board.event("shortcut-release", { accelerator: "Ctrl+D" });
  expect(board.render().overlay).toBeUndefined();
  await vi.waitFor(() => expect(close).toHaveBeenCalledOnce());
  expect(written).toHaveLength(0);
  click("取消");
  pending.resolve();
  expect(stored.has("notes")).toBe(false);
});

test("Linux offers local copy instead of requesting an unavailable insertion permission", async () => {
  Object.assign($metrix, { platform: "linux" });
  await board.event("lifecycle", { type: "expand" });
  await record();
  await vi.waitFor(() => expect(stored.get("notes")).toContain("星河制联"));
  expect(find(board.render().panel, "允许写入文字")).toBeUndefined();
  expect(calls).not.toContain("input.captureTarget");
  expect(written).toHaveLength(0);
  expect(find(board.render().panel, "复制")).toBeDefined();
});

test("single transcript extraction never sends the surrounding history and returns to the same note", async () => {
  const at = new Date(2026, 3, 1, 12, 30).getTime();
  const text = "声笺" + "测".repeat(1200);
  stored.set(
    "notes",
    JSON.stringify([
      { at: at + 60000, text: "PrivateFixture", outcome: "manual" },
      { at, text, outcome: "inserted" },
    ]),
  );
  await launch();
  await ready();
  click("查看听写 " + noteTime(at, true) + " · 已写入");
  click("提取热词");
  expect(JSON.stringify(board.render().panel)).toContain("这条听写");
  expect(JSON.stringify(board.render().panel)).not.toContain("PrivateFixture");
  dialogAction(board.render().panel, 1);
  expect(extractTerms).not.toHaveBeenCalled();
  expect(JSON.stringify(board.render().panel)).toContain("听写内容");
  vi.mocked(extractTerms).mockResolvedValueOnce("声笺\nPrivateFixture");
  click("提取热词");
  dialogAction(board.render().panel, 0);
  await vi.waitFor(() => expect(find(board.render().panel, "加入热词")).toBeDefined());
  expect(extractTerms).toHaveBeenCalledWith(
    [text.slice(0, 1200)],
    expect.objectContaining({ extractionPrompt: "优先项目名\n保留缩写" }),
  );
  expect(vi.mocked(extractTerms).mock.lastCall?.[1]).not.toHaveProperty("correctionPrompt");
  click("加入热词");
  expect(JSON.stringify(board.render().panel)).toContain(text);
  expect(stored.get("vocabulary")).not.toContain("PrivateFixture");
  expect(JSON.parse(stored.get("vocabulary")!).personal).toEqual([
    { word: "声笺", aliases: [], weight: 2 },
  ]);
});

test("upgraded vocabulary never restores a preset deleted by the user on next launch", async () => {
  stored.set("vocabulary", JSON.stringify({ personal: [], groups: [] }));
  await launch();
  click("词库");
  click("编辑云计算与运维");
  click("删除分组");
  dialogAction(board.render().panel, 0);
  await launch();
  click("词库");
  expect(find(board.render().panel, "编辑云计算与运维")).toBeUndefined();
  expect(find(board.render().panel, "编辑人工智能")).toBeUndefined();
  expect(find(board.render().panel, "编辑音视频制作")).toBeDefined();
});

test("correction considers personal and enabled terms only, without extraction instructions", async () => {
  const entry = (word: string) => ({ word, aliases: [], weight: 2 });
  stored.set(
    "vocabulary",
    JSON.stringify({
      catalogVersion: 1,
      personal: [entry("星河智联")],
      groups: [
        { enabled: true, name: "Tech", entries: [entry("星河知联")] },
        { enabled: false, name: "Other", entries: [entry("星河质联")] },
      ],
    }),
  );
  await launch(true);
  vi.mocked(correct).mockResolvedValueOnce("星河智联。");
  await record();
  await vi.waitFor(() => expect(written).toEqual(["星河智联。"]));
  const options = vi.mocked(correct).mock.lastCall![2];
  expect(options.vocabulary?.map((e) => e.word)).toEqual(["星河智联", "星河知联"]);
  expect(options).not.toHaveProperty("extractionPrompt");
});

test("suggestions must be whole terms and cannot be drawn from links or email addresses", () => {
  expect(
    suggestedTerms(
      "API\nSecret\nAlice\nWebKit\nC++",
      ["RAPID https://example.com/Secret Alice@example.com WebKit C++"],
      [],
    ),
  ).toEqual(["WebKit", "C++"]);
});

test("changing settings invalidates immediately and exits detail if its note is pruned", async () => {
  const at = new Date(2026, 3, 1, 12, 30).getTime();
  stored.set(
    "notes",
    JSON.stringify([
      { at: at + 60000, text: "Newest", outcome: "manual" },
      { at, text: "Older", outcome: "inserted" },
    ]),
  );
  await launch();
  await ready();
  click("查看听写 " + noteTime(at, true) + " · 已写入");
  expect(JSON.stringify(board.render().panel)).toContain("Older");
  invalidate.mockClear();
  await board.event("inputs-changed", {
    inputs: { shortcut: "Ctrl+D", correction: true, historyLimit: 1 },
  });
  expect(invalidate).toHaveBeenCalled();
  expect(JSON.stringify(board.render().panel)).toContain("Newest");
  expect(JSON.stringify(board.render().panel)).not.toContain("Older");
  expect(JSON.stringify(board.render().panel)).toContain("AI 纠错");
});

test("empty audio frames write zero instead of NaN into state.levels", async () => {
  const { transcribe } = await import("../src/recording.ts");
  const original = system.getMockImplementation()!;
  let reads = 0;
  system.mockImplementation(async (command, args) => {
    if (command === "microphone.read") {
      reads++;
      return reads === 1 ? new ArrayBuffer(0) : null;
    }
    return original(command, args);
  });
  try {
    const state = {
      zh: true,
      progress: 0,
      levels: [] as number[],
      text: "",
      notice: "",
      shortcut: "",
      shortcutError: false,
      microphone: true,
      insertion: "ready" as const,
      notes: [],
      limit: 100,
      correction: false,
      personal: [],
      groups: [],
      selection: null,
      page: { kind: "home" as const },
    };
    await transcribe(
      state,
      "rec",
      {
        controller: new AbortController(),
        overlay: new AbortController(),
        shortcut: false,
        hotwords: [],
      },
      () => {},
    );
    expect(state.levels).toEqual([0]);
    expect(state.levels.every((value) => Number.isFinite(value))).toBe(true);
  } finally {
    system.mockImplementation(original);
  }
});

test("matchMedia listener attaches on start, invalidates on change, and detaches on stop", async () => {
  let onChange: (() => void) | undefined;
  const addEventListener = vi.fn<(type: string, cb: () => void) => void>((_, cb) => {
    onChange = cb;
  });
  const removeEventListener = vi.fn<(type: string, cb: () => void) => void>();
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener,
    removeEventListener,
  }));
  await launch();
  expect(addEventListener).toHaveBeenCalledWith("change", expect.any(Function));
  invalidate.mockClear();
  onChange?.();
  expect(invalidate).toHaveBeenCalledOnce();
  await board.event("lifecycle", { type: "stop" });
  expect(removeEventListener).toHaveBeenCalledWith("change", onChange);
});

test("localStorage failures surface a toast without breaking dictation", async () => {
  vi.stubGlobal("localStorage", {
    getItem: () => {
      throw new Error("denied");
    },
    setItem: () => {
      throw new Error("quota");
    },
    removeItem: () => {
      throw new Error("denied");
    },
  });
  await launch();
  expect(toast).toHaveBeenCalled();
  await record();
  await vi.waitFor(() => expect(written).toEqual(["星河制联"]));
});

test("recording automatically stops at the 290-second safety deadline", async () => {
  vi.useFakeTimers();
  await ready();
  click("开始");
  await vi.waitFor(() => expect(calls).toContain("microphone.read"));
  expect(calls).not.toContain("microphone.stop");
  await vi.advanceTimersByTimeAsync(290_000);
  expect(calls).toContain("microphone.stop");
  await vi.waitFor(() => expect(find(board.render().panel, "开始")).toBeDefined());
});
