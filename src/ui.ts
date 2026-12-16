type Props = Record<string, unknown>;
export type Node = { type: string; props: Props; children: Node[] };
type Child = Node | false | null;

export function h(type: string, props: Props = {}, ...children: Child[]): Node {
  return { type, props, children: children.filter((child): child is Node => !!child) };
}

export function fraction(value: number) {
  return Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
}

export function translate(zh: boolean) {
  return (english: string, chinese: string) => (zh ? chinese : english);
}

export function theme(dark: boolean) {
  return {
    theme: dark ? "dark" : "light",
    themeColors: dark
      ? {
          textMuted: "#BEBEC7",
          danger: "#FF9591",
          accent: "#FF8982",
          accentHover: "#FF9D97",
          accentPressed: "#F4716C",
          accentText: "#310C0B",
          selection: "#723434",
          focus: "#FF8982",
        }
      : {
          textMuted: "#56565F",
          danger: "#B1262D",
          warning: "#935200",
          success: "#08764B",
          accent: "#BC343B",
          accentHover: "#A82930",
          accentPressed: "#902028",
          accentText: "#FFFFFF",
          selection: "#FFD4D1",
          focus: "#BE363C",
        },
    textColor: "text",
    background: "transparent",
    fontSize: 13,
  };
}

export const line = { singleLine: true, ellipsis: "…", minWidth: 0 };
export const caption = { fontSize: 12, textColor: "textMuted", lineHeight: 1.45, wrap: true };
export const body = { fillWidth: true, grow: 1, minHeight: 0 };

export function text(content: string, props: Props = {}) {
  return h("Text", { text: content, ...props });
}

export function icon(name: string, size = 16, color?: string) {
  return h("Icon", {
    name: "ri:" + name,
    width: size,
    height: size,
    shrink: 0,
    ...(color && { textColor: color }),
  });
}

export function row(props: Props, ...children: Child[]) {
  return h("Row", { alignItems: "center", gap: 8, ...props }, ...children);
}

export const interactive = {
  cursor: "pointer",
  radius: 8,
  background: "transparent",
  focusRingColor: "focus",
  hover: { background: "surfaceHover", textColor: "text" },
  pressed: { background: "surfacePressed" },
};

export const listRow = {
  fillWidth: true,
  gap: 4,
  paddingRight: 6,
  radius: 8,
  hover: { background: "surfaceHover" },
};

export const rowAction = {
  ...interactive,
  grow: 1,
  minWidth: 0,
  padding: [10, 6],
  hover: { textColor: "text" },
};

export function tool(name: string, label: string, click: () => void, tooltip = label) {
  return h(
    "ButtonBase",
    {
      ...interactive,
      label,
      tooltip,
      hover: { background: "text/9", textColor: "text" },
      pressed: { background: "text/16", textColor: "text" },
      width: 28,
      height: 28,
      textColor: "textMuted",
      onClick: click,
    },
    icon(name),
  );
}

export interface ButtonOptions {
  icon?: string;
  primary?: boolean;
  label?: string;
}

export function button(captionText: string, click: () => void, options: ButtonOptions = {}) {
  return h(
    "ButtonBase",
    {
      ...interactive,
      label: options.label ?? captionText,
      padding: [7, 12],
      minHeight: 32,
      gap: 6,
      fontWeight: 600,
      ...(options.primary && {
        background: "accent",
        textColor: "accentText",
        hover: { background: "accentHover" },
        pressed: { background: "accentPressed" },
      }),
      onClick: click,
    },
    options.icon ? icon(options.icon) : null,
    text(captionText, line),
  );
}

export function header(title: string, back: Node | null, ...tools: Child[]) {
  return row(
    { fillWidth: true, shrink: 0, padding: [11, 16, 11, 16], gap: 4, minHeight: 48 },
    back,
    text(title, { ...line, fontSize: 15, fontWeight: 600, grow: 1 }),
    ...tools,
  );
}

export function footer(...children: Child[]) {
  return h(
    "Column",
    { fillWidth: true, shrink: 0 },
    h("Divider"),
    row({ fillWidth: true, padding: [10, 16], gap: 6 }, ...children),
  );
}

