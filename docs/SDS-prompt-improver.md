# Prompt Improver — Software Design Specification (SDS)

**Project:** Prompt Improver Browser Extension
**Document type:** Software Design Specification (SDS)
**Version:** 1.0 (v1 target)
**Status:** Approved for implementation
**Audience:** Extension engineers, reviewers, QA
**Related artifacts:** `docs/superpowers/specs/2026-07-12-prompt-improver-design.md`, `docs/superpowers/plans/2026-07-12-prompt-improver.md`

---

## 1. Project Overview

The **Prompt Improver** is a lightweight, framework-free, Manifest V3 (MV3) browser extension that improves a user's draft prompt before it is submitted to an AI chatbot. It injects an **"Improve"** button directly alongside the chat input box on supported AI websites. When the user clicks the button, the extension reads the current draft, forwards it to the OpenRouter API (which proxies one of many LLMs), receives a rewritten, higher-quality version of the prompt, and replaces the input contents so the user can review and manually submit it.

The product is positioned as a free, privacy-respecting, and more maintainable alternative to commercial extensions such as *Prompt Perfect*. It is designed so that supporting an additional AI website requires editing only a single declarative configuration object.

The extension is intentionally minimal: no UI framework, no bundler, no build step, and no third-party runtime dependencies. All logic is plain ES modules loaded directly by the browser's extension runtime.

---

## 2. Goals

1. Provide a one-click "Improve" affordance on the input boxes of major AI chat websites.
2. Rewrite prompts using a state-of-the-art LLM through the OpenRouter gateway.
3. Preserve the user's original intent while improving clarity, structure, completeness, and formatting.
4. Keep the rewritten text in the input box and retain focus so the user retains full control.
5. Never automatically submit prompts; the user always reviews before sending.
6. Store the user's API key exclusively in the background service worker; never expose it to page scripts.
7. Degrade gracefully: a missing key, a failed request, or a broken selector must never break the host website.
8. Make onboarding a new AI site a one-object configuration change.

---

## 3. Non-Goals

The following are explicitly **out of scope** for v1 and are not built in this release:

- Automatic prompt submission ("auto-send").
- A prompt library, history, or saved templates.
- Tailored, explanatory feedback about *why* a prompt was changed.
- AI prompt scoring or quality grading.
- Team or cloud synchronization of settings/prompts.
- Multi-language UI or localized copy.
- User-authored custom rewrite instructions or styles.
- Prompt analytics or telemetry.
- Keyboard快捷键 (shortcuts) as a primary feature (basic accessibility keys only).
- Browser-to-browser sync of `chrome.storage`.
- Image-, audio-, or multimodal-prompt optimization.

These are deferred to future versions (see §5, §70).

---

## 4. Scope (v1)

**In scope:**

- MV3 extension skeleton: `manifest.json`, background service worker, content script, popup settings, styles, icons.
- `sites.js` configuration for the priority and secondary site list (§20).
- Input detection for `<textarea>` and `<div contenteditable="true">`.
- MutationObserver-driven injection that survives SPA navigation and DOM replacement.
- Duplicate-injection prevention via a `data-prompt-improver` marker attribute.
- "Improve" button with idle/loading/disabled states and a one-in-flight request guard.
- Rewrite pipeline calling OpenRouter `chat/completions` with a curated system prompt.
- Settings popup persisting API key, model, and rewrite mode via `chrome.storage.local`.
- Replacement of input text with proper framework-compatible event dispatch (React/Vue aware).
- Error handling with defined error codes (§41), timeouts, and graceful cancellation.
- A short-lived, in-memory rewrite cache (§46).
- Unit tests for pure logic, mock-API integration tests, and a manual selector harness.

**Out of scope (see §3).**

---

## 5. Future Scope

Architecture leaves explicit room for:

- Prompt scoring and tailored explanations.
- Prompt-type detection (coding, writing, image, research, etc.) selecting a specialized system prompt.
- Prompt library, history, and templates.
- Additional rewrite modes (preview panel, copy-to-clipboard, insert-below).
- Provider abstraction supporting direct OpenAI/Anthropic/Google endpoints.
- Plugin architecture for community site adapters.
- Keyboard shortcuts and command palette.
- Internationalization (i18n) of the popup and button labels.
- Usage analytics and cost estimation.
- Automatic model fallback on rate-limit/error.

---

## 6. Design Philosophy

| Principle | Rationale |
|---|---|
| Vanilla JavaScript (ES modules) | Zero build, zero deps, instantly readable source. |
| Manifest V3 | Modern, secure, required by Chrome Web Store. |
| No UI framework | One button + a popup does not justify React/Vue weight. |
| No bundler / build step | Reduces supply-chain surface; simplifies contribution. |
| Small modular files | Single responsibility; easy review and maintenance. |
| Defensive programming | Host pages are hostile, changing, and out of our control. |
| Secure by default | Key isolation, HTTPS-only, no `eval`, no `innerHTML`. |
| Graceful failure | Never throw into the page; fail silently where safe. |
| Minimal maintenance | New sites = one config object; no code edits. |
| High performance | Near-zero idle CPU; debounced observers; no leaks. |

---

## 7. Functional Requirements

