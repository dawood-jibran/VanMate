"use strict";

const app = document.querySelector("#app");
const toast = document.querySelector("#toast");
const money = n => "PKR " + Number(n).toLocaleString("en-PK");
const names = Store.roleNames;
const primaryVan = "VM-204";
const defaultMonth = "2026-12";
const monthlyFee = 5000;
const navs = {
  parent: [["home", "Home"], ["children", "Children"], ["track", "Trip"], ["fees", "Fees"], ["support", "Support"]],
  driver: [["home", "Home"], ["roster", "Roster"], ["history", "Trips"], ["fees", "Fees"], ["announce", "News"]],
  owner: [["home", "Home"], ["routes", "Fleet"], ["requests", "Requests"], ["fees", "Fees"], ["reports", "Reports"], ["incidents", "Alerts"]],
  admin: [["home", "Home"], ["routes", "Vans"], ["incidents", "Alerts"], ["support", "Report"]]
};

let message = "";
let toastTimer;
let emergencyTimer;
let viewKey = "";
let filter = "";
let ownerFeeVan = "all";
let menuOpen = false;
let authMode = "email";

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[c]);
}

function dateKey(date = new Date()) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
}

function displayDate(date) {
  return new Date(date + "T12:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
}

function clock(ms = Date.now()) {
  return new Date(ms).toLocaleTimeString("en-PK", { hour: "2-digit", minute: "2-digit" });
}

function link(path, label, kind = "secondary") {
  return '<a class="btn ' + kind + '" href="#/' + esc(path) + '">' + esc(label) + "</a>";
}

function action(name, label, id = "", kind = "", disabled = false) {
  return '<button type="button" class="btn ' + kind + '" data-action="' + esc(name) + '" data-id="' + esc(id) + '"' +
    (disabled ? " disabled" : "") + ">" + esc(label) + "</button>";
}

function pending(label) {
  return '<span class="badge warn">' + esc(label) + "</span>";
}

function badge(label) {
  return '<span class="badge">' + esc(label) + "</span>";
}

function row(title, detail = "", extra = "") {
  return '<div class="row"><h3>' + esc(title) + "</h3>" + (detail ? "<p>" + esc(detail) + "</p>" : "") + extra + "</div>";
}

function field(name, label, value = "", type = "text", extra = "required") {
  return '<label class="field"><span>' + esc(label) + '</span><input type="' + type + '" name="' + esc(name) +
    '" value="' + esc(value) + '" ' + extra + "></label>";
}

function select(name, label, choices, current = "") {
  return '<label class="field"><span>' + esc(label) + '</span><select name="' + esc(name) + '" required>' +
    choices.map(([value, text]) => '<option value="' + esc(value) + '"' + (value === current ? " selected" : "") +
      ">" + esc(text) + "</option>").join("") + "</select></label>";
}

function multiline(name, label) {
  return '<label class="field"><span>' + esc(label) + '</span><textarea name="' + esc(name) + '" maxlength="300" required></textarea></label>';
}

function form(name, fields, label, kind = "") {
  return '<form class="stack" data-form="' + name + '">' + fields +
    '<button class="btn ' + kind + '" type="submit">' + esc(label) + "</button></form>";
}

function heading(title, subtitle, role, clockTime = "", clockLabel = "") {
  return '<header class="hero"><div class="hero-copy"><span class="role">' + esc(role) + '</span><h1>' + esc(title) +
    "</h1><p>" + esc(subtitle) + "</p></div>" +
    (clockTime ? '<div class="hero-clock"><span>' + esc(clockLabel || "Next stop") + "</span>" + esc(clockTime) + "</div>" : "") + "</header>";
}

function notify(text) {
  toast.textContent = text;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.textContent = ""; }, 4500);
}

function go(path) {
  const next = "#/" + path;
  if (location.hash === next) render();
  else location.hash = next;
}

function capacity(state, van) {
  return van.base + state.seats.filter(s => s.van === van.id && s.status === "Approved").length;
}

function parentChildren(state, user) {
  return state.children.filter(c => c.parent === user.id);
}

function childName(state, id) {
  return state.children.find(c => c.id === id)?.name ?? "Unknown student";
}

function approvedSeats(state, van) {
  return state.seats.filter(s => s.van === van && s.status === "Approved");
}

function driverVan(state, user) {
  return state.vans.find(v => v.driver === user.id) ?? null;
}

function allDrivers(state) {
  const list = [Store.demos.driver, ...(state.drivers ?? [])];
  const seen = new Set();
  const out = [];
  for (const d of list) {
    if (d && !seen.has(d.id)) { seen.add(d.id); out.push(d); }
  }
  for (const acc of state.accounts) {
    if (acc.role === "driver" && !seen.has(acc.id)) { seen.add(acc.id); out.push({ id: acc.id, name: acc.name }); }
  }
  return out;
}

function driverName(state, id) {
  return allDrivers(state).find(d => d.id === id)?.name ?? "Unassigned";
}

function post(state, title, detail, parents = [], audience = []) {
  state.alerts.unshift({ id: Store.id(), at: Date.now(), title, detail, parents: [...new Set(parents)], audience });
}

function audit(state, user, title, detail) {
  state.audit.unshift({ at: Date.now(), title, detail, actor: user.name });
}

function ledger(state, child, month) {
  const payments = state.payments.filter(p => p.child === child && p.month === month);
  const paid = payments.reduce((sum, p) => sum + p.amount, 0);
  return { payments, paid, balance: Math.max(0, monthlyFee - paid) };
}

function afternoonStops(stops) {
  const rev = [...stops].reverse();
  const baseMin = 14 * 60 + 15;
  return rev.map(([name], i) => {
    const mins = baseMin + i * 15;
    const hh = String(Math.floor(mins / 60)).padStart(2, "0");
    const mm = String(mins % 60).padStart(2, "0");
    return [name, hh + ":" + mm];
  });
}

function runStops(van, run) {
  return run === "Afternoon" ? afternoonStops(van.stops) : van.stops;
}

function routeStrip(stops, activeIndex = 1) {
  return '<div class="route-line" aria-label="Route stops">' +
    stops.map(([stop, time], i) => {
      const cls = i < activeIndex ? "done" : i === activeIndex ? "now" : "";
      const sep = i < stops.length - 1 ? '<span class="stop-sep' + (i < activeIndex ? " done" : "") + '"></span>' : "";
      return '<span class="stop-node ' + cls + '"><span class="stop-dot"></span><span>' + esc(stop) + " · " + esc(time) + "</span></span>" + sep;
    }).join("") + "</div>";
}

function qrSvg() {
  return '<svg width="96" height="96" viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
    '<rect width="24" height="24" rx="4" fill="#ffffff"/>' +
    '<path d="M4 4h6v6H4V4zm2 2v2h2V6H6zm8-2h6v6h-6V4zm2 2v2h2V6h-2zM4 14h6v6H4v-6zm2 2v2h2v-2H6zm8 0h2v2h-2v-2zm4-2h2v4h-2v-4zm-2 4h4v2h-4v-2zm-2-4h2v2h-2v-2z" fill="#111318"/></svg>';
}

function model(title, subtitle, body, actions = [], clockTime = "", clockLabel = "") {
  return { title, subtitle, body, actions, clockTime, clockLabel };
}

