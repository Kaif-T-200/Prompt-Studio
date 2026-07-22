// ponytail: content script (classic). Dynamically imports our own modules
// (MV3 content scripts can't use static import) and injects the Improve button.

(async () => {
  let findSite, getInputValue, setInputValue, showToast, debounce;
  try {
    ({ findSite } = await import(chrome.runtime.getURL("sites.js")));
    ({ getInputValue, setInputValue, showToast, debounce } = await import(chrome.runtime.getURL("utils.js")));
  } catch (err) {
    // Fail loud, not silent: dynamic module loading is the one fragile step.
    console.error("[Prompt Improver] module load failed:", err);
    return;
  }

  const BTN_ATTR = "data-prompt-improver";
  const MAX_CHARS = 20000;

  // Retry once: the first message after a cold service-worker start can be
  // dropped before the listener is registered.
  async function sendWithRetry(msg, retries = 1) {
    for (let i = 0; i <= retries; i++) {
      try {
        if (!chrome || !chrome.runtime) {
           throw new Error('Extension runtime not available. Please reload the extension or restart the browser.');
         }
         return await chrome.runtime.sendMessage(msg);
      } catch (err) {
        if (i === retries) throw err;
        await new Promise((r) => setTimeout(r, 600));
      }
    }
  }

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
    btn.textContent = "✨ Improve";
    btn.setAttribute("aria-label", "Improve prompt");

    btn.addEventListener("click", async (e) => {
      e.preventDefault();
      const el = findInput() || input;
      const prompt = getInputValue(el);
      if (!prompt.trim()) { showToast("Type a prompt first.", "error"); return; }
      if (prompt.length > MAX_CHARS) { showToast("Prompt too long (max 20k chars).", "error"); return; }

      originalTargetInput = el;
      currentDraft = prompt;
      currentImproved = "";

      openModal();
      modalEl.querySelector("#pi-modal-compare").style.display = "none";
      modalEl.querySelector("#pi-modal-loading").style.display = "flex";
      modalEl.querySelector("#pi-undo-btn").style.display = "none";

      animateProgress(() => {
        // Animation finished naturally. If API is ready, checkFinished will handle it.
      });

      triggerImprove(prompt);
    });

    const toolbar = findToolbar();
    if (toolbar) {
      toolbar.appendChild(btn);
    } else {
      // Float over the input container's corner so it never sits inside the
      // text flow (which made it unclickable on some sites).
      const host = input.parentElement || input;
      if (getComputedStyle(host).position === "static") host.style.position = "relative";
      host.appendChild(btn);
      btn.classList.add("pi-float");
    }
  }

  // --- Prompt Engineering Studio Modal logic ---
  let modalEl = null;
  let currentDraft = "";
  let currentImproved = "";
  let originalTargetInput = null;
  let progressTimer = null;

  function formatErrorMessage(code) {
    if (!code) return "Unknown error occurred.";
    if (code === "ERR_INVALID_RESPONSE") return "The AI provider returned an empty or invalid response. Check your model selection or try again.";
    if (code === "ERR_NO_API_KEY") return "API key is missing. Set your provider key in the extension popup.";
    if (code === "ERR_PROMPT_TOO_LONG") return "Prompt is too long (max 20,000 characters).";
    if (code === "ERR_EMPTY_PROMPT") return "Please type a prompt first.";
    if (code === "ERR_TIMEOUT") return "Request timed out (30s). The AI provider may be overloaded.";
    if (code === "ERR_RESPONSE_TOO_LARGE") return "The AI output was too large to process.";
    if (code.startsWith("ERR_NETWORK:")) return code.replace("ERR_NETWORK:", "Network error: ");
    if (code.startsWith("ERR_NETWORK")) return "Network connection error. Check provider URL & API status.";
    return code;
  }

  function createModal() {
    if (modalEl) return;
    modalEl = document.createElement("div");
    modalEl.className = "pi-modal-backdrop";
    modalEl.id = "pi-modal-backdrop";
    modalEl.innerHTML = `
      <div class="pi-modal-container">
        <div class="pi-modal-header">
          <h3 style="display:flex;align-items:center;gap:8px;">
            <svg width="22" height="22" viewBox="0 0 512 512" fill="none" xmlns="http://www.w3.org/2000/svg">
              <rect x="24" y="24" width="464" height="464" rx="104" fill="url(#piModalBgGrad)" stroke="url(#piModalBorderGrad)" stroke-width="16"/>
              <path d="M 144 168 L 264 256 L 144 344" stroke="white" stroke-width="38" stroke-linecap="round" stroke-linejoin="round"/>
              <line x1="288" y1="344" x2="368" y2="344" stroke="#818cf8" stroke-width="34" stroke-linecap="round"/>
              <path d="M 348 100 Q 348 148 396 148 Q 348 148 348 196 Q 348 148 300 148 Q 348 148 348 100 Z" fill="#38bdf8"/>
              <defs>
                <linearGradient id="piModalBgGrad" x1="0" y1="0" x2="512" y2="512"><stop stop-color="#0f172a"/><stop offset="0.5" stop-color="#1e1b4b"/><stop offset="1" stop-color="#311042"/></linearGradient>
                <linearGradient id="piModalBorderGrad" x1="0" y1="0" x2="512" y2="512"><stop stop-color="#38bdf8"/><stop offset="0.5" stop-color="#818cf8"/><stop offset="1" stop-color="#c084fc"/></linearGradient>
              </defs>
            </svg>
            Prompt Studio
          </h3>
          <div class="pi-tab-group">
            <button class="pi-tab-btn pi-active" data-studio-tab="editor">Editor</button>
            <button class="pi-tab-btn" data-studio-tab="history">History</button>
            <button class="pi-tab-btn" data-studio-tab="favorites">Starred</button>
          </div>
          <button class="pi-close-btn" id="pi-close-modal">&times;</button>
        </div>
        
        <div class="pi-modal-body">
          <!-- EDITOR TAB -->
          <div id="studio-tab-editor-content" class="studio-tab-content">
            <!-- LOADING STATE -->
            <div class="pi-loading-body" id="pi-modal-loading">
              <div class="pi-spinner"></div>
              <h4 class="pi-status-heading">Engineering Your Prompt...</h4>
              <div class="pi-progress-list">
                <div class="pi-progress-step" id="step-0">🔍 Understanding Intent...</div>
                <div class="pi-progress-step" id="step-1">🌐 Detecting Domain...</div>
                <div class="pi-progress-step" id="step-2">📋 Expanding Requirements...</div>
                <div class="pi-progress-step" id="step-3">⚙️ Optimizing Prompt...</div>
                <div class="pi-progress-step" id="step-4">🛡️ Applying Best Practices...</div>
                <div class="pi-progress-step" id="step-5">✨ Finalizing Prompt...</div>
              </div>
            </div>

            <!-- COMPARISON STATE -->
            <div class="pi-compare-body" id="pi-modal-compare" style="display: none;">
              <div class="pi-compare-panels">
                <div class="pi-panel">
                  <label>Original Draft</label>
                  <div class="pi-panel-content" id="pi-original-text"></div>
                </div>
                <div class="pi-panel">
                  <label>Engineered Prompt</label>
                  <div class="pi-panel-content" id="pi-improved-text"></div>
                </div>
              </div>
              
              <div class="pi-modal-actions">
                <button class="pi-action-btn pi-primary" id="pi-replace-btn">Replace Original</button>
                <button class="pi-action-btn pi-secondary" id="pi-undo-btn" style="display: none;">Undo Replace</button>
                <button class="pi-action-btn pi-secondary" id="pi-copy-btn">Copy to Clipboard</button>
                <button class="pi-action-btn pi-secondary" id="pi-regen-btn">Regenerate</button>
                <button class="pi-action-btn pi-secondary" id="pi-fav-btn">★ Star Prompt</button>
                <button class="pi-action-btn pi-secondary" id="pi-export-btn">Export MD</button>
              </div>
            </div>
          </div>

          <!-- HISTORY TAB -->
          <div id="studio-tab-history-content" class="studio-tab-content" style="display: none;">
            <div class="pi-list-view" id="pi-history-list"></div>
          </div>

          <!-- STARRED TAB -->
          <div id="studio-tab-favorites-content" class="studio-tab-content" style="display: none;">
            <div class="pi-list-view" id="pi-favorites-list"></div>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(modalEl);

    // Setup click listeners
    modalEl.querySelector("#pi-close-modal").addEventListener("click", closeModal);
    modalEl.addEventListener("click", (e) => {
      if (e.target === modalEl) closeModal();
    });

    // Tab navigation
    modalEl.querySelectorAll(".pi-tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        modalEl.querySelectorAll(".pi-tab-btn").forEach((b) => b.classList.remove("pi-active"));
        btn.classList.add("pi-active");
        const target = btn.dataset.studioTab;
        modalEl.querySelectorAll(".studio-tab-content").forEach((c) => {
          c.style.display = c.id === `studio-tab-${target}-content` ? "block" : "none";
        });
        if (target === "history") renderHistoryTab();
        if (target === "favorites") renderFavoritesTab();
      });
    });

    // Editor action listeners
    modalEl.querySelector("#pi-replace-btn").addEventListener("click", () => {
      if (originalTargetInput && currentImproved) {
        setInputValue(originalTargetInput, currentImproved);
        showToast("Draft replaced with Engineered Prompt!", "info");
        modalEl.querySelector("#pi-undo-btn").style.display = "";
      }
    });

    modalEl.querySelector("#pi-undo-btn").addEventListener("click", () => {
      if (originalTargetInput && currentDraft) {
        setInputValue(originalTargetInput, currentDraft);
        showToast("Reverted back to original draft.", "info");
        modalEl.querySelector("#pi-undo-btn").style.display = "none";
      }
    });

    modalEl.querySelector("#pi-copy-btn").addEventListener("click", () => {
      navigator.clipboard.writeText(currentImproved).then(() => {
        showToast("Copied to clipboard!", "info");
        const copyBtn = modalEl.querySelector("#pi-copy-btn");
        const orig = copyBtn.textContent;
        copyBtn.textContent = "✓ Copied!";
        setTimeout(() => { copyBtn.textContent = orig; }, 2000);
      });
    });

    modalEl.querySelector("#pi-regen-btn").addEventListener("click", () => {
      modalEl.querySelector("#pi-modal-compare").style.display = "none";
      modalEl.querySelector("#pi-modal-loading").style.display = "flex";
      animateProgress();
      triggerImprove(currentDraft);
    });

    modalEl.querySelector("#pi-fav-btn").addEventListener("click", () => {
      if (currentImproved) {
        saveToFavorites(currentImproved);
      }
    });

    modalEl.querySelector("#pi-export-btn").addEventListener("click", () => {
      if (currentImproved) {
        exportAsMarkdown(currentImproved);
      }
    });

    window.addEventListener("keydown", handleKeydowns);
  }

  function openModal() {
    createModal();
    modalEl.querySelectorAll(".pi-tab-btn").forEach((b) => {
      if (b.dataset.studioTab === "editor") b.classList.add("pi-active");
      else b.classList.remove("pi-active");
    });
    modalEl.querySelectorAll(".studio-tab-content").forEach((c) => {
      c.style.display = c.id === "studio-tab-editor-content" ? "block" : "none";
    });
    modalEl.classList.add("pi-show");
  }

  function closeModal() {
    if (modalEl) {
      modalEl.classList.remove("pi-show");
      clearTimeout(progressTimer);
    }
  }

  function animateProgress(onFinish) {
    const stepsCount = 6;
    let activeIndex = 0;
    
    // Clear previous states
    for (let i = 0; i < stepsCount; i++) {
      const el = modalEl.querySelector(`#step-${i}`);
      if (el) {
        el.className = "pi-progress-step";
      }
    }

    function step() {
      if (activeIndex > 0) {
        const prev = modalEl.querySelector(`#step-${activeIndex - 1}`);
        if (prev) {
          prev.className = "pi-progress-step pi-done";
          if (!prev.textContent.startsWith("✓")) {
            prev.textContent = "✓ " + prev.textContent.substring(2);
          }
        }
      }

      if (activeIndex < stepsCount) {
        const current = modalEl.querySelector(`#step-${activeIndex}`);
        if (current) {
          current.className = "pi-progress-step pi-active";
        }
        activeIndex++;
        progressTimer = setTimeout(step, 400 + Math.random() * 200);
      } else {
        if (onFinish) onFinish();
      }
    }

    const stepsDefaultText = [
      "🔍 Understanding Intent...",
      "🌐 Detecting Domain...",
      "📋 Expanding Requirements...",
      "⚙️ Optimizing Prompt...",
      "🛡️ Applying Best Practices...",
      "✨ Finalizing Prompt..."
    ];
    for (let i = 0; i < stepsCount; i++) {
      const el = modalEl.querySelector(`#step-${i}`);
      if (el) el.textContent = stepsDefaultText[i];
    }

    step();
  }

  function fastForwardProgress(callback) {
    clearTimeout(progressTimer);
    const stepsCount = 6;
    const stepsDefaultText = [
      "🔍 Understanding Intent...",
      "🌐 Detecting Domain...",
      "📋 Expanding Requirements...",
      "⚙️ Optimizing Prompt...",
      "🛡️ Applying Best Practices...",
      "✨ Finalizing Prompt..."
    ];
    for (let i = 0; i < stepsCount; i++) {
      const el = modalEl.querySelector(`#step-${i}`);
      if (el) {
        el.className = "pi-progress-step pi-done";
        el.textContent = "✓ " + stepsDefaultText[i].substring(2);
      }
    }
    setTimeout(callback, 200);
  }

  async function triggerImprove(prompt) {
    const id = ++reqId;
    let responseReceived = false;
    let apiResponse = null;
    let apiError = null;

    const apiCall = sendWithRetry({ type: "improve", prompt, requestId: id })
      .then((res) => {
        responseReceived = true;
        apiResponse = res;
      })
      .catch((err) => {
        responseReceived = true;
        apiError = err;
      });

    const checkFinished = () => {
      if (responseReceived) {
        fastForwardProgress(() => {
          if (apiError) {
            const msg = apiError.message || "Unknown error";
            if (msg.includes("context invalidated") || msg.includes("Extension context invalidated")) {
              showToast("Extension was updated. Please refresh the page.", "error");
            } else {
              showToast("Improve failed: " + msg, "error");
            }
            closeModal();
          } else if (apiResponse) {
            if (apiResponse.error === "ERR_NO_API_KEY") {
              showToast("Set your provider key in the extension popup.", "error");
              closeModal();
            } else if (apiResponse.error) {
              showToast("Improve failed: " + apiResponse.error, "error");
              closeModal();
            } else if (apiResponse.improved) {
              currentImproved = apiResponse.improved;
              
              // Automatically replace draft in page text area
              setInputValue(originalTargetInput, currentImproved);
              modalEl.querySelector("#pi-undo-btn").style.display = "";

              // Load comparison screen
              modalEl.querySelector("#pi-original-text").textContent = currentDraft;
              modalEl.querySelector("#pi-improved-text").textContent = currentImproved;
              modalEl.querySelector("#pi-modal-loading").style.display = "none";
              modalEl.querySelector("#pi-modal-compare").style.display = "block";
            }
          }
        });
      } else {
        setTimeout(checkFinished, 200);
      }
    };

    setTimeout(checkFinished, 1200);
  }

  async function renderHistoryTab() {
    const container = modalEl.querySelector("#pi-history-list");
    container.innerHTML = "<div class='hint'>Loading history...</div>";
    const s = await chrome.storage.local.get("history");
    const list = s.history || [];
    if (list.length === 0) {
      container.innerHTML = "<div class='pi-empty-message'>No prompts in history yet.</div>";
      return;
    }
    container.innerHTML = "";
    const sorted = [...list].sort((a, b) => b.id - a.id);
    sorted.forEach((item) => {
      const el = document.createElement("div");
      el.className = "pi-list-item";
      el.innerHTML = `
        <div class="pi-list-item-meta">
          <span>🕒 ${item.timestamp}</span>
          <span>Provider: ${item.provider || "Unknown"}</span>
        </div>
        <div class="pi-list-item-prompt">${escapeHtml(item.improved)}</div>
        <div class="pi-list-item-actions">
          <button class="pi-action-btn pi-secondary pi-use-btn">Use</button>
          <button class="pi-action-btn pi-secondary pi-copy-btn">Copy</button>
          <button class="pi-action-btn pi-secondary pi-del-btn">Delete</button>
        </div>
      `;
      el.querySelector(".pi-use-btn").addEventListener("click", () => {
        if (originalTargetInput) {
          setInputValue(originalTargetInput, item.improved);
          currentDraft = item.original;
          currentImproved = item.improved;
          modalEl.querySelector("#pi-original-text").textContent = currentDraft;
          modalEl.querySelector("#pi-improved-text").textContent = currentImproved;
          modalEl.querySelector(".pi-tab-btn[data-studio-tab='editor']").click();
          modalEl.querySelector("#pi-undo-btn").style.display = "";
          showToast("Engineered prompt applied!", "info");
        }
      });
      el.querySelector(".pi-copy-btn").addEventListener("click", () => {
        navigator.clipboard.writeText(item.improved).then(() => showToast("Copied to clipboard!", "info"));
      });
      el.querySelector(".pi-del-btn").addEventListener("click", async () => {
        const updated = list.filter((i) => i.id !== item.id);
        await chrome.storage.local.set({ history: updated });
        renderHistoryTab();
        showToast("Removed from history.", "info");
      });
      container.appendChild(el);
    });
  }

  async function renderFavoritesTab() {
    const container = modalEl.querySelector("#pi-favorites-list");
    container.innerHTML = "<div class='hint'>Loading starred prompts...</div>";
    const s = await chrome.storage.local.get("favorites");
    const list = s.favorites || [];
    if (list.length === 0) {
      container.innerHTML = "<div class='pi-empty-message'>No starred prompts yet.</div>";
      return;
    }
    container.innerHTML = "";
    const sorted = [...list].sort((a, b) => b.id - a.id);
    sorted.forEach((item) => {
      const el = document.createElement("div");
      el.className = "pi-list-item";
      el.innerHTML = `
        <div class="pi-list-item-meta">
          <span>⭐ ${item.timestamp}</span>
        </div>
        <div class="pi-list-item-prompt">${escapeHtml(item.prompt)}</div>
        <div class="pi-list-item-actions">
          <button class="pi-action-btn pi-secondary pi-use-btn">Use</button>
          <button class="pi-action-btn pi-secondary pi-copy-btn">Copy</button>
          <button class="pi-action-btn pi-secondary pi-del-btn">Remove</button>
        </div>
      `;
      el.querySelector(".pi-use-btn").addEventListener("click", () => {
        if (originalTargetInput) {
          setInputValue(originalTargetInput, item.prompt);
          currentDraft = "";
          currentImproved = item.prompt;
          modalEl.querySelector("#pi-original-text").textContent = "";
          modalEl.querySelector("#pi-improved-text").textContent = currentImproved;
          modalEl.querySelector(".pi-tab-btn[data-studio-tab='editor']").click();
          modalEl.querySelector("#pi-undo-btn").style.display = "";
          showToast("Starred prompt applied!", "info");
        }
      });
      el.querySelector(".pi-copy-btn").addEventListener("click", () => {
        navigator.clipboard.writeText(item.prompt).then(() => showToast("Copied to clipboard!", "info"));
      });
      el.querySelector(".pi-del-btn").addEventListener("click", async () => {
        const updated = list.filter((i) => i.id !== item.id);
        await chrome.storage.local.set({ favorites: updated });
        renderFavoritesTab();
        showToast("Removed from Starred.", "info");
      });
      container.appendChild(el);
    });
  }

  async function saveToFavorites(prompt) {
    const s = await chrome.storage.local.get("favorites");
    const favorites = s.favorites || [];
    if (favorites.some((f) => f.prompt === prompt)) {
      showToast("Already starred!", "info");
      return;
    }
    favorites.push({
      id: Date.now(),
      timestamp: new Date().toLocaleString(),
      prompt,
    });
    await chrome.storage.local.set({ favorites });
    showToast("Saved to Starred!", "info");
  }

  function exportAsMarkdown(prompt) {
    const blob = new Blob([prompt], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `engineered-prompt-${Date.now()}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast("Exported as Markdown!", "info");
  }

  function escapeHtml(str) {
    if (!str) return "";
    return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");
  }

  function handleKeydowns(e) {
    if (!modalEl || !modalEl.classList.contains("pi-show")) return;
    
    if (e.key === "Escape") {
      closeModal();
    }
    
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      modalEl.querySelector("#pi-replace-btn").click();
      closeModal();
    }
    
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === "C") {
      e.preventDefault();
      modalEl.querySelector("#pi-copy-btn").click();
    }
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
