import type { AIRequestOptions } from "./correction.ts";

export interface Settings extends Partial<
  Pick<AIRequestOptions, "baseUrl" | "model" | "thinkingMode">
> {
  shortcut?: string;
  historyLimit?: number;
  correction?: boolean;
  correctionPrompt?: string;
  extractionPrompt?: string;
}

function apiKey() {
  try {
    return $metrix.secret("apiKey");
  } catch {
    return undefined;
  }
}

export function aiOptions(config: Settings, signal: AbortSignal): AIRequestOptions {
  return {
    baseUrl: config.baseUrl ?? "",
    model: config.model ?? "",
    apiKey: apiKey(),
    thinkingMode: config.thinkingMode ?? "auto",
    signal,
  };
}