function parentPage(state, user, page, id, month = defaultMonth) {
  const mine = parentChildren(state, user);
  const ids = new Set(mine.map(c => c.id));
  const mySeats = state.seats.filter(s => ids.has(s.child));
  const active = state.trip && mySeats.some(s => s.van === state.trip.van && s.status === "Approved")
    ? state.trip : null;
  const vanChoices = state.vans.filter(v => !filter || (v.id + " " + v.route + " " + v.stops.flat().join(" ")).toLowerCase().includes(filter));
  const child = mine.find(c => c.id === id) ?? mine[0];
  switch (page) {
    case "home": {
      const fee = child && ledger(state, child.id, defaultMonth);
      const first = child && active?.roster.find(item => item.child === child.id);
      const childSeat = child && mySeats.find(s => s.child === child.id && s.status === "Approved");
      const childVan = childSeat && state.vans.find(v => v.id === childSeat.van);
      const activeVan = active && state.vans.find(v => v.id === active.van);
      const activeStops = activeVan ? runStops(activeVan, active.run) : [];
      const eta = activeStops.length ? activeStops.at(-1)[1] : "";
      return model(user.name,
        displayDate(dateKey()) + " · Faisalabad ↔ FAST-NUCES CFD",
        (active ? badge("Trip in progress · " + active.run + " run") : pending("No active trip")) +
        (activeVan ? routeStrip(activeStops, 1) : "") +
        (fee && fee.balance ? '<div class="row priority"><h3>Fee due · ' + esc(money(fee.balance)) + "</h3><p>" + esc(child.name) + " · December balance</p></div>" : "") +
        (child ? row(first ? first.status + " · " + child.name : child.name,
          (first?.at ? "Updated " + clock(first.at) + " · " : "") + (childVan ? childVan.id + " · Driver: " + driverName(state, childVan.driver) : "No van assigned"))
          : row("My children", "Add a child to request a van seat.")) +
        (childSeat ? row("Pickup stop", childSeat.stop + " · " + childVan.plate) : ""),
        [link("track", "Track van", ""), link("absence", "Report absence"), link("vans", "Find a van"), link("notifications", "Notifications")],
        eta, active ? (active.run === "Morning" ? "Campus ETA" : "Final stop") : "");
    }
    case "children":
      return model("My children", "Student profiles linked to your account.",
        mine.map(c => {
          const seat = mySeats.find(s => s.child === c.id && s.status === "Approved");
          const v = seat && state.vans.find(item => item.id === seat.van);
          return row(c.name, c.grade + " · " + c.school + " · " +
            (v ? v.id + " (" + driverName(state, v.driver) + ")" : "No seat assigned"));
        }).join("") || row("No children yet", "Add a child to request a seat."),
        [link("add-child", "Add child", ""), link("vans", "Find a van"), link("requests", "My requests")]);
    case "add-child":
      return model("Add child", "Enter student details for FAST-NUCES CFD transport.",
        form("child", field("name", "Student’s full name", "", "text", "required maxlength=70") +
          field("school", "Campus", "FAST-NUCES CFD", "text", "required maxlength=70") +
          field("grade", "Program / Batch", "", "text", "required maxlength=20"), "Save child"), [link("children", "Cancel")]);
    case "vans":
      return model("Find a van", "Browse Faisalabad routes to FAST-NUCES CFD.",
        form("search", field("query", "Van, route or stop", filter, "search", "maxlength=80"), "Search vans") +
        (vanChoices.map(v => row(v.id + " · " + v.route,
          "Driver: " + driverName(state, v.driver) + " · " + (capacity(state, v) < v.capacity ? v.capacity - capacity(state, v) + " seats available" : "Full"),
          link("van/" + v.id, "View " + v.id))).join("") || row("No matching vans")), [link("requests", "My requests")]);
    case "van":
    case "seat": {
      const van = state.vans.find(v => v.id === id);
      if (!van) break;
      const free = van.capacity - capacity(state, van);
      if (page === "seat" && free > 0 && mine.length) {
        return model("Request a seat", "Your request goes to the Van Owner for approval.",
          form("seat", field("van", "Van", van.id, "text", "readonly") +
            select("child", "Child", mine.map(c => [c.id, c.name])) +
            select("stop", "Pickup stop", van.stops.slice(0, -1).map(s => [s[0], s[0]])), "Send request"),
          [link("van/" + van.id, "Back")]);
      }
      return model(van.id + " · " + van.route, van.plate + " · Driver: " + driverName(state, van.driver),
        (free > 0 ? badge(free + " seats available") : pending("Van full")) +
        van.stops.map(([stop, time]) => row(stop, time)).join(""),
        [free <= 0 ? action("none", "Request seat", "", "", true) : mine.length ? link("seat/" + van.id, "Request seat", "") :
          link("add-child", "Add a child first", ""), link("vans", "Back to vans")]);
    }
    case "requests":
      return model("Seat requests", "Track the Van Owner’s approval decision.",
        mySeats.map(s => row(childName(state, s.child) + " · " + s.status, s.van + " · " + s.stop)).join("") || row("No requests yet"),
        [link("vans", "Browse vans", "")]);
    case "track": {
      if (!active) {
        const last = state.trips.find(t => t.roster.some(r => ids.has(r.child)));
        return model(last ? "Trip completed" : "Track the van", "Live location is shown during an active run.",
          last ? badge("Completed") + last.roster.filter(r => ids.has(r.child)).map(r => row(childName(state, r.child), r.status)).join("") :
            row("No active trip"), [link("notifications", "Trip updates")]);
      }
      const van = state.vans.find(v => v.id === active.van);
      const stale = !navigator.onLine || id === "stale";
      return model(stale ? "Last known location" : "Track " + van.id, van.route + " · Driver: " + driverName(state, van.driver),
        (stale ? pending("GPS unavailable") : badge("Simulated live trip")) + routeMap(stale) +
        row(van.stops.at(-1)[0], "Scheduled ETA " + van.stops.at(-1)[1] + " · Last update " + clock(active.updated ?? active.started)) +
        active.roster.filter(r => ids.has(r.child)).map(r => row(childName(state, r.child), r.status + (r.at ? " · " + clock(r.at) : ""))).join(""),
        [link(stale ? "track" : "track/stale", stale ? "Back to live trip" : "View location fallback"), link("notifications", "Trip updates")]);
    }
    case "absence": {
      const riders = mine.filter(c => mySeats.some(s => s.child === c.id && s.status === "Approved"));
      return model("Report absence", "Notify your driver before departure.",
        riders.length ? form("absence", select("child", "Child", riders.map(c => [c.id, c.name])) +
          field("date", "Date", dateKey(), "date", 'required min="' + dateKey() + '"') +
          select("run", "Run", [["Morning", "Morning"], ["Afternoon", "Afternoon"]]), "Submit absence") :
          row("No approved seats", "A child must have an approved seat to report an absence."),
        [link("absences", "Absence history"), link("home", "Dashboard")]);
    }
    case "absences":
      return model("Absence history", "Recorded absences and late notices.",
        state.absences.filter(a => ids.has(a.child)).map(a => row(childName(state, a.child) + " · " + a.status,
          displayDate(a.date) + " · " + a.run + (a.status === "Late notice" ? " · Driver is not obliged to wait." : ""))).join("") ||
        row("No absences reported"), [link("absence", "Report absence", "")]);
    case "notifications": {
      const alerts = state.alerts.filter(a => a.parents.includes(user.id));
      return model("Notifications", "Trip updates, fee reminders and announcements.",
        alerts.map(a => row(a.title, a.detail + " · " + clock(a.at))).join("") || row("No notifications yet"),
        [link("home", "Dashboard")]);
    }
    case "fees": {
      if (!child) return model("Fees and receipts", "Add a child to view the fee statement.", row("No fee records"), [link("children", "My children")]);
      const account = ledger(state, child.id, month);
      const monthLabel = new Date(month + "-15T12:00:00").toLocaleDateString("en-GB", { month: "long", year: "numeric" });
      return model("Fees and receipts", child.name + " · " + monthLabel,
        (account.balance ? pending(account.paid ? "Partially paid" : "Outstanding") : badge("Paid in full")) +
        row("Fixed monthly fee", money(monthlyFee)) + row("Paid", money(account.paid)) + row("Outstanding balance", money(account.balance)) +
        form("fee-month", field("child", "Student ID", child.id, "text", "readonly") +
          field("month", "Statement month", month, "month"), "View month") +
        (account.payments.map(p => row(p.id, money(p.amount) + " · " + p.method + " · " + displayDate(p.date),
          link("receipt/" + p.id, "View receipt"))).join("") || row("No payment history")), mine.map(c => link("fees/" + c.id + "/" + month, c.name)));
    }
    case "receipt": {
      const p = state.payments.find(item => item.id === id && ids.has(item.child));
      if (!p) break;
      return model("Payment receipt", p.id + " · " + displayDate(p.date),
        row("Student", childName(state, p.child)) + row("Payment", money(p.amount) + " · " + p.method) +
        row("Remaining balance", money(ledger(state, p.child, p.month).balance)), [action("receipt", "Download receipt", p.id), link("fees/" + p.child + "/" + p.month, "Back to fees")]);
    }
    case "support":
      return supportPage(state, false);
  }
  return missingPage();
}

function routeMap(stale) {
  return `<svg class="map" viewBox="0 0 320 180" role="img" aria-label="${stale ? "Last known van location" : "Illustrative van location on Canal Road"}">
    <rect width="320" height="180" fill="#f8fafc"/>
    <path d="M0 49H320M0 116H320M72 0V180M172 0V180M267 0V180" stroke="#e2e8f0" stroke-width="10"/>
    <path d="M0 149C88 158 127 169 175 144S236 125 320 154" fill="none" stroke="#dbeafe" stroke-width="12"/>
    <path d="M45 115H73V48H251" fill="none" stroke="${stale ? "#64748b" : "#2554ff"}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
    <g stroke="#ffffff" stroke-width="3"><circle cx="45" cy="115" r="7" fill="#111318"/>
    <circle cx="163" cy="48" r="8" fill="#2554ff"/><circle cx="251" cy="48" r="7" fill="#111318"/></g>
    <g font-size="9" font-weight="700" fill="#111318"><text x="20" y="99">D-Ground</text><text x="126" y="33">Peoples Colony</text><text x="218" y="68">FAST-NUCES CFD</text></g></svg>`;
}

