// ponytail: Google Gemini generateContent API.

import { Provider } from "./base.js";
import { buildSystem } from "../prompts.js";

export class GeminiProvider extends Provider {
  get label() { return "Google Gemini"; }
  get defaultModel() { return "gemini-1.5-flash"; }
  get baseUrl() { return "https://generativelanguage.googleapis.com/v1beta/models"; }

  async rewrite(req) {
    this._validate(req);
    const model = encodeURIComponent(req.model || this.defaultModel);
    const url = `${req.baseUrl || this.baseUrl}/${model}:generateContent?key=${encodeURIComponent(req.apiKey)}`;
    const res = await fetch(url, {
      method: "POST",
      signal: req.signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: buildSystem(req.style) }] },
        contents: [{ role: "user", parts: [{ text: req.prompt.trim() }] }],
      }),
    });
    if (!res.ok) throw new Error(`ERR_NETWORK:${res.status}`);
    const data = await res.json().catch(() => { throw new Error("ERR_INVALID_RESPONSE"); });
    const out = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    if (typeof out !== "string" || !out) throw new Error("ERR_INVALID_RESPONSE");
    return out;
  }
}
