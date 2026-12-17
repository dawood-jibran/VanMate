import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
import vm from "node:vm";
import { webcrypto } from "node:crypto";

// Minimal DOM shim sufficient to run app.js and capture exact appEl.innerHTML snapshots
class SimpleEvent {
  constructor(type, opts = {}) { this.type = type; this.bubbles = Boolean(opts.bubbles); this.defaultPrevented = false; }
  preventDefault() { this.defaultPrevented = true; }
}
function decodeHtml(s) {
  return String(s).replace(/&amp;/g,"&").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&quot;/g,'"').replace(/&#39;/g,"'");
}
class SimpleElement {
  constructor(tag, attrs = {}) {
    this.tagName = tag.toUpperCase(); this.attributes = { ...attrs }; this.children = []; this.parentElement = null;
    this._text = ""; this.listeners = {}; this.dataset = {}; this.open = false; this.disabled = "disabled" in attrs;
    this._value = attrs.value !== undefined ? attrs.value : "";
    for (const [k, v] of Object.entries(attrs)) {
      if (k.startsWith("data-")) this.dataset[k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = v;
    }
  }
  get id() { return this.attributes.id || ""; }
  get className() { return this.attributes.class || ""; }
  get value() {
    if (this.tagName === "SELECT" && !this._value) {
      const sel = this.children.find((o) => "selected" in o.attributes) || this.children[0];
      return sel ? sel.value : "";
    }
    return this._value;
  }
  set value(v) { this._value = String(v ?? ""); }
  get isConnected() { let c = this; while (c) { if (c === docRoot) return true; c = c.parentElement; } return false; }
  get textContent() { return this.children.length === 0 ? this._text : this._text + this.children.map((c) => c.textContent).join(""); }
  set textContent(v) { this.children = []; this._text = String(v ?? ""); }
  get innerHTML() { return this._rawHtml ?? this.textContent; }
  set innerHTML(html) { this._rawHtml = String(html); this.children = []; this._text = ""; parseHtmlInto(String(html), this); }
  get elements() {
    const map = {};
    const walk = (n) => { for (const ch of n.children) { if (["INPUT","SELECT","TEXTAREA","BUTTON"].includes(ch.tagName) && ch.attributes.name) map[ch.attributes.name] = ch; walk(ch); } };
    walk(this); return map;
  }
  setAttribute(k, v) { this.attributes[k] = String(v); }
  getAttribute(k) { return k in this.attributes ? this.attributes[k] : null; }
  hasAttribute(k) { return k in this.attributes; }
  append(...nodes) { for (const n of nodes) { if (n instanceof SimpleElement) { n.parentElement = this; this.children.push(n); } else this._text += String(n); } }
  before(node) { if (!this.parentElement) return; const i = this.parentElement.children.indexOf(this); if (i >= 0) { node.parentElement = this.parentElement; this.parentElement.children.splice(i, 0, node); } }
  remove() { if (!this.parentElement) return; const i = this.parentElement.children.indexOf(this); if (i >= 0) this.parentElement.children.splice(i, 1); }
  addEventListener(t, fn) { (this.listeners[t] ??= []).push(fn); }
  dispatchEvent(ev) {
    if (!ev.target) ev.target = this;
    let c = this;
    while (c) { ev.currentTarget = c; for (const fn of c.listeners[ev.type] || []) fn.call(c, ev); if (!ev.bubbles) break; c = c.parentElement; }
    return !ev.defaultPrevented;
  }
  focus() { globalThis.document.activeElement = this; }
  click() { if (this.disabled) return; if (this.tagName === "A" && this.attributes.href?.startsWith("#")) globalThis.location.hash = this.attributes.href; this.dispatchEvent(new SimpleEvent("click", { bubbles: true })); }
  showModal() { this.open = true; }
  close() { if (!this.open) return; this.open = false; this.dispatchEvent(new SimpleEvent("close")); }
  matches(sel) {
    for (const part of sel.split(",").map((s) => s.trim())) {
      let rem = part, ok = true;
      const tm = rem.match(/^[a-zA-Z0-9_-]+/);
      if (tm) { if (this.tagName !== tm[0].toUpperCase()) ok = false; rem = rem.slice(tm[0].length); }
      while (ok && rem.length > 0) {
        if (rem[0] === "#") { const m = rem.match(/^#([a-zA-Z0-9_-]+)/); if (!m || this.id !== m[1]) ok = false; rem = rem.slice(m[0].length); }
        else if (rem[0] === ".") { const m = rem.match(/^\.([a-zA-Z0-9_-]+)/); if (!m || !this.className.split(/\s+/).includes(m[1])) ok = false; rem = rem.slice(m[0].length); }
        else if (rem[0] === "[") {
          const m = rem.match(/^\[([a-zA-Z0-9_-]+)(?:=(?:"([^"]*)"|'([^']*)'|([^\]]*)))?\]/);
          if (!m) { ok = false; break; }
          const a = m[1], v = m[2] ?? m[3] ?? m[4];
          if (a === "open") { if (!this.open) ok = false; }
          else if (v !== undefined) { if (this.getAttribute(a) !== v) ok = false; }
          else if (!this.hasAttribute(a)) ok = false;
          rem = rem.slice(m[0].length);
        } else { ok = false; break; }
      }
      if (ok) return true;
    }
    return false;
  }
  closest(sel) { let c = this; while (c) { if (c.matches(sel)) return c; c = c.parentElement; } return null; }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  querySelectorAll(sel) {
    const out = []; const walk = (n) => { for (const ch of n.children) { if (ch.matches(sel)) out.push(ch); walk(ch); } }; walk(this); return out;
  }
}
function parseAttrs(s) {
  const a = {}, re = /([a-zA-Z0-9_-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g; let m;
  while ((m = re.exec(s))) a[m[1]] = decodeHtml(m[2] ?? m[3] ?? m[4] ?? "");
  return a;
}
function parseHtmlInto(html, root) {
  const voids = new Set(["INPUT","BR","HR","IMG","META","LINK"]); const stack = [root];
  const re = /<(\/?)([a-zA-Z0-9]+)([^>]*)>|([^<]+)/g; let m;
  while ((m = re.exec(html))) {
    if (m[4]) stack[stack.length - 1]._text += decodeHtml(m[4]);
    else if (m[1] === "/") { for (let i = stack.length - 1; i > 0; i--) { if (stack[i].tagName === m[2].toUpperCase()) { stack.length = i; break; } } }
    else { const el = new SimpleElement(m[2], parseAttrs(m[3])); const p = stack[stack.length - 1]; el.parentElement = p; p.children.push(el); if (!voids.has(el.tagName) && !m[3].trim().endsWith("/")) stack.push(el); }
  }
}
class MemStore { constructor() { this.m = new Map(); } getItem(k) { return this.m.has(k) ? this.m.get(k) : null; } setItem(k, v) { this.m.set(k, String(v)); } removeItem(k) { this.m.delete(k); } clear() { this.m.clear(); } }

const docRoot = new SimpleElement("HTML");
const appEl = new SimpleElement("DIV", { id: "app" });
const toastEl = new SimpleElement("DIV", { id: "toast" });
const skipEl = new SimpleElement("A", { class: "skip", href: "#main" });
docRoot.append(skipEl, appEl, toastEl);
const winListeners = {}; let currentHash = "";
globalThis.window = globalThis;
globalThis.document = { activeElement: null, querySelector: (s) => docRoot.querySelector(s), querySelectorAll: (s) => docRoot.querySelectorAll(s), createElement: (t) => new SimpleElement(t) };
globalThis.localStorage = new MemStore(); globalThis.sessionStorage = new MemStore();
globalThis.location = { get hash() { return currentHash; }, set hash(v) { const n = v.startsWith("#") ? v : "#" + v; if (n !== currentHash) { currentHash = n; for (const fn of winListeners.hashchange || []) fn(new SimpleEvent("hashchange")); } } };
globalThis.window.addEventListener = (t, fn) => { (winListeners[t] ??= []).push(fn); };
globalThis.window.scrollTo = () => {};
Object.defineProperty(globalThis, "navigator", { value: { get onLine() { return true; } }, configurable: true });
if (!globalThis.crypto) globalThis.crypto = webcrypto;
globalThis.FormData = class FormData { constructor(f) { this.e = []; const w = (n) => { for (const c of n.children) { if (["INPUT","SELECT","TEXTAREA"].includes(c.tagName) && c.attributes.name) this.e.push([c.attributes.name, c.value]); w(c); } }; w(f); } [Symbol.iterator]() { return this.e[Symbol.iterator](); } };
globalThis.URL.createObjectURL = () => "blob:test"; globalThis.URL.revokeObjectURL = () => {};

const base = path.resolve(__dirname, "../../src");
vm.runInThisContext(fs.readFileSync(path.join(base, "js/storage.js"), "utf8"));
vm.runInThisContext(fs.readFileSync(path.join(base, "js/app.js"), "utf8"));

const snapDir = path.resolve(__dirname, "../06-evidence/ui_snapshots");
fs.mkdirSync(snapDir, { recursive: true });
function saveSnap(name) {
  fs.writeFileSync(path.join(snapDir, name + ".html"), JSON.stringify({ appHtml: appEl.innerHTML, toast: toastEl.textContent }));
}
async function submit(name, vals) {
  const f = appEl.querySelector(`form[data-form="${name}"]`);
  for (const [k, v] of Object.entries(vals)) f.elements[k].value = v;
  f.dispatchEvent(new SimpleEvent("submit", { bubbles: true }));
  await new Promise((r) => setTimeout(r, 15));
}

// Capture 8 key E2E UI states
go("welcome"); saveSnap("BB-01_Landing_Welcome");
go("login/parent"); saveSnap("BB-02_Parent_Login");
await submit("login", { contact: "parent@example.com", password: "VanMate123" }); saveSnap("BB-03_Parent_Dashboard");
go("vans"); saveSnap("BB-04_Browse_Vans");
go("seat/VM-204"); await submit("seat", { van: "VM-204", child: "bilal", stop: "Canal View Gate" }); saveSnap("BB-05_Seat_Request_Pending");
go("receipt/VM-R108"); saveSnap("BB-06_Parent_Fee_Receipt");
Store.signOut(); go("login/driver"); await submit("login", { contact: "driver@example.com", password: "VanMate123" });
go("requests"); saveSnap("BB-07_Driver_Seat_Requests");
appEl.querySelector('button[data-action="approve"]').click();
go("start-trip"); await submit("trip", { van: "VM-204", run: "Morning" });
appEl.querySelector('button[data-action="board"][data-id="sara"]').click();
saveSnap("BB-08_Driver_Active_Trip");
Store.signOut(); go("login/owner"); await submit("login", { contact: "owner@example.com", password: "VanMate123" });
go("reports"); await submit("report", { type: "Fees", from: "2026-11-01", to: "2026-11-30" }); saveSnap("BB-09_Owner_Fees_Report");
go("audit"); saveSnap("BB-10_Owner_Audit_History");
console.log("Captured 10 HTML UI snapshots.");
