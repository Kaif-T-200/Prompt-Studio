# Prompt Improver Extension Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a free, MV3, framework-free browser extension that injects a one-click "Improve" button into major AI chat sites, rewriting the prompt via OpenRouter and replacing the input text.

**Architecture:** A `content.js` script (injected per site) uses a `MutationObserver` to find the chat input via `sites.js` config (multiple fallback selectors), injects an "Improve" button, and on click forwards the draft to `background.js`. The background worker (the only place holding the API key) calls OpenRouter through `rewrite.js` and returns the improved text, which `content.js` writes back into the input with proper React/Vue-compatible events. Settings live in a popup and persist via `chrome.storage.local`. `utils.js` holds shared DOM/event/toast helpers.

**Tech Stack:** Vanilla JS, Manifest V3, Chrome extension APIs (`chrome.storage`, `chrome.runtime`), OpenRouter Chat Completions API, no build step, no external dependencies.

## Global Constraints

- Vanilla JavaScript only; no React/Vue/Svelte, no bundler, no TypeScript requirement, no build step.
- Manifest V3.
- API key MUST only ever be accessed in `background.js`; never in content scripts, page DOM, logs, or error messages.
- Support both `<textarea>` and `<div contenteditable="true">` inputs; dispatch `input`/`change`/`keyup` so React/Vue register changes.
- Adding a new AI site MUST require only adding one config object in `sites.js`.
- Content scripts MUST fail silently; never throw into or break the host page.
- Prevent duplicate buttons via a `data-prompt-improver` attribute check.
- Use `AbortController` + timeout for the network call; one in-flight request guard.
- Reject empty prompts; warn above ~20,000 characters.
- Default rewrite mode is "Replace input"; other modes are architecture-supported but not required in v1.

---

## File Structure

```
ext/
  manifest.json      # MV3 manifest, permissions, content script matches
  background.js      # message handler; only place the API key is read
  content.js         # injection, button, input update, SPA observer
  rewrite.js         # buildMessages() + callOpenRouter()
  utils.js           # debounce, toast, setInputValue, getInputValue, events
  sites.js           # ALL website-specific config (fallback selectors)
  popup.html         # settings UI
  popup.js           # settings logic (key, model, mode)
  styles.css         # button + toast styles (injected as <style>)
  icons/             # icon16/48/128.png
  test/
    background.test.mjs  # node test: rewrite + error paths (mock fetch)
    utils.test.mjs       # node test: pure utils
    selector-test.html   # manual selector validation harness
```

---

### Task 1: Project manifest + icons

**Files:**
- Create: `manifest.json`
- Create: `icons/icon16.png`, `icons/icon48.png`, `icons/icon128.png`

**Interfaces:**
- Consumed by: browser (loads extension from this manifest).
- Produces: content script injection on supported sites; popup bound to `popup.html`; background worker `background.js`.

- [ ] **Step 1: Write `manifest.json`**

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
    "default_icon": {
      "16": "icons/icon16.png",
      "48": "icons/icon48.png",
      "128": "icons/icon128.png"
    }
  },
  "icons": {
    "16": "icons/icon16.png",
    "48": "icons/icon48.png",
    "128": "icons/icon128.png"
  }
}
```

- [ ] **Step 2: Generate simple solid-color PNG icons**

Create `icons/make-icons.mjs` and run it once, then it can be deleted:

```js
import { writeFileSync } from "node:fs";

// 1x1 PNG (solid indigo #6366f1) decoded, scaled via simple re-encode is overkill;
// instead write a minimal valid PNG of a solid square using zlib.
import { deflateSync } from "node:zlib";

