// ponytail: settings popup. Persists to chrome.storage.local. Never logs the key.

const MODELS = {
  openrouter: [
    { v: "openai/gpt-4o-mini", t: "openai/gpt-4o-mini (fast/cheap)" },
    { v: "anthropic/claude-3.5-haiku", t: "anthropic/claude-3.5-haiku" },
    { v: "openai/gpt-4o", t: "openai/gpt-4o (strong)" },
    { v: "anthropic/claude-3.5-sonnet", t: "anthropic/claude-3.5-sonnet" },
  ],
  openai: [
    { v: "gpt-4o-mini", t: "gpt-4o-mini (fast/cheap)" },
    { v: "gpt-4o", t: "gpt-4o (strong)" },
  ],
  anthropic: [
    { v: "claude-3-5-haiku-latest", t: "claude-3-5-haiku" },
    { v: "claude-3-5-sonnet-latest", t: "claude-3-5-sonnet" },
  ],
  gemini: [
    { v: "gemini-1.5-flash", t: "gemini-1.5-flash" },
    { v: "gemini-1.5-pro", t: "gemini-1.5-pro" },
  ],
  ollama: [
    { v: "llama3.1", t: "llama3.1" },
    { v: "mistral", t: "mistral" },
  ],
  opencodezen: [
    { v: "deepseek-v4-flash-free", t: "deepseek-v4-flash-free" },
    { v: "mimo-v2.5-free", t: "mimo-v2.5-free" },
    { v: "qwen3.6-plus-free", t: "qwen3.6-plus-free" },
    { v: "big-pickle", t: "big-pickle" },
  ],
};

const $ = (id) => document.getElementById(id);
const isLocal = (p) => p === "ollama";

function escapeHtml(str) {
  if (!str) return "";
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

// --- Tab Navigation ---
document.querySelectorAll(".popup-tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".popup-tab-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    const target = btn.dataset.popupTab;
    document.querySelectorAll(".popup-tab-content").forEach((c) => c.classList.remove("active"));
    const map = { settings: "popup-settings", history: "popup-history", starred: "popup-starred" };
    const el = $(map[target]);
    if (el) el.classList.add("active");
    if (target === "history") renderPopupHistory();
    if (target === "starred") renderPopupStarred();
  });
});

// --- Settings Tab (original logic, preserved) ---
function fillModels(list, selected) {
  const sel = $("model");
  sel.innerHTML = "";
  if (!list.length) {
    const o = document.createElement("option");
    o.value = "";
    o.textContent = "No models found";
    sel.appendChild(o);
    return;
  }
  for (const m of list) {
    const o = document.createElement("option");
    o.value = m.id;
    o.textContent = m.name || m.id;
    sel.appendChild(o);
  }
  if (selected) sel.value = selected;
}

function setStatus(msg, ok) {
  const el = $("status");
  el.textContent = msg;
  el.style.color = ok ? "#16a34a" : "#b91c1c";
}

function setModelStatus(msg) {
  $("modelStatus").textContent = msg || "";
}

async function fetchModels() {
  const provider = $("provider").value;
  const apiKey = $("key").value.trim();
  const baseUrl = $("baseUrl").value.trim();
  const btn = $("fetchModels");
  btn.disabled = true;
  setModelStatus("Fetching models…");
  const timeout = new Promise((_, reject) =>
    setTimeout(() => reject(new Error("timeout")), 16000)
  );
  try {
    const res = await Promise.race([
      chrome.runtime.sendMessage({
        type: "listModels",
        provider,
        apiKey,
        baseUrl,
      }),
      timeout,
    ]);
    if (res && res.error) {
      setModelStatus(`Provider error (${res.error}). Enter a model manually below.`);
      fillModels(MODELS[provider] || [], $("model").value);
      return;
    }
    const models = (res && res.models) || [];
    if (!models.length) {
      setModelStatus("No models returned — enter one manually below.");
      fillModels(MODELS[provider] || [], $("model").value);
      return;
    }
    models.sort((a, b) => String(a.name).localeCompare(String(b.name)));
    const current = $("model").value;
    fillModels(models, models.some((m) => m.id === current) ? current : models[0].id);
    setModelStatus(`${models.length} models loaded from ${provider}.`);
  } catch (err) {
    setModelStatus("Couldn't reach the provider. Enter a model manually below or retry.");
    fillModels(MODELS[provider] || [], $("model").value);
  } finally {
    btn.disabled = false;
  }
}

async function load() {
  const s = await chrome.storage.local.get(["provider", "apiKey", "model", "style", "mode", "baseUrl", "customModel", "maxTokens"]);
  const provider = s.provider || "openrouter";
  if (s.provider) $("provider").value = provider;
  if (s.apiKey) $("key").value = s.apiKey;
  fillModels(MODELS[provider] || [], s.model);
  if (s.style) $("style").value = s.style;
  if (s.customModel) $("customModel").value = s.customModel;
  if (s.maxTokens) $("maxTokens").value = s.maxTokens;
  $("baseUrlRow").style.display = isLocal(provider) ? "" : "none";
  if (s.baseUrl) $("baseUrl").value = s.baseUrl;
  // Auto-fetch the official list once a key is saved or provider is local.
  if (isLocal(provider) || s.apiKey) fetchModels();
}

