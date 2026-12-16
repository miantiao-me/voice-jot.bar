import assert from "node:assert/strict";
import { createOnlineRecognizer } from "https://esm.sh/@sherpaw/asr@0.3.0?bundle&target=es2022";
import createModule from "https://esm.sh/@sherpaw/asr@0.3.0/dist/asr-B3QtWJoU.js?bundle&target=es2022";
import { beforeEach, test, vi } from "vite-plus/test";
import { loadAssets } from "../src/assets.ts";

vi.mock("https://esm.sh/@sherpaw/asr@0.3.0?bundle&target=es2022", () => ({
  createOnlineRecognizer: vi.fn<(...args: unknown[]) => unknown>(),
}));
vi.mock("https://esm.sh/@sherpaw/asr@0.3.0/dist/asr-B3QtWJoU.js?bundle&target=es2022", () => ({
  default: vi.fn<(...args: unknown[]) => unknown>(),
}));
vi.mock("../src/assets.ts", () => ({ loadAssets: vi.fn<(...args: unknown[]) => unknown>() }));

const data = new TextEncoder().encode("abc▁星 15\n▁河 16\n▁the 17\n▁， 18\n▁星河 19\n");
const assets = {
  binary: new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0]),
  data,
  files: [
    { filename: "/encoder.onnx", start: 0, end: 3 },
    { filename: "/tokens.txt", start: 3, end: data.length },
  ],
};
const mount = vi.fn<(dir: string, name: string, bytes: Uint8Array) => void>();
const options = {
  zh: true,
  hotwords: [{ word: "星河", weight: 2 }],
  signal: new AbortController().signal,
  progress: vi.fn<(value: number) => void>(),
};
const stream = {
  handle: 1,
  acceptWaveform: vi.fn<(sampleRate: number, samples: Float32Array) => void>(),
  inputFinished: vi.fn<() => void>(),
  free: vi.fn<() => void>(),
};
const recognizer = {
  createStream: vi.fn<() => typeof stream>(() => stream),
  isReady: vi.fn<() => boolean>(() => false),
  decode: vi.fn<() => void>(),
  getResult: vi.fn<() => { text: string }>(() => ({ text: "" })),
  isEndpoint: vi.fn<() => boolean>(() => false),
  reset: vi.fn<() => void>(),
  free: vi.fn<() => void>(),
};

beforeEach(() => {
  vi.resetModules();
  vi.resetAllMocks();
  vi.mocked(loadAssets).mockResolvedValue(assets);
  vi.mocked(createModule).mockImplementation(async ({ instantiateWasm }) => {
    const receive = vi.fn<(instance: WebAssembly.Instance, mod: WebAssembly.Module) => void>();
    instantiateWasm({}, receive);
    assert.ok(receive.mock.calls[0][0] instanceof WebAssembly.Instance);
    assert.ok(receive.mock.calls[0][1] instanceof WebAssembly.Module);
    return { FS_createDataFile: mount };
  });
  vi.mocked(createOnlineRecognizer).mockReturnValue(recognizer);
});

test("shares one runtime, patches only single Han tokens and measures hotwords in UTF-8", async () => {
  const { prepare, openStream } = await import("../src/asr.ts");
  assert.throws(openStream, /not ready/);
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  try {
    await Promise.all([
      prepare({
        ...options,
        hotwords: ["星河", "星河A", "星海", "星\n河"].map((word) => ({ word, weight: 2 })),
      }),
      prepare({ ...options, zh: false }),
    ]);
    assert.equal(warn.mock.calls.length, 1);
    assert.doesNotMatch(String(warn.mock.calls), /星/);
  } finally {
    warn.mockRestore();
  }
  assert.equal(mount.mock.calls.length, 2);
  assert.equal(new TextDecoder().decode(mount.mock.calls[0][2]), "abc");
  assert.equal(
    new TextDecoder().decode(mount.mock.calls[1][2]),
    "星 15\n河 16\n▁the 17\n▁， 18\n▁星河 19\n",
  );
  assert.match(new TextDecoder().decode(data), /▁星 15/);
  const calls = vi.mocked(createOnlineRecognizer).mock.calls;
  assert.equal(calls.length, 1);
  assert.equal(calls[0][1].decodingMethod, "modified_beam_search");
  assert.equal(calls[0][1].hotwordsBuf, "星河 :2");
  assert.equal(calls[0][1].hotwordsBufSize, 9);
  await prepare({ ...options, hotwords: [{ word: "星河", weight: 3.5 }] });
  await prepare({ ...options, hotwords: [] });
  assert.deepEqual(
    calls.map(([, config]) => config.hotwordsBuf),
    ["星河 :2", "星河 :3.5", ""],
  );
  assert.equal(recognizer.free.mock.calls.length, 2);
  assert.equal(vi.mocked(loadAssets).mock.calls.length, 1);
  assert.equal(vi.mocked(createModule).mock.calls.length, 1);
  assert.equal(options.progress.mock.lastCall?.[0], 1);
});

