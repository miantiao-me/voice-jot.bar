export const shardSize = 32 * 1024 * 1024;
const wasmPath = "@sherpaw/asr@0.3.0/dist/prebuilt/asr.wasm";
const modelPath =
  "moeru-ai/sherpaw-x-asr-zh-en-480ms-int8/resolve/d9ab70a45493b97ae76e08574fcbc5ad0c5d0039/install/bin/wasm";

export interface Asset {
  origin: string;
  mirror: string;
  size: number;
  hash: string;
}

export const wasm: Asset = {
  origin: `https://esm.sh/${wasmPath}`,
  mirror: `https://cdn.jsdelivr.net/npm/${wasmPath}`,
  size: 13_788_938,
  hash: "e0dbc36b03561a45a0e41d9da7f4974ceaf4c550cec5a9b8ea50cef84a2f4f43",
};
export const metadata: Asset = {
  origin: `https://huggingface.co/${modelPath}/preload.js.metadata`,
  mirror: `https://hf-mirror.com/${modelPath}/preload.js.metadata`,
  size: 282,
  hash: "40c6264433b5a2f12863921bae6953aec125124db0365f362dc67e156550a65f",
};
export const model: Asset = {
  origin: `https://huggingface.co/${modelPath}/preload.data`,
  mirror: `https://hf-mirror.com/${modelPath}/preload.data`,
  size: 169_227_953,
  hash: "3e1c128c7fdb00c18636a3e68889bd75e55bbf779a5a980a1d08b1ec1d098c2a",
};