| ID | Requirement | Priority |
|---|---|---|
| FR-1 | On a supported site, detect the prompt input using fallback selectors. | P0 |
| FR-2 | Inject an "Improve" button adjacent to the input. | P0 |
| FR-3 | Prevent duplicate buttons. | P0 |
| FR-4 | On click, read the input value and send it to the background worker. | P0 |
| FR-5 | Background worker calls OpenRouter and returns the improved prompt. | P0 |
| FR-6 | Replace the input text with the improved prompt and retain focus. | P0 |
| FR-7 | Never auto-submit. | P0 |
| FR-8 | Settings popup stores API key, model, and rewrite mode. | P0 |
| FR-9 | Detect and re-inject across SPA navigations. | P0 |
| FR-10 | Support `<textarea>` and `contenteditable` inputs. | P0 |
| FR-11 | Reject empty/whitespace prompts and warn on oversize prompts. | P1 |
| FR-12 | Show transient toast on errors and key-missing. | P1 |
| FR-13 | Short-lived cache of identical rewrite requests. | P2 |
| FR-14 | Loading/disabled button state during a request. | P1 |

---

## 8. Non-Functional Requirements

| ID | Requirement | Target |
|---|---|---|
| NFR-1 | Idle CPU | ≈ 0% (observers debounced; no polling loops). |
| NFR-2 | Memory | No leaks; observers disconnected where possible. |
| NFR-3 | Bundle size | < 1 MB total, consistent with store limits. |
| NFR-4 | Security | Key never leaves background worker; HTTPS only; no `eval`. |
| NFR-5 | Reliability | Survives SPA navigation and DOM replacement. |
| NFR-6 | Compatibility | Chrome, Edge, Brave (MV3). |
| NFR-7 | Latency | Button appears within ~1s of input render. |
| NFR-8 | Maintainability | New site requires one config object only. |

---

## 9. User Flow

```
┌──────────────┐      ┌──────────────┐      ┌────────────────┐
│ User types   │ ---> │ User clicks  │ ---> │ Content script  │
│ draft prompt │      │ "Improve"    │      │ reads input     │
└──────────────┘      └──────────────┘      └────────────────┘
                                                      │
                                                      ▼
                                            ┌────────────────────┐
                                            │ sendMessage to bg   │
                                            └────────────────────┘
                                                      │
                                                      ▼
                                            ┌────────────────────┐
                                            │ Background worker   │
                                            │ reads key+model,   │
                                            │ calls OpenRouter   │
                                            └────────────────────┘
                                                      │
                                           ┌──────────┴──────────┐
                                           ▼                     ▼
                                   ┌──────────────┐     ┌──────────────┐
                                   │ Success      │     │ Failure      │
                                   │ → improved   │     │ → error code │
                                   └──────────────┘     └──────────────┘
                                           │                     │
                                           ▼                     ▼
                                   ┌──────────────┐     ┌──────────────┐
                                   │ Replace input│     │ Toast, leave │
                                   │ + keep focus │     │ original     │
                                   └──────────────┘     └──────────────┘
                                           │
                                           ▼
                                   ┌──────────────┐
                                   │ User reviews │
                                   │ and submits  │
                                   └──────────────┘
```

The extension stops after replacement. The user is always the one who submits.

---

## 10. Architecture Overview

```
┌─────────────────────────────────────────────────────────────┐
│ Browser (Chrome / Edge / Brave)                             │
│                                                             │
│  ┌──────────────────────┐       ┌──────────────────────┐  │
│  │ Content Script       │       │ Background Service   │  │
│  │ (content.js)         │  msg  │ Worker (background.js│  │
│  │  - DOM detection     │ <---> │  - holds API key     │  │
│  │  - button inject     │       │  - calls rewrite.js  │  │
│  │  - input update      │       │  - OpenRouter fetch  │  │
│  │  - MutationObserver  │       └──────────────────────┘  │
│  └──────────┬───────────┘                 │                │
│             │ uses                        │ fetch           │
│  ┌──────────▼───────────┐      ┌─────────▼──────────────┐ │
│  │ utils.js, sites.js   │      │ OpenRouter API          │ │
│  │ (config + helpers)   │      │ https://openrouter.ai  │ │
│  └──────────────────────┘      └────────────────────────┘ │
│                                                             │
│  ┌──────────────────────┐                                  │
│  │ Popup (popup.html/js)│  reads/writes chrome.storage    │
│  └──────────────────────┘                                  │
└─────────────────────────────────────────────────────────────┘
```

Three trust boundaries exist:
1. **Page ↔ Content script** — untrusted page; content script must not trust page globals.
2. **Content script ↔ Background** — IPC via `chrome.runtime.sendMessage`; only `{type, prompt}` leaves the page.
3. **Background ↔ OpenRouter** — HTTPS; API key sent only here, in the `Authorization` header.

---

## 11. Component Responsibilities

| Component | Responsibility | Must NOT |
|---|---|---|
| `manifest.json` | Declare permissions, content-script matches, background worker, popup, icons. | Over-request permissions. |
| `sites.js` | All website-specific knowledge (selectors, placement, roots). | Contain DOM/network logic. |
| `utils.js` | Pure/shared helpers: debounce, value get/set, event dispatch, toast. | Touch the API key or network. |
| `rewrite.js` | Build messages, call OpenRouter, validate response. | Access `chrome.storage` key directly (called by background). |
| `background.js` | Read key/model, invoke `rewrite.js`, manage timeout/abort, reply. | Leak key to content script or logs. |
| `content.js` | Detect input, inject button, handle click, update input, observe DOM. | Contain site-specific selectors (use `sites.js`). |
| `popup.html/js` | Capture and persist settings. | Log the API key. |
| `styles.css` | Button + toast presentation. | Use unsafe CSS or external assets. |

---

## 12. File Structure

```
ext/
├── manifest.json
├── background.js
├── content.js
├── rewrite.js
├── utils.js
├── sites.js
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
    ├── background.test.mjs
    └── selector-test.html
```