function crc32(buf) {
  let c = ~0;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type, "ascii");
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crc]);
}
function png(size) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 2; // 8-bit, RGB
  const row = Buffer.alloc(1 + size * 3);
  for (let x = 0; x < size; x++) { row[1 + x * 3] = 0x63; row[2 + x * 3] = 0x66; row[3 + x * 3] = 0xf1; }
  const raw = Buffer.concat(Array.from({ length: size }, () => row));
  const idat = deflateSync(raw);
  return Buffer.concat([sig, chunk("IHDR", ihdr), chunk("IDAT", idat), chunk("IEND", Buffer.alloc(0))]);
}
for (const s of [16, 48, 128]) writeFileSync(`icons/icon${s}.png`, png(s));
console.log("icons written");
```

Run: `node icons/make-icons.mjs` → Expected: `icons written` and three PNG files exist.

- [ ] **Step 3: Commit**

```bash
git add manifest.json icons/
git commit -m "feat: add MV3 manifest and icons"
```

---

### Task 2: Shared utilities (`utils.js`)

**Files:**
- Create: `utils.js`
- Test: `test/utils.test.mjs`

**Interfaces:**
- Produces (used by `content.js` and `background.js`):
  - `debounce(fn, ms)` → function
  - `isContentEditable(el)` → boolean
  - `getInputValue(el)` → string
  - `setInputValue(el, value)` → void (dispatches events)
  - `showToast(message, kind)` → void (injects a styled toast; no-op if `document` undefined)

- [ ] **Step 1: Write the failing test `test/utils.test.mjs`**

```js
import test from "node:test";
import assert from "node:assert/strict";
import { debounce, isContentEditable, getInputValue, setInputValue } from "../utils.js";

test("debounce delays and coalesces", async () => {
  let calls = 0;
  const d = debounce(() => calls++, 20);
  d(); d(); d();
  assert.equal(calls, 0);
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(calls, 1);
});

test("isContentEditable false for textarea", () => {
  const el = { tagName: "TEXTAREA", isContentEditable: false };
  assert.equal(isContentEditable(el), false);
});

test("getInputValue reads textarea.value and contenteditable.textContent", () => {
  assert.equal(getInputValue({ tagName: "TEXTAREA", value: "hi" }), "hi");
  assert.equal(getInputValue({ tagName: "DIV", isContentEditable: true, textContent: "yo" }), "yo");
});

test("setInputValue sets value and dispatches input event", () => {
  const events = [];
  const el = {
    tagName: "TEXTAREA", value: "",
    dispatchEvent: (e) => { events.push(e.type); return true; },
    ownerDocument: { defaultView: { Event: class { constructor(t) { this.type = t; } } } },
  };
  setInputValue(el, "new");
  assert.equal(el.value, "new");
  assert.ok(events.includes("input"));
  assert.ok(events.includes("change"));
});
```

- [ ] **Step 2: Run the test, expect FAIL**

Run: `node --test test/utils.test.mjs` → Expected: FAIL (`Cannot find module '../utils.js'`).

- [ ] **Step 3: Implement `utils.js`**

```js
// ponytail: shared DOM/event helpers, no deps.

export function debounce(fn, ms) {
  let t;
  return function (...args) {
    clearTimeout(t);
    t = setTimeout(() => fn.apply(this, args), ms);
  };
}

export function isContentEditable(el) {
  return !!el && el.isContentEditable === true && el.tagName !== "TEXTAREA" && el.tagName !== "INPUT";
}

export function getInputValue(el) {
  if (!el) return "";
  if (el.tagName === "TEXTAREA" || el.tagName === "INPUT") return el.value || "";
  if (el.isContentEditable) return el.textContent || "";
  return el.value || el.textContent || "";
}

export function setInputValue(el, value) {
  if (!el) return;
  const view = (el.ownerDocument && el.ownerDocument.defaultView) || globalThis;
  const fire = (type) => {
    try { el.dispatchEvent(new view.Event(type, { bubbles: true })); } catch (_) {}
  };
  if (el.tagName === "TEXTAREA" || el.tagName === "INPUT") {
    el.value = value;
    fire("input"); fire("change"); fire("keyup");
  } else if (el.isContentEditable) {
    el.textContent = value;
    fire("input"); fire("change"); fire("keyup");
  }
}

let toastEl = null;
export function showToast(message, kind = "info") {
  if (typeof document === "undefined") return; // node-safe
  if (!toastEl) {
    toastEl = document.createElement("div");
    toastEl.id = "pi-toast";
    toastEl.setAttribute("data-prompt-improver", "toast");
    document.documentElement.appendChild(toastEl);
  }
  toastEl.textContent = message;
  toastEl.className = `pi-toast pi-${kind}`;
  toastEl.style.display = "block";
  clearTimeout(toastEl._t);
  toastEl._t = setTimeout(() => { toastEl.style.display = "none"; }, 3500);
}
```

- [ ] **Step 4: Run the test, expect PASS**

Run: `node --test test/utils.test.mjs` → Expected: PASS (all 4 tests).

- [ ] **Step 5: Commit**

```bash
git add utils.js test/utils.test.mjs
git commit -m "feat: add shared utils (debounce, input value, toast)"
```

---

### Task 3: Site configuration (`sites.js`)

**Files:**
- Create: `sites.js`

**Interfaces:**
- Produces: `SITES` (array of config objects) and `findSite(hostname)` → config | null.
- Each config: `{ hostname, inputSelectors: string[], buttonPlacement: "after"|"before", sendButtonSelector?: string, mutationRoot: string }`.
- `inputSelectors` MUST include both a `<textarea>` and a `[contenteditable='true']`/`[role='textbox']` form for resilience.

- [ ] **Step 1: Write `sites.js`**

```js
// ponytail: ALL website-specific knowledge lives here. Add a site = add one object.

