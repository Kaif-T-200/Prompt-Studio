import test from "node:test";
import assert from "node:assert/strict";
import { debounce, isContentEditable, getInputValue, setInputValue } from "../utils.js";

test("debounce delays and coalesces", async () => {
  let calls = 0;
  const d = debounce(() => calls++, 20);
  d(); d(); d();
  assert.equal(calls, 0);
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(calls, 1);
});

test("isContentEditable false for textarea", () => {
  const el = { tagName: "TEXTAREA", isContentEditable: false };
  assert.equal(isContentEditable(el), false);
});

test("getInputValue reads textarea.value and contenteditable.textContent", () => {
  assert.equal(getInputValue({ tagName: "TEXTAREA", value: "hi" }), "hi");
  assert.equal(getInputValue({ tagName: "DIV", isContentEditable: true, textContent: "yo" }), "yo");
});

test("setInputValue sets value and dispatches input/change", () => {
  const events = [];
  const el = {
    tagName: "TEXTAREA", value: "",
    dispatchEvent: (e) => { events.push(e.type); return true; },
    ownerDocument: { defaultView: { Event: class { constructor(t) { this.type = t; } } } },
  };
  setInputValue(el, "new");
  assert.equal(el.value, "new");
  assert.ok(events.includes("input"));
  assert.ok(events.includes("change"));
});
