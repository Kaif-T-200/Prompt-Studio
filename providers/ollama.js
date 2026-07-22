// ponytail: Ollama (local). Keeps prompts on-device.

import { Provider } from "./base.js";
import { buildSystem } from "../prompts.js";

export class OllamaProvider extends Provider {
  get label() { return "Ollama (local)"; }
  get defaultModel() { return "llama3.1"; }
  get requiresApiKey() { return false; }
  get baseUrl() { return "http://127.0.0.1:11434/api/chat"; }
  get apiBase() { return "http://127.0.0.1:11434"; }

  async listModels(req) {
    const base = req?.baseUrl || this.apiBase;
    const res = await fetch(`${base}/api/tags`, { signal: req?.signal });
    if (!res.ok) throw new Error("ERR_NETWORK");
    const data = await res.json().catch(() => ({}));
    return (data.models || [])
      .map((m) => ({ id: m.name, name: m.name }))
      .filter((m) => m.id);
  }

  async rewrite(req) {
    this._validate(req);
    const res = await fetch(req.baseUrl || this.baseUrl, {
      method: "POST",
      signal: req.signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: req.model || this.defaultModel,
        stream: false,
        messages: [
          { role: "system", content: buildSystem(req.style) },
          { role: "user", content: req.prompt.trim() },
        ],
      }),
    });
    if (!res.ok) throw await this._httpError(res);
    const data = await res.json().catch(() => { throw new Error("ERR_INVALID_RESPONSE"); });
    this._detectError(data);
    let raw = data?.message?.content ?? data?.response ?? "";
    if (Array.isArray(raw)) {
      raw = raw.map((c) => (typeof c === "string" ? c : c?.text || "")).join("");
    }
    const out = typeof raw === "string" ? raw.replace(/<think>[\s\S]*?<\/think>/gi, "").trim() : "";
    return this._assertText(out);
  }
}
