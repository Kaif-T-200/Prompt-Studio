# Prompt Improver — Software Design Specification (SDS)

**Project:** Prompt Improver Browser Extension
**Document type:** Software Design Specification (SDS) — Master Revision
**Version:** 1.0 (v1 target), architected for v2+ expansion
**Status:** Approved for implementation
**Audience:** Senior extension engineers, security reviewers, QA, product
**Related artifacts:** `docs/superpowers/specs/2026-07-12-prompt-improver-design.md`, `docs/superpowers/plans/2026-07-12-prompt-improver.md`, `docs/SDS-prompt-improver.md`

> This specification is an original, clean-room design inspired by the *capabilities* of commercial prompt-assistant extensions. It does not copy any third-party implementation. The architecture is built to be more maintainable, secure, extensible, and developable than existing products.

---

## Project Overview

**Prompt Improver** is a lightweight, framework-free, Manifest V3 (MV3) browser extension that acts as a universal AI-prompt assistant embedded directly into major AI chat websites. It detects the chat input on a supported site, injects an **"Improve"** button, and—on click—sends the user's draft to an LLM through a pluggable provider layer (default: OpenRouter) to produce a higher-quality rewrite. The improved text is written back into the input box so the user can review and manually submit.

The product is positioned as a free, privacy-respecting, and architecturally superior alternative to commercial extensions such as *Prompt Perfect*. Its defining architectural properties are:

- **Zero build step, zero runtime dependencies.** Plain ES modules loaded directly by the extension runtime.
- **Declarative site support.** Adding a new AI website is a one-object configuration change.
- **Provider abstraction.** OpenRouter is the default, but OpenAI, Anthropic, Google Gemini, Ollama, and LM Studio are first-class extensibility points behind a common interface.
- **Key isolation.** The user's API key exists only in the background service worker and is never exposed to page scripts, the DOM, logs, or errors.
- **Hostile-page resilience.** A defensive MutationObserver + event-dispatch strategy keeps the feature working across SPA navigations, DOM replacement, and framework-managed inputs.

---

## Goals

1. Provide a one-click "Improve" affordance on the prompt inputs of all major AI chat websites.
2. Rewrite prompts through a pluggable LLM provider (default OpenRouter) while preserving the user's intent.
3. Improve clarity, structure, completeness, and formatting of the draft.
4. Keep the rewritten text in the input and retain focus; the user always manually submits.
5. Never automatically send prompts.
6. Store the API key exclusively in the background service worker; never expose it to page scripts.
7. Degrade gracefully: a missing key, failed request, broken selector, or framework quirk must never break the host website.
8. Make onboarding a new AI site a one-object configuration change.
9. Make onboarding a new provider a one-module change behind a stable interface.
10. Be understandable and implementable from this document alone.

---

## Non-Goals

Explicitly **out of scope** for v1 (architecture leaves room — see *Future Architecture*):

- Automatic prompt submission ("auto-send").
- Prompt library, history, or saved templates.
- Tailored, explanatory feedback ("Explain Changes") — designed-for but not built.
- AI prompt scoring / quality grading.
- Team or cloud synchronization.
- Multi-language UI / localized copy.
- User-authored custom rewrite instructions (beyond selecting a preset style).
- Prompt analytics, telemetry, or cost tracking.
- Primary keyboard shortcuts (basic a11y keys only).
- Browser-to-browser sync of `chrome.storage`.
- Multimodal (image/audio) prompt optimization.

---

## Functional Requirements

| ID | Requirement | Priority |
|---|---|---|
| FR-1 | On a supported site, detect the prompt input using fallback selectors + semantic/ARIA hints. | P0 |
| FR-2 | Inject an "Improve" button adjacent to the input (or in a detected toolbar). | P0 |
| FR-3 | Prevent duplicate buttons (attribute marker + guard). | P0 |
| FR-4 | On click, read the input value and send it to the background worker. | P0 |
| FR-5 | Background worker calls the configured provider and returns the improved prompt. | P0 |
| FR-6 | Replace the input text with the improved prompt and retain focus. | P0 |
| FR-7 | Never auto-submit. | P0 |
| FR-8 | Settings popup stores provider, API key, model, rewrite mode, preferred style. | P0 |
| FR-9 | Detect and re-inject across SPA navigations and DOM replacement. | P0 |
| FR-10 | Support `<textarea>` and `<div contenteditable="true">` automatically. | P0 |
| FR-11 | Reject empty / whitespace prompts; warn on oversize prompts. | P1 |
| FR-12 | Show transient toast on errors and key-missing. | P1 |
| FR-13 | Loading + disabled button state with a one-in-flight request guard. | P1 |
| FR-14 | Short-lived, in-memory rewrite cache for identical requests. | P2 |
| FR-15 | Provider abstraction supporting OpenRouter, OpenAI, Anthropic, Gemini, Ollama, LM Studio. | P1 (OpenRouter in v1; others stubbed/extensible) |
| FR-16 | ARIA labels, keyboard operability, focus preservation. | P1 |

