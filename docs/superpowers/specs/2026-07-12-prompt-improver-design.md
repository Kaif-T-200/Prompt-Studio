# Design: Prompt Improver Browser Extension

**Date:** 2026-07-12
**Status:** Approved (design)
**Goal:** A free, better alternative to "Prompt Perfect" — a browser extension that
rewrites/improves a user's draft prompt with one click, injected directly into
major AI chat sites.

## Scope (v1)

- **Feature:** One-click "Improve" button next to the chat input box on supported
  sites. Clicking it sends the draft to an LLM via OpenRouter and replaces the
  input text with the improved version (user still reviews and sends).
- **Excluded from v1 (future):** tailored feedback panel, saved-prompts library,
  auto-send. Architecture leaves room to add these later.
- **Sites:** All major AI chat sites (ChatGPT, Claude, Gemini, Grok, Perplexity,
  DeepSeek, Poe, Copilot, Bing, etc.) — matching Prompt Perfect's coverage.

## Approach

Vanilla Manifest V3, **config-driven injection** (Approach A). No build step,
no framework. Adding a site = one config entry. Small, fast, easy to extend.

## Architecture

Three parts:

1. **`manifest.json`** — MV3.
   - `content_scripts` matching all major AI chat site URL patterns.
   - `host_permissions`: `https://openrouter.ai/*`.
   - `permissions`: `storage`, `activeTab`.
   - `background.service_worker`: `background.js`.

2. **`content.js`** — runs on each supported page.
   - Reads `sites.js` config to locate the chat input box (CSS selector) and where
     to place the button.
   - Injects an "Improve" button near the input.
   - On click: reads the current input text, sends it to the background worker via
     `chrome.runtime.sendMessage`, and (on response) replaces the input value with
     the improved text, preserving focus so the user can review/send.
   - Injects a small toast for errors.

3. **`background.js`** — service worker.
   - Reads the user's OpenRouter API key and chosen model from `chrome.storage.local`.
   - Calls `https://openrouter.ai/api/v1/chat/completions` with a prompt-engineering
     system message that instructs the model to rewrite the user's draft into a
     clearer, more specific, better-structured prompt.
   - Returns the rewritten text to the content script.
   - Key never touches the page DOM; it stays in the background context.

## Config: `sites.js`

A single map keyed by site host:

```
{
  "chatgpt.com":        { inputSel: "...", buttonAfter: true },
  "claude.ai":          { inputSel: "...", buttonAfter: true },
  "gemini.google.com":  { inputSel: "...", buttonAfter: true },
  ... (all major sites)
}
```

New site support = add one entry. Selectors are the only per-site knowledge.

## Data Flow

1. User types a draft in the chat input.
2. User clicks "Improve".
3. Content script reads input text → `chrome.runtime.sendMessage({ type: "improve", text })`.
4. Background worker fetches OpenRouter with the system prompt + draft → improved prompt.
5. Background returns `{ improved }` → content script replaces input value, keeps focus.
6. User reviews and sends as normal.

## Settings (popup: `popup.html` + `popup.js`)

- **OpenRouter API key** — stored in `chrome.storage.local`.
- **Model picker** — defaults to a cheap, strong model (e.g. `openai/gpt-4o-mini`
  or `anthropic/claude-3.5-haiku`). User can change it.
- **Auto-insert toggle** — replace input text directly (default) vs. show a review
  panel with the improved text (panel is a stretch; v1 default = replace).

## Error Handling

- **No API key set** → "Improve" opens/points to settings; shows a hint toast.
- **API error / timeout** → toast in page; original draft left untouched.
- **Site selector drift** (site changed its DOM) → button simply doesn't appear;
  page is never broken. No thrown errors escape to the host page.

## Testing

- **Selector smoke test:** A `test/index.html` + checklist that loads each supported
  site config and asserts the input selector resolves. Manual pass per site.
- **Background API test:** A small `demo()` / `test/background.test.mjs` node script
  that calls the rewrite function with a fake/real key and asserts a non-empty
  improved string is returned.
- **Manual E2E:** Install unpacked on Chrome/Brave, set key, click Improve on
  ChatGPT + Claude, confirm text is replaced.

## File Layout (planned)

```
ext/
  manifest.json
  background.js
  content.js
  sites.js
  popup.html
  popup.js
  styles.css
  docs/superpowers/specs/2026-07-12-prompt-improver-design.md
  test/
    index.html        (selector smoke harness)
    background.test.mjs
```

## Out of Scope (future)

- Tailored feedback explanations.
- Saved-prompts library.
- Auto-send after improve.
- Multi-language / custom system prompts UI.