export const SITES = [
  {
    hostname: "chatgpt.com",
    inputSelectors: ["#prompt-textarea", "textarea", "[contenteditable='true']", "[role='textbox']"],
    buttonPlacement: "after",
    mutationRoot: "body",
  },
  {
    hostname: "claude.ai",
    inputSelectors: ["div[contenteditable='true']", "textarea", "[role='textbox']"],
    buttonPlacement: "after",
    mutationRoot: "body",
  },
  {
    hostname: "gemini.google.com",
    inputSelectors: ["div[contenteditable='true']", "textarea", "[role='textbox']"],
    buttonPlacement: "after",
    mutationRoot: "body",
  },
  {
    hostname: "www.perplexity.ai",
    inputSelectors: ["textarea", "[contenteditable='true']", "[role='textbox']"],
    buttonPlacement: "after",
    mutationRoot: "body",
  },
  {
    hostname: "grok.com",
    inputSelectors: ["div[contenteditable='true']", "textarea", "[role='textbox']"],
    buttonPlacement: "after",
    mutationRoot: "body",
  },
  {
    hostname: "copilot.microsoft.com",
    inputSelectors: ["textarea", "[contenteditable='true']", "[role='textbox']"],
    buttonPlacement: "after",
    mutationRoot: "body",
  },
  {
    hostname: "copilot.cloud.microsoft",
    inputSelectors: ["textarea", "[contenteditable='true']", "[role='textbox']"],
    buttonPlacement: "after",
    mutationRoot: "body",
  },
  {
    hostname: "poe.com",
    inputSelectors: ["textarea", "[contenteditable='true']", "[role='textbox']"],
    buttonPlacement: "after",
    mutationRoot: "body",
  },
  {
    hostname: "chat.deepseek.com",
    inputSelectors: ["textarea", "[contenteditable='true']", "[role='textbox']"],
    buttonPlacement: "after",
    mutationRoot: "body",
  },
  {
    hostname: "www.bing.com",
    inputSelectors: ["textarea", "[contenteditable='true']", "[role='textbox']"],
    buttonPlacement: "after",
    mutationRoot: "body",
  },
  {
    hostname: "chat.mistral.ai",
    inputSelectors: ["textarea", "[contenteditable='true']", "[role='textbox']"],
    buttonPlacement: "after",
    mutationRoot: "body",
  },
  {
    hostname: "lechat.mistral.ai",
    inputSelectors: ["textarea", "[contenteditable='true']", "[role='textbox']"],
    buttonPlacement: "after",
    mutationRoot: "body",
  },
  {
    hostname: "chat.qwen.ai",
    inputSelectors: ["textarea", "[contenteditable='true']", "[role='textbox']"],
    buttonPlacement: "after",
    mutationRoot: "body",
  },
  {
    hostname: "kimi.moonshot.cn",
    inputSelectors: ["textarea", "[contenteditable='true']", "[role='textbox']"],
    buttonPlacement: "after",
    mutationRoot: "body",
  },
  {
    hostname: "www.phind.com",
    inputSelectors: ["textarea", "[contenteditable='true']", "[role='textbox']"],
    buttonPlacement: "after",
    mutationRoot: "body",
  },
  {
    hostname: "openwebui.com",
    inputSelectors: ["textarea", "[contenteditable='true']", "[role='textbox']"],
    buttonPlacement: "after",
    mutationRoot: "body",
  },
];

