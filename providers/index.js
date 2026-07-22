// ponytail: provider registry + factory. Add a provider = 1 module + 1 entry.

import { OpenRouterProvider } from "./openrouter.js";
import { OpenAIProvider } from "./openai.js";
import { AnthropicProvider } from "./anthropic.js";
import { GeminiProvider } from "./gemini.js";
import { OllamaProvider } from "./ollama.js";
import { OpenCodeZenProvider } from "./opencodezen.js";

const REGISTRY = {
  openrouter: OpenRouterProvider,
  openai: OpenAIProvider,
  anthropic: AnthropicProvider,
  gemini: GeminiProvider,
  ollama: OllamaProvider,
  opencodezen: OpenCodeZenProvider,
};

/** @param {string} id @returns {Provider} */
export function getProvider(id) {
  const Ctor = REGISTRY[id] || REGISTRY.openrouter;
  return new Ctor();
}

/** @returns {{id:string,label:string}[]} */
export function listProviders() {
  return Object.keys(REGISTRY).map((id) => ({ id, label: new (REGISTRY[id])().label }));
}
