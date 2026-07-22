import test from "node:test";
import assert from "node:assert/strict";
import { rewritePrompt } from "../rewrite.js";

function mockFetchOnce(body, opts = {}) {
  globalThis.fetch = async (url, o) => {
    if (opts.throw) throw new Error("network down");
    return {
      ok: opts.ok !== false,
      status: opts.status || 200,
      statusText: opts.statusText || "OK",
      json: async () => body,
    };
  };
}

test("rewritePrompt rejects empty prompt", async () => {
  await assert.rejects(
    () => rewritePrompt({ apiKey: "k", model: "m", prompt: "   " }),
    /ERR_EMPTY_PROMPT/
  );
});

test("rewritePrompt rejects missing key", async () => {
  await assert.rejects(
    () => rewritePrompt({ model: "m", prompt: "draft" }),
    /ERR_NO_API_KEY/
  );
});

test("rewritePrompt returns improved text on success", async () => {
  mockFetchOnce({ choices: [{ message: { content: "  improved  " } }] });
  const out = await rewritePrompt({ apiKey: "k", model: "m", prompt: "draft", provider: "openrouter" });
  assert.equal(out, "improved");
});

test("rewritePrompt throws on non-ok response", async () => {
  mockFetchOnce({}, { ok: false, status: 401, statusText: "Unauthorized" });
  await assert.rejects(
    () => rewritePrompt({ apiKey: "k", model: "m", prompt: "draft-fail", provider: "openrouter" }),
    /ERR_NETWORK/
  );
});

test("rewritePrompt throws on network error", async () => {
  mockFetchOnce({}, { throw: true });
  await assert.rejects(
    () => rewritePrompt({ apiKey: "k", model: "m", prompt: "draft-net", provider: "openrouter" }),
    /ERR_NETWORK|network/
  );
});

test("rewritePrompt caches identical requests", async () => {
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    return { ok: true, json: async () => ({ choices: [{ message: { content: "x" } }] }) };
  };
  const req = { apiKey: "k", model: "m", prompt: "same", provider: "openrouter" };
  await rewritePrompt(req);
  await rewritePrompt(req);
  assert.equal(calls, 1); // second served from cache
});

test("rewritePrompt does not reject missing key for Ollama", async () => {
  globalThis.fetch = async () => {
    return {
      ok: true,
      status: 200,
      json: async () => ({ message: { content: "ollama-improved" } }),
    };
  };
  const out = await rewritePrompt({ model: "m", prompt: "draft", provider: "ollama" });
  assert.equal(out, "ollama-improved");
});

test("rewritePrompt rejects prompt longer than 20000 chars with ERR_PROMPT_TOO_LONG", async () => {
  const longPrompt = "a".repeat(20001);
  await assert.rejects(
    () => rewritePrompt({ apiKey: "k", model: "m", prompt: longPrompt, provider: "openrouter" }),
    /ERR_PROMPT_TOO_LONG/
  );
});

