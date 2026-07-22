import test from "node:test";
import assert from "node:assert/strict";
import { getProvider, listProviders } from "../providers/index.js";

function mockFetchOnce(body, opts = {}) {
  globalThis.fetch = async () => {
    if (opts.throw) throw new Error("network down");
    return {
      ok: opts.ok !== false,
      status: opts.status || 200,
      json: async () => body,
    };
  };
}

test("registry lists all six providers", () => {
  const ids = listProviders().map((p) => p.id);
  for (const id of ["openrouter", "openai", "anthropic", "gemini", "ollama", "opencodezen"]) {
    assert.ok(ids.includes(id), `missing ${id}`);
  }
});

test("getProvider falls back to openrouter for unknown id", () => {
  assert.equal(getProvider("nope").label, "OpenRouter");
});

test("OpenRouter provider parses choices", async () => {
  mockFetchOnce({ choices: [{ message: { content: "ok" } }] });
  const out = await getProvider("openrouter").rewrite({ apiKey: "k", prompt: "x" });
  assert.equal(out, "ok");
});

test("OpenCode Zen provider parses choices", async () => {
  mockFetchOnce({ choices: [{ message: { content: "zen-ok" } }] });
  const out = await getProvider("opencodezen").rewrite({ apiKey: "k", prompt: "x" });
  assert.equal(out, "zen-ok");
});

test("OpenAI provider parses choices", async () => {
  mockFetchOnce({ choices: [{ message: { content: "oa" } }] });
  const out = await getProvider("openai").rewrite({ apiKey: "k", prompt: "x" });
  assert.equal(out, "oa");
});

test("Anthropic provider parses content[0].text", async () => {
  mockFetchOnce({ content: [{ type: "text", text: "an" }] });
  const out = await getProvider("anthropic").rewrite({ apiKey: "k", prompt: "x" });
  assert.equal(out, "an");
});

test("Gemini provider parses candidates content parts", async () => {
  mockFetchOnce({ candidates: [{ content: { parts: [{ text: "gm" }] } }] });
  const out = await getProvider("gemini").rewrite({ apiKey: "k", prompt: "x" });
  assert.equal(out, "gm");
});

test("Ollama provider parses message.content", async () => {
  mockFetchOnce({ message: { content: "ol" } });
  const out = await getProvider("ollama").rewrite({ apiKey: "k", prompt: "x" });
  assert.equal(out, "ol");
});

test("providers throw ERR_NO_API_KEY without key", async () => {
  await assert.rejects(
    () => getProvider("openrouter").rewrite({ prompt: "x" }),
    /ERR_NO_API_KEY/
  );
});

test("OpenRouter listModels normalizes {data:[]}", async () => {
  mockFetchOnce({ data: [{ id: "openai/gpt-4o", name: "GPT-4o" }, { id: "x" }] });
  const models = await getProvider("openrouter").listModels({ apiKey: "k" });
  assert.deepEqual(models, [
    { id: "openai/gpt-4o", name: "GPT-4o" },
    { id: "x", name: "x" },
  ]);
});

test("Gemini listModels normalizes {models:[]}", async () => {
  mockFetchOnce({ models: [{ name: "models/gemini-1.5-pro", displayName: "Gemini 1.5 Pro" }] });
  const models = await getProvider("gemini").listModels({ apiKey: "k" });
  assert.deepEqual(models, [{ id: "gemini-1.5-pro", name: "Gemini 1.5 Pro" }]);
});

test("Ollama listModels normalizes tags", async () => {
  mockFetchOnce({ models: [{ name: "llama3.1" }, { name: "mistral" }] });
  const models = await getProvider("ollama").listModels({});
  assert.deepEqual(models, [
    { id: "llama3.1", name: "llama3.1" },
    { id: "mistral", name: "mistral" },
  ]);
});

test("Anthropic listModels returns static known set", async () => {
  const models = await getProvider("anthropic").listModels({});
  assert.ok(models.some((m) => m.id === "claude-3-5-sonnet-latest"));
});

test("OpenRouter strips <think> reasoning blocks from output", async () => {
  mockFetchOnce({ choices: [{ message: { content: "<think>internal thoughts</think>\n\nFinal Answer" } }] });
  const out = await getProvider("openrouter").rewrite({ apiKey: "k", prompt: "x" });
  assert.equal(out, "Final Answer");
});

test("OpenRouter parses array content blocks", async () => {
  mockFetchOnce({ choices: [{ message: { content: [{ type: "text", text: "part1 " }, { type: "text", text: "part2" }] } }] });
  const out = await getProvider("openrouter").rewrite({ apiKey: "k", prompt: "x" });
  assert.equal(out, "part1 part2");
});

test("Gemini parses multi-part content", async () => {
  mockFetchOnce({ candidates: [{ content: { parts: [{ text: "Hello " }, { text: "World" }] } }] });
  const out = await getProvider("gemini").rewrite({ apiKey: "k", prompt: "x" });
  assert.equal(out, "Hello World");
});

test("Gemini throws error on safety block", async () => {
  mockFetchOnce({ candidates: [{ finishReason: "SAFETY" }] });
  await assert.rejects(
    () => getProvider("gemini").rewrite({ apiKey: "k", prompt: "x" }),
    /Gemini content blocked \(SAFETY\)/
  );
});

