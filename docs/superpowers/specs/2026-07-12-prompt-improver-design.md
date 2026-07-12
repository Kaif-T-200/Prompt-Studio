# Design: Prompt Improver Browser Extension (v1, Production-Ready)

**Date:** 2026-07-12 (revised)
**Status:** Approved (detailed design)
**Goal:** A free, better alternative to "Prompt Perfect" — a lightweight, secure,
framework-free MV3 browser extension that adds a one-click **Improve** button to
the prompt input on major AI chat sites, rewriting the draft via OpenRouter.

## Design Philosophy

* Vanilla JavaScript, Manifest V3
* No React/Vue/Svelte, no bundler, no TypeScript requirement, no build step
* Source readable directly
* Adding a new AI site = one config object in `sites.js` only
* Robust against SPA navigation and DOM changes (fallback selectors, MutationObserver)
* Secure: API key lives only in `background.js`

## Scope (v1)

Core feature only: detect chat input → inject Improve button → read draft →
OpenRouter rewrite → replace input (or preview) → keep focus. Never auto-submits.

Out of scope (architecture leaves room): prompt library/history/templates,
tailored explanations, scoring, auto-send, sync, multi-language, custom
instructions, analytics, shortcuts, browser sync, prompt-type detection.

## Architecture / File Layout

```
ext/
  manifest.json
  background.js      # OpenRouter call, key access, only place key lives
  content.js         # per-site injection, button, input update
  rewrite.js         # build request + system prompt, call OpenRouter
  utils.js           # shared helpers (events, debounce, toast, DOM)
  sites.js           # ALL website-specific knowledge (config objects)
  popup.html
  popup.js           # settings: API key, model, rewrite mode
  styles.css
  icons/
  docs/
  test/
    selector-test.html
    background.test.mjs
    content.test.mjs
```

Each file has one responsibility. No global variables; JSDoc; defensive; fail silently.

## Manifest (MV3)

* permissions: `storage`, `activeTab`
* host_permissions: `https://openrouter.ai/*`
* content_scripts: inject on supported AI sites
* background.service_worker: `background.js`

## Site Configuration — `sites.js`

Single source of website-specific knowledge. Each supported site = one object
with **multiple fallback selectors**:

```
{
  hostname: "chatgpt.com",
  inputSelectors: ["textarea", "[contenteditable='true']", "[role='textbox']"],
  inputType: "auto",
  buttonPlacement: "after",
  sendButtonSelector: "...",
  mutationRoot: "body"
}
```

Adding a site = add one object.

### Supported sites
Priority: ChatGPT, Claude, Gemini, Perplexity, Grok, Copilot.
Secondary: Poe, DeepSeek, Bing AI, Mistral Chat, Le Chat, Qwen Chat, Kimi,
Phind, Open WebUI. Architecture supports unlimited sites.

## Input Detection

Support both `<textarea>` and `<div contenteditable="true">`. Auto-detect which
exists. If neither, do nothing; never throw.

## Injection Logic

Wait for page readiness. Use a `MutationObserver` on `mutationRoot` watching for
the input to appear → inject Improve button → mark injected (`data-prompt-improver`)
→ watch for navigation → reinject if needed. Never inject duplicates (check the
attribute before injecting).

## SPA Navigation

Detect URL changes / DOM replacements / chat switches / new conversations. On any
navigation: if button missing, reinject. Never duplicate.

## Improve Button

* Default: `Improve`
* Loading: `Improving...`, disabled, optional spinner
* Guard against multiple concurrent requests (one in-flight flag)

## Prompt Flow

User types → clicks Improve → content reads prompt → message to background →
background calls OpenRouter → returns improved prompt → content updates input →
dispatch proper events → focus remains.

## Updating the Input

Do NOT only assign `textarea.value`. After replacing text, dispatch `input`,
`change`, `keyup` as appropriate so React/Vue register the change. For
contenteditable, update text safely and dispatch equivalent events. Behaves as if
the user typed it.

## OpenRouter Integration (`rewrite.js` + `background.js`)

Background worker only; key never reaches page/content scripts. Workflow:
1. Read API key + model from `chrome.storage.local`
2. Build request to `https://openrouter.ai/api/v1/chat/completions`
3. Send, parse, return improved prompt

### Rewrite system prompt (easily customizable)
"You are an expert prompt engineer. Rewrite the user's draft prompt into the
highest-quality version possible. Preserve intent; remove ambiguity; improve
structure, clarity, formatting, completeness; add useful context only when
clearly implied; never invent facts; never answer the prompt; never change the
goal; keep the user's language unless translation is requested; output only the
rewritten prompt."

## Settings Popup (`popup.html` / `popup.js`)

Stored in `chrome.storage.local`:
* OpenRouter API key
* Model selector (default: fast/cheap current model, e.g. GPT-4o Mini / Claude Haiku)
* Rewrite mode: Replace input (v1 required), Show preview / Copy to clipboard /
  Insert below original (architecture-supported, not required in v1)

## Security

API key never in DOM, content scripts, logs, or errors. Only `background.js`
accesses it. HTTPS only. Never `eval` page code. Never inject unsafe HTML.
Use `textContent` where appropriate.

## Error Handling

* No API key → open settings + toast
* Request fails → concise toast; original prompt untouched
* Timeout → cancel request, restore button
* Selector breaks → silently fail; never break host site

## Performance

Prefer MutationObserver over polling. Disconnect observers when possible. Debounce
repeated scans. No duplicate listeners. Near-zero idle CPU. No memory leaks.

## Network Reliability

AbortController, request timeout, optional max-one retry, graceful cancellation,
loading state, disabled button during request.

## Prompt Limits

Reject empty prompts. Warn on extremely large prompts (suggested max 20k–50k chars).

## Testing

* **Selector tests** (`selector-test.html`): validate each site's selectors;
  report PASS / FAIL / Missing.
* **Background tests** (`background.test.mjs`): mock API; test empty prompt,
  long prompt, invalid key, timeout, successful rewrite.
* **Content tests** (`content.test.mjs`): injection, duplicate prevention, input update.
* **Manual**: Chrome/Edge/Brave on ChatGPT, Claude, Gemini, Perplexity, Grok,
  Copilot — verify button appears, no duplicates, prompt updates, focus remains,
  React updates, no console errors, no leaks.

## Success Criteria

Works reliably on all supported sites; minimal maintenance to add sites; resilient
via fallback selectors; handles textarea + contenteditable with React/Vue; never
exposes key; never interferes with site; recovers from SPA navigation; negligible
idle CPU; understandable/extensible; UX comparable to or better than Prompt Perfect,
completely free.