function supportPage(state, admin) {
  return model(admin ? "Submit incident report" : "Report a concern", "Send a safety or service report to the Van Owner.",
    form("support", select("van", "Van", state.vans.map(v => [v.id, v.id])) +
      select("type", "Issue type", [["Service complaint", "Service complaint"], ["Safety incident", "Safety incident"]]) +
      multiline("detail", "Details"), admin ? "Submit incident" : "Submit complaint"), [link(admin ? "incidents" : "home", "Back")]);
}

function missingPage() {
  return model("Page unavailable", "Open a page available to your role.", row("This page could not be found."), [link("home", "Dashboard", "")]);
}

function operationsPage(state, user, page, id) {
  const isOwner = user.role === "owner";
  const assignedVan = isOwner ? null : driverVan(state, user);
  const van = isOwner ? state.vans.find(v => v.id === (id || primaryVan)) : assignedVan;
  const approved = isOwner ? state.seats.filter(s => s.status === "Approved") : (assignedVan ? approvedSeats(state, assignedVan.id) : []);
  const requests = state.seats.filter(s => s.status === "Pending");
  const active = isOwner ? state.trip : (assignedVan && state.trip?.van === assignedVan.id ? state.trip : null);
  const choices = state.children.filter(c => approved.some(s => s.child === c.id));
  const noVan = () => model(user.name, "No vehicle allocated",
    pending("Unassigned") + row("Vehicle allocation required", "Ask your Van Owner to allocate a vehicle to your account before starting trips or recording fees."), []);

  switch (page) {
    case "home": {
      if (isOwner) {
        const decCollected = state.payments.filter(p => p.month === defaultMonth).reduce((sum, p) => sum + p.amount, 0);
        const unreviewed = state.reports.filter(r => !r.reviewed).length;
        return model(user.name, "Fleet & Operations · December 2026",
          (requests.length ? '<div class="row priority"><h3>' + requests.length + " pending seat request" + (requests.length > 1 ? "s" : "") + "</h3><p>Awaiting Van Owner approval</p></div>" : "") +
          row("Fleet", state.vans.length + " vans · " + (active ? "1 active trip (" + active.van + ")" : "No active trips")) +
          row("December fee collection", money(decCollected) + " received across " + approved.length + " riders") +
          row("Safety & complaints", unreviewed + " awaiting review"),
          [link("requests", "Seat requests", ""), link("routes", "Fleet & drivers"), link("fees", "Fee collection"), link("reports", "Reports"), link("audit", "Audit history"), link("announce", "Send announcement")]);
      }
      if (!assignedVan) return noVan();
      const stops = active ? runStops(assignedVan, active.run) : assignedVan.stops;
      const nextStop = stops[active ? 1 : 0] ?? stops[0];
      const waitingCount = active ? active.roster.filter(r => r.status === "Waiting").length : approved.length;
      return model(user.name, assignedVan.id + " · " + assignedVan.plate + " · " + assignedVan.route,
        (active ? badge("Trip in progress · " + active.run + " run") : pending("Ready to depart")) +
        routeStrip(stops, active ? 1 : 0) +
        row("Next up · " + nextStop[0], waitingCount + " waiting · " + approved.length + " assigned riders"),
        [active ? link("active-trip", "Open active trip", "") : link("start-trip", "Start trip", ""),
          link("roster", "Roster"), link("fees", "Record fees")],
        nextStop[1], active ? "Next stop" : "First pickup");
    }
    case "routes":
      if (!isOwner) break;
      return model("Fleet & driver allocation", "Manage vans, routes, stops, and driver assignments.",
        state.vans.map(v => row(v.id + " · " + v.route,
          v.plate + " · " + capacity(state, v) + "/" + v.capacity + " seats · Driver: " + driverName(state, v.driver),
          link("route/" + v.id, "Manage " + v.id))).join(""),
        [link("add-van", "Add new van", "")]);
    case "add-van":
      if (!isOwner) break;
      return model("Add new van", "Register a vehicle and route to FAST-NUCES CFD.",
        form("add-van", field("id", "Van ID", "", "text", "required maxlength=16 placeholder=VM-405") +
          field("plate", "Plate number", "", "text", "required maxlength=20 placeholder=FDV-405") +
          field("capacity", "Seating capacity", "14", "number", "required min=1 max=60") +
          field("route", "Route name", "", "text", "required maxlength=60 placeholder=Jhang Road → FAST CFD") +
          field("stop0", "Stop 1", "", "text", "required maxlength=70") + field("time0", "Stop 1 time", "07:05", "time", "required") +
          field("stop1", "Stop 2", "", "text", "required maxlength=70") + field("time1", "Stop 2 time", "07:20", "time", "required") +
          field("stop2", "Final destination", "FAST-NUCES CFD", "text", "required maxlength=70") + field("time2", "Arrival time", "07:50", "time", "required"),
          "Add van"), [link("routes", "Cancel")]);
    case "route": {
      if (!isOwner || !van) break;
      const vanStudents = approvedSeats(state, van.id);
      return model(van.id + " · " + van.route, van.plate + " · " + capacity(state, van) + "/" + van.capacity + " seats · Driver: " + driverName(state, van.driver),
        row("Allocated driver", driverName(state, van.driver)) +
        "<h3>Route stops</h3>" +
        van.stops.map(([stop, time], i) => row(stop, "Stop " + (i + 1) + " · " + time)).join("") +
        "<h3>Assigned students (" + vanStudents.length + ")</h3>" +
        (vanStudents.map(s => row(childName(state, s.child), "Stop: " + s.stop, action("remove-seat", "Remove", s.id, "danger"))).join("") || row("No students assigned yet")),
        [link("allocate/" + van.id, "Allocate driver", ""), link("edit-route/" + van.id, "Edit van and stops"), link("routes", "Back to fleet")]);
    }
    case "allocate":
      if (!isOwner || !van) break;
      return model("Allocate driver", van.id + " · " + van.plate,
        form("allocate", field("van", "Van", van.id, "text", "readonly") +
          select("driver", "Assigned driver", [["unassigned", "Unassigned"], ...allDrivers(state).map(d => [d.id, d.name])], van.driver || "unassigned"),
          "Save allocation"), [link("route/" + van.id, "Cancel")]);
    case "edit-route":
      if (!isOwner || !van) break;
      return model("Edit van and route", "Set pickup stops in order and keep names unique.",
        form("route", field("van", "Van", van.id, "text", "readonly") + field("plate", "Plate number", van.plate, "text", "required maxlength=20") +
          field("capacity", "Capacity", van.capacity, "number", `required min="${Math.max(1, capacity(state, van))}" max="60"`) +
          field("route", "Route name", van.route, "text", "required maxlength=50") +
          Array.from({ length: Math.max(4, van.stops.length) }, (_, i) => {
            const [stop, time] = van.stops[i] ?? ["", ""];
            return field("stop" + i, "Stop " + (i + 1), stop, "text", i < 2 ? "required maxlength=70" : "maxlength=70") +
              field("time" + i, "Expected time", time, "time", i < 2 ? "required" : "");
          }).join(""), "Save changes"), [link("route/" + van.id, "Cancel")]);
    case "roster":
      if (isOwner) break;
      if (!assignedVan) return noVan();
      return model("Student roster", assignedVan.id + " · " + capacity(state, assignedVan) + " of " + assignedVan.capacity + " seats allocated",
        approved.map(s => row(childName(state, s.child), s.stop)).join("") || row("No approved students"),
        [link("next-roster", "Next run absences", ""), link("home", "Dashboard")]);
    case "next-roster":
      if (isOwner) break;
      if (!assignedVan) return noVan();
      return model("Next run roster", "On-time absences are excluded from the pickup list.",
        state.absences.filter(a => a.date >= dateKey() && approved.some(s => s.child === a.child)).map(a =>
          row(childName(state, a.child), displayDate(a.date) + " · " + a.run + " · " + a.status)).join("") || row("No reported absences"),
        [link("roster", "Back to roster")]);
    case "requests":
      if (!isOwner) break;
      return model("Seat requests", "Approve or reject parent seat requests across your fleet.",
        (requests.length ? pending(requests.length + " pending") : badge("No pending requests")) +
        requests.map(s => {
          const v = state.vans.find(item => item.id === s.van);
          const full = capacity(state, v) >= v.capacity;
          return row(childName(state, s.child), s.van + " · " + s.stop + (full ? " · Van full" : ""),
            action("approve", "Approve", s.id, "", full) + action("reject", "Reject", s.id, "danger"));
        }).join(""), [link("routes", "View fleet")]);
    case "start-trip":
      if (isOwner) break;
      if (!assignedVan) return noVan();
      if (active) return model("Trip already active", "End your current run before starting another.", badge("In progress"), [link("active-trip", "Open active trip", "")]);
      return model("Start a trip", assignedVan.id + " · " + assignedVan.route,
        form("trip", field("van", "Assigned van", assignedVan.id, "text", "readonly") +
          select("run", "Run", [["Morning", "Morning (Faisalabad → FAST-NUCES CFD)"], ["Afternoon", "Afternoon (FAST-NUCES CFD → Faisalabad)"]]), "Start trip"), [link("home", "Cancel")]);
    case "active-trip": {
      if (isOwner) break;
      if (!assignedVan) return noVan();
      if (!active) return model("No active trip", "Start a run to mark attendance.", row("Ready to depart"), [link("start-trip", "Start trip", "")]);
      const isMorning = active.run === "Morning";
      const order = { Waiting: 0, Boarded: 1, Dropped: 2, "Not present": 3 };
      const sorted = [...active.roster].sort((a, b) => (order[a.status] ?? 9) - (order[b.status] ?? 9)).slice(0, 4);
      const anyBoarded = active.roster.some(r => r.status === "Boarded");
      const stops = runStops(assignedVan, active.run);
      const nextStop = stops[1] ?? stops[0];
      return model("Active trip · " + active.van, active.run + " run · Started " + clock(active.started),
        badge("In progress") +
        routeStrip(stops, 1) +
        "<h3>The next four · Needs first</h3>" +
        (sorted.map(r => row(r.status + " · " + childName(state, r.child),
          (isMorning ? "Pickup: " : "Drop: ") + r.stop + (r.at ? " · " + clock(r.at) : "") + (r.pending ? " · Pending sync" : ""),
          r.status === "Waiting" ? action("board", "Boarded", r.child) + action("absent", "Not present", r.child, "secondary") :
          (r.status === "Boarded" && !isMorning) ? action("drop", "Mark dropped", r.child) : "")).join("") || row("No riders scheduled")),
        [...(isMorning ? [action("drop-all", "Drop all at FAST-NUCES CFD", "", "", !anyBoarded)] : []),
          link("delay", "Flag delay"), action("sos", "SOS", "", "danger"), action("end-trip", "End trip", "", "secondary")],
        nextStop[1], isMorning ? "Next stop" : "Return run");
    }
    case "delay":
      if (isOwner || !active) break;
      return model("Flag a delay", "Send an update to parents on this run.",
        form("delay", field("minutes", "Delay in minutes", "5", "number", "required min=1 max=180") +
          field("reason", "Reason", "", "text", "required maxlength=100"), "Send delay update"), [link("active-trip", "Cancel")]);
    case "history":
      if (isOwner) break;
      if (!assignedVan) return noVan();
      return model("Trip history", assignedVan.id + " · Completed trips and attendance logs.",
        state.trips.filter(t => t.van === assignedVan.id).map(t => row(displayDate(t.date) + " · " + t.run + " run", t.van + " · " + clock(t.started) + "–" + clock(t.ended),
          link("trip-record/" + t.id, "View trip"))).join("") || row("No completed trips"), [link("home", "Dashboard")]);
    case "trip-record": {
      if (isOwner || !assignedVan) break;
      const trip = state.trips.find(t => t.id === id && t.van === assignedVan.id);
      if (!trip) break;
      return model("Trip completed", trip.van + " · " + clock(trip.started) + "–" + clock(trip.ended),
        badge("Completed") + trip.roster.map(r => row(childName(state, r.child), r.status + (r.at ? " · " + clock(r.at) : ""))).join(""),
        [link("history", "Trip history"), link("home", "Dashboard")]);
    }
    case "fees": {
      if (isOwner) {
        const selectedVan = state.vans.some(v => v.id === ownerFeeVan) ? ownerFeeVan : "all";
        const filteredSeats = state.seats.filter(s => s.status === "Approved" && (selectedVan === "all" || s.van === selectedVan));
        const filteredStudents = state.children.filter(c => filteredSeats.some(s => s.child === c.id));
        const totalPaid = filteredStudents.reduce((sum, c) => sum + ledger(state, c.id, defaultMonth).paid, 0);
        const totalDue = filteredStudents.reduce((sum, c) => sum + ledger(state, c.id, defaultMonth).balance, 0);
        return model("Fee collection", "December 2026 · Filter collection by van (Driver records payments).",
          form("fee-filter", select("van", "Filter by van", [["all", "All vans"], ...state.vans.map(v => [v.id, v.id + " · " + v.route])], selectedVan), "Apply filter") +
          row("Collection summary", money(totalPaid) + " collected · " + money(totalDue) + " outstanding") +
          (filteredStudents.map(c => {
            const fee = ledger(state, c.id, defaultMonth);
            const seat = filteredSeats.find(s => s.child === c.id);
            return row(c.name + " · " + seat.van, money(fee.paid) + " paid · " + money(fee.balance) + " due");
          }).join("") || row("No students on this filter")),
          [link("reports", "Export fee report", "")]);
      }
      if (!assignedVan) return noVan();
      return model("Fee records · " + assignedVan.id, "December 2026 · Fixed PKR 5,000/month.",
        choices.map(c => {
          const fee = ledger(state, c.id, defaultMonth);
          return row(c.name, money(fee.paid) + " paid · " + money(fee.balance) + " outstanding",
            link("payment/" + c.id, "Record payment") + (fee.balance ? action("remind", "Send reminder", c.id, "secondary") : ""));
        }).join("") || row("No approved students on " + assignedVan.id), []);
    }
    case "payment": {
      if (isOwner || !assignedVan) break;
      const child = choices.find(c => c.id === id);
      if (!child) break;
      const fee = ledger(state, child.id, defaultMonth);
      return model("Record a payment", "Log full or partial PKR 5,000 fee received.",
        row(child.name, money(fee.balance) + " outstanding") +
        (fee.balance ? form("payment", field("child", "Student ID", child.id, "text", "readonly") +
          field("month", "Fee month", defaultMonth, "month") + field("amount", "Amount received", "", "number", "required min=1 max=" + monthlyFee + " step=1") +
          select("method", "Method", [["Cash", "Cash"], ["Bank transfer", "Bank transfer"], ["Other", "Other"]]) +
          field("reference", "Reference (optional)", "", "text", "maxlength=50"), "Record payment") : badge("Paid in full")),
        [link("fees", "Back to fees")]);
    }
    case "announce":
      if (!isOwner && !assignedVan) return noVan();
      return model("Send announcement", "Share a schedule update with linked parents.",
        form("announce", (isOwner
          ? select("van", "Recipients", [["all", "All linked parents"], ...state.vans.map(v => [v.id, v.id + " · " + v.route])])
          : field("van", "Recipients", assignedVan.id, "text", "readonly")) +
          multiline("detail", "Message"), "Send announcement"), []);
    case "reports":
      if (!isOwner) break;
      return model("Monthly reports", "Choose a date range and report type.",
        form("report", select("type", "Report type", [["Fees", "Fees"], ["Attendance", "Attendance"]]) +
          field("from", "From", "2026-12-01", "date") + field("to", "To", dateKey(), "date"), "Generate report"), []);
    case "results":
      if (!isOwner || !reportQuery) break;
      return reportPage(state, reportQuery);
    case "audit":
      if (!isOwner) break;
      return model("Audit history", "Review significant changes across vans and routes.",
        state.audit.map(a => row(a.title, a.detail + " · " + a.actor + " · " + new Date(a.at).toLocaleString("en-PK"))).join("") ||
          row("No changes recorded"), [link("home", "Back to overview")]);
    case "incidents":
      if (isOwner) return incidentsPage(state, false);
      break;
  }
  return missingPage();
}

