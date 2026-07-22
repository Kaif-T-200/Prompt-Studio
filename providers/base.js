// ponytail: common provider contract. Subclasses implement rewrite().

/**
 * @typedef {Object} RewriteRequest
 * @property {string} apiKey
 * @property {string} model
 * @property {string} prompt
 * @property {AbortSignal} signal
 * @property {string} [style]
 * @property {string} [baseUrl]
 */

export class Provider {
  /** @returns {string} human label */
  get label() { throw new Error("not implemented"); }

  /** @returns {boolean} whether provider requires an API key */
  get requiresApiKey() { return true; }

  /** @returns {string} default model id */
  get defaultModel() { return ""; }

  /** @returns {string} default endpoint */
  get baseUrl() { throw new Error("not implemented"); }

  /** @returns {string} API root used for listing models */
  get apiBase() { throw new Error("not implemented"); }

  /** Auth headers for listing models (override per provider). */
  _authHeaders() { return { "Content-Type": "application/json" }; }

  /**
   * @param {RewriteRequest} req
   * @returns {Promise<string>} improved prompt text
   */
  async rewrite() { throw new Error("not implemented"); }

  /** Shared request validation. */
  _validate(req) {
    if (!req || typeof req.prompt !== "string" || !req.prompt.trim()) {
      throw new Error("ERR_EMPTY_PROMPT");
    }
    if (this.requiresApiKey && !req.apiKey) throw new Error("ERR_NO_API_KEY");
  }

  /** Shared OpenAI-style response parse (choices[].message.content). */
  _parseChoices(data) {
    this._detectError(data);
    let raw = data?.choices?.[0]?.message?.content ?? data?.choices?.[0]?.text ?? data?.content;

    // Handle array content format (e.g. content block arrays [{ type: 'text', text: '...' }])
    if (Array.isArray(raw)) {
      raw = raw.map((c) => (typeof c === "string" ? c : (c?.text || ""))).join("");
    } else if (typeof raw === "object" && raw !== null) {
      raw = raw.text || raw.value || String(raw);
    }

    if (typeof raw === "string") {
      // Strip reasoning / thinking blocks (e.g. <think>...</think>) if present before final answer
      raw = raw.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
    }

    return this._assertText(raw);
  }

  /** Providers sometimes return an error payload with HTTP 200. */
  _detectError(data) {
    if (data && data.error) {
      const m = typeof data.error === "string" ? data.error : (data.error.message || "provider_error");
      throw new Error(`ERR_NETWORK:${m}`);
    }
  }

  /** Final text sanity: type, non-empty, and not absurdly large. */
  _assertText(out) {
    if (typeof out !== "string" || !out.trim()) throw new Error("ERR_INVALID_RESPONSE");
    if (out.length > 100000) throw new Error("ERR_RESPONSE_TOO_LARGE");
    return out.trim();
  }

  /** Build a detailed error from a non-OK response (includes provider reason). */
  async _httpError(res) {
    let detail = "";
    try {
      const text = await res.text();
      try {
        const data = JSON.parse(text);
        const e = data && data.error;
        if (e) detail = typeof e === "string" ? e : (e.message || JSON.stringify(e));
      } catch {
        if (text && text.length < 200) detail = text.trim();
      }
    } catch { /* ignore unparseable bodies */ }
    return new Error(detail ? `ERR_NETWORK:${res.status} ${detail}` : `ERR_NETWORK:${res.status}`);
  }

  /** List models available on the provider. @param {{apiKey?:string,baseUrl?:string,signal?:AbortSignal}} req */
  async listModels(req) {
    const base = req?.baseUrl || this.apiBase;
    const res = await fetch(`${base}/models`, { headers: this._authHeaders(req), signal: req?.signal });
    if (!res.ok) throw new Error("ERR_NETWORK");
    const data = await res.json().catch(() => ({}));
    return this._normalizeModels(data);
  }

  /** Map a provider's model list into {id,name}[] for the popup. */
  _normalizeModels(data) {
    if (Array.isArray(data?.data)) {
      return data.data
        .map((m) => ({ id: m.id, name: m.name || m.id }))
        .filter((m) => m.id);
    }
    if (Array.isArray(data?.models)) {
      return data.models
        .map((m) => ({
          id: String(m.name || "").replace(/^models\//, ""),
          name: m.displayName || m.name || m.id,
        }))
        .filter((m) => m.id);
    }
    return [];
  }
}
