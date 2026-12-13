import {
  body,
  button,
  caption,
  confirm,
  field,
  footer,
  h,
  header,
  text,
  tool,
  translate,
} from "./ui.ts";
import type { Actions, Draft, ViewState } from "./view-model.ts";
import { editorActions } from "./vocabulary-editor.ts";
import { PERSONAL_INDEX } from "./vocabulary-store.ts";

export function vocabularyEditor(state: ViewState, actions: Actions, draft: Draft) {
  const t = translate(state.zh);
  const personal = draft.index === PERSONAL_INDEX;
  const title = personal
    ? t("Personal Hotwords", "个人热词")
    : draft.index === state.groups.length
      ? t("New Group", "新建分组")
      : t("Edit Group", "编辑分组");
  const { back, save, change, remove, confirmPrompt } = editorActions(state, actions, draft);
  const { prompt } = draft;
  const prompts = {
    delete: [
      t("Delete this group?", "删除这个分组？"),
      t("The group and all its entries will be removed.", "将移除该分组及其全部词条。"),
      t("Delete", "删除"),
    ],
    discard: [
      t("Discard changes?", "放弃更改？"),
      t("Unsaved edits will be lost.", "未保存的修改将丢失。"),
      t("Discard", "放弃"),
    ],
    replace: [
      t("Replace personal hotwords?", "覆盖个人热词？"),
      t(
        "Hotwords changed while you were editing. Saving will replace the current list.",
        "编辑期间个人热词已更新。保存将覆盖当前词库。",
      ),
      t("Replace", "覆盖"),
    ],
    clear: [
      t("Clear all entries?", "清空所有词条？"),
      t("This list will be empty after saving.", "保存后此词库将不再包含任何词条。"),
      t("Clear", "清空"),
    ],
  } as const;
  const name = t("Group Name", "分组名称");
  const entries = t("Entries", "词条");

  return h(
    "Column",
    {
      ...body,
      key: "editor-" + draft.index,
      ...(!prompt && { shortcuts: { Escape: back, "CmdOrCtrl+Enter": () => save() } }),
    },
    header(title, tool("arrow-left-line", t("Back", "返回"), back)),
    h(
      "Scroll",
      { ...body, padding: [8, 16, 12, 16] },
      h(
        "Column",
        { fillWidth: true, gap: 8 },
        !personal &&
          h("TextInputBase", {
            ...field,
            key: "group-name",
            label: name,
            placeholder: name,
            value: draft.name,
            autoFocus: true,
            invalid: draft.problem === "name",
            onChange: (value: string) => change("name", value),
          }),
        text(entries, { ...caption, fontWeight: 600 }),
        h("TextAreaBase", {
          ...field,
          key: "entries",
          label: entries,
          autoFocus: personal,
          value: draft.raw,
          fontFamily: "monospace",
          lineHeight: 1.5,
          height: personal ? 202 : 158,
          placeholder: t("Metrix.Bar\nGitHub", "星河智联\n林晓枫"),
          invalid: draft.problem === "entries",
          onChange: (value: string) => change("raw", value),
        }),
        text(
          t(
            "One per line. Weights apply to supported Chinese terms.\nOpenAI | 2 | open ai, open a i",
            "每行一条。权重仅适用于模型支持的中文词。\n现金流 | 2 | 现金留，现今流",
          ),
          caption,
        ),
        !!draft.problem &&
          text(
            draft.problem === "name"
              ? t("Enter a group name.", "请输入分组名称。")
              : t(
                  "Couldn’t save. Check the format and use positive weights.",
                  "无法保存。请检查词条格式，权重须大于零。",
                ),
            { ...caption, textColor: "danger" },
          ),
      ),
    ),
    footer(
      !personal &&
        draft.index < state.groups.length &&
        tool("delete-bin-line", t("Delete Group", "删除分组"), remove),
      h("Spacer"),
      button(t("Save", "保存"), () => save(), { icon: "check-line", primary: true }),
    ),
    prompt ? confirm(state.zh, ...prompts[prompt], confirmPrompt) : null,
  );
}
