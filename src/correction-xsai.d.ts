declare module "https://esm.sh/xsai@1.0.0-beta.10?bundle&target=es2022" {
  export function chat(options: {
    baseURL: string;
    model: string;
    apiKey?: string;
    extraBody?: Record<string, unknown>;
  }): (request: unknown) => Promise<unknown>;

  export function streamText(
    model: ReturnType<typeof chat>,
    options: {
      instructions: string;
      input: string;
      reasoningEffort?: "none" | "minimal" | "low";
      signal: AbortSignal;
    },
  ): AsyncIterable<{
    type: string;
    delta?: string;
    status?: string;
    error?: unknown;
  }>;
}