function incidentsPage(state, admin) {
  const incidents = state.reports.filter(r => !admin || r.type === "Emergency" || r.type === "Safety incident");
  return model(admin ? "Emergency alerts and incidents" : "Complaints and incidents", "Review safety and service reports.",
    incidents.map(r => row(r.type + " · " + r.van, r.detail + " · " + (r.reviewed ? "Reviewed" : "Submitted"),
      !admin && !r.reviewed ? action("review", "Mark reviewed", r.id, "secondary") : "")).join("") || row("No incidents reported"),
    admin ? [link("support", "Report an incident", "")] : []);
}

function adminPage(state, page, id) {
  switch (page) {
    case "home":
      return model("FAST-NUCES CFD Transport", "Uni Admin · Route, driver & student oversight",
        row("Registered vans", state.vans.length + " vans serving FAST-NUCES CFD") +
        row("Assigned students", state.seats.filter(s => s.status === "Approved").length + " active riders") +
        row("Emergency alerts", state.reports.filter(r => r.type === "Emergency").length + " logged"),
        [link("routes", "Vans, routes & students", ""), link("incidents", "Emergency alerts"), link("support", "Report an incident")]);
    case "routes":
      return model("Registered vans", "View routes, allocated drivers, and assigned students.",
        state.vans.map(v => row(v.id + " · " + v.route,
          v.plate + " · Driver: " + driverName(state, v.driver) + " · " + approvedSeats(state, v.id).length + " listed riders",
          link("vehicle/" + v.id, "View details"))).join(""));
    case "vehicle": {
      const van = state.vans.find(v => v.id === id);
      if (!van) break;
      const riders = approvedSeats(state, van.id);
      return model(van.id + " · " + van.route, van.plate + " · " + van.capacity + " seats · Driver: " + driverName(state, van.driver),
        row("Assigned driver", driverName(state, van.driver)) +
        "<h3>Route stops</h3>" +
        van.stops.map(([stop, time], i) => row(stop, "Stop " + (i + 1) + " · " + time)).join("") +
        "<h3>Assigned students (" + riders.length + ")</h3>" +
        (riders.map(s => row(childName(state, s.child), "Stop: " + s.stop)).join("") || row("No students assigned")),
        [link("routes", "Back to vans")]);
    }
    case "incidents": return incidentsPage(state, true);
    case "support": return supportPage(state, true);
  }
  return missingPage();
}

