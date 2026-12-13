import type { Actions, ViewState } from "./view-model.ts";
import {
  body,
  button,
  confirm,
  footer,
  h,
  header,
  icon,
  interactive,
  text,
  tool,
  translate,
  type Node,
} from "./ui.ts";

export function learningConsentDialog(state: ViewState, actions: Actions) {
  const { page } = state;
  if (page.kind !== "consent") return null;
  const t = translate(state.zh);
  const count = page.samples.length;
  const scope =
    page.origin.kind === "detail"
      ? t("this transcript (up to 1,200 characters)", "这条听写（最多 1,200 字）")
      : t(
          `the latest ${count} transcripts (up to 1,200 characters each)`,
          `最近 ${count} 条听写（每条最多 1,200 字）`,
        );
  return confirm(
    state.zh,
    t("Extract hotwords with AI?", "用 AI 提取热词？"),
    t(
      `Send ${scope} and extraction instructions to ${page.provider}? Charges may apply. Review suggestions before saving.`,
      `将${scope}和提取提示词发送至 ${page.provider}，可能产生费用。勾选确认后才会加入词库。`,
    ),
    t("Extract", "提取"),
    (ok) => {
      if (state.page !== page) return;
      if (ok) actions.extract();
      else actions.dismissLearning();
    },
  );
}

export function learningView(state: ViewState, actions: Actions) {
  const { page } = state;
  if (page.kind !== "extracting" && page.kind !== "review" && page.kind !== "failed") return null;
  const t = translate(state.zh);
  const cancel = () => actions.dismissLearning();
  let content: Node;
  let action: Node | null = null;

  if (page.kind === "review" && page.terms.length) {
    content = h(
      "Scroll",
      { ...body, padding: [12, 16] },
      h(
        "Column",
        { fillWidth: true, gap: 4 },
        ...page.terms.map((word) => {
          const selected = page.checked.has(word);
          return h(
            "ButtonBase",
            {
              ...interactive,
              fillWidth: true,
              padding: [10, 12],
              gap: 10,
              label: word,
              background: selected ? "accent/8" : "transparent",
              hover: { background: selected ? "accent/15" : "surfaceHover" },
              pressed: { background: selected ? "accent/22" : "surfacePressed" },
              onClick: () => actions.toggleSuggestion(word),
            },
            icon(
              selected ? "checkbox-circle-fill" : "checkbox-blank-circle-line",
              18,
              selected ? "accent" : "textMuted",
            ),
            text(word, { grow: 1, minWidth: 0, wrap: true, breakAll: true }),
          );
        }),
      ),
    );
    if (page.checked.size) {
      action = button(t("Add hotwords", "加入热词"), () => actions.accept(), {
        icon: "add-line",
        primary: true,
      });
    }
  } else {
    content = h(
      "Column",
      { ...body, padding: 32, alignItems: "center", justify: "center", gap: 12 },
      page.kind === "extracting"
        ? h("Spinner", { width: 20, height: 20, textColor: "accent" })
        : icon("sparkling-line", 22, "accent"),
      text(
        page.kind === "failed"
          ? t("Couldn’t extract hotwords. Check the AI settings.", "提取失败，请检查 AI 接口设置。")
          : page.kind === "extracting"
            ? t("Finding names and terms…", "正在提取人名和术语…")
            : t("No new hotwords found.", "没有找到新热词。"),
        { wrap: true, textAlign: "center" },
      ),
    );
    if (page.kind === "failed") {
      action = button(t("Settings", "设置"), () => actions.settings("inputs"), {
        icon: "settings-3-line",
        primary: true,
      });
    }
  }

  return h(
    "Column",
    { ...body, shortcuts: { Escape: cancel } },
    header(t("Suggested hotwords", "候选热词"), tool("arrow-left-line", t("Back", "返回"), cancel)),
    h("Divider"),
    content,
    (page.kind !== "review" || !!page.terms.length) &&
      footer(h("Spacer"), button(t("Cancel", "取消"), cancel), action),
  );
}