Each file maps to a single responsibility (§11). No file exceeds ~400 lines; functions ≤ ~60 lines (§57).

---

## 13. Manifest Design

```json
{
  "manifest_version": 3,
  "name": "Prompt Improver",
  "version": "1.0.0",
  "description": "One-click AI prompt rewrites via OpenRouter, injected into major AI chat sites.",
  "permissions": ["storage", "activeTab"],
  "host_permissions": ["https://openrouter.ai/*"],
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
        "https://openwebui.com/*"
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

**Rationale:**
- `storage` — persist settings.
- `activeTab` — sufficient to act on the current tab; avoids broad `<all_urls>`.
- `host_permissions: openrouter.ai` — the only network egress.
- `run_at: document_idle` — reduces layout thrash; the MutationObserver handles late rendering.
- Content scripts scoped per-host; no `matches: <all_urls>`.

---

## 14. Content Script Architecture

`content.js` is the only component that touches the page DOM. It:

1. On load, resolves the active site config via `findSite(location.hostname)`.
2. Loads `styles.css` via a `<link>` (extension origin, safe).
3. Starts a `MutationObserver` rooted at `cfg.mutationRoot` (`body` by default), watching `childList` + `subtree`.
4. Debounces scans (§47) and, on each scan, locates the input and injects the button if absent.
5. Detects SPA navigations via `location.href` polling (§24).
6. Cleans up observers on `document` unload where applicable.

Content script **does not** contain literal selectors — those live in `sites.js`. It **does not** call `fetch` to OpenRouter; it messages the background.

---

## 15. Background Worker Architecture

`background.js` is an MV3 service worker (event page). It:

1. Registers a single `chrome.runtime.onMessage` listener.
2. On `{type:"improve", prompt}`, reads `apiKey` and `model` from `chrome.storage.local`.
3. If no key → replies `{error:"ERR_NO_API_KEY"}`.
4. Creates an `AbortController` with a 30s timeout; calls `callOpenRouter`.
5. Replies `{improved}` on success or `{error:<code>}` on failure.
6. Returns `true` from the listener to keep the message port open for the async reply.

The service worker may be terminated when idle; `chrome.storage.local` is the durable source of the key, so no in-memory key caching is required.

---

## 16. Rewrite Pipeline

```
prompt (string)
   │
   ▼
validatePrompt(prompt)  ──fail──▶ ERR_EMPTY_PROMPT / ERR_INVALID_RESPONSE (pre)
   │
   ▼
buildMessages(prompt)  → [{role:system},{role:user}]
   │
   ▼
callOpenRouter({apiKey, model, prompt, signal})
   │
   ├─ check cache ──hit──▶ return cached improved text
   │
   ├─ fetch POST openrouter.ai/api/v1/chat/completions
   │
   ├─ !ok ───────────────▶ throw ERR_NETWORK (with status)
   │
   ├─ parse JSON
   │
   ├─ response validation ─fail─▶ ERR_INVALID_RESPONSE
   │
   └─ return improved (string)
   │
   ▼
store in cache (TTL)  ──▶ return improved
```

---

## 17. OpenRouter Integration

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
    { "role": "system", "content": "<SYSTEM_PROMPT>" },
    { "role": "user", "content": "<USER_DRAFT>" }
  ],
  "temperature": 0.3,
  "max_tokens": 2048
}
```

**Response (success, 200):**
```json
{
  "id": "gen-...",
  "choices": [
    { "message": { "role": "assistant", "content": "<IMPROVED_PROMPT>" }, "finish_reason": "stop" }
  ],
  "usage": { "prompt_tokens": 123, "completion_tokens": 45, "total_tokens": 168 }
}
```

**Error responses:** non-2xx → `ERR_NETWORK` with status text surfaced as `ERR_NETWORK:<status>`. Rate limits (429) are reported through the same path; retry is attempted once (§42).

---

## 18. Prompt Rewrite System Prompt

The system prompt is centralized as `SYSTEM_PROMPT` in `rewrite.js` and is intentionally easy to customize.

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

**Design notes:**
- `temperature: 0.3` keeps rewrites deterministic and stable.
- The instruction "Output only the rewritten prompt" minimizes parsing.
- Future prompt-type detection (§5) can swap in specialized variants of this prompt.

---

## 19. Site Configuration Architecture

All site-specific knowledge lives in `sites.js` as an array of declarative objects. Adding a site = appending one object; no logic changes elsewhere.

**Schema (v1):**

| Field | Type | Required | Description |
|---|---|---|---|
| `id` | string | yes | Stable slug, e.g. `"chatgpt"`. |
| `displayName` | string | yes | Human label for debugging/UI. |
| `hostname` | string | yes | Exact host or suffix, e.g. `"chatgpt.com"`. |
| `enabled` | boolean | yes | Master toggle; `false` disables injection. |
| `priority` | number | yes | Higher = matched first on ambiguous hosts. |
| `inputSelectors` | string[] | yes | Ordered fallback CSS selectors. |
| `inputType` | `"auto"\|"textarea"\|"contenteditable"` | yes | Hint; `"auto"` detects at runtime. |
| `sendButtonSelector` | string? | no | Optional, reserved for future auto-send (disabled in v1). |
| `buttonPlacement` | `"after"\|"before"` | yes | Where to insert the button relative to input. |
| `mutationRoot` | string | yes | Root for the MutationObserver (usually `"body"`). |
| `supportsContentEditable` | boolean | yes | Declares contenteditable support. |
| `supportsTextarea` | boolean | yes | Declares textarea support. |

