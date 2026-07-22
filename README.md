<div align="center">

  <img src="icons/logo.svg" alt="Prompt Studio Logo" width="128" height="128" />

  # ✨ Prompt Studio (Prompt Improver)

  **A lightweight, zero-dependency Manifest V3 browser extension that injects a multi-expert AI Prompt Engineering Studio into 18+ major AI chat platforms.**

  [![Manifest V3](https://img.shields.io/badge/Manifest-V3-6366f1?style=for-the-badge&logo=googlechrome&logoColor=white)](https://developer.chrome.com/docs/extensions/mv3/intro/)
  [![License: MIT](https://img.shields.io/badge/License-MIT-10b981?style=for-the-badge)](LICENSE)
  [![Tests](https://img.shields.io/badge/Tests-29%20Passing-38bdf8?style=for-the-badge&logo=node.js&logoColor=white)](#-development--testing)
  [![Dependencies](https://img.shields.io/badge/Dependencies-0%20(Pure%20ES)-a855f7?style=for-the-badge)](#-zero-build-step)

</div>

---

## 💡 What is Prompt Studio?

When interacting with LLMs (ChatGPT, Claude, Gemini, DeepSeek, etc.), the quality of your prompt directly dictates the quality of the answer. **Prompt Studio** injects an **"✨ Improve"** button directly into the input bar of your favorite AI chat sites. 

With one click, your raw draft is transformed into a structured **Master Prompt** using an advanced multi-expert prompt engineering engine. Review the side-by-side comparison, refine with custom styles, and apply it back to the chat box instantly.

---

## ✨ Features at a Glance

| Feature | Description |
|---------|-------------|
| 🌐 **18 Supported AI Sites** | ChatGPT, Claude, Gemini, Perplexity, Grok, Copilot, Poe, DeepSeek, Mistral, Le Chat, Qwen, Kimi, Phind, Open WebUI, NotebookLM, Manus — configured declaratively in `sites.js`. |
| 🤖 **6 LLM Providers** | OpenRouter, OpenAI, Anthropic, Google Gemini, Ollama (Local/Self-hosted), OpenCode Zen. |
| 🎨 **5 Engineering Styles** | **Balanced**, **Shorter & Concise**, **Longer & Detailed**, **More Creative**, **More Precise / Constraint-Focused**. |
| 🛡️ **Resilient Response Parsing** | Automatically filters reasoning blocks (`<think>...</think>`), handles content block arrays, multi-part Gemini responses, and provider safety filters without breaking. |
| 📊 **Interactive Studio Overlay** | 6-step progress visualization, side-by-side comparison (Original Draft vs Engineered Prompt), undo, copy, regenerate, star, and Markdown export. |
| ⭐ **History & Favorites** | 50-entry rolling history + unlimited starred prompts stored locally (`chrome.storage.local`). |
| 🔒 **Local-First Security** | Your API key **only** resides in the background service worker (`background.js`). Never exposed to content scripts, page DOM, or error logs. |
| ⚡ **Zero Build Step** | Pure ES modules, standard CSS, vanilla JS. Load unpacked directly into Chrome, Brave, Edge, or Arc. |
| ⌨️ **Keyboard Shortcuts** | `Esc` = Close modal, `Ctrl/Cmd+Enter` = Replace draft & close, `Ctrl/Cmd+Shift+C` = Copy engineered prompt. |

---

## 🌐 Supported AI Platforms

Prompt Studio automatically detects input fields across 18 major platforms:

- 🟢 **OpenAI ChatGPT** (`chatgpt.com`)
- 🟣 **Anthropic Claude** (`claude.ai`)
- 🔵 **Google Gemini** (`gemini.google.com`)
- 🌐 **Perplexity AI** (`perplexity.ai`)
- ⚡ **xAI Grok** (`grok.com`)
- 🟦 **Microsoft Copilot** (`copilot.microsoft.com`)
- 🟣 **Poe** (`poe.com`)
- 🐳 **DeepSeek** (`chat.deepseek.com`)
- 🟧 **Mistral & Le Chat** (`chat.mistral.ai` / `lechat.mistral.ai`)
- 🔴 **Alibaba Qwen** (`chat.qwen.ai`)
- 🌙 **Moonshot Kimi** (`kimi.moonshot.cn`)
- 🔍 **Phind** (`phind.com`)
- 🏠 **Open WebUI** (`openwebui.com`)
- 📓 **Google NotebookLM** (`notebooklm.google.com`)
- 🤖 **Manus AI** (`manus.im`)

---

## 🏗️ Architecture & Security Model

Prompt Studio follows strict **Chromium Manifest V3** trust boundary isolation:

```
┌─────────────────────────────────────────────────────────────────────────────┐
│ Browser (Chromium MV3)                                                      │
│                                                                             │
│  ┌─────────────────────────┐   sendMessage   ┌───────────────────────────┐ │
│  │ Content Script          │ ──────────────> │ Background Worker         │ │
│  │ (content.js)            │                 │ (background.js)           │ │
│  │ - Interacts with DOM    │ <────────────── │ - Reads API Key from      │ │
│  │ - NO API KEY ACCESS     │   {improved}    │   chrome.storage.local    │ │
│  └─────────────────────────┘                 └─────────────┬─────────────┘ │
│                                                            │               │
│                                           HTTPS API Call   │               │
│                                                            ▼               │
│                                              ┌───────────────────────────┐ │
│                                              │ LLM Provider Endpoint     │ │
│                                              │ (OpenRouter, Gemini, etc.)│ │
│                                              └───────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────────────┘
```

1. **Page ↔ Content Script**: Content scripts run in an isolated world and handle UI injection. Content scripts **never** read or hold API keys.
2. **Content Script ↔ Background Worker**: Messages transmit only prompt text, style settings, and request IDs via `chrome.runtime.sendMessage`.
3. **Background Worker ↔ Provider API**: API keys are injected into headers **only** inside background network calls over HTTPS (or local HTTP for Ollama).

---

## 📦 Quick Start / Installation

1. **Clone or Download** this repository:
   ```bash
   git clone https://github.com/your-username/Prompt-Enh.git
   ```
2. Open your browser's extension page:
   - Chrome: `chrome://extensions`
   - Brave: `brave://extensions`
   - Edge: `edge://extensions`
3. Enable **Developer mode** (toggle switch in the top right corner).
4. Click **Load unpacked** and select the root directory of this repository.
5. Click the **Prompt Studio** icon in your browser toolbar:
   - Select your preferred provider (e.g. OpenRouter, OpenAI, Gemini, Ollama).
   - Enter your API key (leave empty if using local Ollama).
   - Click **Save Settings**.
6. Visit any supported AI chat site, type a prompt draft, and click **✨ Improve**!

---

## 🧪 Development & Testing

This project uses Node.js's native test runner with **zero external dependencies**.

```bash
# Run the complete test suite (29 tests)
node --test test/

# Run individual test files
node --test test/providers.test.mjs
node --test test/rewrite.test.mjs
node --test test/utils.test.mjs

# Regenerate PNG icons from the logo generator
node icons/make-icons.mjs

# Package Chrome Web Store ZIP distribution (dist/prompt-improver.zip)
node scripts/package.mjs
```

---

## 📁 Project Structure

```
Prompt-Enh/
├── manifest.json            # MV3 extension manifest & permissions
├── background.js            # Background service worker & API key isolation
├── content.js               # Injected DOM controller & Prompt Studio modal
├── rewrite.js               # Provider-agnostic rewrite orchestrator & caching
├── prompts.js               # Multi-expert prompt engineering pipeline & styles
├── sites.js                 # Declarative configuration for 18 supported sites
├── utils.js                 # Shared DOM, event dispatch, and toast helpers
├── popup.html / popup.js    # Extension popup dashboard & settings manager
├── styles.css               # Injected UI styles, animations, & glassmorphism
├── icons/
│   ├── logo.svg             # Primary vector SVG logo
│   ├── make-icons.mjs       # Pure Node.js PNG icon generator script
│   ├── icon16.png           # 16x16 extension icon
│   ├── icon48.png           # 48x48 extension icon
│   └── icon128.png          # 128x128 extension icon
├── providers/               # Backend LLM provider modules
│   ├── base.js              # Provider abstract base class & response parsers
│   ├── openrouter.js        # OpenRouter provider implementation
│   ├── openai.js            # OpenAI provider implementation
│   ├── anthropic.js         # Anthropic Claude provider implementation
│   ├── gemini.js            # Google Gemini provider implementation
│   ├── ollama.js             # Local Ollama provider implementation
│   ├── opencodezen.js       # OpenCode Zen gateway implementation
│   └── index.js             # Provider registry & factory
├── test/                    # Native Node.js unit & integration tests
│   ├── providers.test.mjs   # Tests for provider parsers & error handling
│   ├── rewrite.test.mjs     # Tests for orchestrator & cache validation
│   └── utils.test.mjs       # Tests for DOM helpers & input setters
├── LICENSE                  # MIT License
└── README.md                # Comprehensive documentation
```

---

## 📄 License

Distributed under the **MIT License**. See [`LICENSE`](LICENSE) for more information.