export function transcriptScroll(content: string, followEnd = false) {
  return h(
    "Scroll",
    { key: "transcript", ...body, padding: [16, 16], followEnd },
    text(content, {
      fillWidth: true,
      fontSize: 18,
      lineHeight: 1.55,
      wrap: true,
      selectable: true,
      selectionColor: "selection",
    }),
  );
}

export function confirm(
  zh: boolean,
  title: string,
  message: string,
  verb: string,
  resolve: (ok: boolean) => void,
  danger = false,
) {
  const cancel = zh ? "取消" : "Cancel";
  const confirmStyle = danger
    ? {
        background: "danger",
        textColor: "accentText",
        hover: { opacity: 0.88 },
        pressed: { opacity: 0.74 },
      }
    : {
        background: "accent",
        textColor: "accentText",
        hover: { background: "accentHover" },
        pressed: { background: "accentPressed" },
      };
  return h(
    "DialogBase",
    {
      key: "confirm-" + title,
      open: true,
      onOpenChange: (open: boolean) => {
        if (!open) resolve(false);
      },
    },
    h("Part", { name: "backdrop", background: "#00000066" }),
    h(
      "Part",
      {
        name: "panel",
        role: "alertDialog",
        label: title,
        width: 336,
        padding: 20,
        gap: 10,
        radius: 12,
        background: "surface",
        border: [1, "border"],
        shortcuts: { Escape: () => resolve(false) },
      },
      text(title, { fontSize: 16, fontWeight: 600, wrap: true }),
      text(message, { ...caption, fontSize: 13 }),
      row(
        { fillWidth: true, paddingTop: 8, gap: 8 },
        h("Spacer"),
        h(
          "ButtonBase",
          {
            ...interactive,
            label: cancel,
            autoFocus: true,
            padding: [7, 14],
            minHeight: 32,
            fontWeight: 600,
            background: "surfaceHover",
            border: [1, "border"],
            hover: { background: "surfacePressed", textColor: "text" },
            pressed: { opacity: 0.78 },
            onClick: () => resolve(false),
          },
          text(cancel, line),
        ),
        h(
          "ButtonBase",
          {
            ...interactive,
            label: verb,
            padding: [7, 14],
            minHeight: 32,
            fontWeight: 600,
            ...confirmStyle,
            onClick: () => resolve(true),
          },
          text(verb, line),
        ),
      ),
    ),
  );
}

export const field = {
  fillWidth: true,
  radius: 8,
  padding: [8, 10],
  background: "surfaceHover",
  textColor: "text",
  border: [1, "border"],
  hover: { borderColor: "textMuted" },
  focused: { borderColor: "focus" },
  invalidStyle: { borderColor: "danger" },
  caretColor: "accent",
  placeholderColor: "textMuted",
  selectionColor: "selection",
  focusRingColor: "focus",
};

export interface SearchBarOptions {
  key: string;
  value?: string;
  label: string;
  title: string;
  count: number;
  zh: boolean;
  canSearch: boolean;
  onChange: (query?: string) => void;
}

export function searchBar(options: SearchBarOptions, ...children: Child[]) {
  const { key, value, label, title, count, zh, canSearch, onChange } = options;
  const cancel = () => onChange(undefined);
  const props = { fillWidth: true, padding: [0, 16], minHeight: 38, gap: 5, shrink: 0 };
  if (value === undefined) {
    return row(
      props,
      text(title, { fontWeight: 600, fontSize: 13, ...line }),
      !!count && text(String(count), { ...caption, fontFeatures: "tnum" }),
      h("Spacer"),
      canSearch && tool("search-line", label, () => onChange("")),
      ...children,
    );
  }
  return row(
    { ...props, shortcuts: { Escape: cancel } },
    h("TextInputBase", {
      ...field,
      key,
      label,
      placeholder: label,
      value,
      autoFocus: true,
      fillWidth: false,
      grow: 1,
      minWidth: 0,
      onChange,
    }),
    tool("close-line", zh ? "关闭搜索" : "Close search", cancel),
  );
}
