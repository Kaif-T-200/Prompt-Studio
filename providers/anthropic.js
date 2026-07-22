// ponytail: Anthropic Messages API (different schema + headers).

import { Provider } from "./base.js";
import { buildSystem } from "../prompts.js";

export class AnthropicProvider extends Provider {
  get label() { return "Anthropic"; }
  get defaultModel() { return "claude-3-5-haiku-latest"; }
  get baseUrl() { return "https://api.anthropic.com/v1/messages"; }
  get apiBase() { return "https://api.anthropic.com/v1"; }

  // Anthropic has no public model-list API; return the known set.
  async listModels() {
    return [
      { id: "claude-3-5-haiku-latest", name: "Claude 3.5 Haiku" },
      { id: "claude-3-5-sonnet-latest", name: "Claude 3.5 Sonnet" },
      { id: "claude-3-opus-latest", name: "Claude 3 Opus" },
      { id: "claude-3-haiku-20240307", name: "Claude 3 Haiku" },
    ];
  }

  async rewrite(req) {
    this._validate(req);
    const res = await fetch(req.baseUrl || this.baseUrl, {
      method: "POST",
      signal: req.signal,
      headers: {
        "Content-Type": "application/json",
        "x-api-key": req.apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: req.model || this.defaultModel,
        max_tokens: req.maxTokens || 1024,
        system: buildSystem(req.style),
        messages: [{ role: "user", content: req.prompt.trim() }],
      }),
    });
    if (!res.ok) throw await this._httpError(res);
    const data = await res.json().catch(() => { throw new Error("ERR_INVALID_RESPONSE"); });
    this._detectError(data);
    const blocks = Array.isArray(data?.content) ? data.content : [];
    const raw = blocks
      .filter((b) => b.type === "text" || typeof b.text === "string")
      .map((b) => b.text || "")
      .join("");
    const out = raw ? raw.replace(/<think>[\s\S]*?<\/think>/gi, "").trim() : "";
    return this._assertText(out);
  }
}