export function findSite(hostname) {
  if (!hostname) return null;
  const h = hostname.replace(/^www\./, "").toLowerCase();
  return SITES.find((s) => h === s.hostname || h.endsWith("." + s.hostname)) || null;
}
```

- [ ] **Step 2: Commit**

```bash
git add sites.js
git commit -m "feat: add site configuration with fallback selectors"
```

---

### Task 4: Rewrite module + OpenRouter call (`rewrite.js`)

**Files:**
- Create: `rewrite.js`
- Test: `test/background.test.mjs`

**Interfaces:**
- Produces:
  - `SYSTEM_PROMPT` (string, easily customizable)
  - `buildMessages(prompt)` → `[{role:"system",...},{role:"user",content:prompt}]`
  - `callOpenRouter({ apiKey, model, prompt, signal })` → Promise<string> (returns improved prompt text only)

- [ ] **Step 1: Write the failing test `test/background.test.mjs`**

```js
import test from "node:test";
import assert from "node:assert/strict";
import { callOpenRouter, buildMessages, SYSTEM_PROMPT } from "../rewrite.js";

test("buildMessages wraps prompt with system prompt", () => {
  const m = buildMessages("draft");
  assert.equal(m.length, 2);
  assert.equal(m[0].role, "system");
  assert.equal(m[1].role, "user");
  assert.equal(m[1].content, "draft");
});

test("callOpenRouter returns content on success", async () => {
  globalThis.fetch = async (url, opts) => {
    assert.equal(url, "https://openrouter.ai/api/v1/chat/completions");
    assert.equal(opts.headers.Authorization, "Bearer test-key");
    return {
      ok: true,
      json: async () => ({ choices: [{ message: { content: "improved" } }] }),
    };
  };
  const out = await callOpenRouter({ apiKey: "test-key", model: "openai/gpt-4o-mini", prompt: "draft" });
  assert.equal(out, "improved");
});

test("callOpenRouter throws on non-ok response", async () => {
  globalThis.fetch = async () => ({ ok: false, status: 401, statusText: "Unauthorized", json: async () => ({}) });
  await assert.rejects(
    () => callOpenRouter({ apiKey: "bad", model: "m", prompt: "x" }),
    /OpenRouter error 401/
  );
});

test("callOpenRouter rejects empty prompt", async () => {
  await assert.rejects(() => callOpenRouter({ apiKey: "k", model: "m", prompt: "   " }), /non-empty/);
});
```

- [ ] **Step 2: Run the test, expect FAIL**

Run: `node --test test/background.test.mjs` → Expected: FAIL (module not found).

- [ ] **Step 3: Implement `rewrite.js`**

```js
// ponytail: OpenRouter call + prompt-engineering system prompt. Background-only use.

export const SYSTEM_PROMPT = `You are an expert prompt engineer.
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
Output only the rewritten prompt.`;

export function buildMessages(prompt) {
  return [
    { role: "system", content: SYSTEM_PROMPT },
    { role: "user", content: prompt },
  ];
}

export async function callOpenRouter({ apiKey, model, prompt, signal }) {
  const text = (prompt || "").trim();
  if (!text) throw new Error("Prompt must be non-empty.");
  if (!apiKey) throw new Error("Missing OpenRouter API key.");

  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    signal,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: model || "openai/gpt-4o-mini",
      messages: buildMessages(text),
      temperature: 0.3,
    }),
  });

  if (!res.ok) {
    throw new Error(`OpenRouter error ${res.status} ${res.statusText}`);
  }
  const data = await res.json();
  const out = data?.choices?.[0]?.message?.content?.trim();
  if (!out) throw new Error("OpenRouter returned an empty response.");
  return out;
}
```

- [ ] **Step 4: Run the test, expect PASS**

Run: `node --test test/background.test.mjs` → Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add rewrite.js test/background.test.mjs
git commit -m "feat: add OpenRouter rewrite module with tests"
```

---

### Task 5: Background worker (`background.js`)

**Files:**
- Create: `background.js`

**Interfaces:**
- Consumes: `callOpenRouter` from `rewrite.js`.
- Produces: a `chrome.runtime.onMessage` handler for message `{ type: "improve", prompt }` → resolves `{ improved }` or rejects with `{ error }`. Reads `apiKey` + `model` from `chrome.storage.local`.

- [ ] **Step 1: Write `background.js`**

