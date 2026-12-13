import type { Actions, ViewState } from "./view-model.ts";
import { button, fraction, h, icon, line, row, text, theme, translate } from "./ui.ts";

function levelMeter(state: ViewState) {
  const percent = Math.round(fraction(state.levels.at(-1) ?? 0) * 100);
  const label = translate(state.zh)(`Microphone level ${percent}%`, `麦克风音量 ${percent}%`);
  return row(
    { gap: 2, height: 24, shrink: 0, label },
    ...Array.from({ length: 15 }, (_, index) => {
      const level = fraction(state.levels.at(index - 15) ?? 0);
      return h("Box", {
        width: 3,
        height: 4 + Math.round(level * 20),
        radius: 1.5,
        background: level > 0.02 ? "accent" : "accent/45",
      });
    }),
  );
}

export function recordingStatus(state: ViewState) {
  const t = translate(state.zh);
  const label = {
    starting: t("Starting microphone…", "正在启动麦克风…"),
    listening: state.holding ? t("Release to finish", "松开结束") : t("Listening", "录音中"),
    finishing: t("Finishing…", "正在收尾…"),
    correcting: t("Correcting text…", "正在纠错…"),
  };
  const phase = state.phase;
  if (phase === "setup" || phase === "ready" || phase === "loading") return null;
  return row(
    { minWidth: 0, gap: 8 },
    phase === "listening"
      ? levelMeter(state)
      : h("Spinner", { width: 16, height: 16, textColor: "accent" }),
    text(label[phase], { ...line, fontWeight: 600 }),
  );
}

export function overlay(state: ViewState) {
  return h(
    "Column",
    {
      fill: true,
      justify: "end",
      alignItems: "center",
      padding: [24, 16, 76, 16],
      ignoreInput: true,
    },
    h(
      "Themed",
      {
        ...theme(true),
        background: "surface",
        radius: 22,
        border: [1, "border"],
        padding: [11, 20],
        minWidth: 142,
        maxWidth: 560,
        minHeight: 0,
        shrink: 1,
        alignItems: "center",
        gap: 6,
      },
      !!state.text &&
        h(
          "Scroll",
          { key: "live-transcript", followEnd: true, minHeight: 0, shrink: 1 },
          text(state.text, {
            fontSize: 16,
            lineHeight: 1.45,
            fontWeight: 500,
            textColor: "text",
            wrap: true,
          }),
        ),
      levelMeter(state),
    ),
  );
}

export function selectionPopover(state: ViewState, actions: Actions, dark: boolean) {
  const t = translate(state.zh);
  const { selection } = state;
  if (!selection) return null;
  const { status } = selection;
  const word =
    status === "added" ? selection.entry.word : status === "exists" ? selection.word : "";
  const messages = {
    added: t("Hotword Added", "已添加热词"),
    exists: t("Hotword Already Exists", "热词已存在"),
    undoFailed: t("Couldn’t undo addition", "未能撤销添加"),
    failed: t("Couldn’t add hotword", "未能添加热词"),
    undone: t("Addition Undone", "已撤销添加"),
  };
  return h(
    "Themed",
    { ...theme(dark), width: 288, height: 66, justify: "center", padding: [8, 12] },
    row(
      { fillWidth: true },
      row(
        { grow: 1, minWidth: 0, dragWindow: true },
        status === "failed" || status === "undoFailed"
          ? icon("error-warning-line", 18, "warning")
          : status === "added"
            ? icon("check-line", 18, "success")
            : icon(status === "exists" ? "book-2-line" : "arrow-go-back-line", 18, "textMuted"),
        h(
          "Column",
          { minWidth: 0, grow: 1, gap: 3 },
          text(messages[status], { ...line, fontWeight: 600 }),
          !!word &&
            text(word, {
              ...line,
              textColor: "textMuted",
              fontSize: 12,
            }),
        ),
      ),
      status === "added" && button(t("Undo", "撤销"), () => actions.undo(selection.entry)),
    ),
  );
}
