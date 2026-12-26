import { overlay, recordingStatus, selectionPopover } from "./ui-feedback.ts";
import { learningConsentDialog, learningView } from "./ui-learning.ts";
import { brand, detailView, noteConfirmDialog, recent, shortcutStrip } from "./ui-notes.ts";
import { vocabularyView } from "./ui-vocabulary.ts";
import {
  body,
  button,
  caption,
  footer,
  fraction,
  h,
  header,
  icon,
  row,
  text,
  theme,
  tool,
  transcriptScroll,
  translate,
  type Node,
} from "./ui.ts";
import type { Actions, ViewState } from "./view-model.ts";

function center(name: string, title: string, info: string, action?: Node) {
  return h(
    "Scroll",
    { ...body, gap: 8, padding: [12, 24, 24, 24], alignItems: "center", justify: "center" },
    h(
      "Box",
      { width: 48, height: 48, radius: 14, background: "accent/10", center: true },
      icon(name, 24, "accent"),
    ),
    text(title, { fontSize: 18, fontWeight: 600, textAlign: "center", wrap: true }),
    text(info, { ...caption, fillWidth: true, maxWidth: 330, textAlign: "center" }),
    action ? h("Box", { paddingTop: 8 }, action) : null,
  );
}

function prepare(state: ViewState, actions: Actions) {
  const t = translate(state.zh);
  if (state.phase === "setup") {
    return center(
      "mic-line",
      t("Offline dictation", "离线听写"),
      t(
        "Download the model to dictate in English or Chinese on this device.",
        "下载模型后，即可在本机识别中文和英文。",
      ),
      button(t("Download Model · 169 MB", "下载模型 · 169 MB"), () => actions.prepare(), {
        icon: "download-2-line",
        primary: true,
      }),
    );
  }
  const value = fraction(state.progress);
  const label = t("Preparing speech recognition…", "正在准备语音识别…");
  return h(
    "Column",
    { ...body, justify: "center", alignItems: "center", gap: 16, padding: 24 },
    h(
      "Column",
      { fillWidth: true, maxWidth: 288, gap: 8 },
      row(
        { fillWidth: true },
        text(label, { fontWeight: 600, grow: 1, wrap: true }),
        text(Math.round(value * 100) + "%", { fontFeatures: "tnum" }),
      ),
      h("Progress", {
        label,
        value,
        fillWidth: true,
        height: 5,
        textColor: "accent",
        background: "surfacePressed",
      }),
    ),
    button(t("Cancel", "取消"), () => actions.cancel()),
  );
}

function privacy(state: ViewState, actions: Actions) {
  const t = translate(state.zh);
  return button(t("Open Privacy Settings", "打开隐私设置"), () => actions.settings("privacy"), {
    icon: "lock-line",
    primary: true,
  });
}

function transcript(state: ViewState, actions: Actions) {
  const t = translate(state.zh);
  const ready = state.phase === "ready";
  if (state.text) return transcriptScroll(state.text, !ready);
  if (ready && !state.microphone) {
    return center(
      "lock-line",
      t("Microphone Access Is Off", "未授权麦克风"),
      t(
        "Allow microphone access in Metrix.Bar privacy settings to start dictating.",
        "在 Metrix.Bar 隐私设置中允许使用麦克风后即可开始听写。",
      ),
      privacy(state, actions),
    );
  }
  if (!ready) {
    return h(
      "Column",
      { ...body, justify: "center", alignItems: "center" },
      state.phase === "listening" &&
        text(t("Start speaking…", "请开始说话…"), { textColor: "textMuted", fontSize: 17 }),
    );
  }
  return recent(state, actions);
}

