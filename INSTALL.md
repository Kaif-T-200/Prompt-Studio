# Install Guide

Prompt Improver is a Manifest V3 extension and runs on all Chromium-based browsers.

## Chrome / Edge / Brave / Opera / Vivaldi / Arc

1. Get an API key:
   - OpenRouter: https://openrouter.ai/keys
   - OpenAI: https://platform.openai.com/api-keys
   - Anthropic: https://console.anthropic.com/settings/keys
   - Gemini: https://aistudio.google.com/app/apikey
   - Ollama: run locally, no key needed (set Base URL).
2. Open the extensions page for your browser:
   - Chrome: `chrome://extensions`
   - Edge: `edge://extensions`
   - Brave: `brave://extensions`
3. Enable **Developer mode** (toggle, top-right).
4. Click **Load unpacked** and select the extension folder (the one containing `manifest.json`).
5. Click the extension's toolbar icon to open the popup.
6. Choose a **Provider**, paste your **API key**, pick a **Model** (or enter a custom model), and click **Save**.
7. For **Ollama (local)**, also set **Base URL** (default `http://127.0.0.1:11434/api/chat`) and ensure Ollama is running.
8. Open any supported AI chat site, type a draft prompt, and click **Improve**.

## Permissions explained

- `storage` — saves your settings locally.
- `activeTab` — lets the extension act on the tab you're using.
- Host permissions — only the API origins of the providers you select (plus `localhost`/`127.0.0.1` for local models).

The extension can read/change data on the listed AI sites. This is required to find the prompt input and inject the button; it is disclosed and minimal.

## Updating

Reload the extension from the extensions page after pulling changes. If a site's button stops appearing, its selectors may have drifted — see [ARCHITECTURE.md](ARCHITECTURE.md) and re-run `test/selector-test.html` on that site.
