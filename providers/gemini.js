// ponytail: Google Gemini generateContent API.

import { Provider } from "./base.js";
import { buildSystem } from "../prompts.js";

export class GeminiProvider extends Provider {
  get label() { return "Google Gemini"; }
  get defaultModel() { return "gemini-1.5-flash"; }
  get baseUrl() { return "https://generativelanguage.googleapis.com/v1beta/models"; }
  get apiBase() { return "https://generativelanguage.googleapis.com"; }

  async listModels(req) {
    const base = req?.baseUrl || this.apiBase;
    const res = await fetch(
      `${base}/v1beta/models?key=${encodeURIComponent(req.apiKey || "")}`,
      { signal: req?.signal }
    );
    if (!res.ok) throw new Error("ERR_NETWORK");
    const data = await res.json().catch(() => ({}));
    return this._normalizeModels(data);
  }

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
    if (!res.ok) throw await this._httpError(res);
    const data = await res.json().catch(() => { throw new Error("ERR_INVALID_RESPONSE"); });
    this._detectError(data);

    const candidate = data?.candidates?.[0];
    if (candidate?.finishReason && !["STOP", "MAX_TOKENS"].includes(candidate.finishReason)) {
      throw new Error(`ERR_NETWORK: Gemini content blocked (${candidate.finishReason})`);
    }

    const parts = candidate?.content?.parts || [];
    const textParts = parts.map((p) => (typeof p.text === "string" ? p.text : "")).join("");

    if (!textParts && data?.promptFeedback?.blockReason) {
      throw new Error(`ERR_NETWORK: Prompt blocked by Gemini (${data.promptFeedback.blockReason})`);
    }

    const out = textParts ? textParts.replace(/<think>[\s\S]*?<\/think>/gi, "").trim() : "";
    return this._assertText(out);
  }
}
