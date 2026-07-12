// ponytail: OpenRouter (default provider). Chat-completions shape.

import { Provider } from "./base.js";
import { buildSystem } from "../prompts.js";

export class OpenRouterProvider extends Provider {
  get label() { return "OpenRouter"; }
  get defaultModel() { return "openai/gpt-4o-mini"; }
  get baseUrl() { return "https://openrouter.ai/api/v1/chat/completions"; }

  async rewrite(req) {
    this._validate(req);
    const res = await fetch(req.baseUrl || this.baseUrl, {
      method: "POST",
      signal: req.signal,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${req.apiKey}`,
        "HTTP-Referer": "https://prompt-improver.local",
        "X-Title": "Prompt Improver",
      },
      body: JSON.stringify({
        model: req.model || this.defaultModel,
        messages: [
          { role: "system", content: buildSystem(req.style) },
          { role: "user", content: req.prompt.trim() },
        ],
        temperature: 0.3,
        max_tokens: 2048,
      }),
    });
    if (!res.ok) throw new Error(`ERR_NETWORK:${res.status}`);
    const data = await res.json().catch(() => { throw new Error("ERR_INVALID_RESPONSE"); });
    return this._parseChoices(data);
  }
}
