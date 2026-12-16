import { openStream, prepare } from "./asr.ts";
import type { DashboardState } from "./view-model.ts";
import type { Entry } from "./vocabulary.ts";

// Open and close address the same window across successive recordings.
let overlayTask = Promise.resolve<unknown>(undefined);

function queueOverlay(open: boolean) {
  const overlay = $metrix.overlay;
  if (!overlay) return;
  overlayTask = overlayTask
    .then(() =>
      open
        ? overlay.open({ displays: "cursor", clickThrough: true, showEscapeHint: false })
        : overlay.close(),
    )
    .catch(() => {});
}

function level(samples: Float32Array) {
  if (samples.length === 0) return 0;
  let energy = 0;
  for (const sample of samples) energy += sample * sample;
  return Math.min(1, Math.sqrt(energy / samples.length) * 8);
}

export interface Recording {
  controller: AbortController;
  shortcut: boolean;
  overlay: AbortController;
  hotwords: Entry[];
}

export async function transcribe(
  state: DashboardState,
  token: string,
  { controller, hotwords, shortcut, overlay }: Recording,
  stop: () => void,
) {
  const { signal } = controller;
  if (
    shortcut &&
    $metrix.overlay &&
    (await $metrix.caniuse("overlay.clickThrough")) &&
    !overlay.signal.aborted
  ) {
    queueOverlay(true);
    overlay.signal.addEventListener("abort", () => queueOverlay(false), { once: true });
  }
  signal.throwIfAborted();
  let stream: ReturnType<typeof openStream> | undefined;
  // Leave time to drain audio before the host's five-minute cutoff.
  const deadline = setTimeout(stop, 290_000);
  function close() {
    clearTimeout(deadline);
    stream?.close();
    overlay.abort();
  }
  signal.addEventListener("abort", close, { once: true });
  try {
    await prepare({ zh: state.zh, hotwords, signal });
    signal.throwIfAborted();
    stream = openStream();
    while (true) {
      const frame = await $metrix.system("microphone.read", { token });
      signal.throwIfAborted();
      if (!frame) return stream.finish();
      const samples = new Float32Array(frame);
      state.levels = [...state.levels.slice(-14), level(samples)];
      state.text = stream.push(samples);
      $metrix.invalidate();
    }
  } finally {
    signal.removeEventListener("abort", close);
    if (!signal.aborted) close();
  }
}