test("drains every ready frame, keeps endpoint text and flushes the tail just once", async () => {
  const { prepare, openStream } = await import("../src/asr.ts");
  await prepare(options);
  const session = openStream();
  recognizer.isReady.mockReturnValueOnce(true).mockReturnValueOnce(true);
  recognizer.isEndpoint.mockReturnValueOnce(true);
  recognizer.getResult
    .mockReturnValueOnce({ text: "你好，" })
    .mockReturnValueOnce({ text: "星河" });
  const audio = new Float32Array([0.5, -0.5]);
  assert.equal(session.push(audio), "你好，");
  assert.equal(recognizer.decode.mock.calls.length, 2);
  assert.equal(recognizer.reset.mock.calls.length, 1);
  assert.equal(session.finish(), "你好，星河");
  assert.equal(session.finish(), "你好，星河");
  session.close();
  assert.deepEqual(stream.acceptWaveform.mock.calls, [
    [16000, audio],
    [16000, new Float32Array(16000)],
  ]);
  assert.equal(stream.inputFinished.mock.calls.length, 1);
  assert.equal(stream.free.mock.calls.length, 1);
  assert.throws(() => session.push(audio), /closed/);
  assert.equal(openStream().finish(), "");
  assert.equal(recognizer.createStream.mock.calls.length, 2);
});

test("protects an active stream from reconfiguration and frees it when canceled", async () => {
  const { prepare, openStream } = await import("../src/asr.ts");
  await prepare(options);
  const active = openStream();
  await assert.rejects(prepare({ ...options, hotwords: [] }), /active/);
  assert.equal(recognizer.free.mock.calls.length, 0);
  active.close();
  active.close();
  assert.equal(stream.free.mock.calls.length, 1);
  assert.equal(stream.inputFinished.mock.calls.length, 0);
  await prepare({ ...options, hotwords: [] });
  assert.equal(recognizer.free.mock.calls.length, 1);
});

test("retries failed downloads and keeps an initialized module across cancellation", async () => {
  const { prepare, openStream } = await import("../src/asr.ts");
  vi.mocked(loadAssets).mockRejectedValueOnce(new Error("offline"));
  await assert.rejects(prepare(options), /offline/);
  const controller = new AbortController();
  vi.mocked(createModule).mockImplementationOnce(async () => {
    controller.abort();
    return { FS_createDataFile: mount };
  });
  await assert.rejects(prepare({ ...options, signal: controller.signal }), { name: "AbortError" });
  assert.throws(openStream, /not ready/);
  await prepare(options);
  assert.equal(vi.mocked(loadAssets).mock.calls.length, 2);
  assert.equal(vi.mocked(createModule).mock.calls.length, 1);
  assert.equal(vi.mocked(createOnlineRecognizer).mock.calls.length, 1);
});

test("recovers from startup failures and retries a failed recognizer on the same module", async () => {
  const { prepare, openStream } = await import("../src/asr.ts");
  vi.mocked(createModule).mockRejectedValueOnce(new Error("factory failed"));
  await assert.rejects(prepare(options), /factory failed/);
  await prepare(options);
  vi.mocked(createOnlineRecognizer).mockImplementationOnce(() => {
    throw new Error("recognizer failed");
  });
  await assert.rejects(prepare({ ...options, hotwords: [] }), /recognizer failed/);
  assert.throws(openStream, /not ready/);
  await prepare(options);
  assert.equal(vi.mocked(createModule).mock.calls.length, 2);
  assert.equal(recognizer.free.mock.calls.length, 1);
  openStream().close();
});
