import { sha256 } from "https://esm.sh/hash-wasm@4.12.0/dist/sha256.umd.min.js?bundle&target=es2022";
import { type Asset, wasm, metadata, model, shardSize } from "./assets-sources.ts";

export interface AssetOptions {
  zh: boolean;
  signal: AbortSignal;
  progress?: (fraction: number) => void;
}

async function digest(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  // Metrix.Bar limits each Web Crypto input to 32 MiB. Hash the joined model in one pass.
  if (bytes.length > shardSize) return sha256(bytes);
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function download(
  url: string,
  bytes: Uint8Array,
  start: number,
  end: number,
  signal: AbortSignal,
  report: (loaded: number) => void,
) {
  const range = bytes.length > shardSize ? `${start}-${end - 1}` : "";
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 60_000);
  try {
    const requestSignal = AbortSignal.any([signal, controller.signal]);
    const response = await fetch(url, {
      headers: range ? { Range: `bytes=${range}` } : undefined,
      signal: requestSignal,
    });
    if (
      !response.body ||
      response.status !== (range ? 206 : 200) ||
      (range && response.headers.get("Content-Range") !== `bytes ${range}/${bytes.length}`)
    ) {
      throw new Error("Unexpected model response");
    }
    const reader = response.body.getReader();
    let offset = start;
    while (true) {
      const { done, value } = await reader.read();
      requestSignal.throwIfAborted();
      if (done) break;
      if (offset + value.length > end) throw new Error("Oversized model response");
      bytes.set(value, offset);
      offset += value.length;
      report(offset);
    }
    if (offset !== end) throw new Error("Incomplete model response");
  } finally {
    clearTimeout(timeout);
    controller.abort();
  }
}

async function load(
  asset: Asset,
  cache: Cache | undefined,
  { zh, signal }: AssetOptions,
  report: (loaded: number) => void,
) {
  signal.throwIfAborted();
  const bytes = new Uint8Array(asset.size);
  const parts = Array.from({ length: Math.ceil(bytes.length / shardSize) }, (_, index) => {
    const start = index * shardSize;
    const end = Math.min(start + shardSize, bytes.length);
    return { start, end, key: `${asset.origin}?sha256=${asset.hash}&offset=${start}` };
  });

  if (cache) {
    try {
      for (const { key, start, end } of parts) {
        signal.throwIfAborted();
        const data = await (await cache.match(key))?.arrayBuffer();
        signal.throwIfAborted();
        if (data?.byteLength !== end - start) break;
        bytes.set(new Uint8Array(data), start);
        report(end);
        if (end === bytes.length && (await digest(bytes)) === asset.hash) return bytes;
      }
    } catch {
      signal.throwIfAborted();
    }
  }

  for (const url of zh ? [asset.mirror, asset.origin] : [asset.origin]) {
    signal.throwIfAborted();
    try {
      for (const { start, end } of parts) {
        await download(url, bytes, start, end, signal, report);
      }
    } catch {
      signal.throwIfAborted();
      continue;
    }
    signal.throwIfAborted();
    if ((await digest(bytes)) !== asset.hash) continue;

    // The host stores one response per URL. Never persist signed redirects or unverified ranges.
    if (cache) {
      for (const { start, end, key } of parts) {
        signal.throwIfAborted();
        const response = new Response(bytes.subarray(start, end), {
          headers: { "Cache-Control": "max-age=31536000" },
        });
        await cache.put(key, response).catch(() => {});
      }
    }
    return bytes;
  }
  throw new Error(`Unable to load verified ${asset.origin.split("/").pop()}`);
}

export async function loadAssets(options: AssetOptions) {
  options.signal.throwIfAborted();
  let cache: Cache | undefined;
  try {
    cache = await caches.open("sherpaw-asr");
  } catch {
    // A disabled or unavailable cache still permits in-memory recognition.
  }
  const total = wasm.size + metadata.size + model.size;
  let percent = 0;
  function report(loaded: number) {
    const next = Math.floor((loaded / total) * 95);
    if (next <= percent) return;
    percent = next;
    options.progress?.(percent / 100);
  }
  const binary = await load(wasm, cache, options, report);
  const json = await load(metadata, cache, options, (n) => report(wasm.size + n));
  const data = await load(model, cache, options, (n) => report(wasm.size + metadata.size + n));
  options.signal.throwIfAborted();
  const { files } = JSON.parse(new TextDecoder().decode(json)) as {
    files: { filename: string; start: number; end: number }[];
  };
  return { binary, files, data };
}