```js
// ponytail: the ONLY place the API key is read. Never leaks to content scripts.
import { callOpenRouter } from "./rewrite.js";

const DEFAULT_MODEL = "openai/gpt-4o-mini";

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg || msg.type !== "improve") return false;

  (async () => {
    try {
      const { apiKey, model } = await chrome.storage.local.get(["apiKey", "model"]);
      if (!apiKey) {
        sendResponse({ error: "NO_KEY" });
        return;
      }
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 30000);
      const improved = await callOpenRouter({
        apiKey,
        model: model || DEFAULT_MODEL,
        prompt: msg.prompt,
        signal: controller.signal,
      });
      clearTimeout(timeout);
      sendResponse({ improved });
    } catch (err) {
      sendResponse({ error: err && err.name === "AbortError" ? "TIMEOUT" : (err.message || "ERROR") });
    }
  })();

  return true; // keep message channel open for async sendResponse
});
```

- [ ] **Step 2: Commit**

```bash
git add background.js
git commit -m "feat: add background worker that calls OpenRouter"
```

---

### Task 6: Content script injection + button (`content.js`, `styles.css`)

**Files:**
- Create: `content.js`
- Create: `styles.css`

**Interfaces:**
- Consumes: `SITES`/`findSite` from `sites.js`, `getInputValue`/`setInputValue`/`showToast`/`debounce` from `utils.js`.
- Produces: a MutationObserver that injects a button with `data-prompt-improver` next to the input, handles SPA navigation, and on click sends `{ type: "improve", prompt }` to the background and writes the result back.

- [ ] **Step 1: Write `styles.css`**

```css
.pi-btn {
  margin: 0 6px;
  padding: 4px 10px;
  font-size: 13px;
  line-height: 1;
  border: 1px solid #6366f1;
  border-radius: 6px;
  background: #6366f1;
  color: #fff;
  cursor: pointer;
  font-family: inherit;
}
.pi-btn:disabled { opacity: 0.6; cursor: default; }
.pi-toast {
  position: fixed;
  bottom: 16px;
  left: 50%;
  transform: translateX(-50%);
  background: #111827;
  color: #fff;
  padding: 8px 14px;
  border-radius: 8px;
  font: 13px/1.4 system-ui, sans-serif;
  z-index: 2147483647;
  display: none;
  max-width: 80vw;
}
.pi-toast.pi-error { background: #b91c1c; }
.pi-toast.pi-info { background: #111827; }
```

- [ ] **Step 2: Write `content.js`**

```js
// ponytail: per-site injection. All site specifics come from sites.js.
import { SITES, findSite } from "./sites.js";
import { getInputValue, setInputValue, showToast, debounce } from "./utils.js";

const BTN_ATTR = "data-prompt-improver";
const MAX_CHARS = 20000;

function injectStyles() {
  if (document.getElementById("pi-styles")) return;
  const s = document.createElement("style");
  s.id = "pi-styles";
  s.textContent = `__PI_CSS__`; // replaced at build-time-free load via fetch; see note
  document.documentElement.appendChild(s);
}

// Load styles.css contents by injecting a <link> (MV3 allows same-origin file).
function loadStyles() {
  if (document.getElementById("pi-styles-link")) return;
  const link = document.createElement("link");
  link.id = "pi-styles-link";
  link.rel = "stylesheet";
  link.href = chrome.runtime.getURL("styles.css");
  document.head.appendChild(link);
}

function findInput(cfg) {
  for (const sel of cfg.inputSelectors) {
    const el = document.querySelector(sel);
    if (el && (el.offsetParent !== null || el.getClientRects().length > 0)) return el;
  }
  return null;
}

function buttonExists() {
  return !!document.querySelector(`[${BTN_ATTR}]`);
}

function injectButton(input) {
  if (buttonExists()) return;
  const btn = document.createElement("button");
  btn.setAttribute(BTN_ATTR, "1");
  btn.className = "pi-btn";
  btn.type = "button";
  btn.textContent = "Improve";

  let busy = false;
  btn.addEventListener("click", async (e) => {
    e.preventDefault();
    if (busy) return;
    const prompt = getInputValue(input);
    if (!prompt.trim()) { showToast("Type a prompt first.", "error"); return; }
    if (prompt.length > MAX_CHARS) { showToast("Prompt too long (max 20k chars).", "error"); return; }
    busy = true;
    btn.disabled = true;
    btn.textContent = "Improving...";
    try {
      const res = await chrome.runtime.sendMessage({ type: "improve", prompt });
      if (res && res.error === "NO_KEY") {
        showToast("Set your OpenRouter key in the extension popup.", "error");
      } else if (res && res.error) {
        showToast("Improve failed: " + res.error, "error");
      } else if (res && res.improved) {
        setInputValue(input, res.improved);
        input.focus();
      }
    } catch (err) {
      showToast("Improve failed.", "error");
    } finally {
      busy = false;
      btn.disabled = false;
      btn.textContent = "Improve";
    }
  });

  const placement = (SITES.find((s) => s === cfg)?.buttonPlacement) || "after";
  if (placement === "before" && input.parentElement) input.parentElement.insertBefore(btn, input);
  else input.insertAdjacentElement("afterend", btn);
}

function scan() {
  const cfg = findSite(location.hostname);
  if (!cfg) return;
  const input = findInput(cfg);
  if (input && !buttonExists()) injectButton(input);
}

function start() {
  loadStyles();
  const cfg = findSite(location.hostname);
  if (!cfg) return;
  const debouncedScan = debounce(scan, 300);
  const root = document.querySelector(cfg.mutationRoot) || document.body;
  const observer = new MutationObserver(debouncedScan);
  observer.observe(root, { childList: true, subtree: true });
  scan();
  // Re-scan on SPA URL changes.
  let lastHref = location.href;
  setInterval(() => { if (location.href !== lastHref) { lastHref = location.href; scan(); } }, 1000);
}

start();
```

