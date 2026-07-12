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
};

const $ = (id) => document.getElementById(id);
const isLocal = (p) => p === "ollama";

function fillModels(provider, selected) {
  const sel = $("model");
  sel.innerHTML = "";
  for (const m of (MODELS[provider] || [])) {
    const o = document.createElement("option");
    o.value = m.v;
    o.textContent = m.t;
    sel.appendChild(o);
  }
  if (selected) sel.value = selected;
}

function setStatus(msg, ok) {
  const el = $("status");
  el.textContent = msg;
  el.style.color = ok ? "#16a34a" : "#b91c1c";
}

async function load() {
  const s = await chrome.storage.local.get(["provider", "apiKey", "model", "style", "mode", "baseUrl"]);
  if (s.provider) $("provider").value = s.provider;
  if (s.apiKey) $("key").value = s.apiKey;
  fillModels(s.provider || "openrouter", s.model);
  if (s.style) $("style").value = s.style;
  if (s.mode) $("mode").value = s.mode;
  $("baseUrlRow").style.display = isLocal(s.provider || "openrouter") ? "" : "none";
  if (s.baseUrl) $("baseUrl").value = s.baseUrl;
}

$("provider").addEventListener("change", () => {
  const p = $("provider").value;
  fillModels(p);
  $("baseUrlRow").style.display = isLocal(p) ? "" : "none";
});

$("save").addEventListener("click", async () => {
  const provider = $("provider").value;
  const apiKey = $("key").value.trim();
  const model = $("model").value;
  const style = $("style").value;
  const mode = $("mode").value;
  const baseUrl = $("baseUrl").value.trim();
  if (!apiKey) { setStatus("Key required.", false); return; }
  await chrome.storage.local.set({
    provider,
    apiKey,
    model,
    style,
    mode,
    baseUrl: isLocal(provider) ? baseUrl : "",
  });
  setStatus("Saved.", true);
});

load();
