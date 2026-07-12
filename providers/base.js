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

  /** @returns {string} default model id */
  get defaultModel() { return ""; }

  /** @returns {string} default endpoint */
  get baseUrl() { throw new Error("not implemented"); }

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
    if (!req.apiKey) throw new Error("ERR_NO_API_KEY");
  }

  /** Shared OpenAI-style response parse (choices[].message.content). */
  _parseChoices(data) {
    const out = data?.choices?.[0]?.message?.content?.trim() || data?.content?.trim();
    if (typeof out !== "string" || !out) throw new Error("ERR_INVALID_RESPONSE");
    return out;
  }
}