$("provider").addEventListener("change", () => {
  const p = $("provider").value;
  fillModels(MODELS[p] || [], "");
  $("baseUrlRow").style.display = isLocal(p) ? "" : "none";
  chrome.storage.local.set({ provider: p });
  if (isLocal(p) || $("key").value.trim()) fetchModels();
});

// Picking a model from the list sticks immediately (clears any custom override).
$("model").addEventListener("change", () => {
  chrome.storage.local.set({ model: $("model").value, customModel: "" });
});

$("fetchModels").addEventListener("click", fetchModels);

$("test").addEventListener("click", async () => {
  const btn = $("test");
  btn.disabled = true;
  setStatus("Testing key…", true);
  try {
    const res = await chrome.runtime.sendMessage({
      type: "testKey",
      provider: $("provider").value,
      apiKey: $("key").value.trim(),
      model: $("model").value,
      customModel: $("customModel").value.trim(),
      baseUrl: $("baseUrl").value.trim(),
    });
    if (res && res.ok) setStatus("Key/connection works.", true);
    else setStatus("Test failed: " + ((res && res.error) || "unknown"), false);
  } catch (err) {
    setStatus("Test failed (no response).", false);
  } finally {
    btn.disabled = false;
  }
});

$("save").addEventListener("click", async () => {
  const provider = $("provider").value;
  const apiKey = $("key").value.trim();
  const model = $("model").value;
  const customModel = $("customModel").value.trim();
  const style = $("style").value;
  const baseUrl = $("baseUrl").value.trim();
  const maxTokensRaw = parseInt($("maxTokens").value, 10);
  const maxTokens = Number.isFinite(maxTokensRaw) && maxTokensRaw >= 64 ? maxTokensRaw : 1024;
  if (!isLocal(provider) && !apiKey) { setStatus("Key required.", false); return; }
  await chrome.storage.local.set({
    provider,
    apiKey,
    model,
    customModel,
    style,
    baseUrl: isLocal(provider) ? baseUrl : "",
    maxTokens,
  });
  setStatus("Saved.", true);
});

// --- History Tab ---
async function renderPopupHistory() {
  const container = $("popup-history-list");
  container.innerHTML = "";
  const s = await chrome.storage.local.get("history");
  const list = s.history || [];
  if (list.length === 0) {
    container.innerHTML = `<div class="popup-empty"><span>📭</span>No prompt history yet.<br>Use the ✨ Improve button on any AI chat site.</div>`;
    return;
  }
  const sorted = [...list].sort((a, b) => b.id - a.id);
  sorted.forEach((item) => {
    const el = document.createElement("div");
    el.className = "popup-list-item";
    el.innerHTML = `
      <div class="popup-list-meta">
        <span>🕒 ${escapeHtml(item.timestamp)}</span>
        <span>${escapeHtml(item.provider || "")}</span>
      </div>
      <div class="popup-list-text">${escapeHtml(item.improved)}</div>
      <div class="popup-list-actions">
        <button class="copy-btn">Copy</button>
        <button class="danger del-btn">Delete</button>
      </div>
    `;
    el.querySelector(".copy-btn").addEventListener("click", () => {
      navigator.clipboard.writeText(item.improved);
      setStatus("Copied to clipboard!", true);
    });
    el.querySelector(".del-btn").addEventListener("click", async () => {
      const updated = list.filter((i) => i.id !== item.id);
      await chrome.storage.local.set({ history: updated });
      renderPopupHistory();
    });
    container.appendChild(el);
  });
  // Clear all button
  const clearBtn = document.createElement("button");
  clearBtn.className = "clear-all-btn";
  clearBtn.textContent = "Clear All History";
  clearBtn.addEventListener("click", async () => {
    await chrome.storage.local.set({ history: [] });
    renderPopupHistory();
  });
  container.appendChild(clearBtn);
}

// --- Starred Tab ---
async function renderPopupStarred() {
  const container = $("popup-starred-list");
  container.innerHTML = "";
  const s = await chrome.storage.local.get("favorites");
  const list = s.favorites || [];
  if (list.length === 0) {
    container.innerHTML = `<div class="popup-empty"><span>⭐</span>No starred prompts yet.<br>Star prompts from the Prompt Studio overlay.</div>`;
    return;
  }
  const sorted = [...list].sort((a, b) => b.id - a.id);
  sorted.forEach((item) => {
    const el = document.createElement("div");
    el.className = "popup-list-item";
    el.innerHTML = `
      <div class="popup-list-meta">
        <span>⭐ ${escapeHtml(item.timestamp)}</span>
      </div>
      <div class="popup-list-text">${escapeHtml(item.prompt)}</div>
      <div class="popup-list-actions">
        <button class="copy-btn">Copy</button>
        <button class="danger del-btn">Remove</button>
      </div>
    `;
    el.querySelector(".copy-btn").addEventListener("click", () => {
      navigator.clipboard.writeText(item.prompt);
      setStatus("Copied to clipboard!", true);
    });
    el.querySelector(".del-btn").addEventListener("click", async () => {
      const updated = list.filter((i) => i.id !== item.id);
      await chrome.storage.local.set({ favorites: updated });
      renderPopupStarred();
    });
    container.appendChild(el);
  });
  // Clear all button
  const clearBtn = document.createElement("button");
  clearBtn.className = "clear-all-btn";
  clearBtn.textContent = "Clear All Starred";
  clearBtn.addEventListener("click", async () => {
    await chrome.storage.local.set({ favorites: [] });
    renderPopupStarred();
  });
  container.appendChild(clearBtn);
}

load();
