import assert from "node:assert/strict";
import { chat, streamText } from "https://esm.sh/xsai@1.0.0-beta.10?bundle&target=es2022";
import { beforeEach, test, vi } from "vite-plus/test";
import { correct, extractTerms } from "../src/correction.ts";
import { matchTerms } from "../src/vocabulary-match.ts";
import { parseEntries } from "../src/vocabulary.ts";

vi.mock("https://esm.sh/xsai@1.0.0-beta.10?bundle&target=es2022", () => ({
  chat: vi.fn<(...args: unknown[]) => unknown>(() => async () => ({})),
  streamText: vi.fn<(...args: unknown[]) => unknown>(),
}));

const options = {
  baseUrl: "https://example.org/v1",
  model: "gpt-5.1",
  thinkingMode: "auto",
  signal: new AbortController().signal,
};
const model = vi.mocked(chat);
const stream = vi.mocked(streamText);

beforeEach(() => {
  vi.clearAllMocks();
  stream.mockImplementation(async function* (_, { input }) {
    yield { type: "text.delta", delta: input };
    yield { type: "step.end", status: "completed" };
  });
});

test("sends only the transcript and relevant spellings, with optional credentials and normalized endpoint", async () => {
  const entries = parseEntries("OpenAI | 3.5 | open ai, hiddenAlias\nPrivateTerm || ai\n秘密客户");
  const { text: input, words } = matchTerms("用open ai试试邮件 mail。", entries);
  await correct(input, words, {
    ...options,
    apiKey: " test-key ",
    model: " demo ",
    baseUrl: " https://example.org/v1/chat/completions/ ",
  });
  const request = model.mock.calls[0][0];
  assert.equal(request.baseURL, options.baseUrl);
  assert.equal(request.model, "demo");
  assert.equal(request.apiKey, "test-key");
  const [llm, prompt] = stream.mock.calls[0];
  assert.equal(llm, model.mock.results[0].value);
  assert.equal(prompt.input, "用OpenAI试试邮件 mail。");
  assert.equal(prompt.signal, options.signal);
  assert.match(prompt.instructions, /OpenAI/);
  assert.doesNotMatch(JSON.stringify(prompt), /test-key|秘密客户|hiddenAlias|PrivateTerm|3\.5/);
});

test("caps hints and excludes unrelated words, partial matches and URL contents", async () => {
  const terms = Array.from({ length: 20 }, (_, i) => "Term" + i);
  const entries = parseEntries([...terms, "Secret || cat", "Hidden || private"].join("\n"));
  const { text, words } = matchTerms(
    terms.join(" ") + " concatenate https://example.org/private",
    entries,
  );
  await correct(text, words, options);
  const { instructions } = stream.mock.calls[0][1];
  assert.equal(instructions.match(/Term\d+/g)?.length, 16);
  assert.doesNotMatch(instructions, /Secret|Hidden/);
  assert.equal(model.mock.calls[0][0].apiKey, undefined);
});

test("keeps model defaults or applies the selected thinking override before auto detection", async () => {
  const cases = [
    ["keep", undefined, undefined],
    ["reasoning_effort_none", "none", undefined],
    ["reasoning_effort_minimal", "minimal", undefined],
    ["enable_thinking_false", undefined, { enable_thinking: false }],
    ["thinking_disabled", undefined, { thinking: { type: "disabled" } }],
    ["vllm_no_think", undefined, { chat_template_kwargs: { enable_thinking: false } }],
    ["ollama_no_think", undefined, { think: false }],
  ] as const;
  for (const [thinkingMode, effort, body] of cases) {
    await correct("test", [], { ...options, thinkingMode });
    assert.equal(stream.mock.lastCall?.[1].reasoningEffort, effort, thinkingMode);
    assert.deepEqual(model.mock.lastCall?.[0].extraBody, body, thinkingMode);
  }
});

