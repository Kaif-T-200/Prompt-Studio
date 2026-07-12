// ponytail: Anthropic Messages API (different schema + headers).

import { Provider } from "./base.js";
import { buildSystem } from "../prompts.js";

export class AnthropicProvider extends Provider {
  get label() { return "Anthropic"; }
  get defaultModel() { return "claude-3-5-haiku-latest"; }
  get baseUrl() { return "https://api.anthropic.com/v1/messages"; }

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
        max_tokens: 2048,
        system: buildSystem(req.style),
        messages: [{ role: "user", content: req.prompt.trim() }],
      }),
    });
    if (!res.ok) throw new Error(`ERR_NETWORK:${res.status}`);
    const data = await res.json().catch(() => { throw new Error("ERR_INVALID_RESPONSE"); });
    const out = data?.content?.[0]?.text?.trim();
    if (typeof out !== "string" || !out) throw new Error("ERR_INVALID_RESPONSE");
    return out;
  }
}
