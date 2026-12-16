import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { sha256 } from "https://esm.sh/hash-wasm@4.12.0/dist/sha256.umd.min.js?bundle&target=es2022";
import { afterEach, beforeEach, test, vi } from "vite-plus/test";
import { loadAssets } from "../src/assets.ts";

vi.mock("https://esm.sh/hash-wasm@4.12.0/dist/sha256.umd.min.js?bundle&target=es2022", () => ({
  sha256: vi.fn<(bytes: Uint8Array) => Promise<string>>(),
}));

vi.mock("../src/assets-sources.ts", async (original) => {
  const sources = await original<typeof import("../src/assets-sources.ts")>();
  const model = new Uint8Array(2571).fill(2);
  return {
    ...sources,
    shardSize: 512,
    wasm: { ...sources.wasm, size: 4, hash: createHash("sha256").update("wasm").digest("hex") },
    model: {
      ...sources.model,
      size: model.length,
      hash: createHash("sha256").update(model).digest("hex"),
    },
  };
});

const metadata = JSON.stringify({
  files: [
    { filename: "/decoder.onnx", start: 0, end: 11309084 },
    { filename: "/encoder.onnx", start: 11309084, end: 166587725 },
    { filename: "/joiner.onnx", start: 166587725, end: 169169147 },
    { filename: "/tokens.txt", start: 169169147, end: 169227953 },
  ],
  remote_package_size: 169227953,
});
const options = {
  zh: true,
  signal: new AbortController().signal,
  progress: vi.fn<(value: number) => void>(),
};
const request = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
const cache = new Map<string, ArrayBuffer>();
const hash = vi.mocked(sha256);

beforeEach(() => {
  vi.stubGlobal("fetch", request);
  vi.stubGlobal("caches", {
    open: () => ({
      match: async (url: string) => (cache.has(url) ? new Response(cache.get(url)) : undefined),
      put: async (url: string, response: Response) => {
        cache.set(url, await response.arrayBuffer());
      },
    }),
  });
  hash.mockImplementation(async (bytes) => createHash("sha256").update(bytes).digest("hex"));
});