---

## Non-Functional Requirements

| ID | Requirement | Target |
|---|---|---|
| NFR-1 | Idle CPU | ≈ 0% (debounced observer; no hot loops). |
| NFR-2 | Memory | No leaks; observers and caches bounded. |
| NFR-3 | Bundle size | < 1 MB total. |
| NFR-4 | Security | Key only in background; HTTPS only; no `eval`; no `innerHTML`. |
| NFR-5 | Reliability | Survives SPA navigation, DOM replacement, framework re-renders. |
| NFR-6 | Compatibility | Chromium MV3: Chrome, Edge, Brave, Opera, Vivaldi, Arc. |
| NFR-7 | Latency | Button appears within ~1s of input render. |
| NFR-8 | Maintainability | New site = 1 config object; new provider = 1 module. |
| NFR-9 | Extensibility | Prompt-type detection and rewrite styles addable without core changes. |

---

## User Flow

```
┌──────────────┐     ┌──────────────┐     ┌─────────────────┐
│ User types   │ ──▶ │ User clicks   │ ──▶ │ Content script   │
│ draft prompt │     │ "Improve"     │     │ reads input      │
└──────────────┘     └──────────────┘     └─────────────────┘
                                                    │
                                                    ▼
                                         ┌────────────────────┐
                                         │ sendMessage → bg    │
                                         └────────────────────┘
                                                    │
                                                    ▼
                                         ┌────────────────────┐
                                         │ Background worker    │
                                         │ load provider+key   │
                                         │ → provider.rewrite()│
                                         └────────────────────┘
                                                    │
                                       ┌──────────┴───────────┐
                                       ▼                       ▼
                              ┌──────────────┐      ┌──────────────┐
                              │ Success       │      │ Failure       │
                              │ → improved    │      │ → error code  │
                              └──────────────┘      └──────────────┘
                                       │                       │
                                       ▼                       ▼
                              ┌──────────────┐      ┌──────────────┐
                              │ Replace input│      │ Toast; keep   │
                              │ + keep focus │      │ original       │
                              └──────────────┘      └──────────────┘
                                       │
                                       ▼
                              ┌──────────────┐
                              │ User reviews │
                              │ & submits    │
                              └──────────────┘
```

The extension stops after replacement. The user is the sole actor who submits.

---

## System Architecture

```
┌──────────────────────────────────────────────────────────────────┐
│ Browser (Chromium MV3)                                          │
│                                                                  │
│  ┌───────────────────────┐     ┌─────────────────────────────┐ │
│  │ Content Script          │     │ Background Service Worker    │ │
│  │ (content.js)           │ msg │ (background.js)              │ │
│  │  - DOM detection       │<──>│  - key + settings (storage) │ │
│  │  - injection           │     │  - provider registry        │ │
│  │  - input update        │     │  - rewrite orchestration     │ │
│  │  - MutationObserver    │     └────────────┬────────────────┘ │
│  └─────────┬─────────────┘                  │ provider.rewrite()  │
│            uses                              ┌───┴──────────────┐      │
│  ┌─────────▼─────────────┐               │ Provider Layer   │      │
│  │ utils.js · sites.js    │               │ (providers/*.js)│      │
│  │ (config + helpers)     │               └───┬──────────────┘      │
│  └────────────────────────┘                   │ HTTPS fetch        │
│                                             ┌─▼─────────────────┐    │
│  ┌───────────────────────┐                 │ LLM Providers      │    │
│  │ Popup (popup.html/js) │─storage─▶       │ OpenRouter/OpenAI/ │    │
│  │ settings UI            │                 │ Anthropic/Gemini/  │    │
│  └───────────────────────┘                 │ Ollama/LM Studio  │    │
│                                            └────────────────────┘    │
└──────────────────────────────────────────────────────────────────┘
```

**Trust boundaries:**

1. **Page ↔ Content script** — untrusted; content script must not trust page globals and must sanitize nothing (it never receives secrets).
2. **Content script ↔ Background** — IPC via `chrome.runtime.sendMessage`; only `{type, prompt, requestId}` leaves the page.
3. **Background ↔ Provider** — HTTPS; the API key is sent only here, in the `Authorization` header, to the configured provider endpoint.