let reportQuery;

function reportRows(state, query) {
  const inRange = date => date >= query.from && date <= query.to;
  if (query.type === "Fees") {
    const entries = state.payments.filter(p => inRange(p.date));
    if (!entries.length) return [];
    const total = entries.reduce((sum, p) => sum + p.amount, 0);
    return [["Payments received", money(total)], ["Payment transactions", String(entries.length)],
      ...entries.map(p => [p.id + " · " + childName(state, p.child), p.date + " · " + money(p.amount) + " · " + p.method])];
  }
  const trips = state.trips.filter(t => inRange(t.date));
  const absences = state.absences.filter(a => inRange(a.date));
  if (!trips.length && !absences.length) return [];
  return [["Completed runs", String(trips.length)],
    ["Boarded or dropped", String(trips.flatMap(t => t.roster).filter(r => ["Boarded", "Dropped"].includes(r.status)).length)],
    ["Not present", String(trips.flatMap(t => t.roster).filter(r => r.status === "Not present").length)],
    ["Reported absences", String(absences.length)]];
}

function reportPage(state, query) {
  const data = reportRows(state, query);
  return model(query.type + " report", displayDate(query.from) + " to " + displayDate(query.to),
    data.map(item => row(...item)).join("") || pending("No records in selected period"),
    [action("export", "Export PDF"), link("reports", "Change date range")]);
}

function brandLogo() {
  return '<span class="brand"><svg class="brand-mark" viewBox="0 0 32 22" fill="none" aria-hidden="true">' +
    '<ellipse cx="11" cy="11" rx="9" ry="7" stroke="#cbd5e1" stroke-width="1.5"/>' +
    '<ellipse cx="15" cy="11" rx="9" ry="7" stroke="#64748b" stroke-width="1.5"/>' +
    '<ellipse cx="19" cy="11" rx="9" ry="7" stroke="#2554ff" stroke-width="2"/>' +
    '</svg><span class="brand-text">VanMate</span></span>';
}

function authPage(page, role) {
  const roles = Object.entries(names);
  if (!["auth", "login", "register"].includes(page)) {
    const arrow = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
      '<path d="M5 12h14M13 6l6 6-6 6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    const watermark = '<svg class="welcome-watermark" viewBox="0 0 220 220" fill="none" aria-hidden="true">' +
      '<path d="M48 188C24 162 24 120 50 94L98 46C124 20 166 20 192 46C218 72 218 114 192 140L144 188" stroke="currentColor" stroke-width="28" stroke-linecap="round"/>' +
      '<path d="M96 188C78 170 78 140 96 122L122 96C140 78 170 78 188 96" stroke="currentColor" stroke-width="28" stroke-linecap="round"/></svg>';
    return '<main id="main" class="welcome-screen" tabindex="-1">' +
      '<div class="welcome-top">' + brandLogo() + "</div>" +
      '<div class="welcome-main"><h1 class="welcome-title"><strong>Track</strong> Every<br><strong>Campus</strong> Ride</h1>' +
      '<p class="welcome-sub">Faisalabad → FAST-NUCES CFD Campus</p>' +
      '<a class="welcome-arrow" href="#/auth" aria-label="Continue to sign in">' + arrow + "</a></div>" +
      '<div class="welcome-bottom"><a class="welcome-skip" href="#/auth">Skip</a></div>' +
      watermark + "</main>";
  }
  const isRegister = page === "register";
  const selected = names[role] ? role : "parent";
  const tabs = '<div class="auth-tabs" role="tablist">' +
    '<a class="auth-tab" href="#/login" role="tab" aria-selected="' + (!isRegister) + '">Sign in</a>' +
    '<a class="auth-tab" href="#/register" role="tab" aria-selected="' + isRegister + '">Sign up</a></div>';
  const content = isRegister
    ? form("register", select("role", "Role", roles) +
        field("name", "Full name", "", "text", 'required maxlength="70" autocomplete="name"') +
        field("contact", "Email or phone", "", "text", 'required maxlength="120" autocomplete="username"') +
        field("password", "Password", "", "password", 'required minlength="8" maxlength="100" autocomplete="new-password"'),
        "Sign up")
    : form("login", select("role", "Role", roles, selected) +
        field("contact", "Email or phone", selected + "@example.com", "text", 'required autocomplete="username"') +
        field("password", "Password", "VanMate123", "password", 'required autocomplete="current-password"'),
        "Sign in");
  return '<div class="auth-shell">' +
    '<main id="main" class="auth-card" tabindex="-1"><div class="auth-brand">' + brandLogo() +
    "<p>" + (isRegister ? "Create your VanMate account" : "Sign in to your workspace") + "</p></div>" +
    tabs +
    (message ? '<p class="message" role="alert">' + esc(message) + "</p>" : "") +
    content +
    '<p class="auth-footer"><a href="#/welcome">Back to welcome</a></p>' +
    '</main><p class="auth-credit">VanMate · FAST-NUCES CFD Transport</p></div>';
}

function shell(user, page, data) {
  const options = navs[user.role].map(([id, label]) => '<a href="#/' + id + '"' + (id === page ? ' aria-current="page"' : "") + ">" + label + "</a>").join("");
  const hasActions = data.actions.length > 0;
  const burger = '<svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">' +
    '<path d="M2.5 4.5H15.5M2.5 9H15.5M2.5 13.5H15.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
  return '<div class="shell"><aside class="sidebar' + (menuOpen ? " open" : "") + '"><div class="header"><div class="header-info">' + brandLogo() + "<p><strong>" +
    esc(user.name) + "</strong> · " + esc(names[user.role]) + "</p></div>" +
    '<button type="button" class="menu-toggle" data-action="menu" aria-expanded="' + (menuOpen ? "true" : "false") + '" aria-label="Toggle navigation">' + burger + "</button></div>" +
    '<div class="sidebar-drawer"><nav aria-label="Main navigation">' + options + "</nav>" +
    '<div class="sidebar-footer">' + action("logout", "Sign out", "", "secondary") + "</div></div></aside>" +
    '<main class="workspace" id="main" tabindex="-1">' +
    heading(data.title, data.subtitle, names[user.role] + " / VanMate", data.clockTime, data.clockLabel) +
    (message ? '<div class="message" role="alert">' + esc(message) + "</div>" : "") +
    '<div class="columns' + (hasActions ? "" : " single") + '"><section class="panel stack" aria-label="Details">' + data.body + "</section>" +
    (hasActions ? '<section class="panel stack actions"><h3 class="actions-title">Actions</h3>' + data.actions.join("") + "</section>" : "") +
    "</div></main></div>";
}

function render() {
  const user = Store.session();
  const [page, id, param] = location.hash.startsWith("#/") ? location.hash.slice(2).split("/") : [];
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(param) ? param : defaultMonth;
  const key = location.hash;
  if (key !== viewKey) {
    clearInterval(emergencyTimer);
    viewKey = key;
  }
  if (!user) {
    app.innerHTML = authPage(page, id);
    return;
  }
  const state = Store.read();
  const currentPage = !page || ["welcome", "auth", "login", "register"].includes(page) ? "home" : page;
  const result = user.role === "parent" ? parentPage(state, user, currentPage, id, month) :
    user.role === "admin" ? adminPage(state, currentPage, id) : operationsPage(state, user, currentPage, id);
  app.innerHTML = shell(user, currentPage, result);
}

