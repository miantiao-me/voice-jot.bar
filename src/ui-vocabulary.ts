import { vocabularyEditor } from "./ui-vocabulary-editor.ts";
import {
  body,
  button,
  caption,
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
  translate,
} from "./ui.ts";
import type { Actions, ViewState } from "./view-model.ts";
import { PERSONAL_INDEX } from "./vocabulary-store.ts";
import type { Entry } from "./vocabulary.ts";

export function vocabularyView(state: ViewState, actions: Actions) {
  const { page } = state;
  if (page.kind === "editor") return vocabularyEditor(state, actions, page);
  if (page.kind !== "vocabulary") return null;

  const t = translate(state.zh);
  const back = () => {
    actions.setGroupQuery(undefined);
    actions.navigate({ kind: "home" });
  };

  function edit(index: number) {
    const name = state.groups[index]?.name ?? "";
    const raw = index === state.groups.length ? "" : actions.entries(index);
    actions.navigate({ kind: "editor", index, name, raw, originalName: name, originalRaw: raw });
  }

  const personal = t("Personal Hotwords", "个人热词");
  const add = t("New Group", "新建分组");
  const query = state.groupQuery?.trim().toLowerCase() ?? "";
  const findTerm = (entries: Entry[]) =>
    entries.find(({ word, aliases }) =>
      [word, ...aliases].some((term) => term.toLowerCase().includes(query)),
    )?.word;
  const personalMatch = query && findTerm(state.personal);

  const rows = state.groups.flatMap(({ name, enabled, entries }, index) => {
    const byName = name.toLowerCase().includes(query);
    const match = byName ? undefined : findTerm(entries);
    if (!byName && !match) return [];
    return row(
      { ...listRow, key: "group-" + index },
      h(
        "ButtonBase",
        {
          ...rowAction,
          gap: 8,
          label: t("Edit ", "编辑") + name,
          onClick: () => edit(index),
        },
        text(name, { ...line, grow: 1 }),
        !!match && text(match, { ...line, textColor: "accent", maxWidth: 112 }),
        text(String(entries.length), {
          fontSize: 12,
          fontFeatures: "tnum",
          textColor: "textMuted",
        }),
      ),
      h(
        "Box",
        { width: 44, height: 32, shrink: 0, center: true },
        row(
          {
            ignoreInput: true,
            width: 32,
            height: 18,
            padding: 2,
            radius: 9,
            justify: enabled ? "end" : "start",
            background: enabled ? "accent" : "textMuted",
          },
          h("Box", {
            width: 14,
            height: 14,
            radius: 7,
            background: enabled ? "accentText" : "surface",
          }),
        ),
        // SwitchBase handles native input but the host does not draw its children.
        h("SwitchBase", {
          ...interactive,
          absolute: true,
          top: 0,
          bottom: 0,
          left: 0,
          right: 0,
          value: enabled,
          label: name,
          hover: { background: "accent/8" },
          pressed: { background: "accent/16" },
          onChange: (on: boolean) => actions.updateGroup(index, on),
        }),
      ),
    );
  });

  return h(
    "Column",
    {
      ...body,
      key: "vocabulary",
      ...(state.groupQuery === undefined && { shortcuts: { Escape: back } }),
    },
    header(t("Vocabulary", "词库"), tool("arrow-left-line", t("Back", "返回"), back)),
    h(
      "Box",
      { fillWidth: true, padding: [6, 16, 12, 16] },
      h(
        "ButtonBase",
        {
          ...interactive,
          label: personal,
          autoFocus: state.groupQuery === undefined,
          fillWidth: true,
          padding: 12,
          gap: 10,
          radius: 10,
          background: "surfaceHover",
          hover: { background: "text/10" },
          pressed: { background: "text/15" },
          onClick: () => edit(PERSONAL_INDEX),
        },
        h(
          "Column",
          { grow: 1, minWidth: 0, gap: 4 },
          row(
            { gap: 5, fillWidth: true },
            text(personal, { fontWeight: 600 }),
            text(String(state.personal.length), { ...caption, fontFeatures: "tnum" }),
            !!personalMatch &&
              text(personalMatch, { ...line, textColor: "accent", grow: 1, textAlign: "end" }),
          ),
          text(
            t(
              "Select text and choose Add Hotword. Personal terms take priority.",
              "选中文字后可用「添加热词」。个人热词优先。",
            ),
            caption,
          ),
        ),
        icon("arrow-right-s-line", 16, "textMuted"),
      ),
    ),
    searchBar(
      {
        key: "groupQuery",
        value: state.groupQuery,
        label: t("Search groups, terms or aliases", "搜索词库、词条或别名"),
        title: t("Industry Groups", "行业词库"),
        count: state.groups.length,
        zh: state.zh,
        canSearch: true,
        onChange: (value) => actions.setGroupQuery(value),
      },
      button(add, () => edit(state.groups.length), { icon: "add-line" }),
    ),
    h(
      "Scroll",
      { ...body, key: "groups-" + query, padding: [4, 10, 16, 10] },
      h(
        "Column",
        { fillWidth: true, gap: 4 },
        ...rows,
        !rows.length &&
          !personalMatch &&
          text(
            query ? t("No matching groups", "没有匹配的词库") : t("No groups yet", "还没有分组"),
            { ...caption, fillWidth: true, textAlign: "center", padding: 24 },
          ),
      ),
    ),
  );
}
