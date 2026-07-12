// ponytail: background service worker. Only place the API key is read.

import { rewritePrompt } from "./rewrite.js";

const DEFAULTS = { provider: "openrouter", model: "openai/gpt-4o-mini", style: "balanced" };
const TIMEOUT_MS = 30000;

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg || msg.type !== "improve") return false;

  (async () => {
    try {
      const s = await chrome.storage.local.get(["provider", "apiKey", "model", "style", "baseUrl"]);
      if (!s.apiKey) {
        sendResponse({ requestId: msg.requestId, error: "ERR_NO_API_KEY" });
        return;
      }
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
      const improved = await rewritePrompt({
        provider: s.provider || DEFAULTS.provider,
        apiKey: s.apiKey,
        model: s.model || DEFAULTS.model,
        style: s.style || DEFAULTS.style,
        baseUrl: s.baseUrl,
        prompt: msg.prompt,
        signal: controller.signal,
      });
      clearTimeout(timer);
      sendResponse({ requestId: msg.requestId, improved });
    } catch (err) {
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