**Example objects:**

```js
{
  id: "chatgpt",
  displayName: "ChatGPT",
  hostname: "chatgpt.com",
  enabled: true,
  priority: 100,
  inputSelectors: ["#prompt-textarea", "textarea", "[contenteditable='true']", "[role='textbox']"],
  inputType: "auto",
  buttonPlacement: "after",
  mutationRoot: "body",
  supportsContentEditable: true,
  supportsTextarea: true,
},
{
  id: "claude",
  displayName: "Claude",
  hostname: "claude.ai",
  enabled: true,
  priority: 100,
  inputSelectors: ["div[contenteditable='true']", "textarea", "[role='textbox']"],
  inputType: "auto",
  buttonPlacement: "after",
  mutationRoot: "body",
  supportsContentEditable: true,
  supportsTextarea: true,
}
```

**Resolution:** `findSite(hostname)` strips a leading `www.`, lowercases, and returns the highest-priority enabled config whose `hostname` equals or is a suffix of the page host.

---

## 20. Supported Websites

**Priority tier (must work in v1):**
- ChatGPT (`chatgpt.com`)
- Claude (`claude.ai`)
- Gemini (`gemini.google.com`)
- Perplexity (`www.perplexity.ai`)
- Grok (`grok.com`)
- Copilot (`copilot.microsoft.com`, `copilot.cloud.microsoft`)

**Secondary tier (best-effort in v1):**
- Poe (`poe.com`)
- DeepSeek (`chat.deepseek.com`)
- Bing AI (`www.bing.com`)
- Mistral Chat / Le Chat (`chat.mistral.ai`, `lechat.mistral.ai`)
- Qwen Chat (`chat.qwen.ai`)
- Kimi (`kimi.moonshot.cn`)
- Phind (`www.phind.com`)
- Open WebUI (`openwebui.com`)

The architecture supports an unbounded number of additional sites via the schema in §19.

---

## 21. Input Detection Strategy

`findInput(cfg)` iterates `cfg.inputSelectors` in order and returns the first element that:
1. Matches the selector, and
2. Is visible (`offsetParent !== null` or has non-zero client rects), and
3. Is editable (textarea/input with no `disabled`, or `isContentEditable`).

Both `<textarea>` and `<div contenteditable="true">` are acceptable. If none match, detection returns `null` and the script does nothing (silent failure, §40).

```js
function findInput(cfg) {
  for (const sel of cfg.inputSelectors) {
    const el = document.querySelector(sel);
    if (el && (el.offsetParent !== null || el.getClientRects().length > 0)) return el;
  }
  return null;
}
```

---

## 22. DOM Injection Strategy

- The button is a real `<button type="button">` with class `pi-btn` and attribute `data-prompt-improver="1"`.
- Placement follows `cfg.buttonPlacement`: `"after"` uses `input.insertAdjacentElement("afterend", btn)`; `"before"` uses `input.parentElement.insertBefore(btn, input)`.
- Styles are injected once via a `<link rel="stylesheet" href="chrome.runtime.getURL('styles.css')">` appended to `document.head`. This avoids embedding CSS strings and keeps presentation separate.
- The toast container is created lazily (§56) and appended to `document.documentElement`.

---

## 23. MutationObserver Strategy

```js
const observer = new MutationObserver(debounce(scan, 300));
observer.observe(root, { childList: true, subtree: true });
```

- `root` = `document.querySelector(cfg.mutationRoot) || document.body`.
- `scan` is debounced (§47) to coalesce burst mutations.
- On each scan, if an input exists and no button is present, inject.
- The observer is created once per page load; re-creating on every navigation is avoided by reusing a single observer and re-scanning (§24).

---

## 24. SPA Navigation Handling

Modern AI apps are SPAs. The extension handles:

| Event | Detection | Action |
|---|---|---|
| URL change | `location.href` differs from last seen (polled every 1s) | Re-scan; inject if missing. |
| DOM replacement | MutationObserver fires | Re-scan; re-inject button if removed. |
| Conversation switch / new chat | Same as above | Button may be removed by framework; re-inject. |
| Dynamic rendering | MutationObserver subtree | Inject once input appears. |

A single `setInterval(1000)` compares `location.href`; this is cheap (one string compare per second) and complements the observer. Duplicate injection is prevented by the `data-prompt-improver` attribute check before every inject (§25).

---

## 25. Framework Compatibility

General rules:
- Never assume the input is a plain `<textarea>`; frameworks wrap and virtualize DOM.
- Always select via stable attributes (§26 DOM strategy) with fallbacks.
- Never mutate framework-managed props directly without dispatching synthetic events (§30).
- The button is injected as a sibling, never as a child of framework-managed subtrees where possible, to avoid reconciliation conflicts.

---

## 26. React Compatibility

React tracks value via its own synthetic event system and an internal `valueTracker`. Assigning `.value` directly does **not** update React state. Required sequence:

```js
function setNativeValue(el, value) {
  const proto = Object.getPrototypeOf(el);
  const desc = Object.getOwnPropertyDescriptor(proto, "value");
  desc.set.call(el, value);
}
// then dispatch: input, change, keyup (§30)
```

`content.js` uses `setInputValue` (utils.js) which applies the native setter for inputs/textareas and dispatches `input`/`change`/`keyup` so React's tracker resyncs.

---

## 27. Vue Compatibility

Vue 2/3 use similar value-tracking. The same native-setter + event-dispatch approach (§30) works for `v-model` bindings. Dispatching `input` triggers Vue's `input` handler; `change` covers lazy `v-model`. No Vue-specific code is required beyond the shared strategy.

