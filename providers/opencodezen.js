// ponytail: OpenCode Zen — OpenAI-compatible gateway.

import { OpenRouterProvider } from "./openrouter.js";

export class OpenCodeZenProvider extends OpenRouterProvider {
  get label() { return "OpenCode Zen"; }
  get defaultModel() { return "deepseek-v4-flash-free"; }
  get baseUrl() { return "https://opencode.ai/zen/v1/chat/completions"; }
  get apiBase() { return "https://opencode.ai/zen/v1"; }
}