function requireText(value, label) {
  if (!value) throw new Error("Enter " + label + ".");
  return value;
}

function requireRole(user, ...roles) {
  if (!user || !roles.includes(user.role)) throw new Error("Sign in with an account that has access to this action.");
}

function contactId(value) {
  return value.includes("@") ? value.toLowerCase() : value.replace(/[\s()-]/g, "");
}

async function signIn(data) {
  if (!Object.hasOwn(names, data.role)) throw new Error("Choose a sign-in role.");
  const demo = Store.demos[data.role];
  const contact = contactId(data.contact);
  if (contact === data.role + "@example.com" && data.password === "VanMate123") {
    Store.signIn({ ...demo, role: data.role });
    go("home");
    return;
  }
  const user = Store.read().accounts.find(a => a.role === data.role && a.contact === contact);
  if (!user || await Store.hash(data.password, user.salt) !== user.hash) {
    throw new Error("Invalid credentials. Check your email or phone and password.");
  }
  Store.signIn(user);
  go("home");
}

async function register(data) {
  const name = requireText(data.name, "your name");
  const contact = contactId(requireText(data.contact, "an email address or phone number"));
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$|^\+?\d{7,15}$/.test(contact)) throw new Error("Enter a valid email address or phone number.");
  if (!Object.hasOwn(names, data.role) || data.password.length < 8) throw new Error("Choose a role and use at least eight characters for the password.");
  const salt = Store.id();
  const hash = await Store.hash(data.password, salt);
  Store.update(s => {
    if (Object.keys(names).some(role => contact === role + "@example.com") ||
      s.accounts.some(a => a.contact === contact && a.role === data.role)) throw new Error("An account already uses those details for this role.");
    s.accounts.push({ id: Store.id(), role: data.role, name, contact, salt, hash });
  });
  notify("Account created. Sign in to continue.");
  go("login/" + data.role);
}

function submitSeat(s, user, data) {
  const child = parentChildren(s, user).find(c => c.id === data.child);
  const van = s.vans.find(v => v.id === data.van);
  if (!child || !van || !van.stops.some(stop => stop[0] === data.stop)) throw new Error("Choose a valid child, van and pickup stop.");
  if (capacity(s, van) >= van.capacity) throw new Error("This van is full.");
  if (s.seats.some(item => item.child === child.id && (item.status === "Approved" || item.status === "Pending"))) {
    throw new Error("This child already has a seat or a pending request.");
  }
  s.seats.unshift({ id: Store.id(), child: child.id, van: van.id, stop: data.stop, status: "Pending" });
  audit(s, user, "Seat requested", child.name + " · " + van.id);
}

function submitAbsence(s, user, data) {
  const child = parentChildren(s, user).find(c => c.id === data.child);
  const seat = child && s.seats.find(item => item.child === child.id && item.status === "Approved");
  if (!seat || data.date < dateKey() || !["Morning", "Afternoon"].includes(data.run)) throw new Error("Choose an approved rider, a valid date and a run.");
  if (s.absences.some(a => a.child === child.id && a.date === data.date && a.run === data.run)) throw new Error("This absence was already reported.");
  const cutoff = data.run === "Morning" ? "07:00" : "13:30";
  const started = s.trip?.date === data.date && s.trip.run === data.run && s.trip.van === seat.van;
  const status = started || Date.now() >= new Date(data.date + "T" + cutoff).getTime() ? "Late notice" : "Confirmed";
  s.absences.unshift({ id: Store.id(), child: child.id, date: data.date, run: data.run, status });
  audit(s, user, "Absence reported", child.name + " · " + data.date + " · " + status);
  return status;
}

function allocateDriver(s, user, data) {
  const van = s.vans.find(v => v.id === data.van);
  if (!van) throw new Error("Choose a valid van.");
  if (s.trip?.van === van.id) throw new Error("End the active trip on this van before changing its driver.");
  const target = data.driver === "unassigned" ? null : data.driver;
  if (target && !allDrivers(s).some(d => d.id === target)) throw new Error("Choose a valid driver.");
  for (const item of s.vans) {
    if (target && item.driver === target && item.id !== van.id) item.driver = null;
  }
  van.driver = target;
  audit(s, user, "Driver allocated", van.id + " · " + driverName(s, target));
}

function addVan(s, user, data) {
  const id = requireText(data.id, "a van ID").toUpperCase();
  if (s.vans.some(v => v.id === id)) throw new Error("A van with that ID already exists.");
  const limit = Number(data.capacity);
  if (!Number.isInteger(limit) || limit < 1 || limit > 60) throw new Error("Capacity must be between 1 and 60.");
  const stops = [[data.stop0, data.time0], [data.stop1, data.time1], [data.stop2, data.time2]];
  if (stops.some(([st, tm]) => !st || !tm) || new Set(stops.map(x => x[0])).size !== 3) throw new Error("Enter 3 unique stops and times.");
  s.vans.push({ id, plate: requireText(data.plate, "a plate number"), driver: null, capacity: limit, base: 0, route: requireText(data.route, "a route name"), stops });
  audit(s, user, "Van added", id);
}

function updateRoute(s, user, data) {
  const van = s.vans.find(v => v.id === data.van);
  const limit = Number(data.capacity);
  if (!van || !Number.isInteger(limit) || limit < capacity(s, van) || limit < 1 || limit > 60) {
    throw new Error("Capacity must cover allocated seats and be between 1 and 60.");
  }
  const stops = Object.keys(data).filter(k => /^stop\d+$/.test(k)).map(k => [data[k], data["time" + k.slice(4)]]);
  if (stops.some(([stop, time]) => Boolean(stop) !== Boolean(time))) throw new Error("Enter both name and time for each stop.");
  const configured = stops.filter(([stop]) => stop);
  const stopNames = configured.map(([stop]) => stop);
  if (configured.length < 2 || new Set(stopNames).size !== configured.length) throw new Error("Add at least two uniquely named stops.");
  if (s.seats.some(seat => seat.van === van.id && seat.status !== "Rejected" && !stopNames.includes(seat.stop))) {
    throw new Error("Keep pickup stops with approved or pending seat requests.");
  }
  van.plate = requireText(data.plate, "a plate number");
  van.route = requireText(data.route, "a route name");
  van.capacity = limit;
  van.stops = configured;
  audit(s, user, "Route updated", van.id + " · " + van.route);
}

function recipients(s, roster) {
  return roster.map(item => s.children.find(c => c.id === item.child)?.parent).filter(Boolean);
}

function startTrip(s, user, data) {
  if (s.trip) throw new Error("A trip is already in progress.");
  const van = s.vans.find(v => v.id === data.van);
  if (!van || !["Morning", "Afternoon"].includes(data.run)) throw new Error("Choose a valid van and run.");
  if (van.driver !== user.id) throw new Error("You can only start a trip for your assigned vehicle.");
  const date = dateKey();
  const roster = approvedSeats(s, data.van)
    .filter(seat => !s.absences.some(a => a.child === seat.child && a.date === date && a.run === data.run && a.status === "Confirmed"))
    .map(seat => ({ child: seat.child, stop: seat.stop, status: "Waiting", at: null, pending: false }));
  s.trip = { id: Store.id(), van: data.van, run: data.run, date, started: Date.now(), roster };
  post(s, "Trip started", data.van + " · " + data.run + " run", recipients(s, roster));
  audit(s, user, "Trip started", data.van + " · " + data.run);
}

function recordPayment(s, user, data) {
  const child = s.children.find(c => c.id === data.child);
  const van = driverVan(s, user);
  const seat = child && s.seats.find(item => item.child === child.id && item.status === "Approved");
  if (!child || !seat || !van || seat.van !== van.id) throw new Error("You can only record fees for students on your assigned van.");
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(data.month)) throw new Error("Choose a valid fee month.");
  const amount = Number(data.amount);
  const fee = ledger(s, child.id, data.month);
  if (!Number.isInteger(amount) || amount < 1 || amount > fee.balance) throw new Error("Enter an amount between PKR 1 and " + money(fee.balance) + ".");
  const reference = "VM-R" + Store.id().slice(0, 8).toUpperCase();
  s.payments.unshift({ id: reference, child: child.id, amount, method: data.method, month: data.month, date: dateKey(), reference: data.reference });
  post(s, "Payment recorded", money(amount) + " received · Receipt " + reference, [child.parent]);
  audit(s, user, "Payment recorded", child.name + " · " + reference);
}

