import { prepare } from "./asr.ts";
import { correct } from "./correction.ts";
import type { Note } from "./notes.ts";
import { transcribe, type Recording } from "./recording.ts";
import { aiOptions, type Settings } from "./settings.ts";
import type { DashboardState } from "./view-model.ts";
import { matchTerms } from "./vocabulary-match.ts";
import type { Entry } from "./vocabulary.ts";

const CORRECTION_TIMEOUT_MS = 8_000;

interface Session extends Recording {
  target?: string;
}

type Activity =
  | { phase: "setup" | "ready" }
  | { phase: "loading"; job: AbortController }
  | { phase: "starting" | "finishing" | "correcting"; session: Session }
  | { phase: "listening" | "draining"; session: Session; token: string };

export type Phase = ReturnType<typeof dictation>["phase"];

export async function inputStatus(): Promise<DashboardState["insertion"]> {
  if ($metrix.platform === "linux") return "unsupported";
  if (!(await $metrix.caniuse("input.captureTarget"))) return "disabled";
  const grant = await $metrix.system("input.textPermission").catch(() => undefined);
  return grant === "denied" ? "needsAccess" : "ready";
}

function canCapture(state: DashboardState) {
  return state.insertion === "ready" || state.insertion === "needsAccess";
}

function releaseTarget(token: string) {
  void $metrix.system("input.releaseTarget", { token }).catch(() => {});
}

async function capture(session: Session) {
  const token = await $metrix.system("input.captureTarget").catch(() => undefined);
  if (!token) return;
  if (session.controller.signal.aborted) releaseTarget(token);
  else session.target = token;
}

async function insert(session: Session, state: DashboardState) {
  const token = session.target;
  if (!token || !canCapture(state)) return false;
  try {
    await $metrix.system("input.insertText", { token, text: state.text });
    return true;
  } catch {
    return false;
  } finally {
    // The host can still cancel a pending focus check until this call settles.
    session.target = undefined;
  }
}

function insertionFailureMessage(
  insertion: DashboardState["insertion"],
  captured: boolean,
  zh: boolean,
) {
  const t = (en: string, cn: string) => (zh ? cn : en);
  switch (insertion) {
    case "unsupported":
      return t("Copy the result from Voice Jot.", "听写完成，请在声笺复制结果。");
    case "needsAccess":
      return t(
        "Allow device control in System Settings. Copy this result from Voice Jot.",
        "请在系统设置中允许控制设备。这次听写可在声笺复制。",
      );
    case "disabled":
      return t("Allow text insertion or copy this result.", "请允许写入文字，或在声笺复制结果。");
    case "ready":
      return captured
        ? t(
            "Couldn’t write to the original field. Copy this result.",
            "未能写入原输入框，请在声笺复制结果。",
          )
        : t(
            "No editable field found. Copy this result.",
            "未找到可编辑的输入框，请在声笺复制结果。",
          );
  }
}