---

## File Structure

```
ext/
├── manifest.json
├── background.js
├── content.js
├── rewrite.js                 # orchestrates validate → provider → validate → response
├── providers/
│   ├── index.js              # provider registry + factory
│   ├── base.js               # abstract Provider interface (JSDoc)
│   ├── openrouter.js         # default
│   ├── openai.js             # stub/extensible
│   ├── anthropic.js          # stub/extensible
│   ├── gemini.js             # stub/extensible
│   └── ollama.js            # stub/extensible (local)
├── utils.js                  # pure/shared DOM + event + toast helpers
├── sites.js                  # ALL website-specific configuration
├── prompts.js                # rewrite system prompts + style/prompt-type registry
├── popup.html
├── popup.js
├── styles.css
├── icons/
│   ├── icon16.png
│   ├── icon48.png
│   └── icon128.png
├── docs/
└── test/
    ├── utils.test.mjs
    ├── rewrite.test.mjs
    ├── providers.test.mjs
    └── selector-test.html
```

Every file has a single responsibility (see *Component Responsibilities* in the prior SDS; preserved here). The provider split realizes FR-15 and the *Provider Abstraction Layer* section.

---

## Manifest Design

```json
{
  "manifest_version": 3,
  "name": "Prompt Improver",
  "version": "1.0.0",
  "description": "AI prompt improvement injected into major AI chat sites. Your key stays local.",
  "permissions": ["storage", "activeTab"],
  "host_permissions": [
    "https://openrouter.ai/*",
    "https://api.openai.com/*",
    "https://api.anthropic.com/*",
    "https://generativelanguage.googleapis.com/*",
    "http://localhost/*",
    "http://127.0.0.1/*"
  ],
  "background": { "service_worker": "background.js" },
  "content_scripts": [
    {
      "matches": [
        "https://chatgpt.com/*",
        "https://claude.ai/*",
        "https://gemini.google.com/*",
        "https://www.perplexity.ai/*",
        "https://grok.com/*",
        "https://copilot.microsoft.com/*",
        "https://copilot.cloud.microsoft/*",
        "https://poe.com/*",
        "https://chat.deepseek.com/*",
        "https://www.bing.com/*",
        "https://chat.mistral.ai/*",
        "https://lechat.mistral.ai/*",
        "https://chat.qwen.ai/*",
        "https://kimi.moonshot.cn/*",
        "https://www.phind.com/*",
        "https://openwebui.com/*",
        "https://notebooklm.google.com/*",
        "https://manus.im/*"
      ],
      "js": ["content.js"],
      "run_at": "document_idle"
    }
  ],
  "action": {
    "default_popup": "popup.html",
    "default_icon": { "16": "icons/icon16.png", "48": "icons/icon48.png", "128": "icons/icon128.png" }
  },
  "icons": { "16": "icons/icon16.png", "48": "icons/icon48.png", "128": "icons/icon128.png" }
}
```

**Rationale (least privilege):**

- `storage` — persist settings.
- `activeTab` — act on the active tab only; avoids broad `<all_urls>`.
- `host_permissions` — each provider's API origin, plus localhost/127.0.0.1 for local models (Ollama/LM Studio). Only the origins the user enables are actually used at runtime (provider-selected).
- `run_at: document_idle` — the MutationObserver handles late rendering; avoids layout thrash.
- Content scripts scoped per-host; no `matches: <all_urls>`.

---

## Background Service Worker

`background.js` is an MV3 service worker (event page). Responsibilities:

1. Register a single `chrome.runtime.onMessage` listener.
2. On `{type:"improve", prompt, requestId}`:
   - Load settings: `apiKey`, `provider`, `model`, `style` from `chrome.storage.local`.
   - If no key → reply `{requestId, error:"ERR_NO_API_KEY"}`.
   - Resolve the provider via `providers/index.js` factory.
   - Create an `AbortController` (30s timeout).
   - Call `rewrite.js` orchestrator → `provider.rewrite({apiKey, model, prompt, signal, style})`.
   - Reply `{requestId, improved}` on success or `{requestId, error:<code>}` on failure.
3. Return `true` from the listener to keep the message port open for the async reply.

The worker may be suspended when idle; `chrome.storage.local` is the durable source of the key, so no in-memory key caching is required. Provider modules are stateless; instantiation per request is cheap.

---

## Content Script Architecture

`content.js` is the only component touching the page DOM. It:

1. Resolves the active site config via `findSite(location.hostname)`.
2. Loads `styles.css` once via `<link rel="stylesheet" href="chrome.runtime.getURL('styles.css')">`.
3. Starts a single `MutationObserver` rooted at `cfg.mutationRoot` (`body`), watching `childList` + `subtree`.
4. Debounces scans; on each scan, locates the input (and optional toolbar) and injects the button if absent.
5. Detects SPA navigations via a `location.href` compare (1s interval).
6. On click: reads input, guards one-in-flight, messages the background, and writes the result back.

It **does not** contain literal selectors (those live in `sites.js`), and it **does not** call provider APIs (that is the background's job).

---

## Settings Popup

`popup.html` + `popup.js`:

- **Provider** — `<select>`: OpenRouter (default), OpenAI, Anthropic, Gemini, Ollama, LM Studio. Changing it may reveal provider-specific notes (e.g., base URL for local).
- **API key** — `<input type="password">`, masked, `autocomplete="off"`.
- **Model** — `<select>` populated per provider (sensible defaults; user can override).
- **Rewrite mode** — `"replace"` (v1), plus `"preview"`, `"clipboard"` (designed-for, disabled/"soon").
- **Preferred rewrite style** — `"balanced"` (v1), plus future `"shorter"`, `"longer"`, `"moreCreative"`, `"morePrecise"` (designed-for).
- **Save** — persists to `chrome.storage.local`, inline status ("Saved.").
- Validates non-empty key before saving; inline error otherwise.
- Makes **no** network calls; **never** logs the key.

---

## Storage Design

`chrome.storage.local` (local-only; avoids syncing secrets across devices):

| Key | Type | Default | Notes |
|---|---|---|---|
| `provider` | string | `"openrouter"` | Selects provider module. |
| `apiKey` | string | `""` | Provider key; never logged. |
| `model` | string | provider default | e.g. `"openai/gpt-4o-mini"`. |
| `mode` | `"replace"\|"preview"\|"clipboard"` | `"replace"` | Only `"replace"` in v1. |
| `style` | `"balanced"\|"shorter"\|"longer"\|"moreCreative"\|"morePrecise"` | `"balanced"` | Style preset. |
| `baseUrl` | string? | provider default | For local/self-hosted (Ollama/LM Studio). |

Read: `await chrome.storage.local.get(["provider","apiKey","model","mode","style","baseUrl"])`.
Write: `await chrome.storage.local.set({...})`.

---

## OpenRouter Integration

**Endpoint:** `POST https://openrouter.ai/api/v1/chat/completions`

**Headers:**
```
Content-Type: application/json
Authorization: Bearer <OPENROUTER_API_KEY>
HTTP-Referer: https://prompt-improver.local
X-Title: Prompt Improver
```

**Request body:**
```json
{
  "model": "openai/gpt-4o-mini",
  "messages": [
    { "role": "system", "content": "<SYSTEM_PROMPT for style>" },
    { "role": "user", "content": "<USER_DRAFT>" }
  ],
  "temperature": 0.3,
  "max_tokens": 2048
}
```

**Success (200):**
```json
{
  "id": "gen-...",
  "choices": [ { "message": { "role": "assistant", "content": "<IMPROVED>" }, "finish_reason": "stop" } ],
  "usage": { "prompt_tokens": 123, "completion_tokens": 45, "total_tokens": 168 }
}
```

**Errors:** non-2xx → `ERR_NETWORK` with status. Rate-limit `429` flows through retry/error path.

---

## Provider Abstraction Layer

The extension is **not** coupled to OpenRouter. All providers implement a common interface defined in `providers/base.js`:

```js
/**
 * @typedef {Object} RewriteRequest
 * @property {string} apiKey
 * @property {string} model
 * @property {string} prompt
 * @property {AbortSignal} signal
 * @property {string} [style]
 * @property {string} [baseUrl]
 */

/**
 * @abstract
 * Common provider contract. Subclasses implement buildRequest() and parseResponse().
 */
export class Provider {
  /** @returns {string} human label */
  get label() { throw new Error("not implemented"); }

  /**
   * @param {RewriteRequest} req
   * @returns {Promise<string>} improved prompt text
   */
  async rewrite(req) { throw new Error("not implemented"); }

  // shared helpers
  _validate(req) {
    if (!req?.prompt?.trim()) throw new Error("ERR_EMPTY_PROMPT");
    if (!req?.apiKey) throw new Error("ERR_NO_API_KEY");
  }
  _parse(data) {
    const out = data?.choices?.[0]?.message?.content?.trim()
            || data?.content?.trim();
    if (typeof out !== "string" || !out) throw new Error("ERR_INVALID_RESPONSE");
    return out;
  }
}
```

`providers/index.js` registers and resolves providers:

```js
import { OpenRouterProvider } from "./openrouter.js";
import { OpenAIProvider } from "./openai.js";
import { AnthropicProvider } from "./anthropic.js";
import { GeminiProvider } from "./gemini.js";
import { OllamaProvider } from "./ollama.js";

const REGISTRY = {
  openrouter: OpenRouterProvider,
  openai: OpenAIProvider,
  anthropic: AnthropicProvider,
  gemini: GeminiProvider,
  ollama: OllamaProvider,
};

export function getProvider(id) {
  const Ctor = REGISTRY[id] || REGISTRY.openrouter;
  return new Ctor();
}

export function listProviders() {
  return Object.keys(REGISTRY).map((id) => ({ id, label: new (REGISTRY[id])().label }));
}
```

Each concrete provider overrides `rewrite()` with provider-specific URL, auth header, and request shape (e.g., Anthropic uses `x-api-key` + `anthropic-version` and a different body schema; Ollama posts to a local `/api/chat`). Adding a provider = add one module + one registry entry. **No core changes.**

---

## Rewrite Pipeline

```
prompt (string)
   │
   ▼
validateRequest()  ──fail──▶ ERR_EMPTY_PROMPT / ERR_NO_API_KEY
   │
   ▼
normalize(prompt)            // trim, collapse excessive whitespace
   │
   ▼
detectPromptType()  ──(future)──▶ selects specialized system prompt
   │
   ▼
resolveStylePrompt(style)    // balanced/shorter/longer/creative/precise
   │
   ▼
provider.rewrite({apiKey, model, prompt, signal, style})
   │
   ├─ cache check ──hit──▶ return cached improved text
   │
   ├─ buildRequest (provider-specific)
   ├─ fetch (HTTPS, AbortSignal)
   ├─ !ok ───────────────▶ throw ERR_NETWORK(<status>)
   ├─ parseResponse ─fail──▶ ERR_INVALID_RESPONSE
   └─ return improved (string)
   │
   ▼
store in cache (TTL) ──▶ return improved
```

The orchestrator lives in `rewrite.js`; it is provider-agnostic and receives an already-resolved `Provider` instance from the background.

---

## Prompt Rewrite Strategy

Centralized in `prompts.js` as versioned, customizable system prompts. Default (`balanced`):

```
You are an expert prompt engineer.
Rewrite the user's draft prompt into the highest-quality version possible.

Goals:
- Preserve the user's intent.
- Remove ambiguity.
- Improve structure, clarity, formatting, and completeness.
- Add useful context only when clearly implied.
- Never invent facts.
- Never answer the user's prompt.
- Never change the original goal.
- Keep the user's language unless translation is explicitly requested.

Output only the rewritten prompt, with no preamble, no quotes, and no commentary.
```

Style variants (designed-for, selectable in v1 popup; only `balanced` wired in v1):

| Style | System-prompt delta |
|---|---|
| `shorter` | "Make the rewritten prompt concise while preserving intent." |
| `longer` | "Expand the prompt with helpful detail and structure." |
| `moreCreative` | "Favor imaginative framing and varied phrasing." |
| `morePrecise` | "Maximize specificity, constraints, and measurable intent." |

`temperature` is lowered (0.2–0.4) to keep rewrites stable. The instruction "Output only the rewritten prompt" minimizes parsing fragility.

### Prompt-Type Detection (future)

`detectPromptType(prompt)` returns a category used to select a specialized system prompt. Categories: `coding`, `writing`, `image`, `translation`, `brainstorm`, `marketing`, `business`, `education`, `research`, `data-analysis`. Initial implementation can be a lightweight heuristic classifier (keyword/structure based) with a pluggable interface so a future LLM-based classifier can replace it without touching the pipeline. Each category maps to its own system-prompt template in `prompts.js`.

---

## Site Configuration System

All website-specific knowledge lives in `sites.js` as an array of declarative objects. **The rest of the extension is completely generic.** Adding a site = appending one object.

**Schema (v1):**

| Field | Type | Required | Description |
|---|---|---|---|
| `id` | string | yes | Stable slug, e.g. `"chatgpt"`. |
| `displayName` | string | yes | Human label. |
| `hostname` | string | yes | Exact host or suffix, e.g. `"chatgpt.com"`. |
| `enabled` | boolean | yes | Master toggle. |
| `priority` | number | yes | Higher matched first on ambiguous hosts. |
| `inputSelectors` | string[] | yes | Ordered fallback CSS selectors for the prompt input. |
| `toolbarSelectors` | string[] | no | Optional selectors for a toolbar region to host the button. |
| `sendButtonSelector` | string? | no | Reserved for future auto-send (disabled in v1). |
| `buttonPlacement` | `"after"\|"before"\|"toolbar"` | yes | Where to place the button. |
| `mutationRoot` | string | yes | Root for the MutationObserver (usually `"body"`). |
| `supportsTextarea` | boolean | yes | Declares textarea support. |
| `supportsContentEditable` | boolean | yes | Declares contenteditable support. |

**Example objects:**

```js
{
  id: "chatgpt",
  displayName: "ChatGPT",
  hostname: "chatgpt.com",
  enabled: true,
  priority: 100,
  inputSelectors: ["#prompt-textarea", "textarea", "[contenteditable='true']", "[role='textbox']"],
  toolbarSelectors: ["[data-testid='composer-footer-actions']", "form [class*='composer']"],
  buttonPlacement: "after",
  mutationRoot: "body",
  supportsTextarea: true,
  supportsContentEditable: true,
},
{
  id: "claude",
  displayName: "Claude",
  hostname: "claude.ai",
  enabled: true,
  priority: 100,
  inputSelectors: ["div[contenteditable='true']", "textarea", "[role='textbox']"],
  toolbarSelectors: ["[class*='composer'] [class*='actions']"],
  buttonPlacement: "after",
  mutationRoot: "body",
  supportsTextarea: true,
  supportsContentEditable: true,
}
```

**Resolution:** `findSite(hostname)` strips a leading `www.`, lowercases, and returns the highest-priority enabled config whose `hostname` equals or is a suffix of the page host. `toolbarSelectors` are tried first when `buttonPlacement:"toolbar"`; otherwise the button is placed relative to the input.

---

## Supported Websites

**Priority tier (must work in v1):** ChatGPT, Claude, Gemini, Perplexity, Grok, Microsoft Copilot.
**Secondary tier (best-effort in v1):** Poe, DeepSeek, Mistral, Le Chat, Qwen Chat, Kimi, Phind, Open WebUI, NotebookLM, Manus.
**Architecture:** unbounded additional sites via the schema above.

---

## DOM Detection Strategy

**Preferred selectors (robust, low breakage):**

| Prefer | Avoid |
|---|---|
| `role="textbox"`, `[contenteditable='true']`, semantic `<textarea>` | Random/generated `id`s |
| Stable `data-*` hooks (e.g. `data-testid`, `data-sentry-*` only if stable) | Framework-generated hashed class names (`_abc123`) |
| ARIA-labeled regions | Obfuscated CSS modules |

`findInput(cfg)` iterates `cfg.inputSelectors` and returns the first element that (1) matches, (2) is visible (`offsetParent !== null` or non-zero client rects), and (3) is editable. Both `<textarea>` and `<div contenteditable="true">` are acceptable. On no match → return `null` → silent no-op (graceful degradation).

---

## Injection Strategy

- Button is a real `<button type="button">` with class `pi-btn` and attribute `data-prompt-improver="1"`.
- Placement:
  - `"after"` → `input.insertAdjacentElement("afterend", btn)`.
  - `"before"` → `input.parentElement.insertBefore(btn, input)`.
  - `"toolbar"` → append into the first matched `toolbarSelectors` container (falls back to `"after"` if none found).
- Styles injected once via `<link>` to `styles.css` (extension origin, safe).
- Toast container created lazily as a singleton appended to `document.documentElement`.

---

## MutationObserver Strategy

```js
const observer = new MutationObserver(debounce(scan, 300));
observer.observe(root, { childList: true, subtree: true });
```

- `root` = `document.querySelector(cfg.mutationRoot) || document.body`.
- `scan` debounced to coalesce burst mutations.
- On each scan: if input exists and no button present → inject.
- Single observer per page load; reusing it across navigations avoids accumulation.

---

## SPA Navigation Handling

| Event | Detection | Action |
|---|---|---|
| URL change | `location.href` differs (polled every 1s) | Re-scan; inject if missing. |
| DOM replacement | MutationObserver fires | Re-scan; re-inject if removed. |
| Conversation switch / new chat | Same as above | Re-inject button removed by framework. |
| Lazy/dynamic render | Observer subtree | Inject once input appears. |

A single 1s `setInterval` comparing `location.href` complements the observer at negligible cost. Duplicate injection is prevented by the `data-prompt-improver` attribute check before every inject.

---

## Runtime State Management

| State | Location | Lifetime |
|---|---|---|
| provider/key/model/mode/style | `chrome.storage.local` | Persistent. |
| Rewrite cache | In-memory `Map` in background worker | Until worker suspends. |
| Per-button `busy` flag | Closure in `injectButton` | Per button instance. |
| `lastHref` | Module scope (content) | Per page load. |
| Observer instance | Module scope (content) | Per page load. |

No `window` globals; all state is module/closure scoped.

---

## Security Model

| Threat | Control |
|---|---|
| Key leakage to page | Key read only in `background.js`; never sent to content script. |
| Key in logs/errors | Background never logs the key; errors carry codes, not values. |
| Key in DOM | Key never written to DOM. |
| Script injection | No `eval`, no `innerHTML`, no `document.write`; `textContent` only. |
| Untrusted sender | Background validates `msg.type === "improve"` and ignores others. |
| Excessive permissions | Manifest requests minimal `storage` + `activeTab` + per-provider host origins. |
| MITM | HTTPS only; provider TLS-enforced. |
| Tab confusion | `activeTab` scopes to active tab. |

---

## Privacy Model

- No telemetry, analytics, or third-party requests beyond the selected provider.
- The draft is sent only to the chosen provider when the user clicks "Improve".
- No browsing-history permission requested or used.
- Settings persist locally; no cloud sync.
- Users clear data by removing the extension or clearing storage.
- Local providers (Ollama/LM Studio) keep prompts on-device entirely.

---

## Performance Optimization

- **Debounced observer** (~300ms) coalesces bursts.
- **Single observer per page**; no per-element listeners.
- **Visibility-gated injection**; only inject when input is visible.
- **No hot loops** except a 1s `location.href` compare (one string compare/sec).
- **Duplicate-scan short-circuit** via `data-prompt-improver`.
- **Guarded event dispatch** (`try/catch`).
- **Styles loaded once** via a single `<link>`.

---

## Accessibility

- Button: `type="button"`, `textContent="Improve"`, `aria-label="Improve prompt"`.
- Toast: `role="status"`, `aria-live="polite"`.
- Focus preserved on the input after replacement; button does not steal focus.
- Contrast: indigo `#6366f1` bg + white text ≥ 4.5:1 (WCAG AA).
- Dark/light: fixed high-contrast colors; toasts dark bg + white text (legible on both).
- Native `<button>` participates in tab order; `Enter`/`Space` activate.

---

## Browser Compatibility

| Browser | Support | Notes |
|---|---|---|
| Chrome / Edge / Brave / Opera / Vivaldi / Arc | Full | Chromium MV3. |
| Firefox | Future | MV3 support landing; `browser.*` shims may be needed. |
| Safari | Future | Requires `SafariWebExtension` wrapper. |

v1 targets Chromium MV3; avoid browser-specific APIs where practical.

---

## Logging Strategy

- **Background:** lifecycle logs only (`[pi] improve start/end`), no prompt content, no key. Never `console.log(apiKey)`.
- **Content script:** avoid logging; toast is the user channel.
- **Errors:** log *codes* only.
- Optional `DEBUG` flag (default off) gates verbose logs.

---

## Error Handling

Rules: never throw into the host page; surface failures as toast + IPC error code; always preserve the original prompt; selector misses are silent.

| Scenario | Behavior |
|---|---|
| No API key | Toast "Set your provider key in the popup."; `ERR_NO_API_KEY`. |
| Network error | Toast "Improve failed: <code>"; original untouched. |
| Timeout | Abort, restore button, toast `ERR_TIMEOUT`. |
| Invalid response | Toast `ERR_INVALID_RESPONSE`. |
| Selector miss | Silent; no injection. |
| Empty prompt | Toast `ERR_EMPTY_PROMPT`; no request. |

---

## Validation

**Request:**
```js
function validateRequest(req) {
  if (typeof req?.prompt !== "string") throw new Error("ERR_EMPTY_PROMPT");
  const t = req.prompt.trim();
  if (!t) throw new Error("ERR_EMPTY_PROMPT");
  if (t.length > MAX_CHARS) throw new Error("ERR_INVALID_RESPONSE"); // oversize guard
  if (!req?.apiKey) throw new Error("ERR_NO_API_KEY");
  return t;
}
```

**Response:** `Provider._parse` guards missing `choices`/`message.content`, non-string, and empty/whitespace results → `ERR_INVALID_RESPONSE`.

---

## Error Codes

| Code | Meaning | User-facing |
|---|---|---|
| `ERR_NO_API_KEY` | Key missing in storage. | "Set your provider key in the popup." |
| `ERR_TIMEOUT` | Request exceeded 30s / aborted. | "Improve timed out. Try again." |
| `ERR_NETWORK` | Fetch failed or non-2xx. | "Improve failed: network error." |
| `ERR_EMPTY_PROMPT` | Prompt blank/whitespace. | "Type a prompt first." |
| `ERR_SELECTOR` | No input found (content internal). | (silent) |
| `ERR_INVALID_RESPONSE` | Malformed/empty API response. | "Improve failed: bad response." |
| `ERR_UNKNOWN` | Uncaught/other. | "Improve failed." |

---

## Reliability

- **AbortController** wraps every request; 30s timeout; `clearTimeout` on settle.
- **Retry:** no retry for client/validation errors; at most **one** retry (≈800ms backoff) on network/5xx/429.
- **One-in-flight guard:** per-button `busy` flag prevents concurrent requests.
- **Request cancellation:** abort on timeout/user nav (future).
- **Rewrite cache:** short-lived in-memory `Map` keyed by `hash(prompt+model+style+provider)`, TTL 5 min; skips network on hit.
- **Graceful failure:** original prompt always preserved; button returns to idle.

---

## Testing Strategy

| Layer | Tool | What |
|---|---|---|
| Unit | `node --test` | Pure utils, rewrite orchestrator, provider parsing. |
| Integration | `node --test` (mock `fetch`/`chrome`) | Provider calls, error paths, cache. |
| Selector | `test/selector-test.html` | Validate `inputSelectors`/`toolbarSelectors` per site. |
| Mock API | `node --test` | Simulate success/timeout/429/malformed. |
| Cross-browser | Manual | Chrome/Edge/Brave/Opera/Vivaldi/Arc. |
| Performance | DevTools | Idle CPU ~0, no leaks over 20 navigations. |
| Regression | Manual + selector harness | Re-validate after site UI changes. |
| Manual | Unpacked load | Cross-site button + replacement. |

---

## Future Architecture

- **Provider expansion:** LM Studio, additional local/self-hosted endpoints via `providers/` module + registry entry.
- **Prompt-type detection:** `detectPromptType()` selecting category-specific system prompts (see *Prompt Rewrite Strategy*).
- **UI modes (designed-for):** Shorter, Longer, More Creative, More Precise, Explain Changes, Compare Versions, Copy, Accept, Reject — driven by `style` + new message types; core pipeline unchanged.
- **Plugin architecture:** `plugins/` exporting site config objects merged at load; isolates third-party risk.
- **Prompt library / history / templates.**
- **Keyboard shortcuts** and command palette.
- **Internationalization** of popup + button labels.
- **Usage/cost analytics** and automatic model fallback on rate-limit.

---

## Maintenance Strategy

- **Selector drift:** update only the affected object in `sites.js`; no logic change.
- **Monthly audit:** run `selector-test.html` across priority sites.
- **Dependency-free:** no supply-chain upkeep.
- **Single-owner files:** clear ownership for fast patches.
- **Changelog:** `CHANGELOG.md` (future) summarizing site/provider changes.
- **Provider updates:** isolated to the relevant `providers/*.js` module.

---

## Deployment Strategy

- **Chrome Web Store:** ZIP the `ext/` folder; upload; disclose "read/change data on the listed AI sites" (required for content-script host access) and emphasize the key is stored locally and sent only to the selected provider.
- **Unpacked (dev):** `chrome://extensions` → Developer mode → Load unpacked → select `ext/`.
- **Permissions disclosure:** expected and disclosed; minimal surface.
- **Versioning:** Semantic (`MAJOR.MINOR.PATCH`); `manifest.json` `version` is the source of truth. `MINOR` = new sites/providers/non-breaking features; `MAJOR` = architectural change.

---

## Success Criteria

- [ ] Loads unpacked without errors on Chrome/Edge/Brave/Opera/Vivaldi/Arc.
- [ ] "Improve" appears on all priority sites; no duplicates across navigations.
- [ ] Click replaces the input with an improved prompt; focus retained.
- [ ] React/Vue inputs update correctly (no stale value).
- [ ] No API key in DOM, logs, or content scripts.
- [ ] Errors surface as toasts; original prompt preserved.
- [ ] Empty prompt rejected with a toast.
- [ ] `node --test` passes for utils, rewrite, and providers suites.
- [ ] Idle CPU ≈ 0%; no memory leaks over 20 navigations.
- [ ] Adding a site = 1 config object; adding a provider = 1 module.

---

*End of Software Design Specification (Master Revision).*