---

## 28. ContentEditable Support

For `div[contenteditable="true"]`:
- Set text via `el.textContent = value` (never `innerHTML` — XSS risk).
- Dispatch `input`/`change`/`keyup` (best-effort) so framework listeners fire.
- Preserve focus: after update, call `el.focus()` and restore caret to end if feasible.

```js
if (el.isContentEditable) {
  el.textContent = value;
  fire(el, "input"); fire(el, "change"); fire(el, "keyup");
}
```

---

## 29. Textarea Support

For `<textarea>`/`<input>`:
- Use the native value setter (§26) to defeat React/Vue trackers.
- Dispatch `input`, `change`, `keyup`.
- Restore focus to the element.

```js
const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
const desc = Object.getOwnPropertyDescriptor(proto, "value");
desc.set.call(el, value);
fire(el, "input"); fire(el, "change"); fire(el, "keyup");
```

---

## 30. Event Dispatch Strategy

After writing the value, dispatch (bubbling) events so all frameworks observe the change:

| Element | Events dispatched | Purpose |
|---|---|---|
| textarea/input | `input`, `change`, `keyup` | React/Vue value-tracker resync. |
| contenteditable | `input`, `change`, `keyup` | Framework listeners (best-effort). |

All dispatched via `new Event(type, { bubbles: true })`, wrapped in `try/catch` to never throw.

```js
function fire(el, type) {
  try { el.dispatchEvent(new el.ownerDocument.defaultView.Event(type, { bubbles: true })); } catch (_) {}
}
```

---

## 31. Runtime State Management

| State | Location | Lifetime |
|---|---|---|
| API key, model, mode | `chrome.storage.local` | Persistent (user-controlled). |
| Rewrite cache | In-memory `Map` in background worker | Until worker terminates (± minutes). |
| Per-button `busy` flag | Closure in `injectButton` | Per button instance. |
| `lastHref` | Module scope in content script | Per page load. |
| Observer instance | Module scope in content script | Per page load. |

No global `window` variables are used; all state is module-scoped or closure-scoped.

---

## 32. Extension Lifecycle

1. **Install:** no special setup; user opens popup and enters key.
2. **Page load (supported site):** content script runs at `document_idle`, resolves config, starts observer, scans.
3. **User action:** click "Improve" → message to background → OpenRouter → replace.
4. **SPA navigation:** observer + href poll re-inject.
5. **Worker idle/suspend:** MV3 may terminate the service worker; key is re-read from storage on next message.
6. **Unload:** observers are garbage-collected with the document; no manual teardown required for content scripts.

---

## 33. Settings Storage

Stored in `chrome.storage.local`:

| Key | Type | Default | Notes |
|---|---|---|---|
| `apiKey` | string | `""` | OpenRouter key; never logged. |
| `model` | string | `"openai/gpt-4o-mini"` | Selected OpenRouter model. |
| `mode` | `"replace"\|"preview"\|"clipboard"` | `"replace"` | Only `"replace"` implemented in v1. |

Read pattern (background): `await chrome.storage.local.get(["apiKey","model"])`.
Write pattern (popup): `await chrome.storage.local.set({ apiKey, model, mode })`.

`chrome.storage.local` is chosen over `sync` to avoid syncing the secret across devices by default (privacy).

---

## 34. Popup Design

`popup.html` + `popup.js`:
- **API key** — `<input type="password">`, masked, autocomplete off.
- **Model** — `<select>` with curated OpenRouter options (cheap default first).
- **Rewrite mode** — `<select>` (only "Replace input" active in v1; others marked "(soon)").
- **Save** — persists to `chrome.storage.local`, shows a status line ("Saved.").
- Validates non-empty key before saving; shows inline error otherwise.

No external network calls from the popup. No logging of the key.

---

## 35. Security Model

| Threat | Control |
|---|---|
| API key leakage to page | Key read only in `background.js`; never sent to content script. |
| Key in logs/errors | Background never `console.log`s the key; errors reference codes, not values. |
| Key in DOM | Key never written to DOM. |
| Injected script execution | No `eval`, no `innerHTML`, no `document.write`; `textContent` only. |
| Untrusted message sender | Background validates `msg.type` and only acts on `"improve"`; ignores others. |
| Excessive permissions | Manifest requests minimal `storage` + `activeTab` + single host. |
| MITM | HTTPS only; OpenRouter is TLS-enforced. |
| Tab confusion | `activeTab` scopes operations to the active tab. |

---

## 36. Privacy Model

- No telemetry, no analytics, no third-party requests beyond OpenRouter.
- The user's draft prompt is sent only to OpenRouter (the user's chosen provider) when they click "Improve".
- No browsing history is read or stored (no `history` permission requested).
- Settings persist locally; no cloud sync.
- Users can clear data by removing the extension or clearing storage.

---

## 37. Network Layer

- Single egress: `https://openrouter.ai/api/v1/chat/completions`.
- Uses global `fetch` (available in service workers).
- `AbortController` signal passed to `fetch` for cancellation (§43).
- Headers set exactly as §17; no custom `credentials`.
- No retry-on-by-default; one optional retry (§42) only on `429`/network blip.

---

## 38. Request Validation

Before sending:

```js
function validatePrompt(prompt) {
  if (typeof prompt !== "string") throw new Error("ERR_EMPTY_PROMPT");
  const t = prompt.trim();
  if (!t) throw new Error("ERR_EMPTY_PROMPT");
  if (t.length > MAX_CHARS) throw new Error("ERR_INVALID_RESPONSE"); // oversize guard
  return t;
}
```