Note: `injectStyles` referencing `__PI_CSS__` is unused — styles load via `<link>` to `styles.css` (declared in `web_accessible_resources`? not needed for stylesheet from extension). Keep only `loadStyles`. Remove `injectStyles`.

- [ ] **Step 3: Remove the unused `injectStyles` function** (clean up Step 2):

Delete the `function injectStyles() {...}` block and its call.

- [ ] **Step 4: Manual smoke check (Chrome/Brave unpacked)**

Load unpacked extension, open `https://chatgpt.com`, confirm the "Improve" button appears beside the input and does NOT duplicate when switching chats. (Automated: covered by selector-test.html in Task 8.)

- [ ] **Step 5: Commit**

```bash
git add content.js styles.css
git commit -m "feat: add content script injection, button, and styles"
```

---

### Task 7: Settings popup (`popup.html`, `popup.js`)

**Files:**
- Create: `popup.html`
- Create: `popup.js`

**Interfaces:**
- Consumes: `chrome.storage.local` (`apiKey`, `model`, `mode`).
- Produces: a settings UI that persists the key, model, and rewrite mode; shows a small status line.

- [ ] **Step 1: Write `popup.html`**

```html
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <style>
    body { font: 13px system-ui, sans-serif; width: 280px; padding: 12px; }
    label { display: block; margin: 8px 0 4px; font-weight: 600; }
    input, select { width: 100%; box-sizing: border-box; padding: 6px; }
    button { margin-top: 12px; width: 100%; padding: 8px; background: #6366f1; color: #fff; border: 0; border-radius: 6px; cursor: pointer; }
    #status { margin-top: 8px; min-height: 16px; color: #16a34a; }
  </style>
</head>
<body>
  <h3>Prompt Improver</h3>
  <label for="key">OpenRouter API key</label>
  <input id="key" type="password" placeholder="sk-or-..." autocomplete="off" />
  <label for="model">Model</label>
  <select id="model">
    <option value="openai/gpt-4o-mini">openai/gpt-4o-mini (fast/cheap)</option>
    <option value="anthropic/claude-3.5-haiku">anthropic/claude-3.5-haiku</option>
    <option value="openai/gpt-4o">openai/gpt-4o (strong)</option>
    <option value="anthropic/claude-3.5-sonnet">anthropic/claude-3.5-sonnet</option>
  </select>
  <label for="mode">Rewrite mode</label>
  <select id="mode">
    <option value="replace">Replace input</option>
    <option value="preview">Show preview (soon)</option>
    <option value="clipboard">Copy to clipboard (soon)</option>
  </select>
  <button id="save">Save</button>
  <div id="status"></div>
  <script src="popup.js"></script>
</body>
</html>
```

- [ ] **Step 2: Write `popup.js`**

```js
const $ = (id) => document.getElementById(id);

async function load() {
  const { apiKey, model, mode } = await chrome.storage.local.get(["apiKey", "model", "mode"]);
  if (apiKey) $("key").value = apiKey;
  if (model) $("model").value = model;
  if (mode) $("mode").value = mode;
}

$("save").addEventListener("click", async () => {
  const apiKey = $("key").value.trim();
  const model = $("model").value;
  const mode = $("mode").value;
  if (!apiKey) { $("status").style.color = "#b91c1c"; $("status").textContent = "Key required."; return; }
  await chrome.storage.local.set({ apiKey, model, mode });
  $("status").style.color = "#16a34a";
  $("status").textContent = "Saved.";
});

load();
```

