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

test("registry lists all five providers", () => {
  const ids = listProviders().map((p) => p.id);
  for (const id of ["openrouter", "openai", "anthropic", "gemini", "ollama"]) {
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
