// ponytail: Ollama (local). Keeps prompts on-device.

import { Provider } from "./base.js";
import { buildSystem } from "../prompts.js";

export class OllamaProvider extends Provider {
  get label() { return "Ollama (local)"; }
  get defaultModel() { return "llama3.1"; }
  get baseUrl() { return "http://127.0.0.1:11434/api/chat"; }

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
    if (!res.ok) throw new Error(`ERR_NETWORK:${res.status}`);
    const data = await res.json().catch(() => { throw new Error("ERR_INVALID_RESPONSE"); });
    const out = data?.message?.content?.trim();
    if (typeof out !== "string" || !out) throw new Error("ERR_INVALID_RESPONSE");
    return out;
  }
}
