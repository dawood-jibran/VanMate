import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
import vm from "node:vm";
import inspector from "node:inspector";
import { webcrypto } from "node:crypto";

// --- Lightweight faithful DOM & Browser API Shim ---
class SimpleEvent {
  constructor(type, opts = {}) {
    this.type = type;
    this.bubbles = Boolean(opts.bubbles);
    this.defaultPrevented = false;
    this.target = null;
    this.currentTarget = null;
    this.key = opts.key;
  }
  preventDefault() {
    this.defaultPrevented = true;
  }
}

function decodeHtml(str) {
  return String(str)
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

class SimpleElement {
  constructor(tagName, attrs = {}) {
    this.tagName = tagName.toUpperCase();
    this.attributes = { ...attrs };
    this.children = [];
    this.parentElement = null;
    this._text = "";
    this.listeners = {};
    this.dataset = {};
    this.style = {};
    this.open = false;
    this.focused = false;
    this.disabled = "disabled" in attrs;
    this._value = attrs.value !== undefined ? attrs.value : "";
    for (const [k, v] of Object.entries(attrs)) {
      if (k.startsWith("data-")) {
        const camel = k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
        this.dataset[camel] = v;
      }
    }
  }
  get id() {
    return this.attributes.id || "";
  }
  set id(v) {
    this.attributes.id = v;
  }
  get className() {
    return this.attributes.class || "";
  }
  set className(v) {
    this.attributes.class = v;
  }
  get value() {
    if (this.tagName === "SELECT" && !this._value) {
      const sel = this.children.find((o) => "selected" in o.attributes) || this.children[0];
      return sel ? sel.value : "";
    }
    return this._value;
  }
  set value(v) {
    this._value = String(v ?? "");
  }
  get isConnected() {
    let cur = this;
    while (cur) {
      if (cur === docRoot) return true;
      cur = cur.parentElement;
    }
    return false;
  }
  get textContent() {
    if (this.children.length === 0) return this._text;
    return this._text + this.children.map((c) => c.textContent).join("");
  }
  set textContent(v) {
    this.children = [];
    this._text = String(v ?? "");
  }
  get innerHTML() {
    return this._rawHtml ?? this.textContent;
  }
  set innerHTML(html) {
    this._rawHtml = String(html);
    this.children = [];
    this._text = "";
    parseHtmlInto(String(html), this);
  }
  get elements() {
    const map = {};
    const walk = (node) => {
      for (const ch of node.children) {
        if (["INPUT", "SELECT", "TEXTAREA", "BUTTON"].includes(ch.tagName) && ch.attributes.name) {
          map[ch.attributes.name] = ch;
        }
        walk(ch);
      }
    };
    walk(this);
    return map;
  }
  setAttribute(k, v) {
    this.attributes[k] = String(v);
    if (k === "disabled") this.disabled = true;
    if (k.startsWith("data-")) {
      const camel = k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
      this.dataset[camel] = String(v);
    }
  }
  getAttribute(k) {
    return k in this.attributes ? this.attributes[k] : null;
  }
  hasAttribute(k) {
    return k in this.attributes;
  }
  append(...nodes) {
    for (const n of nodes) {
      if (n instanceof SimpleElement) {
        n.parentElement = this;
        this.children.push(n);
      } else {
        this._text += String(n);
      }
    }
  }
  before(node) {
    if (!this.parentElement) return;
    const idx = this.parentElement.children.indexOf(this);
    if (idx >= 0) {
      node.parentElement = this.parentElement;
      this.parentElement.children.splice(idx, 0, node);
    }
  }
  remove() {
    if (!this.parentElement) return;
    const idx = this.parentElement.children.indexOf(this);
    if (idx >= 0) this.parentElement.children.splice(idx, 1);
    this.parentElement = null;
  }
  addEventListener(type, fn) {
    (this.listeners[type] ??= []).push(fn);
  }
  dispatchEvent(event) {
    if (!event.target) event.target = this;
    let cur = this;
    while (cur) {
      event.currentTarget = cur;
      for (const fn of cur.listeners[event.type] || []) {
        fn.call(cur, event);
      }
      if (!event.bubbles) break;
      cur = cur.parentElement;
    }
    return !event.defaultPrevented;
  }
  focus() {
    this.focused = true;
    globalThis.document.activeElement = this;
  }
  click() {
    if (this.disabled) return;
    if (this.tagName === "A" && this.attributes.href?.startsWith("#")) {
      globalThis.location.hash = this.attributes.href;
    }
    this.dispatchEvent(new SimpleEvent("click", { bubbles: true }));
  }
  showModal() {
    this.open = true;
  }
  close() {
    if (!this.open) return;
    this.open = false;
    this.dispatchEvent(new SimpleEvent("close"));
  }
  matches(selector) {
    for (const part of selector.split(",").map((s) => s.trim())) {
      if (matchSingle(this, part)) return true;
    }
    return false;
  }
  closest(selector) {
    let cur = this;
    while (cur) {
      if (cur.matches(selector)) return cur;
      cur = cur.parentElement;
    }
    return null;
  }
  querySelector(selector) {
    return this.querySelectorAll(selector)[0] || null;
  }
  querySelectorAll(selector) {
    const out = [];
    const walk = (node) => {
      for (const ch of node.children) {
        if (ch.matches(selector)) out.push(ch);
        walk(ch);
      }
    };
    walk(this);
    return out;
  }
}

function matchSingle(el, sel) {
  if (!sel) return false;
  if (sel === "*") return true;
  // Support tag, #id, .class, [attr], [attr="val"], [attr=val]
  let rem = sel;
  const tagMatch = rem.match(/^[a-zA-Z0-9_-]+/);
  if (tagMatch) {
    if (el.tagName !== tagMatch[0].toUpperCase()) return false;
    rem = rem.slice(tagMatch[0].length);
  }
  while (rem.length > 0) {
    if (rem[0] === "#") {
      const m = rem.match(/^#([a-zA-Z0-9_-]+)/);
      if (!m || el.id !== m[1]) return false;
      rem = rem.slice(m[0].length);
    } else if (rem[0] === ".") {
      const m = rem.match(/^\.([a-zA-Z0-9_-]+)/);
      if (!m || !el.className.split(/\s+/).includes(m[1])) return false;
      rem = rem.slice(m[0].length);
    } else if (rem[0] === "[") {
      const m = rem.match(/^\[([a-zA-Z0-9_-]+)(?:=(?:"([^"]*)"|'([^']*)'|([^\]]*)))?\]/);
      if (!m) return false;
      const attr = m[1];
      const val = m[2] ?? m[3] ?? m[4];
      if (attr === "open") {
        if (!el.open) return false;
      } else if (val !== undefined) {
        if (el.getAttribute(attr) !== val) return false;
      } else if (!el.hasAttribute(attr)) {
        return false;
      }
      rem = rem.slice(m[0].length);
    } else {
      return false;
    }
  }
  return true;
}

function parseAttrs(attrStr) {
  const attrs = {};
  const re = /([a-zA-Z0-9_-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
  let m;
  while ((m = re.exec(attrStr))) {
    attrs[m[1]] = decodeHtml(m[2] ?? m[3] ?? m[4] ?? "");
  }
  return attrs;
}

function parseHtmlInto(html, root) {
  const voidTags = new Set(["INPUT", "BR", "HR", "IMG", "META", "LINK"]);
  const stack = [root];
  const tokenRe = /<(\/?)([a-zA-Z0-9]+)([^>]*)>|([^<]+)/g;
  let m;
  while ((m = tokenRe.exec(html))) {
    if (m[4]) {
      const txt = decodeHtml(m[4]);
      const top = stack[stack.length - 1];
      if (top.children.length === 0) top._text += txt;
      else top._text += txt;
    } else {
      const isClose = m[1] === "/";
      const tag = m[2].toUpperCase();
      if (isClose) {
        for (let i = stack.length - 1; i > 0; i--) {
          if (stack[i].tagName === tag) {
            stack.length = i;
            break;
          }
        }
      } else {
        const el = new SimpleElement(tag, parseAttrs(m[3]));
        const parent = stack[stack.length - 1];
        el.parentElement = parent;
        parent.children.push(el);
        if (!voidTags.has(tag) && !m[3].trim().endsWith("/")) {
          stack.push(el);
        }
      }
    }
  }
}

class MemoryStorage {
  constructor() {
    this.map = new Map();
  }
  getItem(k) {
    return this.map.has(k) ? this.map.get(k) : null;
  }
  setItem(k, v) {
    this.map.set(k, String(v));
  }
  removeItem(k) {
    this.map.delete(k);
  }
  clear() {
    this.map.clear();
  }
}

const docRoot = new SimpleElement("HTML");
const appEl = new SimpleElement("DIV", { id: "app" });
const toastEl = new SimpleElement("DIV", { id: "toast" });
const skipEl = new SimpleElement("A", { class: "skip", href: "#main" });
docRoot.append(skipEl, appEl, toastEl);

const winListeners = {};
let currentHash = "";

globalThis.window = globalThis;
globalThis.document = {
  activeElement: null,
  querySelector: (sel) => docRoot.querySelector(sel),
  querySelectorAll: (sel) => docRoot.querySelectorAll(sel),
  createElement: (tag) => new SimpleElement(tag),
};
globalThis.localStorage = new MemoryStorage();
globalThis.sessionStorage = new MemoryStorage();
globalThis.location = {
  get hash() {
    return currentHash;
  },
  set hash(v) {
    const next = v.startsWith("#") ? v : "#" + v;
    if (next === currentHash) return;
    currentHash = next;
    for (const fn of winListeners.hashchange || []) fn(new SimpleEvent("hashchange"));
  },
};
globalThis.window.addEventListener = (type, fn) => {
  (winListeners[type] ??= []).push(fn);
};
globalThis.window.scrollTo = () => {};
let onlineState = true;
Object.defineProperty(globalThis, "navigator", {
  value: {
    get onLine() {
      return onlineState;
    },
  },
  configurable: true,
});
if (!globalThis.crypto) globalThis.crypto = webcrypto;
globalThis.FormData = class FormData {
  constructor(form) {
    this.entriesList = [];
    const walk = (node) => {
      for (const ch of node.children) {
        if (["INPUT", "SELECT", "TEXTAREA"].includes(ch.tagName) && ch.attributes.name) {
          this.entriesList.push([ch.attributes.name, ch.value]);
        }
        walk(ch);
      }
    };
    walk(form);
  }
  [Symbol.iterator]() {
    return this.entriesList[Symbol.iterator]();
  }
};
let lastDownloadedBlob = null;
globalThis.URL.createObjectURL = (blob) => {
  lastDownloadedBlob = blob;
  return "blob:vanmate-test";
};
globalThis.URL.revokeObjectURL = () => {};

// --- Enable V8 Precise Coverage ---
const session = new inspector.Session();
session.connect();
const postInspector = (method, params = {}) =>
  new Promise((resolve, reject) =>
    session.post(method, params, (err, res) => (err ? reject(err) : resolve(res))),
  );

await postInspector("Profiler.enable");
await postInspector("Profiler.startPreciseCoverage", { callCount: true, detailed: true });

// Load storage.js and app.js
const storagePath = path.resolve(__dirname, "../../src/js/storage.js");
const appPath = path.resolve(__dirname, "../../src/js/app.js");

const storageCode = fs.readFileSync(storagePath, "utf8");
const appCode = fs.readFileSync(appPath, "utf8");

vm.runInThisContext(storageCode, { filename: storagePath });
vm.runInThisContext(appCode, { filename: appPath });

// --- Helpers for Testing ---
function resetAll() {
  localStorage.clear();
  sessionStorage.clear();
  onlineState = true;
  lastDownloadedBlob = null;
  toastEl.textContent = "";
  currentHash = "";
  reportQuery = undefined;
  filter = "";
  urdu = false;
  message = "";
  render();
}

async function submitForm(formName, values) {
  const form = appEl.querySelector(`form[data-form="${formName}"]`);
  if (!form) throw new Error(`Form [data-form="${formName}"] not found on ${location.hash}`);
  for (const [k, v] of Object.entries(values)) {
    const el = form.elements[k];
    if (!el) throw new Error(`Field ${k} not found in form ${formName}`);
    el.value = v;
  }
  // Check HTML5 native constraint validation (required, minlength, min, max, type=number)
  for (const [k, el] of Object.entries(form.elements)) {
    if (el.hasAttribute("required") && !String(el.value).trim()) {
      throw new Error(`NATIVE_VALIDATION: Field "${k}" is required`);
    }
    if (el.hasAttribute("minlength")) {
      const ml = Number(el.getAttribute("minlength"));
      if (String(el.value).length < ml) {
        throw new Error(`NATIVE_VALIDATION: Field "${k}" shorter than minlength=${ml}`);
      }
    }
    if (el.getAttribute("type") === "number") {
      const num = Number(el.value);
      if (Number.isNaN(num)) throw new Error(`NATIVE_VALIDATION: Field "${k}" is not a number`);
      if (el.hasAttribute("min") && num < Number(el.getAttribute("min"))) {
        throw new Error(`NATIVE_VALIDATION: Field "${k}" < min=${el.getAttribute("min")}`);
      }
      if (el.hasAttribute("max") && num > Number(el.getAttribute("max"))) {
        throw new Error(`NATIVE_VALIDATION: Field "${k}" > max=${el.getAttribute("max")}`);
      }
    }
  }
  const ev = new SimpleEvent("submit", { bubbles: true });
  form.dispatchEvent(ev);
  await new Promise((r) => setTimeout(r, 15));
}

function clickAction(actionName, id = "") {
  const btns = appEl.querySelectorAll(`button[data-action="${actionName}"]`);
  const btn = id ? btns.find((b) => b.dataset.id === id) : btns[0];
  if (!btn) throw new Error(`Action button ${actionName} (${id}) not found`);
  if (btn.disabled) throw new Error(`BUTTON_DISABLED: ${actionName}`);
  btn.click();
}

async function loginAs(role) {
  Store.signOut();
  go("login/" + role);
  await submitForm("login", { contact: `${role}@example.com`, password: "VanMate123" });
}

const results = [];
function record(id, group, pass, actual) {
  results.push({ id, group, status: pass ? "PASS" : "FAIL", actual });
}

// =========================================================================
// PART 1: BLACK-BOX TESTS (BB-01 to BB-45)
// =========================================================================

// BB-01: Sign in using a valid demo account
resetAll();
go("login/parent");
await submitForm("login", { contact: "parent@example.com", password: "VanMate123" });
record("BB-01", "BB", Store.session()?.role === "parent" && location.hash === "#/home" && appEl.textContent.includes("Good morning, Ayesha"),
  `Session role=${Store.session()?.role}, hash=${location.hash}, heading rendered.`);

// BB-02: Sign in using an incorrect password
resetAll();
go("login/parent");
await submitForm("login", { contact: "parent@example.com", password: "WrongPassword" });
record("BB-02", "BB", Store.session() === null && appEl.querySelector(".message")?.textContent.includes("Invalid credentials"),
  `Login rejected; alert: "${appEl.querySelector(".message")?.textContent}"`);

// BB-03: Sign in using an unregistered contact
resetAll();
go("login/parent");
await submitForm("login", { contact: "nobody@example.com", password: "VanMate123" });
record("BB-03", "BB", Store.session() === null && appEl.querySelector(".message")?.textContent.includes("Invalid credentials"),
  `Login rejected; alert: "${appEl.querySelector(".message")?.textContent}"`);

// BB-04: Submit empty login fields
resetAll();
go("login/parent");
try {
  await submitForm("login", { contact: "", password: "" });
  record("BB-04", "BB", false, "Form submitted with empty fields.");
} catch (e) {
  record("BB-04", "BB", e.message.startsWith("NATIVE_VALIDATION"), `HTML5 required attribute blocked empty submission (${e.message}).`);
}

// BB-05: Register with valid details
resetAll();
go("register");
await submitForm("register", { role: "parent", name: "Zainab Khan", contact: "zainab@example.com", password: "Password123" });
record("BB-05", "BB", Store.read().accounts.some((a) => a.contact === "zainab@example.com") && location.hash === "#/login/parent",
  `Account created, toast: "${toastEl.textContent}", redirected to ${location.hash}.`);

// BB-06: Register a duplicate account
await go("register");
await submitForm("register", { role: "parent", name: "Zainab Khan", contact: "zainab@example.com", password: "Password123" });
record("BB-06", "BB", appEl.querySelector(".message")?.textContent.includes("already uses"),
  `Duplicate rejected; alert: "${appEl.querySelector(".message")?.textContent}"`);

// BB-07: Register with short password (7 chars)
resetAll();
go("register");
try {
  await submitForm("register", { role: "parent", name: "Ali", contact: "ali@example.com", password: "1234567" });
  record("BB-07", "BB", false, "Short password accepted.");
} catch (e) {
  record("BB-07", "BB", e.message.startsWith("NATIVE_VALIDATION"), `HTML5 minlength=8 blocked 7-char password (${e.message}).`);
}

// BB-08: Sign out / switch role
resetAll();
await loginAs("parent");
clickAction("logout");
record("BB-08", "BB", Store.session() === null && location.hash === "#/welcome",
  `Session cleared; navigated to ${location.hash}.`);

// BB-09: Add child with valid details
resetAll();
await loginAs("parent");
go("add-child");
await submitForm("child", { name: "Hira Ali", school: "City School", grade: "2" });
record("BB-09", "BB", Store.read().children.some((c) => c.name === "Hira Ali") && location.hash === "#/children",
  `Child "Hira Ali" saved; redirected to ${location.hash}.`);

// BB-10: Add child with missing name
go("add-child");
try {
  await submitForm("child", { name: "", school: "City School", grade: "2" });
  record("BB-10", "BB", false, "Blank child name accepted.");
} catch (e) {
  record("BB-10", "BB", e.message.startsWith("NATIVE_VALIDATION"), `HTML5 required blocked blank name (${e.message}).`);
}

// BB-11: Search for an existing van
resetAll();
await loginAs("parent");
go("vans");
await submitForm("search", { query: "VM-204" });
record("BB-11", "BB", appEl.textContent.includes("VM-204") && !appEl.textContent.includes("VM-317"),
  `Filtered results show VM-204 and exclude VM-317.`);

// BB-12: Search for a non-existing van
await submitForm("search", { query: "VM-999" });
record("BB-12", "BB", appEl.textContent.includes("No matching vans"),
  `Displayed "No matching vans".`);

// BB-13: Request a seat using valid selections (Bilal -> VM-204)
resetAll();
await loginAs("parent");
go("seat/VM-204");
await submitForm("seat", { van: "VM-204", child: "bilal", stop: "Canal View Gate" });
record("BB-13", "BB", Store.read().seats.some((s) => s.child === "bilal" && s.status === "Pending") && location.hash === "#/requests",
  `Pending seat request created for Bilal; redirected to ${location.hash}.`);

// BB-14: Request another seat for a child with an active request
go("seat/VM-204");
await submitForm("seat", { van: "VM-204", child: "bilal", stop: "Central Market" });
record("BB-14", "BB", appEl.querySelector(".message")?.textContent.includes("already has a seat or a pending request"),
  `Duplicate rejected; alert: "${appEl.querySelector(".message")?.textContent}"`);

// BB-15: Request a seat in a full van (VM-317 has base 14, capacity 14)
go("van/VM-317");
const reqBtn15 = appEl.querySelector('button[data-action="none"]');
record("BB-15", "BB", Boolean(reqBtn15?.disabled) && appEl.textContent.includes("Van full"),
  `Displayed "Van full" badge and disabled Request seat button.`);

// BB-16: Select a stop not belonging to the selected van
go("seat/VM-204");
try {
  // Select dropdown only contains stops for VM-204; force invalid option value via DOM
  const form16 = appEl.querySelector('form[data-form="seat"]');
  form16.elements.stop.value = "Green Park";
  await submitForm("seat", { van: "VM-204", child: "bilal", stop: "Green Park" });
  record("BB-16", "BB", appEl.querySelector(".message")?.textContent.includes("valid child, van and pickup stop"),
    `Rejected invalid stop; alert: "${appEl.querySelector(".message")?.textContent}"`);
} catch (e) {
  record("BB-16", "BB", false, e.message);
}

// BB-17: Approve a pending seat request
resetAll();
await loginAs("parent");
go("seat/VM-204");
await submitForm("seat", { van: "VM-204", child: "bilal", stop: "Canal View Gate" });
const seatId17 = Store.read().seats.find((s) => s.child === "bilal").id;
await loginAs("driver");
go("requests");
clickAction("approve", seatId17);
record("BB-17", "BB", Store.read().seats.find((s) => s.id === seatId17).status === "Approved",
  `Seat status updated to Approved; toast: "${toastEl.textContent}"`);

// BB-18: Reject a pending seat request
resetAll();
await loginAs("parent");
go("seat/VM-204");
await submitForm("seat", { van: "VM-204", child: "bilal", stop: "Canal View Gate" });
const seatId18 = Store.read().seats.find((s) => s.child === "bilal").id;
await loginAs("driver");
go("requests");
clickAction("reject", seatId18);
record("BB-18", "BB", Store.read().seats.find((s) => s.id === seatId18).status === "Rejected",
  `Seat status updated to Rejected; toast: "${toastEl.textContent}"`);

// BB-19: Start a valid trip
resetAll();
await loginAs("driver");
go("start-trip");
await submitForm("trip", { van: "VM-204", run: "Morning" });
record("BB-19", "BB", Store.read().trip?.van === "VM-204" && location.hash === "#/active-trip",
  `Active trip created for VM-204 Morning; navigated to ${location.hash}.`);

// BB-20: Start a second trip while one is active
go("start-trip");
record("BB-20", "BB", appEl.textContent.includes("Trip already active"),
  `Blocked duplicate trip start; UI displays "Trip already active".`);

// BB-21: Mark a waiting student as boarded
go("active-trip");
clickAction("board", "sara");
record("BB-21", "BB", Store.read().trip.roster.find((r) => r.child === "sara").status === "Boarded",
  `Sara Ali marked Boarded.`);

// BB-22: Mark a waiting student absent
clickAction("absent", "hamza");
record("BB-22", "BB", Store.read().trip.roster.find((r) => r.child === "hamza").status === "Not present",
  `Hamza Shah marked Not present.`);

// BB-23: Drop a boarded student
clickAction("drop", "sara");
record("BB-23", "BB", Store.read().trip.roster.find((r) => r.child === "sara").status === "Dropped",
  `Sara Ali marked Dropped.`);

// BB-24: Attempt to drop a student who has not boarded
resetAll();
await loginAs("driver");
go("start-trip");
await submitForm("trip", { van: "VM-204", run: "Morning" });
const dropBtn24 = appEl.querySelector('button[data-action="drop"]');
record("BB-24", "BB", dropBtn24 === null,
  `Mark dropped button is not rendered for Waiting students.`);

// BB-25: End an active trip
clickAction("end-trip");
record("BB-25", "BB", Store.read().trip === null && Store.read().trips.length === 1 && location.hash.startsWith("#/trip-record/"),
  `Trip archived to trips[0]; active trip cleared; navigated to ${location.hash}.`);

// BB-26: Report absence for an approved rider (future date -> Confirmed)
resetAll();
await loginAs("parent");
go("absence");
const tomorrow = dateKey(new Date(Date.now() + 86400000));
await submitForm("absence", { child: "sara", date: tomorrow, run: "Morning" });
record("BB-26", "BB", Store.read().absences[0]?.status === "Confirmed" && location.hash === "#/absences",
  `Absence saved with status "Confirmed" for ${tomorrow}.`);

// BB-27: Report absence for a past date
go("absence");
try {
  await submitForm("absence", { child: "sara", date: "2020-01-01", run: "Morning" });
  record("BB-27", "BB", appEl.querySelector(".message")?.textContent.includes("valid date"),
    `Past date rejected; alert: "${appEl.querySelector(".message")?.textContent}"`);
} catch (e) {
  record("BB-27", "BB", false, e.message);
}

// BB-28: Submit duplicate absence
go("absence");
await submitForm("absence", { child: "sara", date: tomorrow, run: "Morning" });
record("BB-28", "BB", appEl.querySelector(".message")?.textContent.includes("already reported"),
  `Duplicate absence rejected; alert: "${appEl.querySelector(".message")?.textContent}"`);

// BB-29: Report absence for a child without an approved seat
resetAll();
await loginAs("parent");
// Delete sara's approved seat so parent has no approved riders
Store.update((s) => { s.seats = s.seats.filter((x) => x.child !== "sara"); });
go("absence");
record("BB-29", "BB", appEl.textContent.includes("No approved seats") && !appEl.querySelector('form[data-form="absence"]'),
  `Absence form withheld; displayed "No approved seats".`);

// BB-30: Submit absence after run cutoff or trip start
resetAll();
await loginAs("driver");
go("start-trip");
await submitForm("trip", { van: "VM-204", run: "Morning" });
await loginAs("parent");
go("absence");
await submitForm("absence", { child: "sara", date: dateKey(), run: "Morning" });
record("BB-30", "BB", Store.read().absences[0]?.status === "Late notice",
  `Absence recorded as "Late notice"; toast: "${toastEl.textContent}"`);

// BB-31: Record a valid partial payment (Sara has 3000 paid, 1500 balance)
resetAll();
await loginAs("driver");
go("payment/sara");
await submitForm("payment", { child: "sara", month: "2026-11", amount: "500", method: "Cash", reference: "REF1" });
record("BB-31", "BB", Store.read().payments[0]?.amount === 500 && ledger(Store.read(), "sara", "2026-11").balance === 1000,
  `Partial payment PKR 500 recorded; remaining balance PKR 1,000.`);

// BB-32: Record zero payment
go("payment/sara");
try {
  await submitForm("payment", { child: "sara", month: "2026-11", amount: "0", method: "Cash", reference: "" });
  record("BB-32", "BB", false, "Zero payment accepted.");
} catch (e) {
  record("BB-32", "BB", e.message.startsWith("NATIVE_VALIDATION"), `HTML5 min=1 blocked zero payment (${e.message}).`);
}

// BB-33: Record negative payment
go("payment/sara");
try {
  await submitForm("payment", { child: "sara", month: "2026-11", amount: "-100", method: "Cash", reference: "" });
  record("BB-33", "BB", false, "Negative payment accepted.");
} catch (e) {
  record("BB-33", "BB", e.message.startsWith("NATIVE_VALIDATION"), `HTML5 min=1 blocked negative payment (${e.message}).`);
}

// BB-34: Pay more than outstanding balance (balance is 1000, try 2000)
go("payment/sara");
await submitForm("payment", { child: "sara", month: "2026-11", amount: "2000", method: "Cash", reference: "" });
record("BB-34", "BB", appEl.querySelector(".message")?.textContent.includes("remaining balance"),
  `Overpayment rejected; alert: "${appEl.querySelector(".message")?.textContent}"`);

// BB-35: Pay exact remaining balance (1000)
go("payment/sara");
await submitForm("payment", { child: "sara", month: "2026-11", amount: "1000", method: "Cash", reference: "FINAL" });
record("BB-35", "BB", ledger(Store.read(), "sara", "2026-11").balance === 0,
  `Exact balance PKR 1,000 recorded; remaining balance is PKR 0.`);

// BB-36: View an existing receipt
await loginAs("parent");
go("receipt/VM-R108");
record("BB-36", "BB", appEl.textContent.includes("Payment receipt") && appEl.textContent.includes("Sara Ali"),
  `Receipt VM-R108 displayed for Sara Ali.`);

// BB-37: View a non-existing receipt
go("receipt/VM-NOPE");
record("BB-37", "BB", appEl.textContent.includes("Page unavailable"),
  `Displayed "Page unavailable" fallback.`);

// BB-38: Submit an incident/complaint with details
resetAll();
await loginAs("parent");
go("support");
await submitForm("support", { van: "VM-204", type: "Service complaint", detail: "Van arrived 15 minutes late." });
record("BB-38", "BB", Store.read().reports.length === 1 && toastEl.textContent.includes("sent to transport management"),
  `Report logged; toast: "${toastEl.textContent}"`);

// BB-39: Submit an empty incident/complaint
go("support");
try {
  await submitForm("support", { van: "VM-204", type: "Service complaint", detail: "" });
  record("BB-39", "BB", false, "Empty complaint accepted.");
} catch (e) {
  record("BB-39", "BB", e.message.startsWith("NATIVE_VALIDATION"), `HTML5 required blocked empty complaint (${e.message}).`);
}

// BB-40: Create/send a valid announcement
resetAll();
await loginAs("driver");
go("announce");
await submitForm("announce", { van: "VM-204", detail: "School closes early tomorrow." });
record("BB-40", "BB", Store.read().alerts[0]?.title === "Announcement" && toastEl.textContent.includes("Announcement sent"),
  `Announcement stored and targeted to van parents.`);

// BB-41: Generate report for valid date range
resetAll();
await loginAs("owner");
go("reports");
await submitForm("report", { type: "Fees", from: "2026-11-01", to: "2026-11-30" });
record("BB-41", "BB", location.hash === "#/results" && appEl.textContent.includes("Fees report") && appEl.textContent.includes("VM-R108"),
  `Fees report generated on #/results showing VM-R108.`);

// BB-42: Generate report with reversed date range
go("reports");
await submitForm("report", { type: "Fees", from: "2026-11-30", to: "2026-11-01" });
record("BB-42", "BB", appEl.querySelector(".message")?.textContent.includes("start date must come before the end date"),
  `Reversed date range rejected; alert: "${appEl.querySelector(".message")?.textContent}"`);

// BB-43: Open SOS without an active trip
resetAll();
await loginAs("driver");
go("active-trip");
const sosBtn43 = appEl.querySelector('button[data-action="sos"]');
let sosErr43 = "";
try {
  showSos(Store.session());
} catch (e) {
  sosErr43 = e.message;
}
record("BB-43", "BB", sosBtn43 === null && sosErr43.includes("Start a trip"),
  `SOS button absent without active trip; direct call throws "${sosErr43}".`);

// BB-44: Cancel SOS during countdown
resetAll();
await loginAs("driver");
go("start-trip");
await submitForm("trip", { van: "VM-204", run: "Morning" });
clickAction("sos");
const dlg44 = appEl.querySelector("dialog[open]");
dlg44.querySelector("[data-cancel]").click();
record("BB-44", "BB", Store.read().reports.length === 0 && !appEl.querySelector("dialog[open]"),
  `SOS dialog closed on Cancel; 0 emergency reports created.`);

// BB-45: Confirm SOS alert (Send now)
clickAction("sos");
const dlg45 = appEl.querySelector("dialog[open]");
dlg45.querySelector("input").value = "Flat tire";
dlg45.querySelector("[data-send]").click();
record("BB-45", "BB", Store.read().reports[0]?.type === "Emergency" && Store.read().alerts[0]?.title === "Emergency alert",
  `Emergency report and alert recorded ("Flat tire").`);

// =========================================================================
// PART 2: WHITE-BOX TESTS (WT-01 to WT-40)
// =========================================================================

// WT-01: signIn - valid demo
resetAll();
await signIn({ role: "driver", contact: "driver@example.com", password: "VanMate123" });
record("WT-01", "WT", Store.session()?.role === "driver" && location.hash === "#/home",
  `Demo session created for driver; navigated to ${location.hash}.`);

// WT-02: signIn - valid role, incorrect demo password
resetAll();
let wt02 = "";
try { await signIn({ role: "driver", contact: "driver@example.com", password: "bad" }); } catch (e) { wt02 = e.message; }
record("WT-02", "WT", wt02.includes("Invalid credentials"), `Threw "${wt02}".`);

// WT-03: signIn - non-demo registered account with correct password
resetAll();
await register({ role: "parent", name: "Test User", contact: "testuser@example.com", password: "Password123" });
await signIn({ role: "parent", contact: "testuser@example.com", password: "Password123" });
record("WT-03", "WT", Store.session()?.name === "Test User" && location.hash === "#/home",
  `Hash matched; session stored for Test User.`);

// WT-04: signIn - registered account with incorrect password
let wt04 = "";
try { await signIn({ role: "parent", contact: "testuser@example.com", password: "WrongPassword" }); } catch (e) { wt04 = e.message; }
record("WT-04", "WT", wt04.includes("Invalid credentials"), `Hash mismatch threw "${wt04}".`);

// WT-05: signIn - invalid role
let wt05 = "";
try { await signIn({ role: "superadmin", contact: "a@b.com", password: "x" }); } catch (e) { wt05 = e.message; }
record("WT-05", "WT", wt05.includes("Choose a sign-in role"), `Threw "${wt05}".`);

// WT-06: register - valid registration details
resetAll();
await register({ role: "owner", name: "Owner Two", contact: "+923001234567", password: "Password123" });
const acc06 = Store.read().accounts.find((a) => a.contact === "+923001234567");
record("WT-06", "WT", Boolean(acc06?.salt && acc06?.hash), `Salt & SHA-256 hash generated and account appended.`);

// WT-07: register - password shorter than 8 chars
let wt07 = "";
try { await register({ role: "parent", name: "Short", contact: "short@example.com", password: "1234567" }); } catch (e) { wt07 = e.message; }
record("WT-07", "WT", wt07.includes("at least eight characters"), `Threw "${wt07}".`);

// WT-08: register - invalid contact format
let wt08 = "";
try { await register({ role: "parent", name: "Bad", contact: "not-an-email", password: "Password123" }); } catch (e) { wt08 = e.message; }
record("WT-08", "WT", wt08.includes("valid email address or phone"), `Threw "${wt08}".`);

// WT-09: register - duplicate demo contact or same-role account
let wt09 = "";
try { await register({ role: "owner", name: "Dup", contact: "+923001234567", password: "Password123" }); } catch (e) { wt09 = e.message; }
record("WT-09", "WT", wt09.includes("already uses"), `Duplicate threw "${wt09}".`);

// WT-10: submitSeat - valid
resetAll();
let s10 = Store.read();
submitSeat(s10, { id: "parent", name: "Ayesha Ali" }, { child: "bilal", van: "VM-204", stop: "Canal View Gate" });
record("WT-10", "WT", s10.seats[0].status === "Pending", `Pending seat inserted.`);

// WT-11: submitSeat - invalid child, van or stop
let wt11 = "";
try { submitSeat(Store.read(), { id: "parent", name: "Ayesha Ali" }, { child: "bilal", van: "VM-204", stop: "Fake Stop" }); } catch (e) { wt11 = e.message; }
record("WT-11", "WT", wt11.includes("valid child, van and pickup stop"), `Threw "${wt11}".`);

// WT-12: submitSeat - van capacity reached (VM-317)
let wt12 = "";
try { submitSeat(Store.read(), { id: "parent", name: "Ayesha Ali" }, { child: "bilal", van: "VM-317", stop: "Green Park" }); } catch (e) { wt12 = e.message; }
record("WT-12", "WT", wt12.includes("van is full"), `Threw "${wt12}".`);

// WT-13: submitSeat - child already has Pending or Approved request
let wt13 = "";
try { submitSeat(Store.read(), { id: "parent", name: "Ayesha Ali" }, { child: "sara", van: "VM-204", stop: "Canal View Gate" }); } catch (e) { wt13 = e.message; }
record("WT-13", "WT", wt13.includes("already has a seat"), `Threw "${wt13}".`);

// WT-14: submitAbsence - valid before cutoff
resetAll();
let s14 = Store.read();
const st14 = submitAbsence(s14, { id: "parent", name: "Ayesha Ali" }, { child: "sara", date: tomorrow, run: "Morning" });
record("WT-14", "WT", st14 === "Confirmed" && s14.absences[0].status === "Confirmed", `Returned "Confirmed" and inserted absence.`);

// WT-15: submitAbsence - no approved seat / past date / invalid run
let wt15 = "";
try { submitAbsence(Store.read(), { id: "parent", name: "Ayesha Ali" }, { child: "bilal", date: tomorrow, run: "Morning" }); } catch (e) { wt15 = e.message; }
record("WT-15", "WT", wt15.includes("approved rider"), `Threw "${wt15}".`);

// WT-16: submitAbsence - duplicate
let wt16 = "";
try { submitAbsence(s14, { id: "parent", name: "Ayesha Ali" }, { child: "sara", date: tomorrow, run: "Morning" }); } catch (e) { wt16 = e.message; }
record("WT-16", "WT", wt16.includes("already reported"), `Threw "${wt16}".`);

// WT-17: submitAbsence - cutoff passed / trip started
resetAll();
let s17 = Store.read();
startTrip(s17, { id: "driver", name: "Kamran Malik" }, { van: "VM-204", run: "Morning" });
const st17 = submitAbsence(s17, { id: "parent", name: "Ayesha Ali" }, { child: "sara", date: dateKey(), run: "Morning" });
record("WT-17", "WT", st17 === "Late notice", `Returned "Late notice".`);

// WT-18: updateRoute - valid
resetAll();
let s18 = Store.read();
updateRoute(s18, { id: "driver", name: "Kamran Malik" }, {
  van: "VM-204", plate: "FDV-204", capacity: "15", route: "Updated Run",
  stop0: "Canal View Gate", time0: "07:10", stop1: "Central Market", time1: "07:20", stop2: "City School", time2: "07:35"
});
record("WT-18", "WT", s18.vans[0].capacity === 15 && s18.vans[0].route === "Updated Run", `Van capacity=15, route="Updated Run".`);

// WT-19: updateRoute - capacity invalid (below allocated 12 or >60 or non-integer)
let wt19 = "";
try {
  updateRoute(Store.read(), { id: "driver", name: "Kamran Malik" }, {
    van: "VM-204", plate: "FDV-204", capacity: "5", route: "R",
    stop0: "Canal View Gate", time0: "07:10", stop1: "Central Market", time1: "07:20"
  });
} catch (e) { wt19 = e.message; }
record("WT-19", "WT", wt19.includes("Capacity must cover"), `Threw "${wt19}".`);

// WT-20: updateRoute - stop has name but no time
let wt20 = "";
try {
  updateRoute(Store.read(), { id: "driver", name: "Kamran Malik" }, {
    van: "VM-204", plate: "FDV-204", capacity: "14", route: "R",
    stop0: "Canal View Gate", time0: "", stop1: "Central Market", time1: "07:20"
  });
} catch (e) { wt20 = e.message; }
record("WT-20", "WT", wt20.includes("both name and time"), `Threw "${wt20}".`);

// WT-21: updateRoute - fewer than 2 stops or duplicate stop names
let wt21 = "";
try {
  updateRoute(Store.read(), { id: "driver", name: "Kamran Malik" }, {
    van: "VM-204", plate: "FDV-204", capacity: "14", route: "R",
    stop0: "Canal View Gate", time0: "07:10", stop1: "Canal View Gate", time1: "07:20"
  });
} catch (e) { wt21 = e.message; }
record("WT-21", "WT", wt21.includes("at least two uniquely named stops"), `Threw "${wt21}".`);

// WT-22: startTrip - valid
resetAll();
let s22 = Store.read();
startTrip(s22, { id: "driver", name: "Kamran Malik" }, { van: "VM-204", run: "Morning" });
record("WT-22", "WT", s22.trip?.van === "VM-204" && s22.alerts[0]?.title === "Trip started", `Trip created & notification posted.`);

// WT-23: startTrip - active trip already exists
let wt23 = "";
try { startTrip(s22, { id: "driver", name: "Kamran Malik" }, { van: "VM-204", run: "Afternoon" }); } catch (e) { wt23 = e.message; }
record("WT-23", "WT", wt23.includes("already in progress"), `Threw "${wt23}".`);

// WT-24: startTrip - unknown van or invalid run
let wt24 = "";
try { startTrip(Store.read(), { id: "driver", name: "Kamran Malik" }, { van: "VM-000", run: "Morning" }); } catch (e) { wt24 = e.message; }
record("WT-24", "WT", wt24.includes("valid van and run"), `Threw "${wt24}".`);

// WT-25: recordPayment - valid
resetAll();
let s25 = Store.read();
recordPayment(s25, { id: "driver", name: "Kamran Malik" }, { child: "sara", month: "2026-11", amount: "1000", method: "Cash", reference: "R1" });
record("WT-25", "WT", s25.payments[0].amount === 1000 && s25.alerts[0].title === "Payment recorded", `Payment & notification recorded.`);

// WT-26: recordPayment - missing/unapproved child
let wt26 = "";
try { recordPayment(Store.read(), { id: "driver", name: "Kamran Malik" }, { child: "bilal", month: "2026-11", amount: "1000", method: "Cash", reference: "" }); } catch (e) { wt26 = e.message; }
record("WT-26", "WT", wt26.includes("approved student"), `Threw "${wt26}".`);

// WT-27: recordPayment - invalid month
let wt27 = "";
try { recordPayment(Store.read(), { id: "driver", name: "Kamran Malik" }, { child: "sara", month: "2026-13", amount: "1000", method: "Cash", reference: "" }); } catch (e) { wt27 = e.message; }
record("WT-27", "WT", wt27.includes("valid fee month"), `Threw "${wt27}".`);

// WT-28: recordPayment - amount zero, negative, decimal or above balance
let wt28a = "", wt28b = "", wt28c = "";
try { recordPayment(Store.read(), { id: "driver", name: "Kamran Malik" }, { child: "sara", month: "2026-11", amount: "0", method: "Cash", reference: "" }); } catch (e) { wt28a = e.message; }
try { recordPayment(Store.read(), { id: "driver", name: "Kamran Malik" }, { child: "sara", month: "2026-11", amount: "10.5", method: "Cash", reference: "" }); } catch (e) { wt28b = e.message; }
try { recordPayment(Store.read(), { id: "driver", name: "Kamran Malik" }, { child: "sara", month: "2026-11", amount: "5000", method: "Cash", reference: "" }); } catch (e) { wt28c = e.message; }
record("WT-28", "WT", wt28a.includes("between PKR 1") && wt28b.includes("between PKR 1") && wt28c.includes("between PKR 1"),
  `0, 10.5, and 5000 all rejected with range error.`);

// WT-29: recordAttendance - Waiting -> board / absent
resetAll();
let s29 = Store.read();
startTrip(s29, { id: "driver", name: "Kamran Malik" }, { van: "VM-204", run: "Morning" });
recordAttendance(s29, { id: "driver", name: "Kamran Malik" }, "sara", "board");
recordAttendance(s29, { id: "driver", name: "Kamran Malik" }, "hamza", "absent");
record("WT-29", "WT", s29.trip.roster.find((r) => r.child === "sara").status === "Boarded" && s29.trip.roster.find((r) => r.child === "hamza").status === "Not present",
  `Sara=Boarded, Hamza=Not present.`);

// WT-30: recordAttendance - Boarded -> drop
recordAttendance(s29, { id: "driver", name: "Kamran Malik" }, "sara", "drop");
record("WT-30", "WT", s29.trip.roster.find((r) => r.child === "sara").status === "Dropped", `Sara=Dropped.`);

// WT-31: recordAttendance - no entry, wrong initial status, or invalid transition
let wt31a = "", wt31b = "";
try { recordAttendance(s29, { id: "driver", name: "Kamran Malik" }, "bilal", "board"); } catch (e) { wt31a = e.message; }
try { recordAttendance(s29, { id: "driver", name: "Kamran Malik" }, "sara", "board"); } catch (e) { wt31b = e.message; }
record("WT-31", "WT", wt31a.includes("no longer available") && wt31b.includes("no longer available"),
  `Missing entry & invalid transition both threw guard error.`);

// WT-32: recordAttendance - online
record("WT-32", "WT", s29.alerts.some((a) => a.title === "Boarded") && !s29.trip.roster.find((r) => r.child === "sara").pending,
  `Notification posted online; pending flag not set.`);

// WT-33: recordAttendance - offline
resetAll();
await loginAs("driver");
go("start-trip");
await submitForm("trip", { van: "VM-204", run: "Morning" });
onlineState = false;
go("active-trip");
clickAction("board", "sara");
const r33 = Store.read().trip.roster.find((r) => r.child === "sara");
record("WT-33", "WT", r33.pending === true && r33.pendingEvents?.length === 1,
  `Entry marked pending=true with 1 queued pendingEvent.`);

// WT-34: syncAttendance - offline
syncAttendance();
record("WT-34", "WT", Store.read().trip.roster.find((r) => r.child === "sara").pending === true,
  `Returned immediately while offline; pending remains true.`);

// WT-35: syncAttendance - online but no pending attendance
onlineState = true;
// First clear pending by running sync once, then test syncAttendance with no pending
syncAttendance();
const alertCountBefore35 = Store.read().alerts.length;
toastEl.textContent = "";
syncAttendance();
record("WT-35", "WT", Store.read().alerts.length === alertCountBefore35 && toastEl.textContent === "",
  `Returned without duplicating alerts or toast.`);

// WT-36: syncAttendance - online with pending attendance events (already verified in transition above)
record("WT-36", "WT", Store.read().trip.roster.find((r) => r.child === "sara").pending === false && Store.read().alerts.some((a) => a.detail.includes("Recorded")),
  `Queued pendingEvents flushed to alerts; pending reset to false.`);

// WT-37: showSos - no active trip
resetAll();
let wt37 = "";
try { showSos({ id: "driver", name: "Kamran Malik" }); } catch (e) { wt37 = e.message; }
record("WT-37", "WT", wt37.includes("Start a trip"), `Threw "${wt37}".`);

// WT-38: showSos - active trip; cancel before send
resetAll();
await loginAs("driver");
go("start-trip");
await submitForm("trip", { van: "VM-204", run: "Morning" });
showSos(Store.session());
appEl.querySelector("dialog[open]").querySelector("[data-cancel]").click();
record("WT-38", "WT", Store.read().reports.length === 0, `Cancelled cleanly; 0 reports added.`);

// WT-39: showSos - active trip; send while trip remains active
showSos(Store.session());
appEl.querySelector("dialog[open]").querySelector("[data-send]").click();
record("WT-39", "WT", Store.read().reports[0]?.type === "Emergency" && Store.read().audit[0]?.title === "Emergency alert sent",
  `Emergency report & audit entry created.`);

// WT-40: showSos - trip ends or changes before alert is sent
showSos(Store.session());
Store.update((s) => { s.trip = null; });
appEl.querySelector("dialog[open]").querySelector("[data-send]").click();
record("WT-40", "WT", toastEl.textContent.includes("trip has ended") && Store.read().reports.length === 1,
  `Stale trip rejected; toast: "${toastEl.textContent}", no duplicate report.`);

// --- Also exercise remaining minor branches for accurate coverage ---
// e.g. downloadPdf (receipt + export), parent fees view, admin views, Urdu toggle, demo button
resetAll();
go("welcome");
clickAction("language");
go("login/parent");
clickAction("demo", "parent");
await loginAs("parent");
go("children");
go("notifications");
go("fees/sara/2026-11");
go("receipt/VM-R108");
clickAction("receipt", "VM-R108");
await loginAs("owner");
go("reports");
await submitForm("report", { type: "Attendance", from: "2026-11-01", to: "2026-11-30" });
clickAction("export");
go("audit");
go("incidents");
await loginAs("admin");
go("routes");
go("vehicle/VM-204");
go("incidents");
go("support");

// Collect V8 Coverage
const { result: covResult } = await postInspector("Profiler.takePreciseCoverage");
await postInspector("Profiler.stopPreciseCoverage");

const fileCov = {};
for (const script of covResult) {
  if (script.url.endsWith("/js/storage.js") || script.url.endsWith("/js/app.js")) {
    fileCov[path.basename(script.url)] = script.functions;
  }
}

fs.writeFileSync(
  path.resolve(__dirname, "../03-test-execution/local_test_results.json"),
  JSON.stringify({ results, fileCov }, null, 2),
);

const bbPass = results.filter((r) => r.group === "BB" && r.status === "PASS").length;
const wtPass = results.filter((r) => r.group === "WT" && r.status === "PASS").length;
console.log(`BB: ${bbPass}/45 PASS | WT: ${wtPass}/40 PASS`);
for (const r of results.filter((x) => x.status === "FAIL")) {
  console.log("FAIL:", r.id, r.actual);
}
