# Architecture

Prompt Improver is intentionally small and modular. Every file has one responsibility.

## Trust boundaries

```
┌──────────────────────────────────────────────┐
│ Browser (Chromium MV3)                       │
│  Content script (content.js)  ⇄  Background worker │
│     page DOM                  (background.js)   │
│                                      │ provider.rewrite()│
│                                      ▼                 │
│                                Provider layer (providers/*.js) │
│                                      ▼ HTTPS         │
│                                LLM provider (OpenRouter/…) │
└──────────────────────────────────────────────┘
```

1. **Page ↔ Content script** — untrusted; content script never receives the API key.
2. **Content script ↔ Background** — IPC via `chrome.runtime.sendMessage`; only `{type, prompt, requestId}` leaves the page.
3. **Background ↔ Provider** — HTTPS; the API key is sent only here, in the `Authorization` header.

## Files

| File | Responsibility |
|---|---|
| `manifest.json` | Permissions, content-script matches, background worker, popup, icons, `web_accessible_resources`. |
| `background.js` | **Only place the API key is read.** Resolves settings, enforces a 30s `AbortController` timeout, calls the rewrite pipeline, replies with `{improved}` or an error code. |
| `content.js` | Only file touching the page DOM. Dynamically imports `sites.js` + `utils.js` (MV3 content scripts can't static-import), injects the button, handles SPA navigation, writes the result back. |
| `rewrite.js` | Provider-agnostic orchestrator: validate → cache → `provider.rewrite()`. |
| `providers/` | `base.js` (shared contract) + one module per backend. `index.js` is the registry/factory. |
| `prompts.js` | Versioned system prompt + style presets. |
| `sites.js` | **All** website-specific config (selectors, placement, metadata). |
| `utils.js` | Pure/shared DOM + event + toast helpers. |
| `popup.html` / `popup.js` | Settings UI (provider, key, model, custom model, style, mode, local base URL). |
| `styles.css` | Button + toast presentation. |

## Why dynamic import in `content.js`

MV3 `content_scripts.js` entries are classic scripts and can't use static `import`. The canonical, dependency-free pattern is `await import(chrome.runtime.getURL("…"))`. The imported modules are listed in `web_accessible_resources` so they load reliably. The import is wrapped in `try/catch` and **fails loud** (toast + `console.error`) rather than silently, so any loading regression is visible.

## Adding a site

Append one object to `SITES` in `sites.js`. No logic changes. Set `lastVerified`/`version` so future maintenance is trackable.

## Adding a provider

1. Add `providers/<name>.js` extending `Provider` (implement `rewrite()`).
2. Add one entry to `REGISTRY` in `providers/index.js`.
3. Optionally add model entries to the popup's `MODELS` map.

No core changes required.

## Caching

`rewrite.js` keeps a short-lived in-memory `Map` keyed by `provider|model|style|prompt` (TTL 5 min). It skips the network on a hit. The cache lives only in the background worker and is cleared when the worker suspends.