test("adapts thinking parameters to the model family and compatible server", async () => {
  const cases = [
    ["openai/gpt-5-mini", "api.openai.com", "minimal", undefined],
    ["gpt-5.1", "api.openai.com", "none", undefined],
    ["o3-mini", "api.openai.com", "low", undefined],
    ["gemini-2.5-flash", "example.org", "none", undefined],
    ["qwen/Qwen3-32B", "openrouter.ai", "none", undefined],
    ["Qwen3.5", "example.org", undefined, { enable_thinking: false }],
    [
      "Qwen3-32B",
      "192.168.1.1:8000",
      undefined,
      { chat_template_kwargs: { enable_thinking: false } },
    ],
    ["qwen3:8b", "localhost:11434", undefined, { think: false }],
    ["deepseek-r1", "[::1]:11434", undefined, { think: false }],
    ["deepseek-v3.2", "example.org", undefined, { thinking: { type: "disabled" } }],
    ["glm-4.5", "example.org", undefined, { thinking: { type: "disabled" } }],
    ["ep-custom", "ark.cn-beijing.volces.com", undefined, { thinking: { type: "disabled" } }],
    ["other", "example.org", undefined, undefined],
  ] as const;
  for (const [id, host, effort, body] of cases) {
    await correct("test", [], { ...options, model: id, baseUrl: "http://" + host + "/v1/" });
    assert.equal(stream.mock.lastCall?.[1].reasoningEffort, effort, id);
    assert.deepEqual(model.mock.lastCall?.[0].extraBody, body, id);
  }
});

test("discards reasoning events and inline thinking split across stream chunks", async () => {
  stream.mockImplementationOnce(async function* () {
    yield { type: "reasoning.delta", delta: "secret" };
    for (const delta of [
      "  <thi",
      "nk>hidden 123</th",
      "ink>\n<think>more</think>",
      "发给",
      "小明。 ",
    ]) {
      yield { type: "text.delta", delta };
    }
    yield { type: "step.end", status: "completed" };
  });
  assert.equal(await correct("发给小明", [], options), "发给小明。");
});

test("rejects empty, unfinished or failed responses and never returns partial text", async () => {
  for (const delta of [" ", "<think>secret</think>", "<think>partial", "partial</think>"]) {
    stream.mockImplementationOnce(async function* () {
      yield { type: "text.delta", delta };
    });
    await assert.rejects(correct("test", [], options));
  }
  for (const status of ["failed", "incomplete"]) {
    stream.mockImplementationOnce(async function* () {
      yield { type: "text.delta", delta: "partial" };
      yield { type: "step.end", status };
    });
    await assert.rejects(correct("test", [], options));
  }
});

test("allows punctuation changes but rejects modified numbers, URLs and recognized names", async () => {
  const input = "OpenAI 下调 -1.20% 到 ４２，见 https://example.org/a?x=1&y=2";
  const words = ["OpenAI"];
  for (const [before, after] of [
    ["-1.20%", "1.20%"],
    ["４２", "４１"],
    ["example.org", "other.org"],
    ["a?", "a#"],
    ["OpenAI", "Other"],
    ["见", "3见"],
  ]) {
    stream.mockImplementationOnce(async function* () {
      yield { type: "text.delta", delta: input.replace(before, after) };
    });
    await assert.rejects(correct(input, words, options));
  }
  stream.mockImplementationOnce(async function* () {
    yield { type: "text.delta", delta: input + "。" };
  });
  assert.equal(await correct(input, words, options), input + "。");
});

test("accepts small recognition fixes and rejects answers, rewrites and changed bare URLs", async () => {
  const reply = (delta: string) =>
    stream.mockImplementationOnce(async function* () {
      yield { type: "text.delta", delta };
      yield { type: "step.end", status: "completed" };
    });
  reply("请发给林晓枫。");
  assert.equal(await correct("请发给林晓峰", [], options), "请发给林晓枫。");
  reply("今天天气晴朗，适合出游。");
  await assert.rejects(correct("今天天气如何", [], options));
  reply("thank you");
  await assert.rejects(correct("good luck", [], options));
  reply("访问 example.org/docs");
  await assert.rejects(correct("访问 example.org/doc", [], options));
});

test("does not issue invalid or cancelled requests and discards late results", async () => {
  for (const change of [
    { model: " " },
    { baseUrl: "file:///tmp/" },
    { signal: AbortSignal.abort() },
  ]) {
    await assert.rejects(correct("test", [], { ...options, ...change }));
  }
  await assert.rejects(correct("  ", [], options));
  assert.equal(model.mock.calls.length, 0);
  const controller = new AbortController();
  stream.mockImplementationOnce(async function* () {
    yield { type: "text.delta", delta: "late" };
    controller.abort();
  });
  await assert.rejects(correct("test", [], { ...options, signal: controller.signal }), {
    name: "AbortError",
  });
});