afterEach(() => {
  cache.clear();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

function part(range: string, value: number) {
  const [start, end] = range.slice(6).split("-").map(Number);
  const bytes = new Uint8Array(end - start + 1).fill(value);
  return new Response(bytes, {
    status: 206,
    headers: { "Content-Range": `bytes ${start}-${end}/2571` },
  });
}

function serveModel(respond: (url: string, range: string) => Response) {
  request.mockImplementation(async (url, init) => {
    if (url.endsWith(".wasm")) return new Response("wasm");
    if (url.endsWith(".metadata")) return new Response(metadata);
    return respond(url, new Headers(init.headers).get("Range")!);
  });
}

test("restarts all six ranges on a bad mirror digest and reuses only verified data across locales", async () => {
  serveModel((url, range) => part(range, url.startsWith("https://hf-mirror.com/") ? 1 : 2));
  const { files, data } = await loadAssets(options);
  assert.equal(files[3].filename, "/tokens.txt");
  assert.deepEqual(data, new Uint8Array(2571).fill(2));
  assert.deepEqual(
    hash.mock.calls.map(([bytes]) => bytes.length),
    [2571, 2571],
  );
  const calls = request.mock.calls;
  assert.equal(
    calls[0][0],
    "https://cdn.jsdelivr.net/npm/@sherpaw/asr@0.3.0/dist/prebuilt/asr.wasm",
  );
  const path =
    "/moeru-ai/sherpaw-x-asr-zh-en-480ms-int8/resolve/d9ab70a45493b97ae76e08574fcbc5ad0c5d0039/install/bin/wasm";
  assert.equal(calls[1][0], `https://hf-mirror.com${path}/preload.js.metadata`);
  assert.equal(calls.length, 14);
  for (const [i, [url, init]] of calls.slice(2).entries()) {
    const host = i < 6 ? "hf-mirror.com" : "huggingface.co";
    const start = (i % 6) * 512;
    assert.equal(url, `https://${host}${path}/preload.data`);
    assert.equal(
      new Headers(init.headers).get("Range"),
      `bytes=${start}-${Math.min(start + 511, 2570)}`,
    );
  }
  assert.equal(cache.size, 8);
  for (const [url, blob] of cache) {
    assert.ok(blob.byteLength <= 512);
    assert.match(url, /^https:\/\/(esm\.sh|huggingface\.co)\/.+\?sha256=[a-f0-9]{64}&offset=\d+$/);
  }
  const progress = options.progress.mock.calls.map(([value]) => value);
  assert.ok(progress.length > 1);
  assert.ok(progress.every((n, i) => n >= 0 && n < 1 && (i === 0 || n > progress[i - 1])));
  hash.mockClear();
  request.mockReset();
  await loadAssets({ ...options, zh: false });
  assert.equal(request.mock.calls.length, 0);
  assert.equal(hash.mock.calls.length, 1);
});

test("rejects ignored ranges, malformed Content-Range and truncated bodies without caching them", async () => {
  for (const invalid of [
    new Response(new Uint8Array(512), { headers: { "Content-Range": "bytes 0-511/2571" } }),
    new Response(new Uint8Array(512), {
      status: 206,
      headers: { "Content-Range": "bytes 1-512/2571" },
    }),
    new Response("short", {
      status: 206,
      headers: { "Content-Range": "bytes 0-511/2571" },
    }),
  ]) {
    const hosts: string[] = [];
    serveModel((url) => {
      hosts.push(new URL(url).host);
      return hosts.length === 1 ? invalid : new Response(null, { status: 503 });
    });
    await assert.rejects(loadAssets(options), /preload.data/);
    assert.deepEqual(hosts, ["hf-mirror.com", "huggingface.co"]);
    assert.equal(cache.size, 2);
  }
  assert.equal(hash.mock.calls.length, 0);
});

test("never persists model ranges when both whole-package checks fail", async () => {
  serveModel((_, range) => part(range, 1));
  await assert.rejects(loadAssets(options), /preload.data/);
  assert.equal(hash.mock.calls.length, 2);
  assert.equal(request.mock.calls.length, 14);
  assert.equal(cache.size, 2);
});

test("can still prepare verified assets if the host cache is unavailable", async () => {
  vi.stubGlobal("caches", {
    open() {
      throw new Error("disabled");
    },
  });
  serveModel((_, range) => part(range, 2));
  const { data } = await loadAssets({ ...options, zh: false });
  assert.equal(data.length, 2571);
  assert.equal(request.mock.calls.length, 8);
  assert.ok(
    request.mock.calls.every(([url]) => /^(esm\.sh|huggingface\.co)$/.test(new URL(url).host)),
  );
});

test("checks Wasm and metadata digests, replaces corrupt cache entries and skips mirrors outside zh", async () => {
  request.mockResolvedValueOnce(new Response("fake"));
  request.mockImplementation(async (url) =>
    url.endsWith(".wasm") ? new Response("wasm") : new Response(" ".repeat(282)),
  );
  await assert.rejects(loadAssets(options), /metadata/);
  assert.deepEqual(
    request.mock.calls.map(([url]) => new URL(url).host),
    ["cdn.jsdelivr.net", "esm.sh", "hf-mirror.com", "huggingface.co"],
  );
  assert.equal(cache.size, 1);
  request.mockClear();
  cache.set([...cache.keys()][0], new TextEncoder().encode("fake").buffer);
  await assert.rejects(loadAssets({ ...options, zh: false }), /metadata/);
  assert.deepEqual(
    request.mock.calls.map(([url]) => new URL(url).host),
    ["esm.sh", "huggingface.co"],
  );
});

test("falls back once on a timeout but never on user cancellation", async () => {
  vi.useFakeTimers();
  request.mockImplementation(
    async (_, { signal }) =>
      new Promise<Response>((_, reject) => {
        signal!.addEventListener("abort", () => reject(signal!.reason));
      }),
  );
  const controller = new AbortController();
  const pending = loadAssets({ ...options, signal: controller.signal });
  await vi.advanceTimersByTimeAsync(60_000);
  assert.deepEqual(
    request.mock.calls.map(([url]) => new URL(url).host),
    ["cdn.jsdelivr.net", "esm.sh"],
  );
  controller.abort();
  await assert.rejects(pending, { name: "AbortError" });
  request.mockClear();
  const second = new AbortController();
  const canceled = loadAssets({ ...options, signal: second.signal });
  await vi.advanceTimersByTimeAsync(0);
  second.abort();
  await assert.rejects(canceled, { name: "AbortError" });
  assert.equal(request.mock.calls.length, 1);
  assert.equal(cache.size, 0);
});