async function handleSubmit(name, data, user) {
  switch (name) {
    case "login": return signIn(data);
    case "quick-login": {
      const demo = Store.demos[data.role];
      if (!demo) throw new Error("Choose a sign-in role.");
      Store.signIn({ ...demo, role: data.role });
      return go("home");
    }
    case "register": return register(data);
    case "search":
      requireRole(user, "parent");
      filter = data.query.toLowerCase();
      return render();
    case "fee-filter":
      requireRole(user, "owner");
      ownerFeeVan = data.van;
      return render();
    case "child":
      requireRole(user, "parent");
      Store.update(s => {
        const child = { id: Store.id(), parent: user.id, name: requireText(data.name, "the student’s name"),
          school: requireText(data.school, "the campus"), grade: requireText(data.grade, "the program") };
        s.children.push(child);
        audit(s, user, "Child profile created", child.name);
      });
      notify("Student profile saved.");
      return go("children");
    case "fee-month":
      requireRole(user, "parent");
      return go("fees/" + data.child + "/" + data.month);
    case "seat":
      requireRole(user, "parent");
      Store.update(s => submitSeat(s, user, data));
      notify("Seat request sent to the Van Owner.");
      return go("requests");
    case "absence": {
      requireRole(user, "parent");
      const status = Store.update(s => submitAbsence(s, user, data));
      notify(status === "Late notice" ? "Late notice saved. The driver is not obliged to wait." : "Absence reported.");
      return go("absences");
    }
    case "add-van":
      requireRole(user, "owner");
      Store.update(s => addVan(s, user, data));
      notify("Van added to fleet.");
      return go("routes");
    case "allocate":
      requireRole(user, "owner");
      Store.update(s => allocateDriver(s, user, data));
      notify("Driver allocation updated.");
      return go("route/" + data.van);
    case "route":
      requireRole(user, "owner");
      Store.update(s => updateRoute(s, user, data));
      notify("Route saved.");
      return go("route/" + data.van);
    case "trip":
      requireRole(user, "driver");
      Store.update(s => startTrip(s, user, data));
      notify("Trip started.");
      return go("active-trip");
    case "delay":
      requireRole(user, "driver");
      Store.update(s => {
        if (!s.trip) throw new Error("Start a trip before reporting a delay.");
        post(s, "Trip delay", data.minutes + " minutes · " + requireText(data.reason, "a reason"), recipients(s, s.trip.roster));
        audit(s, user, "Delay sent", s.trip.van);
      });
      notify("Delay update sent.");
      return go("active-trip");
    case "payment":
      requireRole(user, "driver");
      Store.update(s => recordPayment(s, user, data));
      notify("Payment recorded. Receipt is available to the parent.");
      return go("fees");
    case "support":
      requireRole(user, "parent", "admin");
      Store.update(s => {
        const detail = requireText(data.detail, "incident details");
        s.reports.unshift({ id: Store.id(), van: data.van, type: data.type, detail, at: Date.now(), reviewed: false });
        audit(s, user, "Incident submitted", data.van + " · " + data.type);
      });
      notify("Your report was sent to the Van Owner.");
      return go(user.role === "admin" ? "incidents" : "home");
    case "announce":
      requireRole(user, "driver", "owner");
      Store.update(s => {
        const vanId = user.role === "driver" ? driverVan(s, user)?.id : data.van;
        if (!vanId) throw new Error("No vehicle assigned.");
        const seats = s.seats.filter(seat => seat.status === "Approved" && (vanId === "all" || seat.van === vanId));
        post(s, "Announcement", requireText(data.detail, "an announcement"), recipients(s, seats));
        audit(s, user, "Announcement sent", vanId);
      });
      notify("Announcement sent.");
      return go("home");
    case "report":
      requireRole(user, "owner");
      if (data.from > data.to) throw new Error("The start date must come before the end date.");
      reportQuery = data;
      return go("results");
  }
}

function reviewSeat(state, user, id, approve) {
  const seat = state.seats.find(s => s.id === id && s.status === "Pending");
  if (!seat) throw new Error("This seat request is no longer pending.");
  const van = state.vans.find(v => v.id === seat.van);
  if (approve && capacity(state, van) >= van.capacity) throw new Error("This van is full.");
  seat.status = approve ? "Approved" : "Rejected";
  const child = state.children.find(c => c.id === seat.child);
  post(state, "Seat " + seat.status.toLowerCase(), child.name + " · " + seat.van, [child.parent]);
  audit(state, user, "Seat " + seat.status.toLowerCase(), child.name + " · " + seat.van);
}

function recordAttendance(state, user, id, kind) {
  const trip = state.trip;
  const entry = trip?.roster.find(r => r.child === id);
  if (!entry || (kind === "drop" ? entry.status !== "Boarded" : entry.status !== "Waiting")) {
    throw new Error("This attendance action is no longer available.");
  }
  entry.status = { board: "Boarded", absent: "Not present", drop: "Dropped" }[kind];
  entry.at = Date.now();
  trip.updated = entry.at;
  const child = state.children.find(c => c.id === id);
  if (navigator.onLine) {
    post(state, entry.status, child.name + " · " + trip.van, [child.parent]);
  } else {
    entry.pending = true;
    entry.pendingEvents ??= [];
    entry.pendingEvents.push({ status: entry.status, at: entry.at });
  }
  audit(state, user, "Attendance recorded", child.name + " · " + entry.status);
}

function dropAllAtCampus(state, user) {
  const trip = state.trip;
  if (!trip || trip.run !== "Morning") throw new Error("Drop all at campus is available during Morning runs.");
  const boarded = trip.roster.filter(r => r.status === "Boarded");
  if (!boarded.length) throw new Error("No boarded students to drop.");
  const now = Date.now();
  trip.updated = now;
  for (const entry of boarded) {
    entry.status = "Dropped";
    entry.at = now;
    const child = state.children.find(c => c.id === entry.child);
    if (navigator.onLine) {
      post(state, "Dropped at FAST-NUCES CFD", child.name + " · " + trip.van, [child.parent]);
    } else {
      entry.pending = true;
      entry.pendingEvents ??= [];
      entry.pendingEvents.push({ status: "Dropped", at: now });
    }
  }
  audit(state, user, "Dropped all at campus", trip.van + " · " + boarded.length + " students");
}

function syncAttendance() {
  if (!navigator.onLine) return;
  const snapshot = Store.read();
  if (![snapshot.trip, ...snapshot.trips].some(t => t?.roster.some(r => r.pending))) return;
  Store.update(s => {
    for (const trip of [s.trip, ...s.trips].filter(Boolean)) {
      for (const entry of trip.roster.filter(r => r.pending)) {
        const child = s.children.find(c => c.id === entry.child);
        for (const event of entry.pendingEvents ?? [entry]) {
          post(s, event.status, child.name + " · " + trip.van + " · Recorded " + clock(event.at), [child.parent]);
        }
        entry.pendingEvents = [];
        entry.pending = false;
      }
    }
  });
  notify("Offline attendance synced.");
}

function showSos(user) {
  const trip = Store.read().trip;
  if (!trip) throw new Error("Start a trip before sending an emergency alert.");
  const dialog = document.createElement("dialog");
  dialog.innerHTML = '<div class="stack"><h2>Send an emergency alert</h2><p>Parents on this run and Uni Admin will be notified.</p>' +
    '<p class="message" data-countdown>Sending in 5 seconds</p>' + field("reason", "Reason (optional)", "", "text", "maxlength=100") +
    '<button type="button" class="btn danger" data-send>Send now</button><button type="button" class="btn secondary" data-cancel>Cancel alert</button></div>';
  app.append(dialog);
  let sent = false;
  const deadline = Date.now() + 5000;
  function send() {
    if (sent || !dialog.open) return;
    sent = true;
    try {
      Store.update(s => {
        if (s.trip?.id !== trip.id) throw new Error("That trip has ended.");
        const detail = dialog.querySelector("input").value.trim() || "The driver requested immediate attention.";
        s.reports.unshift({ id: Store.id(), van: trip.van, type: "Emergency", detail, at: Date.now(), reviewed: false });
        post(s, "Emergency alert", trip.van + " · " + detail, recipients(s, s.trip.roster), ["admin"]);
        audit(s, user, "Emergency alert sent", trip.van);
      });
      notify("Emergency alert sent.");
    } catch (error) {
      notify(error.message);
    }
    dialog.close();
  }
  dialog.addEventListener("close", () => {
    clearInterval(emergencyTimer);
    dialog.remove();
  }, { once: true });
  dialog.querySelector("[data-cancel]").addEventListener("click", () => dialog.close());
  dialog.querySelector("[data-send]").addEventListener("click", send);
  dialog.showModal();
  dialog.querySelector("[data-cancel]").focus();
  emergencyTimer = setInterval(() => {
    const left = Math.ceil((deadline - Date.now()) / 1000);
    if (left <= 0) send();
    else dialog.querySelector("[data-countdown]").textContent = "Sending in " + left + " seconds";
  }, 150);
}

