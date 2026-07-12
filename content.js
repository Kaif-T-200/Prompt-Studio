// ponytail: content script (classic). Dynamically imports our own modules
// (MV3 content scripts can't use static import) and injects the Improve button.

(async () => {
  const { findSite } = await import(chrome.runtime.getURL("sites.js"));
  const utils = await import(chrome.runtime.getURL("utils.js"));
  const { getInputValue, setInputValue, showToast, debounce } = utils;

  const BTN_ATTR = "data-prompt-improver";
  const MAX_CHARS = 20000;

  const cfg = findSite(location.hostname);
  if (!cfg || !cfg.enabled) return;

  // Inject styles once (extension origin, safe).
  if (!document.getElementById("pi-styles-link")) {
    const link = document.createElement("link");
    link.id = "pi-styles-link";
    link.rel = "stylesheet";
    link.href = chrome.runtime.getURL("styles.css");
    document.head.appendChild(link);
  }

  function findInput() {
    for (const sel of cfg.inputSelectors) {
      const el = document.querySelector(sel);
      if (el && (el.offsetParent !== null || el.getClientRects().length > 0)) return el;
    }
    return null;
  }

  function findToolbar() {
    if (cfg.buttonPlacement !== "toolbar") return null;
    for (const sel of (cfg.toolbarSelectors || [])) {
      const el = document.querySelector(sel);
      if (el) return el;
    }
    return null;
  }

  function buttonExists() {
    return !!document.querySelector(`[${BTN_ATTR}]`);
  }

  let reqId = 0;

  function injectButton(input) {
    if (buttonExists()) return;
    const btn = document.createElement("button");
    btn.setAttribute(BTN_ATTR, "1");
    btn.className = "pi-btn";
    btn.type = "button";
    btn.textContent = "Improve";
    btn.setAttribute("aria-label", "Improve prompt");

    let busy = false;
    btn.addEventListener("click", async (e) => {
      e.preventDefault();
      if (busy) return;
      const el = findInput() || input;
      const prompt = getInputValue(el);
      if (!prompt.trim()) { showToast("Type a prompt first.", "error"); return; }
      if (prompt.length > MAX_CHARS) { showToast("Prompt too long (max 20k chars).", "error"); return; }

      busy = true;
      btn.disabled = true;
      btn.textContent = "Improving...";
      const id = ++reqId;
      try {
        const res = await chrome.runtime.sendMessage({ type: "improve", prompt, requestId: id });
        if (!res || res.requestId !== id) return; // stale response
        if (res.error === "ERR_NO_API_KEY") {
          showToast("Set your provider key in the extension popup.", "error");
        } else if (res.error) {
          showToast("Improve failed: " + res.error, "error");
        } else if (res.improved) {
          setInputValue(el, res.improved);
          el.focus();
        }
      } catch (err) {
        showToast("Improve failed.", "error");
      } finally {
        busy = false;
        btn.disabled = false;
        btn.textContent = "Improve";
      }
    });

    const toolbar = findToolbar();
    if (toolbar) toolbar.appendChild(btn);
    else if (cfg.buttonPlacement === "before" && input.parentElement) input.parentElement.insertBefore(btn, input);
    else input.insertAdjacentElement("afterend", btn);
  }

  function scan() {
    const input = findInput();
    if (input && !buttonExists()) injectButton(input);
  }

  const debouncedScan = debounce(scan, 300);
  const root = document.querySelector(cfg.mutationRoot) || document.body;
  const observer = new MutationObserver(debouncedScan);
  observer.observe(root, { childList: true, subtree: true });
  scan();

  // SPA navigation: re-inject if the URL changed.
  let lastHref = location.href;
  setInterval(() => {
    if (location.href !== lastHref) {
      lastHref = location.href;
      scan();
    }
  }, 1000);
})();
