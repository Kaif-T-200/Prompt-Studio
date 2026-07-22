# Changelog

All notable changes to this project are documented here. The format is based on
[Keep a Changelog](https://keepachangelog.com/).

## [1.1.0] - 2026-07-22

### Added
- **Custom Logo & Vector Branding System:** Created primary vector SVG logo (`icons/logo.svg`) and high-resolution RGBA PNG extension icons (`icon16.png`, `icon48.png`, `icon128.png`) featuring a gradient squircle, command prompt bracket (`>_`), and glowing AI sparkle stars.
- **Branded Popup & Studio Header:** Embedded SVG logo into `popup.html` and `content.js` modal header.
- **Human-Friendly Error Toast Formatter:** Added `formatErrorMessage` helper in `content.js` to map technical error codes (`ERR_INVALID_RESPONSE`, `ERR_TIMEOUT`, `ERR_NETWORK`, `ERR_PROMPT_TOO_LONG`) into clear actionable user toast messages.

### Fixed
- **ERR_INVALID_RESPONSE Resolution:** Resolved response parsing failures across Gemini (multi-part candidate parts, safety & recitation block reasons), Anthropic (content block array filter), OpenRouter / OpenAI / OpenCode Zen (content arrays, reasoning `<think>` tag stripping), and Ollama (`/api/chat` and `/api/generate` fallback shapes).
- **Prompt Length Error Code Classification:** Fixed oversize input check in `rewrite.js` to throw `ERR_PROMPT_TOO_LONG` instead of `ERR_INVALID_RESPONSE`.
- **Extended Test Suite:** Expanded native test runner suite to 29 tests covering reasoning block stripping, array content blocks, Gemini multi-part responses, and safety filter error assertions.

## [1.0.0] - 2026-07-12

### Added
- Manifest V3 extension skeleton (no build step, no dependencies).
- Background service worker that isolates the API key and enforces a 30s request timeout.
- Content script that injects an "Improve" button, handles SPA navigation via `MutationObserver`, and writes the result back with framework-compatible events.
- Provider abstraction layer with six backends: OpenRouter (default), OpenAI, Anthropic, Google Gemini, Ollama (local), OpenCode Zen.
- Declarative site support for 18 AI chat sites (`sites.js`); adding a site is one config object.
- Settings popup: provider, API key, model, custom model, rewrite style, mode, and local base URL.
- Rewrite pipeline with validation and a 5-minute in-memory cache.
- Structured error codes (`ERR_NO_API_KEY`, `ERR_TIMEOUT`, `ERR_NETWORK`, `ERR_EMPTY_PROMPT`, `ERR_INVALID_RESPONSE`, `ERR_UNKNOWN`).
- Unit + integration tests (`test/`) and a manual selector harness (`selector-test.html`).
- Documentation: README, INSTALL, ARCHITECTURE, SECURITY.
