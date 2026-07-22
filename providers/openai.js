// ponytail: OpenAI — same chat-completions shape as OpenRouter.

import { OpenRouterProvider } from "./openrouter.js";

export class OpenAIProvider extends OpenRouterProvider {
  get label() { return "OpenAI"; }
  get defaultModel() { return "gpt-4o-mini"; }
  get baseUrl() { return "https://api.openai.com/v1/chat/completions"; }
  get apiBase() { return "https://api.openai.com/v1"; }
}
