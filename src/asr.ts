import {
  createOnlineRecognizer,
  type OnlineRecognizer,
} from "https://esm.sh/@sherpaw/asr@0.3.0?bundle&target=es2022";
import createModule from "https://esm.sh/@sherpaw/asr@0.3.0/dist/asr-B3QtWJoU.js?bundle&target=es2022";
import { loadAssets, type AssetOptions } from "./assets.ts";
import type { Entry } from "./vocabulary.ts";

interface PrepareOptions extends AssetOptions {
  hotwords: Pick<Entry, "word" | "weight">[];
}

const sampleRate = 16_000;
const tail = new Float32Array(sampleRate);
let runtime: Awaited<ReturnType<typeof initialize>> | undefined;
let engine: { hotwords: string; recognizer: OnlineRecognizer } | undefined;
let streams = 0;
let pending = Promise.resolve();

async function initialize({ binary, data, files }: Awaited<ReturnType<typeof loadAssets>>) {
  const wasm = await WebAssembly.compile(binary);
  const module = await createModule({
    instantiateWasm(imports, receive) {
      const instance = new WebAssembly.Instance(wasm, imports);
      receive(instance, wasm);
      return instance.exports;
    },
  });
  const characters = new Set<string>();
  for (const { filename, start, end } of files) {
    let contents = data.subarray(start, end);
    if (filename === "/tokens.txt") {
      // X-ASR prefixes individual Han characters with a word boundary, but cjkchar looks up bare characters.
      const tokens = new TextDecoder()
        .decode(contents)
        .replace(/^▁([\u3400-\u4dbf\u4e00-\u9fff]) (?=\d+$)/gm, (_, char: string) => {
          characters.add(char);
          return `${char} `;
        });
      contents = new TextEncoder().encode(tokens);
    }
    module.FS_createDataFile("/", filename.slice(1), contents, true, false, true);
  }
  return { module, characters };
}

function encodeHotwords(entries: PrepareOptions["hotwords"], characters: Set<string>) {
  const lines = [];
  let missing = 0;
  for (const { word, weight } of entries) {
    if (!word || !Number.isFinite(weight) || weight <= 0) continue;
    if (Array.from(word).every((char) => characters.has(char))) {
      lines.push(`${word} :${weight}`);
    } else if (/^\p{Script=Han}+$/u.test(word)) missing++;
  }

  if (missing) console.warn(`Skipped ${missing} Chinese hotword(s) outside the model vocabulary.`);
  return lines.join("\n");
}

async function warm(options: PrepareOptions) {
  const { signal, progress } = options;
  signal.throwIfAborted();
  if (!runtime) {
    progress?.(0);
    const assets = await loadAssets(options);
    signal.throwIfAborted();
    // Once allocated, the Wasm table stays charged to this Worker even after cancellation.
    runtime = await initialize(assets);
  }
  signal.throwIfAborted();
  const { module, characters } = runtime;
  const hotwords = encodeHotwords(options.hotwords, characters);
  if (engine?.hotwords !== hotwords) {
    if (streams) throw new Error("Close active streams before changing hotwords");
    engine?.recognizer.free();
    engine = undefined;
    const recognizer = createOnlineRecognizer(module, {
      modelConfig: { debug: 0, modelingUnit: "cjkchar" },
      decodingMethod: "modified_beam_search",
      hotwordsBuf: hotwords,
      hotwordsBufSize: new TextEncoder().encode(hotwords).length,
    });
    engine = { hotwords, recognizer };
  }
  progress?.(1);
}

export async function prepare(options: PrepareOptions): Promise<void> {
  options.signal.throwIfAborted();
  const job = pending.then(() => warm(options));
  pending = job.catch(() => {});
  return job;
}

export function openStream() {
  if (!engine) throw new Error("The recognizer is not ready");
  const { recognizer } = engine;
  const stream = recognizer.createStream();
  if (!stream.handle) throw new Error("Cannot create a recognition stream");
  streams++;
  let closed = false;
  let committed = "";
  let result: string | undefined;

  function decode(final: boolean) {
    while (recognizer.isReady(stream)) recognizer.decode(stream);
    const partial = recognizer.getResult(stream).text.trim();
    const separator = /[a-z0-9.!?]$/i.test(committed) && /^[a-z0-9]/i.test(partial) ? " " : "";
    const text = committed + separator + partial;
    if (!final && recognizer.isEndpoint(stream)) {
      committed = text;
      recognizer.reset(stream);
    }
    return text;
  }

  function close() {
    if (closed) return;
    closed = true;
    streams--;
    stream.free();
  }

  return {
    push(samples: Float32Array): string {
      if (closed) throw new Error("The recognition stream is closed");
      stream.acceptWaveform(sampleRate, samples);
      return decode(false);
    },
    finish(): string {
      if (result !== undefined) return result;
      if (closed) throw new Error("The recognition stream is closed");
      try {
        stream.acceptWaveform(sampleRate, tail);
        stream.inputFinished();
        result = decode(true);
        return result;
      } finally {
        close();
      }
    },
    close,
  };
}