Also validates `apiKey` presence (`ERR_NO_API_KEY`) and `model` fallback to default if empty.

---

## 39. Response Validation

```js
function parseImproved(data) {
  const out = data?.choices?.[0]?.message?.content?.trim();
  if (typeof out !== "string" || !out) throw new Error("ERR_INVALID_RESPONSE");
  return out;
}
```

Guards against: missing `choices`, missing `message.content`, non-string content, empty/whitespace-only result.

---

## 40. Error Handling

Guiding rules:
- Never throw into the host page from content script.
- All failures surface as a toast (content script) and/or an error code (IPC).
- Original prompt is always preserved on failure.
- Selector failures are silent (no button appears; page unaffected).

| Scenario | Behavior |
|---|---|
| No API key | Toast "Set your OpenRouter key in the extension popup."; code `ERR_NO_API_KEY`. |
| Network error | Toast "Improve failed: <code>"; original untouched. |
| Timeout | Abort, restore button, toast `ERR_TIMEOUT`. |
| Invalid response | Toast `ERR_INVALID_RESPONSE`. |
| Selector miss | Silent; no injection. |
| Empty prompt | Toast `ERR_EMPTY_PROMPT`; no request sent. |

---

## 41. Error Codes

| Code | Meaning | User-facing |
|---|---|---|
| `ERR_NO_API_KEY` | Key missing in storage. | "Set your OpenRouter key in the popup." |
| `ERR_TIMEOUT` | Request exceeded 30s / aborted. | "Improve timed out. Try again." |
| `ERR_NETWORK` | Fetch failed or non-2xx. | "Improve failed: network error." |
| `ERR_EMPTY_PROMPT` | Prompt blank/whitespace. | "Type a prompt first." |
| `ERR_SELECTOR` | No input found (content script internal). | (silent) |
| `ERR_INVALID_RESPONSE` | Malformed/empty API response. | "Improve failed: bad response." |
| `ERR_UNKNOWN` | Uncaught/other. | "Improve failed." |

---

## 42. Retry Strategy

- Default: **no retry** for client/validation errors (`ERR_EMPTY_PROMPT`, `ERR_NO_API_KEY`).
- Network/5xx/429: **at most one** automatic retry after a short backoff (e.g. 800ms).
- Retry reuses the same `AbortController`/timeout envelope.
- Retries never run concurrently; the one-in-flight guard (§44) applies.
- Retry failures fall through to the standard error path.

---

## 43. Timeout Strategy

- A 30-second `AbortController` timeout wraps every request.
- On timeout, `controller.abort()` cancels the fetch; background replies `ERR_TIMEOUT`.
- The user sees the button return to idle; the draft is untouched.
- Timeout is implemented with `clearTimeout` cleanup on both success and failure.

---

## 44. Loading State

- Button starts as `Improve`.
- On click (if not already `busy`): set `busy = true`, `disabled = true`, text `Improving...`.
- A module-level `busy` flag per button prevents multiple concurrent requests (one-in-flight).
- On resolve/reject/`finally`: `busy = false`, `disabled = false`, text restored to `Improve`.

---

## 45. Rate Limiting

The extension does not impose a hard client rate limit in v1 beyond the one-in-flight guard. OpenRouter's own 429 responses are handled via the retry/error path (§42, §41). Future work may add a token-bucket to avoid hammering the API during rapid SPA navigations.

---

## 46. Rewrite Cache

A short-lived, in-memory cache in the background worker:

```js
const cache = new Map(); // key: hash(prompt+model) → { text, expires }
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
```

- Keyed by a hash of `prompt + model` (e.g. `prompt.length + ":" + model + ":" + prompt`).
- On cache hit within TTL, return cached improved text (skips network).
- On miss, perform request, store result with expiry timestamp.
- Background worker termination clears the cache naturally (acceptable; cache is purely an optimization).
- No PII concerns: the cache resides only in the worker's memory.

---

## 47. Performance Optimization

- **Debounced observer:** `MutationObserver` callbacks debounced ~300ms to coalesce bursts.
- **Single observer per page:** no per-element listeners.
- **Visibility check:** only inject when input is visible.
- **No polling loops** except a once-per-second `location.href` compare (negligible cost).
- **No duplicate scans:** `data-prompt-improver` attribute short-circuits re-injection.
- **Event dispatch guarded** by `try/catch`.
- **Styles loaded once** via a single `<link>`.

---

## 48. Memory Management

- Observers are not manually disconnected in v1 (page unload GCs them); the single-instance pattern avoids accumulation.
- The cache is bounded by TTL and by worker lifetime; no unbounded growth.
- Toast element is created once and reused (singleton), not re-created per call.
- No closures capturing large DOM subtrees beyond the button's own `input` reference.

---

## 49. Logging Strategy

- **Background:** log only high-level lifecycle (`[pi] improve request start/end`) with no prompt content and no key. Never `console.log(apiKey)`.
- **Content script:** avoid logging; toast is the user-facing channel.
- **Errors:** log error *codes* only, never values that could contain secrets or prompts.
- In production builds, debug logging can be gated behind a `DEBUG` flag (default off).

---

## 50. Accessibility

- Button has `type="button"` and an accessible name via `textContent` ("Improve").
- Button marked `aria-label="Improve prompt"` for screen readers.
- Toast uses `role="status"` and `aria-live="polite"`.
- Focus is preserved on the input after replacement; the button does not steal focus.
- Color contrast of button/text meets WCAG AA (indigo `#6366f1` bg with white text ≥ 4.5:1).
- Dark/light mode: button uses fixed high-contrast colors; toasts use dark background with white text (legible on both themes).