function downloadPdf(filename, title, lines) {
  const safe = text => String(text).normalize("NFKD").replace(/[^\x20-\x7e]/g, "-").replace(/[\\()]/g, "\\$&");
  const wrap = line => String(line).match(/.{1,82}(?:\s|$)|.{1,82}/g) || [""];
  const all = lines.flatMap(wrap);
  const pages = [];
  for (let i = 0; i < Math.max(1, all.length); i += 40) pages.push(all.slice(i, i + 40));
  const objects = ["", "<< /Type /Catalog /Pages 2 0 R >>", "", "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"];
  const refs = [];
  for (const pageLines of pages) {
    const page = objects.length;
    refs.push(page + " 0 R");
    objects.push("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents " + (page + 1) + " 0 R >>");
    const content = "BT /F1 20 Tf 48 790 Td (" + safe(title) + ") Tj /F1 11 Tf " +
      pageLines.map(line => "0 -17 Td (" + safe(line) + ") Tj").join("\n") + " ET";
    objects.push("<< /Length " + content.length + " >>\nstream\n" + content + "\nendstream");
  }
  objects[2] = "<< /Type /Pages /Count " + refs.length + " /Kids [" + refs.join(" ") + "] >>";
  let output = "%PDF-1.4\n";
  const offsets = [0];
  for (let i = 1; i < objects.length; i++) {
    offsets.push(output.length);
    output += i + " 0 obj\n" + objects[i] + "\nendobj\n";
  }
  const xref = output.length;
  output += "xref\n0 " + offsets.length + "\n0000000000 65535 f \n";
  output += offsets.slice(1).map(n => String(n).padStart(10, "0") + " 00000 n \n").join("");
  output += "trailer\n<< /Size " + offsets.length + " /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF\n";
  const href = URL.createObjectURL(new Blob([output], { type: "application/pdf" }));
  const anchor = document.createElement("a");
  anchor.href = href;
  anchor.download = filename;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}

function handleClick(name, id, user, button) {
  switch (name) {
    case "auth-mode":
      authMode = id;
      return render();
    case "menu":
      menuOpen = !menuOpen;
      return render();
    case "logout":
      menuOpen = false;
      Store.signOut();
      reportQuery = undefined;
      filter = "";
      ownerFeeVan = "all";
      return go("welcome");
    case "approve":
    case "reject":
      requireRole(user, "owner");
      Store.update(s => reviewSeat(s, user, id, name === "approve"));
      notify(name === "approve" ? "Seat approved. Roster updated." : "Request rejected.");
      return render();
    case "remove-seat":
      requireRole(user, "owner");
      Store.update(s => {
        const idx = s.seats.findIndex(item => item.id === id && item.status === "Approved");
        if (idx === -1) throw new Error("Student seat not found.");
        const seat = s.seats[idx];
        if (s.trip?.van === seat.van) throw new Error("End the active trip on this van before removing a student.");
        s.seats.splice(idx, 1);
        const child = s.children.find(c => c.id === seat.child);
        if (child) {
          post(s, "Seat removed", child.name + " · " + seat.van, [child.parent]);
          audit(s, user, "Student removed", child.name + " · " + seat.van);
        }
      });
      notify("Student removed from van.");
      return render();
    case "board":
    case "absent":
    case "drop":
      requireRole(user, "driver");
      Store.update(s => recordAttendance(s, user, id, name));
      notify(navigator.onLine ? "Attendance recorded." : "Attendance saved offline.");
      return render();
    case "drop-all":
      requireRole(user, "driver");
      Store.update(s => dropAllAtCampus(s, user));
      notify(navigator.onLine ? "All boarded students marked dropped at FAST-NUCES CFD." : "Campus drop-off saved offline.");
      return render();
    case "end-trip": {
      requireRole(user, "driver");
      const tripId = Store.update(s => {
        if (!s.trip) throw new Error("There is no active trip.");
        const trip = s.trip;
        trip.ended = Date.now();
        s.trips.unshift(trip);
        s.trip = null;
        post(s, "Trip completed", trip.van + " · " + trip.run + " run", recipients(s, trip.roster));
        audit(s, user, "Trip completed", trip.van);
        return trip.id;
      });
      notify("Trip completed.");
      return go("trip-record/" + tripId);
    }
    case "sos":
      requireRole(user, "driver");
      return showSos(user);
    case "remind":
      requireRole(user, "driver");
      Store.update(s => {
        const van = driverVan(s, user);
        const child = s.children.find(c => c.id === id);
        const fee = child && ledger(s, id, defaultMonth);
        if (!van || !fee || !fee.balance || !s.seats.some(u => u.child === id && u.van === van.id && u.status === "Approved")) {
          throw new Error("There is no overdue balance for this student on your van.");
        }
        post(s, "Fee reminder", child.name + " · " + money(fee.balance) + " due for December", [child.parent]);
        audit(s, user, "Fee reminder sent", child.name);
      });
      return notify("Fee reminder sent.");
    case "review":
      requireRole(user, "owner");
      Store.update(s => {
        const incident = s.reports.find(r => r.id === id);
        if (!incident) throw new Error("Incident not found.");
        incident.reviewed = true;
        audit(s, user, "Incident reviewed", incident.van + " · " + incident.type);
      });
      return render();
    case "receipt": {
      requireRole(user, "parent");
      const state = Store.read();
      const p = state.payments.find(payment => payment.id === id &&
        parentChildren(state, user).some(c => c.id === payment.child));
      if (!p) throw new Error("Receipt not available.");
      return downloadPdf(p.id + ".pdf", "VanMate | Payment receipt",
        [p.id, "Student: " + childName(state, p.child), "Received: " + money(p.amount), "Method: " + p.method,
          "Fee month: " + p.month, "Payment date: " + p.date, "Reference: " + (p.reference || "None"),
          "Current balance: " + money(ledger(state, p.child, p.month).balance)]);
    }
    case "export": {
      requireRole(user, "owner");
      if (!reportQuery) throw new Error("Generate a report first.");
      const rows = reportRows(Store.read(), reportQuery);
      return downloadPdf("VanMate-" + reportQuery.type.toLowerCase() + "-report.pdf", "VanMate | " + reportQuery.type + " report",
        [reportQuery.from + " to " + reportQuery.to, ...(rows.length ? rows.map(([label, value]) => label + ": " + value) : ["No records in selected period."])]);
    }
  }
}

app.addEventListener("submit", async event => {
  const target = event.target;
  if (!target.dataset.form) return;
  event.preventDefault();
  const button = target.querySelector('[type="submit"]');
  button.disabled = true;
  message = "";
  const values = Object.fromEntries(new FormData(target));
  const data = Object.fromEntries(Object.entries(values).map(([k, v]) => [k, k === "password" ? v : v.trim()]));
  try {
    await handleSubmit(target.dataset.form, data, Store.session());
  } catch (error) {
    const alert = app.querySelector(".message[role=alert]") || document.createElement("div");
    alert.className = "message";
    alert.setAttribute("role", "alert");
    alert.textContent = error.message;
    if (!alert.isConnected) target.before(alert);
  } finally {
    button.disabled = false;
  }
});

app.addEventListener("change", event => {
  const target = event.target;
  const loginForm = target.name === "role" && target.closest('[data-form="login"]');
  if (!loginForm) return;
  loginForm.elements.contact.value = target.value + "@example.com";
  loginForm.elements.password.value = "VanMate123";
});

app.addEventListener("click", event => {
  const button = event.target.closest("button[data-action]");
  if (!button || button.disabled) return;
  try {
    handleClick(button.dataset.action, button.dataset.id, Store.session(), button);
  } catch (error) {
    notify(error.message);
  }
});

document.querySelector(".skip").addEventListener("click", event => {
  event.preventDefault();
  app.querySelector("main")?.focus();
});

window.addEventListener("hashchange", () => {
  message = "";
  menuOpen = false;
  render();
  window.scrollTo(0, 0);
});
window.addEventListener("online", () => { syncAttendance(); render(); });
window.addEventListener("offline", render);
window.addEventListener("storage", event => {
  if (event.key === "vanmate-demo-v3" && !app.querySelector("dialog[open]") && !app.contains(document.activeElement)) render();
});

syncAttendance();
render();