declare module "https://esm.sh/@sherpaw/asr@0.3.0/dist/asr-B3QtWJoU.js?bundle&target=es2022" {
  export interface ASRModule {
    FS_createDataFile(
      parent: string,
      name: string,
      data: Uint8Array,
      readable: boolean,
      writable: boolean,
      canOwn: boolean,
    ): void;
  }

  export default function createModule(options: {
    instantiateWasm(
      this: void,
      imports: WebAssembly.Imports,
      receive: (instance: WebAssembly.Instance, module: WebAssembly.Module) => void,
    ): WebAssembly.Exports;
  }): Promise<ASRModule>;
}

declare module "https://esm.sh/@sherpaw/asr@0.3.0?bundle&target=es2022" {
  import type { ASRModule } from "https://esm.sh/@sherpaw/asr@0.3.0/dist/asr-B3QtWJoU.js?bundle&target=es2022";

  interface OnlineStream {
    handle: number | null;
    acceptWaveform(sampleRate: number, samples: Float32Array): void;
    inputFinished(): void;
    free(): void;
  }

  export interface OnlineRecognizer {
    createStream(): OnlineStream;
    isReady(stream: OnlineStream): boolean;
    decode(stream: OnlineStream): void;
    getResult(stream: OnlineStream): { text: string };
    isEndpoint(stream: OnlineStream): boolean;
    reset(stream: OnlineStream): void;
    free(): void;
  }

  export function createOnlineRecognizer(
    module: ASRModule,
    config: {
      modelConfig: { debug: number; modelingUnit: string };
      decodingMethod: string;
      hotwordsBuf: string;
      hotwordsBufSize: number;
    },
  ): OnlineRecognizer;
}

declare module "https://esm.sh/hash-wasm@4.12.0/dist/sha256.umd.min.js?bundle&target=es2022" {
  export function sha256(data: Uint8Array): Promise<string>;
}
