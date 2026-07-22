# Security

Prompt Improver is built around a single hard rule: **your API key never leaves the background service worker.**

## Key isolation

- The key is read **only** in `background.js`, from `chrome.storage.local`.
- It is sent **only** in the `Authorization` header to the provider you selected, over HTTPS.
- It is **never** written to the page DOM, passed to content scripts, logged, or included in error messages.
- Background workers may suspend when idle; the key is re-read from storage on each request, so no in-memory copy is required.

## Least privilege

- Permissions requested: `storage`, `activeTab`.
- Host permissions: only the API origins of the supported providers (plus `localhost`/`127.0.0.1` for local models).
- Content scripts are scoped to explicit AI-site URL patterns — not `<all_urls>`.

## No dangerous APIs

- No `eval`, no `innerHTML` (the toast uses `textContent`), no `document.write`.
- Provider responses are validated (type, non-empty, size cap) before use; error payloads are detected.

## Data flow

```
user draft ──▶ content script ──▶ {type, prompt} ──▶ background ──▶ provider API
                                                                  (key sent here only)
improved ──▶ input box ◀── background ◀── provider response
```

The draft is transmitted only when you click **Improve**, and only to the provider you chose. Local providers (Ollama) keep prompts on-device entirely.

## Reporting

Report security issues privately to the maintainers before public disclosure.