---

## 51. Keyboard Navigation

- The injected button is a native `<button>`, so it participates in tab order naturally.
- `Tab` reaches the button; `Enter`/`Space` activate it.
- After replacement, focus returns to the input so the user can continue with the keyboard.
- No custom focus traps are introduced.

---

## 52. Internationalization Readiness

- All user-facing strings are centralized (popup + a future `i18n` map) to ease translation later.
- RTL is not a concern for the button (short Latin label), but layout uses `margin`/`padding` that is RTL-safe.
- No hardcoded locale assumptions in logic.

---

## 53. Browser Compatibility

| Browser | Support | Notes |
|---|---|---|
| Chrome | Full | MV3 native. |
| Edge | Full | Chromium-based MV3. |
| Brave | Full | Chromium-based; extension works in normal + (optionally) private with user consent. |
| Firefox | Future | MV3 support landing; minor `browser.*` vs `chrome.*` shims may be needed. |
| Safari | Future | Requires `SafariWebExtension` wrapper. |

v1 targets Chromium MV3 only.

---

## 54. Future Provider Architecture

`rewrite.js` is the single seam for provider integration. A future `providers/` directory can expose a uniform interface:

```js
// providers/openrouter.js  → implements call(model, prompt, signal, key)
// providers/openai.js      → direct OpenAI
// providers/anthropic.js   → direct Anthropic
```

The background worker selects a provider by a stored `provider` setting, defaulting to OpenRouter. This keeps the v1 code unchanged while enabling multi-provider support (§5).

---

## 55. Plugin Architecture

Future community adapters can be expressed as additional `sites.js` entries or, ideally, a `plugins/` directory where each file exports a site config object that is merged at load:

```js
// plugins/my-site.js
export default { id: "mysite", hostname: "mysite.com", inputSelectors: [...], /* ... */ };
```

The loader concatenates `SITES` + plugin configs. This keeps core code untouched and isolates third-party risk.

---

## 56. Utility Functions

`utils.js` exports pure/shared helpers:

| Function | Signature | Purpose |
|---|---|---|
| `debounce` | `(fn, ms) => (...args) => void` | Coalesce rapid calls. |
| `isContentEditable` | `(el) => boolean` | Detect contenteditable input. |
| `getInputValue` | `(el) => string` | Read textarea/input/contenteditable value. |
| `setInputValue` | `(el, value) => void` | Write + dispatch events. |
| `fire` | `(el, type) => void` | Safely dispatch a synthetic event. |
| `showToast` | `(message, kind) => void` | Singleton toast; no-op in node. |

All are framework-agnostic and unit-tested (`test/utils.test.mjs`).

---

## 57. Code Standards

- **Pure functions where practical:** helpers in `utils.js`/`rewrite.js` have no side effects beyond explicit I/O.
- **Maximum function length:** ~60 lines; refactor longer functions.
- **Maximum file size:** ~400 lines; split by responsibility.
- **No duplicated logic:** shared behavior lives in `utils.js`.
- **Composition over nesting:** prefer small composed functions over deep `if` pyramids.
- **JSDoc:** every exported function documented.
- **Defensive:** validate inputs; wrap DOM/event calls in `try/catch`.
- **No globals:** module/closure scope only.

---

## 58. Coding Style

- ES modules (`import`/`export`), no CommonJS.
- 2-space indentation.
- `const` by default; `let` only when rebound.
- Single quotes for strings unless enclosing quotes needed.
- Early returns over nested `else`.
- `camelCase` for variables/functions; `UPPER_SNAKE` for constants (`SYSTEM_PROMPT`, `MAX_CHARS`, `CACHE_TTL_MS`).

---

## 59. Naming Conventions

| Kind | Convention | Example |
|---|---|---|
| Files | kebab-case | `background.js`, `sites.js` |
| Exported fns | camelCase | `findSite`, `callOpenRouter` |
| Constants | UPPER_SNAKE | `SYSTEM_PROMPT` |
| DOM attrs | `data-kebab` | `data-prompt-improver` |
| CSS classes | `pi-kebab` | `pi-btn`, `pi-toast` |
| Site config id | lowercase slug | `"chatgpt"`, `"claude"` |

---

## 60. Testing Strategy

| Layer | Tool | What |
|---|---|---|
| Unit | `node --test` | Pure utils + rewrite logic. |
| Integration | `node --test` (mock `fetch`) | OpenRouter call, error paths. |
| Manual | Load unpacked | Cross-site button + replacement. |
| Selector | `test/selector-test.html` | Validate `inputSelectors` per site. |
| Security | Code review + manual | Key isolation, no `eval`, no `innerHTML`. |
| Performance | DevTools | Idle CPU ~0, no leaks. |

---

## 61. Unit Tests

`test/utils.test.mjs`:
- `debounce` delays and coalesces.
- `isContentEditable` correct for textarea vs div.
- `getInputValue` reads textarea and contenteditable.
- `setInputValue` sets value and dispatches `input`/`change`.

`test/background.test.mjs`:
- `buildMessages` wraps prompt with system message.
- `callOpenRouter` returns content on success.
- `callOpenRouter` throws on non-ok response.
- `callOpenRouter` rejects empty/whitespace prompt.
- (Mock `globalThis.fetch` for the above.)

---

## 62. Integration Tests

- Mock `chrome.storage.local.get` to return a key; assert background replies `{improved}`.
- Mock fetch to return malformed JSON; assert `ERR_INVALID_RESPONSE`.
- Mock fetch to throw (network); assert `ERR_NETWORK`.
- Mock `AbortController` to simulate timeout; assert `ERR_TIMEOUT`.

