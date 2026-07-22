// ponytail: all website-specific knowledge lives here. Adding a site = one object.
// `lastVerified` / `version` help track selector drift over time.

const VERIFIED = "2026-07-12";
const SITE_VERSION = "1.0";

/**
 * @typedef {Object} SiteConfig
 * @property {string} id
 * @property {string} displayName
 * @property {string} hostname
 * @property {boolean} enabled
 * @property {number} priority
 * @property {string[]} inputSelectors
 * @property {string[]} [toolbarSelectors]
 * @property {string} [sendButtonSelector]
 * @property {"after"|"before"|"toolbar"} buttonPlacement
 * @property {string} mutationRoot
 * @property {boolean} supportsTextarea
 * @property {boolean} supportsContentEditable
 * @property {string} lastVerified
 * @property {string} version
 */

/** @type {SiteConfig[]} */
export const SITES = [
  {
    id: "chatgpt", displayName: "ChatGPT", hostname: "chatgpt.com",
    enabled: true, priority: 100,
    inputSelectors: ["#prompt-textarea", "textarea", "[contenteditable='true']", "[role='textbox']"],
    toolbarSelectors: ["[data-testid='composer-footer-actions']", "form [class*='composer']"],
    buttonPlacement: "after", mutationRoot: "body",
    supportsTextarea: true, supportsContentEditable: true,
    lastVerified: VERIFIED, version: SITE_VERSION,
  },
  {
    id: "claude", displayName: "Claude", hostname: "claude.ai",
    enabled: true, priority: 100,
    inputSelectors: ["div[contenteditable='true']", "textarea", "[role='textbox']"],
    toolbarSelectors: ["[class*='composer'] [class*='actions']"],
    buttonPlacement: "after", mutationRoot: "body",
    supportsTextarea: true, supportsContentEditable: true,
    lastVerified: VERIFIED, version: SITE_VERSION,
  },
  {
    id: "gemini", displayName: "Gemini", hostname: "gemini.google.com",
    enabled: true, priority: 100,
    inputSelectors: ["div[contenteditable='true']", "textarea", "[role='textbox']"],
    buttonPlacement: "after", mutationRoot: "body",
    supportsTextarea: true, supportsContentEditable: true,
    lastVerified: VERIFIED, version: SITE_VERSION,
  },
  {
    id: "perplexity", displayName: "Perplexity", hostname: "www.perplexity.ai",
    enabled: true, priority: 90,
    inputSelectors: ["textarea", "[contenteditable='true']", "[role='textbox']"],
    buttonPlacement: "after", mutationRoot: "body",
    supportsTextarea: true, supportsContentEditable: true,
    lastVerified: VERIFIED, version: SITE_VERSION,
  },
  {
    id: "grok", displayName: "Grok", hostname: "grok.com",
    enabled: true, priority: 90,
    inputSelectors: ["div[contenteditable='true']", "textarea", "[role='textbox']"],
    buttonPlacement: "after", mutationRoot: "body",
    supportsTextarea: true, supportsContentEditable: true,
    lastVerified: VERIFIED, version: SITE_VERSION,
  },
  {
    id: "copilot", displayName: "Microsoft Copilot", hostname: "copilot.microsoft.com",
    enabled: true, priority: 90,
    inputSelectors: ["textarea", "[contenteditable='true']", "[role='textbox']"],
    buttonPlacement: "after", mutationRoot: "body",
    supportsTextarea: true, supportsContentEditable: true,
    lastVerified: VERIFIED, version: SITE_VERSION,
  },
  {
    id: "copilot-cloud", displayName: "Microsoft Copilot (cloud)", hostname: "copilot.cloud.microsoft",
    enabled: true, priority: 90,
    inputSelectors: ["textarea", "[contenteditable='true']", "[role='textbox']"],
    buttonPlacement: "after", mutationRoot: "body",
    supportsTextarea: true, supportsContentEditable: true,
    lastVerified: VERIFIED, version: SITE_VERSION,
  },
  {
    id: "poe", displayName: "Poe", hostname: "poe.com",
    enabled: true, priority: 80,
    inputSelectors: ["textarea", "[contenteditable='true']", "[role='textbox']"],
    buttonPlacement: "after", mutationRoot: "body",
    supportsTextarea: true, supportsContentEditable: true,
    lastVerified: VERIFIED, version: SITE_VERSION,
  },
  {
    id: "deepseek", displayName: "DeepSeek", hostname: "chat.deepseek.com",
    enabled: true, priority: 80,
    inputSelectors: ["textarea", "[contenteditable='true']", "[role='textbox']"],
    buttonPlacement: "after", mutationRoot: "body",
    supportsTextarea: true, supportsContentEditable: true,
    lastVerified: VERIFIED, version: SITE_VERSION,
  },
  {
    id: "bing", displayName: "Bing AI", hostname: "www.bing.com",
    enabled: true, priority: 80,
    inputSelectors: ["textarea", "[contenteditable='true']", "[role='textbox']"],
    buttonPlacement: "after", mutationRoot: "body",
    supportsTextarea: true, supportsContentEditable: true,
    lastVerified: VERIFIED, version: SITE_VERSION,
  },
  {
    id: "mistral", displayName: "Mistral Chat", hostname: "chat.mistral.ai",
    enabled: true, priority: 80,
    inputSelectors: ["textarea", "[contenteditable='true']", "[role='textbox']"],
    buttonPlacement: "after", mutationRoot: "body",
    supportsTextarea: true, supportsContentEditable: true,
    lastVerified: VERIFIED, version: SITE_VERSION,
  },
  {
    id: "lechat", displayName: "Le Chat", hostname: "lechat.mistral.ai",
    enabled: true, priority: 80,
    inputSelectors: ["textarea", "[contenteditable='true']", "[role='textbox']"],
    buttonPlacement: "after", mutationRoot: "body",
    supportsTextarea: true, supportsContentEditable: true,
    lastVerified: VERIFIED, version: SITE_VERSION,
  },
  {
    id: "qwen", displayName: "Qwen Chat", hostname: "chat.qwen.ai",
    enabled: true, priority: 80,
    inputSelectors: ["textarea", "[contenteditable='true']", "[role='textbox']"],
    buttonPlacement: "after", mutationRoot: "body",
    supportsTextarea: true, supportsContentEditable: true,
    lastVerified: VERIFIED, version: SITE_VERSION,
  },
  {
    id: "kimi", displayName: "Kimi", hostname: "kimi.moonshot.cn",
    enabled: true, priority: 80,
    inputSelectors: ["textarea", "[contenteditable='true']", "[role='textbox']"],
    buttonPlacement: "after", mutationRoot: "body",
    supportsTextarea: true, supportsContentEditable: true,
    lastVerified: VERIFIED, version: SITE_VERSION,
  },
  {
    id: "phind", displayName: "Phind", hostname: "www.phind.com",
    enabled: true, priority: 80,
    inputSelectors: ["textarea", "[contenteditable='true']", "[role='textbox']"],
    buttonPlacement: "after", mutationRoot: "body",
    supportsTextarea: true, supportsContentEditable: true,
    lastVerified: VERIFIED, version: SITE_VERSION,
  },
  {
    id: "openwebui", displayName: "Open WebUI", hostname: "openwebui.com",
    enabled: true, priority: 80,
    inputSelectors: ["textarea", "[contenteditable='true']", "[role='textbox']"],
    buttonPlacement: "after", mutationRoot: "body",
    supportsTextarea: true, supportsContentEditable: true,
    lastVerified: VERIFIED, version: SITE_VERSION,
  },
  {
    id: "notebooklm", displayName: "NotebookLM", hostname: "notebooklm.google.com",
    enabled: true, priority: 80,
    inputSelectors: ["div[contenteditable='true']", "textarea", "[role='textbox']"],
    buttonPlacement: "after", mutationRoot: "body",
    supportsTextarea: true, supportsContentEditable: true,
    lastVerified: VERIFIED, version: SITE_VERSION,
  },
  {
    id: "manus", displayName: "Manus", hostname: "manus.im",
    enabled: true, priority: 80,
    inputSelectors: ["textarea", "[contenteditable='true']", "[role='textbox']"],
    buttonPlacement: "after", mutationRoot: "body",
    supportsTextarea: true, supportsContentEditable: true,
    lastVerified: VERIFIED, version: SITE_VERSION,
  },
];

/**
 * Resolve the highest-priority enabled config for a page hostname.
 * Strips a leading "www." and matches exact host or suffix.
 * @param {string} hostname
 * @returns {SiteConfig|null}
 */
export function findSite(hostname) {
  if (!hostname) return null;
  const h = hostname.replace(/^www\./, "").toLowerCase();
  const matches = SITES.filter(
    (s) => s.enabled && (h === s.hostname || h.endsWith("." + s.hostname))
  );
  if (matches.length === 0) return null;
  return matches.sort((a, b) => b.priority - a.priority)[0];
}