test("reasoning models can keep their default sampling parameters", async () => {
  await correct("test", [], { ...options, model: "gpt-5-mini" });
  const request = stream.mock.lastCall?.[1];
  assert.equal(request?.reasoningEffort, "minimal");
  assert.ok(request && !("temperature" in request));
});

test("hotword suggestions send just the confirmed samples and honor the reasoning setting", async () => {
  const samples = ["明天试用声笺。", "声笺和 Metrix.Bar"];
  stream.mockImplementationOnce(async function* () {
    yield { type: "text.delta", delta: "<think>hidden</think>声笺" };
    yield { type: "step.end", status: "completed" };
  });
  assert.equal(
    await extractTerms(samples, { ...options, thinkingMode: "enable_thinking_false" }),
    "声笺",
  );
  assert.deepEqual(model.mock.calls[0][0].extraBody, { enable_thinking: false });
  const prompt = stream.mock.calls[0][1];
  assert.equal(prompt.input, JSON.stringify(samples));
  assert.match(prompt.instructions, /exact spellings/);
});

test("each multiline prompt is appended after its own rules and never crosses tasks", async () => {
  const correctionPrompt = "Keep product names in English.\n保留数字格式。";
  const extractionPrompt = "Prefer projects.\n优先收录人名。";
  const both = { ...options, correctionPrompt, extractionPrompt };
  await correct("Demo", ["Demo"], options);
  await correct("Demo", ["Demo"], { ...both, correctionPrompt: "   \n " });
  await correct("Demo", ["Demo"], both);
  await extractTerms(["Demo"], options);
  await extractTerms(["Demo"], { ...both, extractionPrompt: "  \n" });
  await extractTerms(["Demo"], both);
  const [base, blank, custom, extract, empty, personalized] = stream.mock.calls.map(
    ([, request]) => request.instructions,
  );
  assert.equal(blank, base);
  assert.equal(empty, extract);
  assert.ok(base.includes("Demo"));
  assert.equal(custom, base + "\n\n" + correctionPrompt);
  assert.equal(personalized, extract + "\n\n" + extractionPrompt);
});

test("homophones and near spellings are optional hints, never an invitation to insert unrelated words", async () => {
  const vocabulary = parseEntries(
    "星河智联 || 私密别名\n声笺\nGitHub\nMetrix\n秘密客户\nURLName\n西安\nGitLab",
  );
  const text = "星河制联想试试声间和 Githyb，GitLab https://a.example/URLNeme 先。";
  assert.equal(await correct(text, ["GitLab"], { ...options, vocabulary }), text);
  const { instructions } = stream.mock.calls[0][1];
  assert.match(instructions, /星河智联/);
  assert.match(instructions, /声笺/);
  assert.match(instructions, /GitHub/);
  assert.doesNotMatch(instructions, /私密别名|Metrix|秘密客户|URLName|西安/);
  assert.equal(instructions.match(/GitLab/g)?.length, 1);
});

test("confirmed spellings take priority within the shared budget and stay protected", async () => {
  const words = Array.from({ length: 15 }, (_, i) => "Exact" + i);
  const text = words.join(" ") + " 星河制联和 Githyb";
  const vocabulary = parseEntries("星河智联\nGitHub");
  await correct(text, words, { ...options, vocabulary });
  const { instructions } = stream.mock.calls[0][1];
  assert.match(instructions, /星河智联/);
  assert.doesNotMatch(instructions, /GitHub/);
  stream.mockImplementationOnce(async function* () {
    yield { type: "text.delta", delta: text.replace("Exact0 ", "") };
  });
  await assert.rejects(correct(text, words, { ...options, vocabulary }), /Invalid correction/);
});

test("an already confirmed hotword does not expose alternate homophones", async () => {
  await correct("产品设计", ["产品设计"], {
    ...options,
    vocabulary: parseEntries("产品设计\n产品设记"),
  });
  assert.doesNotMatch(stream.mock.calls[0][1].instructions, /产品设记/);
});
