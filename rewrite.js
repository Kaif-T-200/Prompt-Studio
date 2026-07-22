// ponytail: provider-agnostic rewrite orchestrator + short-lived cache.

import { getProvider } from "./providers/index.js";

const MAX_CHARS = 20000;
const CACHE_TTL_MS = 5 * 60 * 1000;
const cache = new Map();

function cacheKey(req) {
  const provider = req.provider || "openrouter";
  const model = req.model || "";
  const style = req.style || "balanced";
  return provider + "|" + model + "|" + style + "|" + req.prompt;
}

export async function rewritePrompt(req) {
  const text = (req.prompt || "").trim();
  if (!text) throw new Error("ERR_EMPTY_PROMPT");

  const provider = getProvider(req.provider);
  if (provider.requiresApiKey && !req.apiKey) throw new Error("ERR_NO_API_KEY");
  if (text.length > MAX_CHARS) throw new Error("ERR_PROMPT_TOO_LONG");

  const key = cacheKey({ provider: req.provider, model: req.model, style: req.style, prompt: text });
  const hit = cache.get(key);
  if (hit && hit.expires > Date.now()) return hit.text;

  const improved = await provider.rewrite({
    apiKey: req.apiKey,
    model: req.model,
    prompt: text,
    signal: req.signal,
    style: req.style,
    baseUrl: req.baseUrl,
    maxTokens: req.maxTokens,
  });

  cache.set(key, { text: improved, expires: Date.now() + CACHE_TTL_MS });
  return improved;
}