function controls(state: ViewState, actions: Actions) {
  const t = translate(state.zh);
  const ready = state.phase === "ready";
  const active = state.phase === "listening";
  const record = () =>
    button(t("Record", "录音"), () => actions.toggle(), {
      icon: active ? "stop-fill" : "mic-fill",
      primary: true,
      label: active ? t("Finish", "结束") : t("Start", "开始"),
    });
  if (!ready) {
    return footer(
      recordingStatus(state),
      h("Spacer"),
      button(t("Cancel", "取消"), () => actions.cancel()),
      active && !state.holding && record(),
    );
  }
  if (!state.microphone && !state.text && !state.notes.length) return null;
  const standalone = !!state.text;
  const permission = !state.microphone
    ? null
    : state.insertion === "disabled"
      ? button(
          standalone ? t("Allow insertion", "允许写入") : t("Allow Text Insertion", "允许写入文字"),
          () => actions.settings("privacy"),
          standalone ? undefined : { icon: "lock-line" },
        )
      : state.insertion === "needsAccess"
        ? button(
            standalone
              ? t("System Settings", "系统设置")
              : t("Open System Settings", "打开系统设置"),
            () => actions.access(),
            standalone ? undefined : { icon: "shield-keyhole-line" },
          )
        : null;
  const separate = !!permission || standalone;
  const disclosure =
    state.correction &&
    state.microphone &&
    text(
      t("AI correction sends final text. Fees may apply.", "AI 纠错会发送文本和热词，可能收费"),
      {
        ...caption,
        ...(separate ? { fillWidth: true, padding: [4, 16, 8, 16] } : { grow: 1, minWidth: 0 }),
      },
    );
  const bar = footer(
    standalone && tool("file-copy-line", t("Copy", "复制"), () => actions.copy()),
    standalone &&
      tool("delete-bin-line", t("Clear", "清空"), () =>
        actions.navigate({ kind: "home", confirm: "clear" }),
      ),
    permission,
    disclosure && !separate ? disclosure : h("Spacer"),
    state.microphone ? record() : privacy(state, actions),
  );
  return separate && disclosure
    ? h("Column", { fillWidth: true, shrink: 0 }, disclosure, bar)
    : bar;
}

function main(state: ViewState, actions: Actions) {
  const t = translate(state.zh);
  const setup = state.phase === "setup" || state.phase === "loading";
  const ready = state.phase === "ready";
  const idle = ready || state.phase === "setup";
  const journal = ready && !state.text && (state.microphone || !!state.notes.length);
  const { page } = state;
  const detailNote =
    page.kind === "detail"
      ? page.note
      : page.kind === "consent" && page.origin.kind === "detail"
        ? page.origin.note
        : null;
  if (ready && detailNote) return detailView(state, actions, detailNote);
  return h(
    "Column",
    { ...body, key: "dictation" },
    header(
      t("Voice Jot", "声笺"),
      brand(),
      idle &&
        button(t("Vocabulary", "词库"), () => actions.navigate({ kind: "vocabulary" }), {
          icon: "book-2-line",
        }),
      idle &&
        tool(
          "shield-keyhole-line",
          t("Privacy Settings", "隐私设置"),
          () => actions.settings("privacy"),
          t("Microphone and text insertion permissions", "麦克风和文字写入权限"),
        ),
      idle && tool("settings-3-line", t("Settings", "设置"), () => actions.settings("inputs")),
    ),
    !journal && h("Divider"),
    journal && state.microphone && shortcutStrip(state, actions),
    !!state.notice &&
      row(
        { fillWidth: true, padding: [7, 16], background: "surfaceHover" },
        icon("information-line", 14, "textMuted"),
        text(state.notice, { fontSize: 12, wrap: true, minWidth: 0, grow: 1, breakAll: true }),
      ),
    setup ? prepare(state, actions) : journal ? recent(state, actions) : transcript(state, actions),
    !setup && controls(state, actions),
    learningConsentDialog(state, actions) ?? noteConfirmDialog(state, actions),
  );
}

export function view(state: ViewState, actions: Actions, dark: boolean) {
  const t = translate(state.zh);
  const listening = state.phase === "listening";
  const idle = state.phase === "ready" || state.phase === "setup";
  const subview = idle ? (learningView(state, actions) ?? vocabularyView(state, actions)) : null;
  const popover = selectionPopover(state, actions, dark);
  return {
    tray: {
      icon: listening ? "ri:mic-fill" : "ri:mic-line",
      tooltip: listening ? t("Voice Jot · Listening", "声笺 · 录音中") : t("Voice Jot", "声笺"),
      hideDefaultRefresh: true,
    },
    panel: h(
      "Themed",
      {
        ...theme(dark),
        preferredWidth: 440,
        preferredHeight: 480,
        fill: true,
        minHeight: 0,
        alignItems: "center",
      },
      h("Column", { ...body, safeArea: true, maxWidth: 560 }, subview ?? main(state, actions)),
    ),
    ...(listening && state.holding && { overlay: overlay(state) }),
    ...(popover && { selectionPopover: popover }),
  };
}