export function dictation(
  state: DashboardState,
  entries: () => Entry[],
  settings: () => Settings,
  remember: (outcome: Note["outcome"]) => void,
) {
  let activity: Activity = { phase: "setup" };
  const t = (en: string, zh: string) => (state.zh ? zh : en);

  function show(next: Activity, notice = "") {
    activity = next;
    state.notice = notice;
    $metrix.invalidate();
  }

  async function warm() {
    if (activity.phase !== "setup") return;
    const job = new AbortController();
    const { signal } = job;
    state.progress = 0;
    show({ phase: "loading", job });
    try {
      await prepare({
        zh: state.zh,
        hotwords: entries(),
        signal,
        progress(fraction) {
          if (signal.aborted) return;
          state.progress = fraction;
          $metrix.invalidate();
        },
      });
    } catch {
      if (!signal.aborted) {
        show(
          { phase: "setup" },
          t(
            "Couldn’t load the model. Check your connection and retry.",
            "模型加载失败，请检查网络后重试。",
          ),
        );
      }
      return;
    }
    if (signal.aborted) return;
    show({ phase: "ready" });
    try {
      localStorage.setItem("prepared", "1");
    } catch {
      /* Storage may be full. */
    }
  }

  function endSession(notice: string) {
    if (!("session" in activity)) return;
    const { session } = activity;
    if ("token" in activity) {
      void $metrix.system("microphone.cancel", { token: activity.token }).catch(() => {});
    }
    if (session.target) releaseTarget(session.target);
    state.levels = [];
    show({ phase: "ready" }, notice);
  }

  function cancel(notice = "") {
    if (activity.phase === "loading") {
      activity.job.abort();
      show({ phase: "setup" });
    } else if ("session" in activity) {
      activity.session.overlay.abort();
      activity.session.controller.abort();
      state.text = "";
      endSession(notice);
    }
  }

  async function applyCorrection(words: string[], session: Session, config: Settings) {
    show({ phase: "correcting", session });
    const timeout = new AbortController();
    const timer = setTimeout(() => timeout.abort(), CORRECTION_TIMEOUT_MS);
    try {
      const signal = AbortSignal.any([timeout.signal, session.controller.signal]);
      const result = await correct(state.text, words, {
        ...aiOptions(config, signal),
        correctionPrompt: config.correctionPrompt,
        vocabulary: session.hotwords,
      });
      signal.throwIfAborted();
      state.text = result;
      return "";
    } catch {
      return t("Correction failed. Kept local text.", "纠错失败，已保留本机识别结果。");
    } finally {
      clearTimeout(timer);
    }
  }

  async function finish(session: Session, raw: string) {
    const { text, words } = matchTerms(raw, session.hotwords);
    state.text = text.trim();
    if (!state.text) return endSession(t("No speech detected.", "没有识别到语音。"));

    const config = settings();
    let notice = config.correction ? await applyCorrection(words, session, config) : "";
    if (session.controller.signal.aborted) return;

    if (session.shortcut) {
      if (config.correction) show({ phase: "finishing", session });
      const captured = !!session.target;
      const inserted = await insert(session, state);
      if (canCapture(state)) state.insertion = inserted ? "ready" : await inputStatus();
      if (session.controller.signal.aborted) return;
      if (inserted && !state.limit && !notice) {
        notice = t("Inserted into the original field", "已写入原输入框");
      }
      if (!inserted) {
        const message = insertionFailureMessage(state.insertion, captured, state.zh);
        notice = [notice, message].filter(Boolean).join(" ");
        $metrix.toast(message);
      }
      remember(inserted ? "inserted" : "unwritten");
    } else {
      remember("manual");
    }
    endSession(notice);
  }

  function stop() {
    if (activity.phase !== "listening") return;
    const { session, token } = activity;
    session.overlay.abort();
    show({ phase: "draining", session, token });
    void $metrix.system("microphone.stop", { token }).catch(() => {
      if ("token" in activity && activity.session === session) {
        cancel(t("Recording stopped unexpectedly.", "录音意外中断。"));
      }
    });
  }

  async function listen(shortcut: boolean) {
    const session: Session = {
      controller: new AbortController(),
      overlay: new AbortController(),
      hotwords: entries(),
      shortcut,
    };
    const { signal } = session.controller;
    if (state.page.kind !== "vocabulary" && state.page.kind !== "editor") {
      state.page = { kind: "home" };
    }
    state.noteQuery = undefined;
    state.text = "";
    show({ phase: "starting", session });
    try {
      // Both grants expire when the native event handler returns.
      const target = shortcut && canCapture(state) ? capture(session) : undefined;
      const token = await $metrix.system("microphone.start");
      if (signal.aborted) {
        await $metrix.system("microphone.cancel", { token });
        return;
      }
      show({ phase: "listening", session, token });
      const text = await transcribe(state, token, session, stop);
      if (signal.aborted) return;
      show({ phase: "finishing", session });
      await target;
      if (!signal.aborted) await finish(session, text);
    } catch {
      if (signal.aborted) return;
      const notice =
        activity.phase === "starting"
          ? t(
              "Couldn’t start the microphone. Check system access.",
              "无法启动麦克风，请检查系统权限。",
            )
          : t("Dictation interrupted. Try again.", "听写已中断，请重试。");
      cancel(notice);
      if (shortcut) $metrix.toast(notice);
    }
  }

  function toggle() {
    if (activity.phase === "starting") cancel();
    else if (activity.phase === "listening") stop();
    else if (activity.phase === "ready" && state.microphone) void listen(false);
  }

  function hold(down: boolean) {
    if (!down) {
      if (!("session" in activity) || !activity.session.shortcut) return;
      if (activity.phase === "starting") cancel();
      else stop();
      return;
    }
    if ("session" in activity) return;
    if (activity.phase === "ready" && state.microphone) void listen(true);
    else {
      $metrix.toast(
        t("Open Voice Jot to check setup and microphone access.", "请在声笺检查模型和麦克风权限。"),
      );
    }
  }

  return {
    get phase() {
      return activity.phase === "draining" ? "finishing" : activity.phase;
    },
    get holding() {
      return "session" in activity && activity.session.shortcut;
    },
    warm,
    hold,
    toggle,
    cancel,
    interrupt(token?: string) {
      if ("session" in activity && (!token || ("token" in activity && token === activity.token))) {
        cancel(t("Recording interrupted.", "录音已中断。"));
      }
    },
  };
}