---

## 63. Manual Testing

On Chrome/Edge/Brave, for each priority site:
1. Load unpacked extension.
2. Set key + model in popup.
3. Open site; confirm "Improve" button appears beside input.
4. Type a draft; click Improve; confirm text is replaced and focus remains.
5. Confirm no console errors and that the draft is unchanged on failure.

---

## 64. Selector Testing

Open `test/selector-test.html` on a supported site; it reports:
- **PASS** — first matching selector found.
- **FAIL** — no selector matched.
- Lists all `inputSelectors` for the current host.

Used to validate `sites.js` after site UI changes.

---

## 65. Security Testing

- Confirm `grep` shows no `eval`/`innerHTML`/`document.write` in source.
- Confirm `apiKey` appears only in `background.js` reads, never in content/popup logs.
- Confirm requests go only to `openrouter.ai` over HTTPS.
- Confirm `chrome.storage.local` is the only persistence for the key.

---

## 66. Performance Testing

- Open a supported site; observe DevTools Performance for idle CPU (~0%).
- Trigger many SPA navigations; confirm no duplicate buttons and stable memory (no growth).
- Confirm single MutationObserver instance via heap snapshot.

---

## 67. Acceptance Criteria

- [ ] Extension loads unpacked without errors on Chrome/Edge/Brave.
- [ ] "Improve" button appears on all priority sites.
- [ ] No duplicate buttons across navigations.
- [ ] Clicking Improve replaces the input with an improved prompt.
- [ ] Focus remains in the input after replacement.
- [ ] React/Vue inputs update correctly (no stale value).
- [ ] No API key in DOM, logs, or content scripts.
- [ ] Errors surface as toasts; original prompt preserved.
- [ ] Empty prompt is rejected with a toast.
- [ ] `node --test` passes for utils and background suites.

---

## 68. Success Metrics

- **Functional:** 100% of priority sites inject and rewrite successfully in manual QA.
- **Security:** 0 key-leak findings in security review.
- **Performance:** idle CPU ≈ 0%; no memory leaks over 20 navigations.
- **Maintainability:** adding a new site requires ≤ 1 config object and < 5 minutes.
- **Reliability:** rewrite success rate ≥ 99% on valid inputs with a working key.

---

## 69. Risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Site changes DOM/selectors | High | Button disappears | Fallback selectors + selector-test harness; quick config update. |
| OpenRouter API change | Low | Rewrite fails | Centralized `rewrite.js`; versioned endpoint; response validation. |
| SPA removes button on navigation | High | Feature loss | Observer + href poll + re-inject. |
| Key compromise | Low | Cost/abuse | Key isolated to background; user controls rotation; HTTPS only. |
| Rate limiting by provider | Medium | Failures | Retry once; future token-bucket. |
| Framework value-tracker quirks | Medium | Input not updated | Native setter + event dispatch (§26–30). |

---

## 70. Future Enhancements

- Prompt library, history, templates.
- Tailored explanations and scoring.
- Preview panel / copy-to-clipboard / insert-below modes.
- Provider abstraction (OpenAI/Anthropic direct).
- Plugin system for community site adapters.
- Prompt-type detection with specialized system prompts.
- Keyboard shortcuts.
- Internationalization.
- Usage/cost analytics.
- Automatic model fallback.

---

## 71. Development Roadmap

| Phase | Deliverable |
|---|---|
| P1 | Manifest, icons, utils, sites config. |
| P2 | Rewrite pipeline + background worker + OpenRouter. |
| P3 | Content script injection, button, SPA handling. |
| P4 | Popup settings (key/model/mode). |
| P5 | Selector harness + unit/integration tests. |
| P6 | Manual cross-browser QA + docs. |

---

## 72. Versioning Strategy

- Semantic versioning (`MAJOR.MINOR.PATCH`).
- `1.0.0` = v1 feature set (this SDS).
- `MINOR` = new supported sites or non-breaking features.
- `MAJOR` = architectural changes (e.g., new provider model, manifest bump).
- `manifest.json` `version` is the single source of truth; store listing mirrors it.

---

## 73. Maintenance Strategy

- **Selector drift:** when a site breaks, update only its object in `sites.js`; no logic change.
- **Monthly audit:** run `selector-test.html` across priority sites.
- **Dependency-free:** no supply-chain upkeep.
- **Single owner file per concern:** clear ownership for fast patches.
- **Changelog:** maintain `CHANGELOG.md` (future) summarizing site/provider changes.

---

## 74. Deployment Notes

- **Chrome Web Store:** package the `ext/` folder as a ZIP; upload; comply with "read your data on sites" disclosure due to content script host access.
- **Unpacked (dev):** `chrome://extensions` → Developer mode → Load unpacked → select `ext/`.
- **Permissions disclosure:** the extension can read/change data on the listed AI sites (required to read the input and inject the button). This is expected and disclosed.
- **Key safety note for listing:** emphasize key is stored locally and never transmitted except to OpenRouter.

---

## 75. Conclusion

The Prompt Improver extension is a deliberately minimal, secure, and maintainable MV3 design. By isolating the API key in the background worker, centralizing all site knowledge in a single declarative config, and handling hostile SPA DOMs with a defensive MutationObserver + event-dispatch strategy, it meets the goals of a free, better alternative to Prompt Perfect while remaining easy for any developer to extend. The architecture's seams (provider layer, plugin configs, rewrite modes) make the future scope achievable without refactoring the v1 core.

---

*End of Software Design Specification.*
