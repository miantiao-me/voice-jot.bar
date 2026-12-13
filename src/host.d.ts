declare const $metrix: {
  readonly platform: "darwin" | "windows" | "linux" | "js";
  system(command: "microphone.start" | "input.captureTarget" | "app.locale"): Promise<string>;
  system(command: "input.textPermission"): Promise<"granted" | "denied">;
  system(command: "microphone.read", args: { token: string }): Promise<ArrayBuffer | null>;
  system(
    command: "microphone.stop" | "microphone.cancel" | "input.releaseTarget",
    args: { token: string },
  ): Promise<void>;
  system(command: "input.insertText", args: { token: string; text: string }): Promise<void>;
  registerHoldShortcut(shortcut: string): Promise<void>;
  unregisterShortcut(shortcut: string): Promise<void>;
  caniuse(name: string): Promise<boolean>;
  invalidate(): void;
  secret(key: string): string;
  toast(message: string): void;
  settings: {
    openSystemPermission(name: "accessibility"): Promise<void>;
    open(opts: { section: "privacy" | "inputs" }): Promise<void>;
  };
  overlay?: {
    open(opts: { displays: "cursor"; clickThrough: true; showEscapeHint: false }): Promise<unknown>;
    close(): Promise<unknown>;
  };
  selectionPopover?: { close(): Promise<unknown> };
};
