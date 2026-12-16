import { noteTime, type Note } from "./notes.ts";
import { learningConsentDialog } from "./ui-learning.ts";
import {
  body,
  button,
  caption,
  confirm,
  footer,
  h,
  header,
  icon,
  interactive,
  line,
  listRow,
  row,
  rowAction,
  searchBar,
  text,
  tool,
  transcriptScroll,
  translate,
  type Node,
} from "./ui.ts";
import type { Actions, ViewState } from "./view-model.ts";

export function brand() {
  return row(
    { gap: 2, width: 25, justify: "center", height: 22 },
    ...[7, 14, 21, 12, 17, 8].map((height) =>
      h("Box", { width: 2.5, height, radius: 2, background: "accent" }),
    ),
  );
}

function keys(state: ViewState) {
  const t = translate(state.zh);
  const platform = typeof $metrix === "object" ? $metrix.platform : undefined;
  const mac = platform === "darwin";
  const known = mac || platform === "windows" || platform === "linux";
  const names: Record<string, string> = {
    Fn: t("Fn / Globe", "Fn / 地球键"),
    RightAlt: mac
      ? t("Right Option", "右 Option")
      : known
        ? t("Right Alt", "右 Alt")
        : t("Right Option / Alt", "右 Option / Alt"),
    RightCtrl: t("Right Ctrl", "右 Ctrl"),
    CmdOrCtrl: mac ? "⌘" : known ? "Ctrl" : "⌘ / Ctrl",
  };
  const parts = state.shortcut.split("+");
  return row(
    { gap: 4 },
    ...parts.map((part) =>
      h(
        "Box",
        {
          height: 30,
          minWidth: 30,
          padding: [0, parts.length > 3 ? 5 : 9],
          radius: 7,
          center: true,
          background: "surface",
          border: [1, "border"],
        },
        text(names[part] ?? part, {
          ...line,
          fontSize: parts.length > 3 ? 12 : 14,
          fontWeight: 600,
        }),
      ),
    ),
  );
}

export function shortcutStrip(state: ViewState, actions: Actions) {
  const t = translate(state.zh);
  const configured = state.shortcut && !state.shortcutError;
  const label = configured
    ? t("Change dictation key", "更改听写键")
    : t("Choose a Key", "设置听写键");
  const hint = state.shortcutError
    ? t(
        "Shortcut unavailable. Check Plus or choose a new key.",
        "听写键不可用，请检查 Plus 或更换按键。",
      )
    : !configured
      ? t("Choose a key to start dictating.", "设置听写键后，按住即可听写。")
      : state.insertion === "needsAccess"
        ? t(
            "Allow device control in macOS to insert text.",
            "请在系统设置中允许控制设备，才能写入文字。",
          )
        : state.insertion === "ready"
          ? t("Release to insert text at the cursor.", "松开后，文字会写入原输入框。")
          : t("Release to finish, then copy the text here.", "松开后，在这里复制听写结果。");
  const compact = !!configured && state.shortcut.split("+").length >= 3;
  return h(
    "Column",
    { fillWidth: true, padding: [4, 16, 10, 16] },
    h(
      "ButtonBase",
      {
        ...interactive,
        fillWidth: true,
        label,
        padding: [14, 14],
        gap: 12,
        radius: 14,
        background: "accent/8",
        hover: { background: "accent/12" },
        pressed: { background: "accent/16" },
        onClick: () => actions.settings("inputs"),
      },
      h(
        "Box",
        { height: 42, width: 42, radius: 21, background: "accent/13", center: true, shrink: 0 },
        icon("mic-line", 23, "accent"),
      ),
      h(
        "Column",
        { grow: 1, minWidth: 0, gap: 5 },
        row(
          { fillWidth: true, gap: 10 },
          text(t("Hold to talk", "按住说话"), { fontSize: 16, fontWeight: 600, grow: 1, ...line }),
          configured && !compact
            ? keys(state)
            : !configured
              ? text(label, { ...line, fontWeight: 600, textColor: "accent" })
              : null,
        ),
        compact ? keys(state) : null,
        text(hint, { ...caption, fillWidth: true }),
      ),
      icon("arrow-right-s-line", 16, "textMuted"),
    ),
  );
}

export function outcomeLabel(outcome: Note["outcome"], zh: boolean) {
  const t = translate(zh);
  if (outcome === "inserted") return t("Inserted", "已写入");
  return outcome === "manual" ? t("Panel recording", "面板录音") : t("Not inserted", "未写入");
}

function noteRow(note: Note, state: ViewState, actions: Actions, start: number) {
  const t = translate(state.zh);
  const time = noteTime(note.at, state.zh);
  const preview = (start ? "…" : "") + note.text.slice(start, start + 180).replace(/\s+/g, " ");
  return row(
    { ...listRow, key: "note-" + note.at },
    h(
      "ButtonBase",
      {
        ...rowAction,
        gap: 8,
        label:
          t("Open transcript", "查看听写") +
          " " +
          time +
          " · " +
          outcomeLabel(note.outcome, state.zh),
        onClick: () => actions.openNote(note),
      },
      text(preview, { ...line, grow: 1, fontSize: 14 }),
      note.outcome === "inserted" && icon("check-double-line", 14, "success"),
      text(time, {
        fontSize: 12,
        textColor: "textMuted",
        fontFeatures: "tnum",
        shrink: 0,
        singleLine: true,
      }),
    ),
    tool("file-copy-line", t("Copy", "复制"), () => actions.copy(note.text)),
  );
}