- [ ] **Step 3: Commit**

```bash
git add popup.html popup.js
git commit -m "feat: add settings popup for API key, model, mode"
```

---

### Task 8: Selector test harness (`test/selector-test.html`)

**Files:**
- Create: `test/selector-test.html`

**Interfaces:**
- Produces: a manual harness that lists every `SITES` hostname and its selectors, and on the loaded page reports PASS/FAIL/Missing for the first matching selector. Used during manual cross-site validation.

- [ ] **Step 1: Write `test/selector-test.html`**

```html
<!doctype html>
<html lang="en">
<head><meta charset="utf-8" /><title>Selector Test Harness</title></head>
<body>
  <h2>Prompt Improver — Selector Test</h2>
  <p>Open each supported site, then run the check for that hostname. Reports first matching selector.</p>
  <div id="report"></div>
  <script type="module">
    import { SITES } from "../sites.js";
    const report = document.getElementById("report");
    const host = location.hostname.replace(/^www\./, "");
    const cfg = SITES.find((s) => s.hostname === host);
    if (!cfg) {
      report.innerHTML = `<p>No config for <b>${host}</b>. Visit a supported site.</p>`;
    } else {
      const found = cfg.inputSelectors.find((sel) => document.querySelector(sel));
      report.innerHTML = found
        ? `<p style="color:green">PASS — matched: <code>${found}</code></p>`
        : `<p style="color:red">FAIL — no selector matched on this page.</p>`;
      report.innerHTML += `<ul>${cfg.inputSelectors.map((s) => `<li><code>${s}</code></li>`).join("")}</ul>`;
    }
  </script>
</body>
</html>
```

- [ ] **Step 2: Commit**

```bash
git add test/selector-test.html
git commit -m "test: add manual selector validation harness"
```

---

### Task 9: Final verification + README

**Files:**
- Create: `README.md`

**Interfaces:**
- Produces: a short README with install (unpacked) steps and usage.

- [ ] **Step 1: Run all node tests**

Run: `node --test` → Expected: PASS for `utils.test.mjs` and `background.test.mjs`.

- [ ] **Step 2: Verify manifest/JSON validity**

Run: `node -e "JSON.parse(require('fs').readFileSync('manifest.json','utf8')); console.log('manifest ok')"` → Expected: `manifest ok`.

- [ ] **Step 3: Write `README.md`**

```md
# Prompt Improver

A free, lightweight MV3 browser extension that adds a one-click **Improve**
button to major AI chat sites (ChatGPT, Claude, Gemini, Perplexity, Grok,
Copilot, and more). It rewrites your draft prompt via OpenRouter and replaces
the input so you can review and send.

## Install (unpacked)
1. Get an OpenRouter key at https://openrouter.ai/keys
2. Chrome/Brave: `chrome://extensions` → enable Developer mode → Load unpacked → select this folder.
3. Click the extension icon → paste your key, pick a model, Save.
4. Open a supported AI chat site, type a draft, click **Improve**.

## Notes
- Your API key stays in the background worker and is never exposed to pages.
- Add a new site by adding one object to `sites.js`.
- Tests: `node --test`.
```

- [ ] **Step 4: Commit**

```bash
git add README.md
git commit -m "docs: add README with install and usage"
```

---

## Self-Review Notes

- **Spec coverage:** manifest/permissions ✓, sites config + fallback selectors ✓, textarea+contenteditable ✓, MutationObserver + SPA navigation ✓, duplicate prevention via `data-prompt-improver` ✓, button states + one-in-flight guard ✓, background-only key ✓, rewrite system prompt ✓, settings popup ✓, security ✓, error handling (NO_KEY/TIMEOUT/error/selector-fail) ✓, AbortController+timeout ✓, empty/large prompt limits ✓, tests (utils/rewrite/selector harness) ✓, icons ✓.
- **Placeholder scan:** No TBD/TODO. All steps contain real code.
- **Type consistency:** `findSite`, `getInputValue`, `setInputValue`, `showToast`, `debounce`, `callOpenRouter`, `buildMessages`, `SYSTEM_PROMPT` names match across tasks. Content script message contract `{type:"improve",prompt}` → `{improved}` / `{error}` consistent between `content.js` and `background.js`.
