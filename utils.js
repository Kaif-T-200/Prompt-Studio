// ponytail: shared pure/DOM helpers. No deps, no secrets, no network.

/** Debounce: coalesce rapid calls into one trailing invocation. */
export function debounce(fn, ms) {
  let t;
  return function (...args) {
    clearTimeout(t);
    t = setTimeout(() => fn.apply(this, args), ms);
  };
}

/** True only for a real contenteditable element (not textarea/input). */
export function isContentEditable(el) {
  return !!el && el.isContentEditable === true && el.tagName !== "TEXTAREA" && el.tagName !== "INPUT";
}

/** Read the current value of a textarea, input, or contenteditable element. */
export function getInputValue(el) {
  if (!el) return "";
  if (el.tagName === "TEXTAREA" || el.tagName === "INPUT") return el.value || "";
  if (el.isContentEditable) return el.textContent || "";
  return el.value || el.textContent || "";
}

/**
 * Write `value` to an element and dispatch synthetic events so frameworks
 * (React/Vue) detect the change. Uses the native value setter to defeat
 * framework value-trackers.
 */
export function setInputValue(el, value) {
  if (!el) return;
  const view = (el.ownerDocument && el.ownerDocument.defaultView) || globalThis;
  const fire = (type) => {
    try { el.dispatchEvent(new view.Event(type, { bubbles: true })); } catch (_) {}
  };
  if (el.tagName === "TEXTAREA" || el.tagName === "INPUT") {
    // ponytail: resolve prototype via the element's own realm to avoid leaking
    // bare globals (also keeps node tests working); fallback to generic set.
    const Proto = (el.tagName === "TEXTAREA" ? view.HTMLTextAreaElement : view.HTMLInputElement)?.prototype
      || Object.prototype;
    const desc = Object.getOwnPropertyDescriptor(Proto, "value");
    if (desc && desc.set) desc.set.call(el, value);
    else el.value = value;
    fire("input"); fire("change"); fire("keyup");
  } else if (el.isContentEditable) {
    el.textContent = value; // never innerHTML — XSS risk
    fire("input"); fire("change"); fire("keyup");
  }
}

let toastEl = null;
/**
 * Singleton transient toast. Uses textContent (never innerHTML) and ARIA live
 * region semantics. No-op in non-DOM environments (e.g. node tests).
 */
export function showToast(message, kind = "info") {
  if (typeof document === "undefined") return;
  if (!toastEl) {
    toastEl = document.createElement("div");
    toastEl.id = "pi-toast";
    toastEl.setAttribute("data-prompt-improver", "toast");
    toastEl.setAttribute("role", "status");
    toastEl.setAttribute("aria-live", "polite");
    document.documentElement.appendChild(toastEl);
  }
  toastEl.textContent = message;
  toastEl.className = `pi-toast pi-${kind}`;
  toastEl.style.display = "block";
  clearTimeout(toastEl._t);
  toastEl._t = setTimeout(() => { toastEl.style.display = "none"; }, 3500);
}