export function recent(state: ViewState, actions: Actions) {
  const t = translate(state.zh);
  const size = state.notes.length;
  const query = state.noteQuery?.trim().toLowerCase();
  const rows: Node[] = [];
  for (const note of state.notes) {
    const match = query ? note.text.toLowerCase().indexOf(query) : 0;
    if (match === -1) continue;
    rows.push(noteRow(note, state, actions, Math.max(0, match - 8)));
  }
  return h(
    "Column",
    { ...body, gap: 4, paddingBottom: 4 },
    searchBar(
      {
        key: "noteQuery",
        value: state.noteQuery,
        label: t("Search transcripts", "搜索听写"),
        title: t("Recent", "最近听写"),
        count: size,
        zh: state.zh,
        canSearch: size > 1,
        onChange: (value) => actions.setNoteQuery(value),
      },
      !!size &&
        button(t("Extract hotwords", "提取热词"), () => actions.learn(), {
          icon: "sparkling-line",
        }),
      !!size &&
        tool(
          "delete-bin-line",
          t("Clear history", "清空记录"),
          () => actions.navigate({ kind: "home", confirm: "erase" }),
          t("Clear all transcripts", "清空全部听写记录"),
        ),
    ),
    rows.length
      ? h(
          "Scroll",
          { ...body, key: "recent-" + (query ?? ""), padding: [3, 10, 4, 10] },
          h("Column", { fillWidth: true, gap: 3 }, ...rows),
        )
      : query
        ? h(
            "Box",
            { ...body, center: true },
            text(t("No matching transcripts", "没有匹配的听写记录"), caption),
          )
        : h(
            "Column",
            { ...body, justify: "center", alignItems: "center", gap: 10, padding: [6, 24, 20, 24] },
            h(
              "Box",
              { width: 46, height: 46, center: true, background: "surfaceHover", radius: 14 },
              icon(state.limit ? "file-list-3-line" : "eye-off-line", 23, "textMuted"),
            ),
            text(
              state.limit
                ? t("No transcripts yet", "还没有听写记录")
                : t("History is off", "已关闭记录"),
              { fontWeight: 600, fontSize: 15 },
            ),
            text(
              state.limit
                ? t(
                    `The latest ${state.limit} transcripts stay on this device.`,
                    `最近 ${state.limit} 条听写仅保存在本机。`,
                  )
                : t("Only the current transcript will be available.", "只显示当前听写结果。"),
              { ...caption, textAlign: "center", fillWidth: true },
            ),
          ),
  );
}

export function detailView(state: ViewState, actions: Actions, note: Note) {
  const t = translate(state.zh);
  const back = () => actions.navigate({ kind: "home" });
  return h(
    "Column",
    { ...body, key: "note", shortcuts: { Escape: back } },
    header(
      t("Transcript", "听写内容"),
      tool("arrow-left-line", t("Back", "返回"), back),
      text(outcomeLabel(note.outcome, state.zh) + " · " + noteTime(note.at, state.zh), {
        ...line,
        fontSize: 12,
        fontFeatures: "tnum",
        textColor: "textMuted",
      }),
      tool("delete-bin-line", t("Clear", "清空"), () =>
        actions.navigate({ kind: "detail", note, confirmClear: true }),
      ),
    ),
    h("Divider"),
    transcriptScroll(note.text),
    footer(
      button(t("Extract hotwords", "提取热词"), () => actions.learn(), { icon: "sparkling-line" }),
      h("Spacer"),
      button(t("Copy", "复制"), () => actions.copy(note.text), {
        icon: "file-copy-line",
        primary: true,
      }),
    ),
    learningConsentDialog(state, actions) ?? noteConfirmDialog(state, actions),
  );
}

export function noteConfirmDialog(state: ViewState, actions: Actions) {
  const { page } = state;
  const erase = page.kind === "home" && page.confirm === "erase";
  const clearStandalone = page.kind === "home" && page.confirm === "clear";
  const clearDetail = page.kind === "detail" && !!page.confirmClear;
  if (!erase && !clearStandalone && !clearDetail) return null;

  const t = translate(state.zh);
  return confirm(
    state.zh,
    erase
      ? t("Clear all transcripts?", "清空全部听写记录？")
      : t("Clear this transcript?", "清空这段听写结果？"),
    erase
      ? t("This permanently deletes local history.", "将永久删除本机的全部听写记录。")
      : t("This transcript will be permanently removed.", "删除后无法恢复这条听写。"),
    t("Clear", "清空"),
    (ok) => {
      if (state.page !== page) return;
      if (erase) {
        if (ok) actions.clearHistory();
        else actions.navigate({ kind: "home" });
      } else if (clearStandalone) {
        if (ok) actions.clearTranscript();
        else actions.navigate({ kind: "home" });
      } else if (page.kind === "detail") {
        if (ok) actions.deleteNote(page.note);
        else actions.navigate({ kind: "detail", note: page.note });
      }
    },
    true,
  );
}
