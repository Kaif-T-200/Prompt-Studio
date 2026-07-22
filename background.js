// ponytail: background service worker. Only place the API key is read.

import { rewritePrompt } from "./rewrite.js";
import { getProvider } from "./providers/index.js";

const DEFAULTS = { provider: "openrouter", model: "openai/gpt-4o-mini", style: "balanced", maxTokens: 1024 };
const TIMEOUT_MS = 30000;
const MODELS_TIMEOUT_MS = 15000;

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg || !["improve", "listModels", "testKey"].includes(msg.type)) {
    return false;
  }

  (async () => {
    try {
      const s = await chrome.storage.local.get(["provider", "apiKey", "model", "customModel", "style", "baseUrl", "maxTokens"]);

      if (msg.type === "testKey") {
        const providerId = msg.provider || s.provider || DEFAULTS.provider;
        const provider = getProvider(providerId);
        const apiKey = msg.apiKey !== undefined ? msg.apiKey : s.apiKey;
        const model = msg.customModel || msg.model || s.customModel || s.model || DEFAULTS.model;
        const baseUrl = msg.baseUrl !== undefined ? msg.baseUrl : s.baseUrl;

        if (provider.requiresApiKey && !apiKey) {
          sendResponse({ error: "ERR_NO_API_KEY" });
          return;
        }

        const ctrl = new AbortController();
        const t = setTimeout(() => ctrl.abort(), 20000);
        try {
          await provider.rewrite({
            apiKey,
            model,
            prompt: "test",
            style: DEFAULTS.style,
            baseUrl,
            signal: ctrl.signal,
          });
          sendResponse({ ok: true });
        } catch (e) {
          console.error("[Prompt Improver] testKey error:", e);
          sendResponse({ error: (e && (e.message || e.name)) || ("unknown:" + (e && e.toString())) });
        } finally {
          clearTimeout(t);
        }
        return;
      }

      if (msg.type === "listModels") {
        const providerId = msg.provider || s.provider || DEFAULTS.provider;
        const provider = getProvider(providerId);
        const apiKey = msg.apiKey !== undefined ? msg.apiKey : s.apiKey;
        const baseUrl = msg.baseUrl !== undefined ? msg.baseUrl : s.baseUrl;

        if (provider.requiresApiKey && !apiKey) {
          sendResponse({ error: "ERR_NO_API_KEY" });
          return;
        }

        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), MODELS_TIMEOUT_MS);
        let models;
        try {
          models = await provider.listModels({ apiKey, baseUrl, signal: controller.signal });
        } finally {
          clearTimeout(timer);
        }
        sendResponse({ models });
        return;
      }

      if (msg.type === "improve") {
        const providerId = s.provider || DEFAULTS.provider;
        const provider = getProvider(providerId);
        if (provider.requiresApiKey && !s.apiKey) {
          sendResponse({ requestId: msg.requestId, error: "ERR_NO_API_KEY" });
          return;
        }

        console.debug(
          "[Prompt Improver] improve:",
          "provider=" + providerId,
          "model=" + (s.customModel || s.model || DEFAULTS.model),
          "apiKey=" + (s.apiKey ? s.apiKey.slice(0, 6) + "…(len " + s.apiKey.length + ")" : "EMPTY")
        );

        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
        const improved = await rewritePrompt({
          provider: providerId,
          apiKey: s.apiKey,
          model: s.customModel || s.model || DEFAULTS.model,
          style: s.style || DEFAULTS.style,
          baseUrl: s.baseUrl,
          maxTokens: s.maxTokens || DEFAULTS.maxTokens,
          prompt: msg.prompt,
          signal: controller.signal,
        });
        clearTimeout(timer);

        // Save to history (fire-and-forget, never block the response)
        try {
          const h = await chrome.storage.local.get("history");
          const history = h.history || [];
          history.push({
            id: Date.now(),
            timestamp: new Date().toLocaleString(),
            provider: providerId,
            model: s.customModel || s.model || DEFAULTS.model,
            original: msg.prompt,
            improved,
          });
          // Cap history at 50 entries
          if (history.length > 50) history.splice(0, history.length - 50);
          await chrome.storage.local.set({ history });
        } catch (_) { /* never fail the response for history */ }

        sendResponse({ requestId: msg.requestId, improved });
        return;
      }
    } catch (err) {
      console.error("[Prompt Improver] request failed:", err);
      const name = (err && err.name) || "";
      const message = String((err && err.message) || "");
      const code = name === "AbortError" ? "ERR_TIMEOUT"
        : message.startsWith("ERR_") ? message
        : "ERR_UNKNOWN";
      sendResponse({ requestId: msg.requestId, error: code });
    }
  })();

  return true; // keep message channel open for async sendResponse
});
