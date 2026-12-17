"use strict";

const app = document.querySelector("#app");
const toast = document.querySelector("#toast");
const money = (n) => "PKR " + Number(n).toLocaleString("en-PK");
const names = Store.roleNames;
const primaryVan = "VM-204";
const defaultMonth = "2026-11";
const monthlyFee = 4500;
const navs = {
  parent: [
    ["home", "Home"],
    ["children", "Children"],
    ["track", "Trip"],
    ["fees", "Fees"],
    ["support", "Support"],
  ],
  driver: [
    ["home", "Home"],
    ["roster", "Roster"],
    ["history", "Trips"],
    ["fees", "Fees"],
    ["announce", "News"],
  ],
  owner: [
    ["home", "Home"],
    ["reports", "Reports"],
    ["audit", "Audit"],
    ["incidents", "Incidents"],
  ],
  admin: [
    ["home", "Home"],
    ["routes", "Vans"],
    ["incidents", "Alerts"],
    ["support", "Report"],
  ],
};

let message = "";
let toastTimer;
let emergencyTimer;
let viewKey = "";
let filter = "";
let urdu = sessionStorage.getItem("vanmate-language") === "ur";

function esc(value) {
  return String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[c],
  );
}

function dateKey(date = new Date()) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function displayDate(date) {
  return new Date(date + "T12:00:00").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function clock(ms = Date.now()) {
  return new Date(ms).toLocaleTimeString("en-PK", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function link(path, label, kind = "secondary") {
  return (
    '<a class="btn ' +
    kind +
    '" href="#/' +
    esc(path) +
    '">' +
    esc(label) +
    "</a>"
  );
}

function action(name, label, id = "", kind = "", disabled = false) {
  return (
    '<button type="button" class="btn ' +
    kind +
    '" data-action="' +
    esc(name) +
    '" data-id="' +
    esc(id) +
    '"' +
    (disabled ? " disabled" : "") +
    ">" +
    esc(label) +
    "</button>"
  );
}

function pending(label) {
  return '<span class="badge warn">' + esc(label) + "</span>";
}

function badge(label) {
  return '<span class="badge">' + esc(label) + "</span>";
}

function row(title, detail = "", extra = "") {
  return (
    '<div class="row"><h3>' +
    esc(title) +
    "</h3>" +
    (detail ? "<p>" + esc(detail) + "</p>" : "") +
    extra +
    "</div>"
  );
}

function field(name, label, value = "", type = "text", extra = "required") {
  return (
    '<label class="field"><span>' +
    esc(label) +
    '</span><input type="' +
    type +
    '" name="' +
    esc(name) +
    '" value="' +
    esc(value) +
    '" ' +
    extra +
    "></label>"
  );
}

function select(name, label, choices, current = "") {
  return (
    '<label class="field"><span>' +
    esc(label) +
    '</span><select name="' +
    esc(name) +
    '" required>' +
    choices
      .map(
        ([value, text]) =>
          '<option value="' +
          esc(value) +
          '"' +
          (value === current ? " selected" : "") +
          ">" +
          esc(text) +
          "</option>",
      )
      .join("") +
    "</select></label>"
  );
}

function multiline(name, label) {
  return (
    '<label class="field"><span>' +
    esc(label) +
    '</span><textarea name="' +
    esc(name) +
    '" maxlength="300" required></textarea></label>'
  );
}

function form(name, fields, label, kind = "") {
  return (
    '<form class="stack" data-form="' +
    name +
    '">' +
    fields +
    '<button class="btn ' +
    kind +
    '" type="submit">' +
    esc(label) +
    "</button></form>"
  );
}

function heading(title, subtitle, role) {
  return (
    '<header class="hero"><span class="role">' +
    esc(role) +
    "</span><h1>" +
    esc(title) +
    "</h1><p>" +
    esc(subtitle) +
    "</p></header>"
  );
}

function notify(text) {
  toast.textContent = text;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.textContent = "";
  }, 4500);
}

function go(path) {
  const next = "#/" + path;
  if (location.hash === next) render();
  else location.hash = next;
}

function capacity(state, van) {
  return (
    van.base +
    state.seats.filter((s) => s.van === van.id && s.status === "Approved")
      .length
  );
}

function parentChildren(state, user) {
  return state.children.filter((c) => c.parent === user.id);
}

function childName(state, id) {
  return state.children.find((c) => c.id === id)?.name ?? "Unknown student";
}

function approvedSeats(state, van) {
  return state.seats.filter((s) => s.van === van && s.status === "Approved");
}

function post(state, title, detail, parents = [], audience = []) {
  state.alerts.unshift({
    id: Store.id(),
    at: Date.now(),
    title,
    detail,
    parents: [...new Set(parents)],
    audience,
  });
}

function audit(state, user, title, detail) {
  state.audit.unshift({ at: Date.now(), title, detail, actor: user.name });
}

function ledger(state, child, month) {
  const payments = state.payments.filter(
    (p) => p.child === child && p.month === month,
  );
  const paid = payments.reduce((sum, p) => sum + p.amount, 0);
  return { payments, paid, balance: Math.max(0, monthlyFee - paid) };
}

function model(title, subtitle, body, actions = []) {
  return { title, subtitle, body, actions };
}

function parentPage(state, user, page, id, month = defaultMonth) {
  const mine = parentChildren(state, user);
  const ids = new Set(mine.map((c) => c.id));
  const mySeats = state.seats.filter((s) => ids.has(s.child));
  const active =
    state.trip &&
    mySeats.some((s) => s.van === state.trip.van && s.status === "Approved")
      ? state.trip
      : null;
  const vanChoices = state.vans.filter(
    (v) =>
      !filter ||
      (v.id + " " + v.route + " " + v.stops.flat().join(" "))
        .toLowerCase()
        .includes(filter),
  );
  const child = mine.find((c) => c.id === id) ?? mine[0];
  const name = user.name.split(" ")[0];
  switch (page) {
    case "home": {
      const fee = child && ledger(state, child.id, defaultMonth);
      const first =
        child && active?.roster.find((item) => item.child === child.id);
      return model(
        urdu ? "صبح بخیر، " + name : "Good morning, " + name,
        urdu
          ? "اپنے بچے کے سفر کی معلومات"
          : displayDate(dateKey()) + " · Morning run",
        (active ? badge("Trip in progress") : pending("No active trip")) +
          (child
            ? row(
                child.name,
                first
                  ? first.status + (first.at ? " · " + clock(first.at) : "")
                  : child.school,
              )
            : row("My children", "Add a child to get started.")) +
          (active
            ? row(
                active.van,
                "Scheduled arrival " +
                  state.vans.find((v) => v.id === active.van).stops.at(-1)[1],
              )
            : "") +
          (fee
            ? row("November balance", money(fee.balance) + " outstanding")
            : ""),
        [
          link("track", urdu ? "وین کا سفر دیکھیں" : "Track van", ""),
          link("absence", urdu ? "غیر حاضری کی اطلاع دیں" : "Report absence"),
          link("vans", "Find a van"),
          link("notifications", "Notifications"),
        ],
      );
    }
    case "children":
      return model(
        "My children",
        "Manage the child profiles linked to your account.",
        mine
          .map((c) =>
            row(
              c.name,
              "Grade " +
                c.grade +
                " · " +
                c.school +
                " · " +
                (mySeats.find(
                  (s) => s.child === c.id && s.status === "Approved",
                )?.van ?? "No seat assigned"),
            ),
          )
          .join("") || row("No children yet", "Add a child to request a seat."),
        [
          link("add-child", "Add child", ""),
          link("vans", "Find a van"),
          link("requests", "My requests"),
        ],
      );
    case "add-child":
      return model(
        "Add child",
        "Enter the details used in seat requests.",
        form(
          "child",
          field(
            "name",
            "Child’s full name",
            "",
            "text",
            "required maxlength=70",
          ) +
            field(
              "school",
              "School",
              "City School",
              "text",
              "required maxlength=70",
            ) +
            field("grade", "Grade", "", "text", "required maxlength=15"),
          "Save child",
        ),
        [link("children", "Cancel")],
      );
    case "vans":
      return model(
        "Find a van",
        "Browse routes serving your school and pickup area.",
        form(
          "search",
          field(
            "query",
            "Van, route or pickup stop",
            filter,
            "search",
            "maxlength=80",
          ),
          "Search vans",
        ) +
          (vanChoices
            .map((v) =>
              row(
                v.id + " · " + v.route,
                v.stops[0][0] +
                  " → " +
                  v.stops.at(-1)[0] +
                  " · " +
                  (capacity(state, v) < v.capacity
                    ? v.capacity - capacity(state, v) + " seats available"
                    : "Full"),
                link("van/" + v.id, "View " + v.id),
              ),
            )
            .join("") || row("No matching vans")),
        [link("requests", "My requests")],
      );
    case "van":
    case "seat": {
      const van = state.vans.find((v) => v.id === id);
      if (!van) break;
      const free = van.capacity - capacity(state, van);
      if (page === "seat" && free > 0 && mine.length) {
        return model(
          "Request a seat",
          "Choose a child and their pickup stop.",
          form(
            "seat",
            field("van", "Van", van.id, "text", "readonly") +
              select(
                "child",
                "Child",
                mine.map((c) => [c.id, c.name]),
              ) +
              select(
                "stop",
                "Pickup stop",
                van.stops.map((s) => [s[0], s[0]]),
              ),
            "Send request",
          ),
          [link("van/" + van.id, "Back")],
        );
      }
      return model(
        van.id + " · " + van.route,
        van.stops[0][0] + " to " + van.stops.at(-1)[0],
        (free > 0 ? badge(free + " seats available") : pending("Van full")) +
          van.stops.map(([stop, time]) => row(stop, time)).join(""),
        [
          free <= 0
            ? action("none", "Request seat", "", "", true)
            : mine.length
              ? link("seat/" + van.id, "Request seat", "")
              : link("add-child", "Add a child first", ""),
          link("vans", "Back to vans"),
        ],
      );
    }
    case "requests":
      return model(
        "Seat requests",
        "Track the driver’s decision.",
        mySeats
          .map((s) =>
            row(
              childName(state, s.child) + " · " + s.status,
              s.van + " · " + s.stop,
            ),
          )
          .join("") || row("No requests yet"),
        [link("vans", "Browse vans", "")],
      );
    case "track": {
      if (!active) {
        const last = state.trips.find((t) =>
          t.roster.some((r) => ids.has(r.child)),
        );
        return model(
          last ? "Trip completed" : "Track the van",
          "Van location is available during an active trip.",
          last
            ? badge("Completed") +
                last.roster
                  .filter((r) => ids.has(r.child))
                  .map((r) => row(childName(state, r.child), r.status))
                  .join("")
            : row("No active trip"),
          [link("notifications", "Trip updates")],
        );
      }
      const van = state.vans.find((v) => v.id === active.van);
      const stale = !navigator.onLine || id === "stale";
      return model(
        stale ? "Last known location" : "Track the van",
        van.id + " · " + van.route,
        (stale ? pending("GPS unavailable") : badge("Simulated live trip")) +
          routeMap(stale) +
          row(
            van.stops.at(-1)[0],
            "Scheduled ETA " +
              van.stops.at(-1)[1] +
              " · Last update " +
              clock(active.updated ?? active.started),
          ) +
          active.roster
            .filter((r) => ids.has(r.child))
            .map((r) =>
              row(
                childName(state, r.child),
                r.status + (r.at ? " · " + clock(r.at) : ""),
              ),
            )
            .join(""),
        [
          link(
            stale ? "track" : "track/stale",
            stale ? "Back to live trip" : "View location fallback",
          ),
          link("notifications", "Trip updates"),
        ],
      );
    }
    case "absence": {
      const riders = mine.filter((c) =>
        mySeats.some((s) => s.child === c.id && s.status === "Approved"),
      );
      return model(
        "Report absence",
        "Tell the driver which run your child will miss.",
        riders.length
          ? form(
              "absence",
              select(
                "child",
                "Child",
                riders.map((c) => [c.id, c.name]),
              ) +
                field(
                  "date",
                  "Date",
                  dateKey(),
                  "date",
                  'required min="' + dateKey() + '"',
                ) +
                select("run", "Run", [
                  ["Morning", "Morning"],
                  ["Afternoon", "Afternoon"],
                ]),
              "Submit absence",
            )
          : row(
              "No approved seats",
              "A child must be linked to a van to report an absence.",
            ),
        [link("absences", "Absence history"), link("home", "Dashboard")],
      );
    }
    case "absences":
      return model(
        "Absence history",
        "Check recorded absences and late notices.",
        state.absences
          .filter((a) => ids.has(a.child))
          .map((a) =>
            row(
              childName(state, a.child) + " · " + a.status,
              displayDate(a.date) +
                " · " +
                a.run +
                (a.status === "Late notice"
                  ? " · The driver is not obliged to wait."
                  : ""),
            ),
          )
          .join("") || row("No absences reported"),
        [link("absence", "Report absence", "")],
      );
    case "notifications": {
      const alerts = state.alerts.filter((a) => a.parents.includes(user.id));
      return model(
        "Notifications",
        "Trip updates, fee reminders and announcements.",
        alerts
          .map((a) => row(a.title, a.detail + " · " + clock(a.at)))
          .join("") || row("No notifications yet"),
        [link("home", "Dashboard")],
      );
    }
    case "fees": {
      if (!child)
        return model(
          "Fees and receipts",
          "Add a child to view the fee statement.",
          row("No fee records"),
          [link("children", "My children")],
        );
      const account = ledger(state, child.id, month);
      const monthLabel = new Date(month + "-15T12:00:00").toLocaleDateString(
        "en-GB",
        { month: "long", year: "numeric" },
      );
      return model(
        "Fees and receipts",
        child.name + " · " + monthLabel,
        (account.balance
          ? pending(account.paid ? "Partially paid" : "Outstanding")
          : badge("Paid in full")) +
          row("Monthly fee", money(monthlyFee)) +
          row("Paid", money(account.paid)) +
          row("Outstanding balance", money(account.balance)) +
          form(
            "fee-month",
            field("child", "Student ID", child.id, "text", "readonly") +
              field("month", "Statement month", month, "month"),
            "View month",
          ) +
          (account.payments
            .map((p) =>
              row(
                p.id,
                money(p.amount) +
                  " · " +
                  p.method +
                  " · " +
                  displayDate(p.date),
                link("receipt/" + p.id, "View receipt"),
              ),
            )
            .join("") || row("No payment history")),
        mine.map((c) => link("fees/" + c.id + "/" + month, c.name)),
      );
    }
    case "receipt": {
      const p = state.payments.find(
        (item) => item.id === id && ids.has(item.child),
      );
      if (!p) break;
      return model(
        "Payment receipt",
        p.id + " · " + displayDate(p.date),
        row("Student", childName(state, p.child)) +
          row("Payment", money(p.amount) + " · " + p.method) +
          row(
            "Remaining balance",
            money(ledger(state, p.child, p.month).balance),
          ),
        [
          action("receipt", "Download receipt", p.id),
          link("fees/" + p.child + "/" + p.month, "Back to fees"),
        ],
      );
    }
    case "support":
      return supportPage(state, false);
  }
  return missingPage();
}

function routeMap(stale) {
  return `<svg class="map" viewBox="0 0 320 180" role="img" aria-label="${stale ? "Last known van location" : "Illustrative van location at Central Market"}">
    <rect width="320" height="180" fill="#e8f1e8"/>
    <path d="M0 49H320M0 116H320M72 0V180M172 0V180M267 0V180" stroke="#fff" stroke-width="10"/>
    <path d="M0 149C88 158 127 169 175 144S236 125 320 154" fill="none" stroke="#aedee0" stroke-width="12"/>
    <path d="M45 115H73V48H251" fill="none" stroke="${stale ? "#677771" : "#006b5d"}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
    <g stroke="white" stroke-width="3"><circle cx="45" cy="115" r="7" fill="#102b31"/>
    <circle cx="163" cy="48" r="8" fill="#f3be59"/><circle cx="251" cy="48" r="7" fill="#102b31"/></g>
    <g font-size="9" fill="#142d32"><text x="24" y="99">Canal View</text><text x="132" y="33">Central Market</text><text x="236" y="68">City School</text></g></svg>`;
}

function supportPage(state, admin) {
  return model(
    admin ? "Submit incident report" : "Report a concern",
    "Send a safety or service report to transport management.",
    form(
      "support",
      select(
        "van",
        "Van",
        state.vans.map((v) => [v.id, v.id]),
      ) +
        select("type", "Issue type", [
          ["Service complaint", "Service complaint"],
          ["Safety incident", "Safety incident"],
        ]) +
        multiline("detail", "Details"),
      admin ? "Submit incident" : "Submit complaint",
    ),
    [link(admin ? "incidents" : "home", "Back")],
  );
}

function missingPage() {
  return model(
    "Page unavailable",
    "Open a page available to your role.",
    row("This page could not be found."),
    [link("home", "Dashboard", "")],
  );
}

function operationsPage(state, user, page, id) {
  const van = state.vans.find((v) => v.id === (id || primaryVan));
  const approved = approvedSeats(state, primaryVan);
  const requests = state.seats.filter((s) => s.status === "Pending");
  const active = state.trip;
  const isOwner = user.role === "owner";
  const choices = state.children.filter((c) =>
    state.seats.some((s) => s.child === c.id && s.status === "Approved"),
  );
  switch (page) {
    case "home":
      if (isOwner)
        return model(
          "Transport overview",
          "November 2026 · Van Owner",
          row(
            "Fleet",
            state.vans.length +
              " registered vans · " +
              (active ? "1 active trip" : "No active trips"),
          ) +
            row(
              "Fee collection",
              money(
                state.payments
                  .filter((p) => p.month === defaultMonth)
                  .reduce((total, p) => total + p.amount, 0),
              ) + " received",
            ) +
            row(
              "Safety and support",
              state.reports.filter((r) => !r.reviewed).length +
                " awaiting review",
            ),
          [
            link("reports", "Reports", ""),
            link("audit", "Audit history"),
            link("incidents", "Review complaints"),
            link("routes", "Manage vans and routes"),
            link("fees", "Manage fees"),
            link("announce", "Send announcement"),
          ],
        );
      return model(
        "Morning run",
        "VM-204 · Canal View to City School",
        badge(active ? "Trip in progress" : "Ready to depart") +
          row("Today’s roster", approved.length + " student profiles") +
          row("First stop", state.vans[0].stops[0].join(" · ")) +
          row("Seat requests", requests.length + " awaiting review"),
        [
          active
            ? link("active-trip", "Open active trip", "")
            : link("start-trip", "Start trip", ""),
          link("requests", "Seat requests"),
          link("routes", "Manage route"),
          link("roster", "Roster"),
        ],
      );
    case "routes":
      return model(
        "Van, route and stops",
        "Manage vehicle capacity and pickup timings.",
        state.vans
          .map((v) =>
            row(
              v.id + " · " + v.route,
              v.plate +
                " · " +
                capacity(state, v) +
                " / " +
                v.capacity +
                " seats allocated",
              link("route/" + v.id, "View " + v.id),
            ),
          )
          .join(""),
        [],
      );
    case "route":
      if (!van) break;
      return model(
        van.id + " · " + van.route,
        van.plate + " · " + van.capacity + " seats",
        van.stops
          .map(([stop, time], i) => row(stop, "Stop " + (i + 1) + " · " + time))
          .join(""),
        [
          link("edit-route/" + van.id, "Edit van and stops", ""),
          link("routes", "Back to vans"),
        ],
      );
    case "edit-route":
      if (!van) break;
      return model(
        "Edit van and route",
        "Set pickup stops in order and keep names unique.",
        form(
          "route",
          field("van", "Van", van.id, "text", "readonly") +
            field(
              "plate",
              "Plate number",
              van.plate,
              "text",
              "required maxlength=20",
            ) +
            field(
              "capacity",
              "Capacity",
              van.capacity,
              "number",
              `required min="${Math.max(1, capacity(state, van))}" max="60"`,
            ) +
            field(
              "route",
              "Route name",
              van.route,
              "text",
              "required maxlength=50",
            ) +
            Array.from({ length: Math.max(4, van.stops.length) }, (_, i) => {
              const [stop, time] = van.stops[i] ?? ["", ""];
              return (
                field(
                  "stop" + i,
                  "Stop " + (i + 1),
                  stop,
                  "text",
                  i < 2 ? "required maxlength=70" : "maxlength=70",
                ) +
                field(
                  "time" + i,
                  "Expected time",
                  time,
                  "time",
                  i < 2 ? "required" : "",
                )
              );
            }).join(""),
          "Save changes",
        ),
        [link("route/" + van.id, "Cancel")],
      );
    case "roster":
      if (isOwner) break;
      return model(
        "Student roster",
        state.vans[0].id +
          " · " +
          capacity(state, state.vans[0]) +
          " of " +
          state.vans[0].capacity +
          " seats allocated",
        approved.map((s) => row(childName(state, s.child), s.stop)).join("") ||
          row("No approved students"),
        [
          link("requests", "View seat requests", ""),
          link("next-roster", "Next run absences"),
          link("routes", "Manage route"),
        ],
      );
    case "next-roster":
      if (isOwner) break;
      return model(
        "Next run roster",
        "On-time absences are excluded from the pickup list for the selected run.",
        state.absences
          .filter(
            (a) =>
              a.date >= dateKey() && approved.some((s) => s.child === a.child),
          )
          .map((a) =>
            row(
              childName(state, a.child),
              displayDate(a.date) + " · " + a.run + " · " + a.status,
            ),
          )
          .join("") || row("No reported absences"),
        [link("roster", "Back to roster")],
      );
    case "requests":
      if (isOwner) break;
      return model(
        "Seat requests",
        "Review child details and remaining capacity.",
        (requests.length
          ? pending(requests.length + " pending")
          : badge("No pending requests")) +
          requests
            .map((s) => {
              const assigned = state.vans.find((v) => v.id === s.van);
              const full = capacity(state, assigned) >= assigned.capacity;
              return row(
                childName(state, s.child),
                s.van + " · " + s.stop + (full ? " · Van full" : ""),
                action("approve", "Approve", s.id, "", full) +
                  action("reject", "Reject", s.id, "danger"),
              );
            })
            .join(""),
        [link("roster", "View roster")],
      );
    case "start-trip":
      if (isOwner) break;
      if (active)
        return model(
          "Trip already active",
          "End your current run before starting another.",
          badge("In progress"),
          [link("active-trip", "Open active trip", "")],
        );
      return model(
        "Start a trip",
        "Choose the van and scheduled run.",
        form(
          "trip",
          select(
            "van",
            "Van",
            state.vans.map((v) => [v.id, v.id + " · " + v.route]),
          ) +
            select("run", "Run", [
              ["Morning", "Morning"],
              ["Afternoon", "Afternoon"],
            ]),
          "Start trip",
        ),
        [link("home", "Cancel")],
      );
    case "active-trip":
      if (isOwner) break;
      if (!active)
        return model(
          "No active trip",
          "Start a run to mark attendance.",
          row("Ready to depart"),
          [link("start-trip", "Start trip", "")],
        );
      return model(
        "Active trip",
        active.van +
          " · " +
          active.run +
          " run · Started " +
          clock(active.started),
        badge("In progress") +
          (active.roster
            .map((r) =>
              row(
                r.stop + " · " + childName(state, r.child),
                r.status +
                  (r.at ? " · " + clock(r.at) : "") +
                  (r.pending ? " · Pending sync" : ""),
                r.status === "Waiting"
                  ? action("board", "Boarded", r.child) +
                      action("absent", "Not present", r.child, "secondary")
                  : r.status === "Boarded"
                    ? action("drop", "Mark dropped", r.child)
                    : "",
              ),
            )
            .join("") || row("No riders scheduled")),
        [
          link("delay", "Flag delay"),
          action("sos", "SOS", "", "danger"),
          action("end-trip", "End trip", "", "secondary"),
        ],
      );
    case "delay":
      if (isOwner || !active) break;
      return model(
        "Flag a delay",
        "Send an update to parents on this run.",
        form(
          "delay",
          field(
            "minutes",
            "Delay in minutes",
            "5",
            "number",
            "required min=1 max=180",
          ) + field("reason", "Reason", "", "text", "required maxlength=100"),
          "Send delay update",
        ),
        [link("active-trip", "Cancel")],
      );
    case "history":
      if (isOwner) break;
      return model(
        "Trip history",
        "Review completed trips and attendance logs.",
        state.trips
          .map((t) =>
            row(
              displayDate(t.date) + " · " + t.run + " run",
              t.van + " · " + clock(t.started) + "–" + clock(t.ended),
              link("trip-record/" + t.id, "View trip"),
            ),
          )
          .join("") || row("No completed trips"),
        [link("home", "Dashboard")],
      );
    case "trip-record": {
      if (isOwner) break;
      const trip = state.trips.find((t) => t.id === id);
      if (!trip) break;
      return model(
        "Trip completed",
        trip.van + " · " + clock(trip.started) + "–" + clock(trip.ended),
        badge("Completed") +
          trip.roster
            .map((r) =>
              row(
                childName(state, r.child),
                r.status + (r.at ? " · " + clock(r.at) : ""),
              ),
            )
            .join(""),
        [link("history", "Trip history"), link("home", "Dashboard")],
      );
    }
    case "fees":
      return model(
        "Fee records",
        "November 2026 · Manage monthly payments and reminders.",
        choices
          .map((c) => {
            const fee = ledger(state, c.id, defaultMonth);
            return row(
              c.name,
              money(fee.paid) +
                " paid · " +
                money(fee.balance) +
                " outstanding",
              link("payment/" + c.id, "Record payment") +
                (fee.balance
                  ? action("remind", "Send reminder", c.id, "secondary")
                  : ""),
            );
          })
          .join("") || row("No approved students"),
        [],
      );
    case "payment": {
      const child = choices.find((c) => c.id === id);
      if (!child) break;
      const fee = ledger(state, child.id, defaultMonth);
      return model(
        "Record a payment",
        "Log money already received outside VanMate.",
        row(child.name, money(fee.balance) + " outstanding") +
          (fee.balance
            ? form(
                "payment",
                field("child", "Student ID", child.id, "text", "readonly") +
                  field("month", "Fee month", defaultMonth, "month") +
                  field(
                    "amount",
                    "Amount received",
                    "",
                    "number",
                    "required min=1 max=4500 step=1",
                  ) +
                  select("method", "Method", [
                    ["Cash", "Cash"],
                    ["Bank transfer", "Bank transfer"],
                    ["Other", "Other"],
                  ]) +
                  field(
                    "reference",
                    "Reference (optional)",
                    "",
                    "text",
                    "maxlength=50",
                  ),
                "Record payment",
              )
            : badge("Paid in full")),
        [link("fees", "Back to fees")],
      );
    }
    case "announce":
      return model(
        "Send announcement",
        "Share a schedule change with linked parents.",
        form(
          "announce",
          select("van", "Recipients", [
            ["all", "All linked parents"],
            ...state.vans.map((v) => [v.id, v.id + " · " + v.route]),
          ]) + multiline("detail", "Message"),
          "Send announcement",
        ),
        [],
      );
    case "reports":
      if (!isOwner) break;
      return model(
        "Monthly reports",
        "Choose a date range and report type.",
        form(
          "report",
          select("type", "Report type", [
            ["Fees", "Fees"],
            ["Attendance", "Attendance"],
          ]) +
            field("from", "From", "2026-11-01", "date") +
            field("to", "To", dateKey(), "date"),
          "Generate report",
        ),
        [],
      );
    case "results":
      if (!isOwner || !reportQuery) break;
      return reportPage(state, reportQuery);
    case "audit":
      if (!isOwner) break;
      return model(
        "Audit history",
        "Review significant changes across vans and routes.",
        state.audit
          .map((a) =>
            row(
              a.title,
              a.detail +
                " · " +
                a.actor +
                " · " +
                new Date(a.at).toLocaleString("en-PK"),
            ),
          )
          .join("") || row("No changes recorded"),
        [link("home", "Back to overview")],
      );
    case "incidents":
      if (isOwner) return incidentsPage(state, false);
      break;
  }
  return missingPage();
}

function incidentsPage(state, admin) {
  const incidents = state.reports.filter(
    (r) => !admin || r.type === "Emergency" || r.type === "Safety incident",
  );
  return model(
    admin ? "Emergency alerts and incidents" : "Complaints and incidents",
    "Review safety and service reports.",
    incidents
      .map((r) =>
        row(
          r.type + " · " + r.van,
          r.detail + " · " + (r.reviewed ? "Reviewed" : "Submitted"),
          !admin && !r.reviewed
            ? action("review", "Mark reviewed", r.id, "secondary")
            : "",
        ),
      )
      .join("") || row("No incidents reported"),
    admin ? [link("support", "Report an incident", "")] : [],
  );
}

function adminPage(state, page, id) {
  switch (page) {
    case "home":
      return model(
        "School transport oversight",
        "City School · School Admin",
        row("Registered vans", state.vans.length + " vehicle profiles") +
          row(
            "Emergency alerts",
            state.reports.filter((r) => r.type === "Emergency").length +
              " logged",
          ),
        [
          link("routes", "Registered vans", ""),
          link("incidents", "Emergency alerts"),
          link("support", "Report an incident"),
        ],
      );
    case "routes":
      return model(
        "Registered vans",
        "Review vehicles serving City School.",
        state.vans
          .map((v) =>
            row(
              v.id,
              v.plate + " · " + v.capacity + " seats",
              link("vehicle/" + v.id, "View profile"),
            ),
          )
          .join(""),
      );
    case "vehicle": {
      const van = state.vans.find((v) => v.id === id);
      if (!van) break;
      return model(
        van.id + " van profile",
        "Registered vehicle · City School",
        row("Vehicle", van.plate + " · " + van.capacity + " seats") +
          row("Assigned route", van.stops.map((s) => s[0]).join(" → ")),
        [link("routes", "Back to vans")],
      );
    }
    case "incidents":
      return incidentsPage(state, true);
    case "support":
      return supportPage(state, true);
  }
  return missingPage();
}

let reportQuery;

function reportRows(state, query) {
  const inRange = (date) => date >= query.from && date <= query.to;
  if (query.type === "Fees") {
    const entries = state.payments.filter((p) => inRange(p.date));
    if (!entries.length) return [];
    const total = entries.reduce((sum, p) => sum + p.amount, 0);
    return [
      ["Payments received", money(total)],
      ["Payment transactions", String(entries.length)],
      ...entries.map((p) => [
        p.id + " · " + childName(state, p.child),
        p.date + " · " + money(p.amount) + " · " + p.method,
      ]),
    ];
  }
  const trips = state.trips.filter((t) => inRange(t.date));
  const absences = state.absences.filter((a) => inRange(a.date));
  if (!trips.length && !absences.length) return [];
  return [
    ["Completed runs", String(trips.length)],
    [
      "Boarded or dropped",
      String(
        trips
          .flatMap((t) => t.roster)
          .filter((r) => ["Boarded", "Dropped"].includes(r.status)).length,
      ),
    ],
    [
      "Not present",
      String(
        trips.flatMap((t) => t.roster).filter((r) => r.status === "Not present")
          .length,
      ),
    ],
    ["Reported absences", String(absences.length)],
  ];
}

function reportPage(state, query) {
  const data = reportRows(state, query);
  return model(
    query.type + " report",
    displayDate(query.from) + " to " + displayDate(query.to),
    data.map((item) => row(...item)).join("") ||
      pending("No records in selected period"),
    [action("export", "Export PDF"), link("reports", "Change date range")],
  );
}

function authPage(page, role) {
  const roles = Object.entries(names);
  const labels = {
    parent: "والدین",
    driver: "ڈرائیور",
    owner: "وین مالک",
    admin: "اسکول منتظم",
  };
  let content;
  let title;
  let subtitle;
  if (page === "login" && names[role]) {
    title =
      urdu && role === "parent" ? "والدین کا لاگ اِن" : names[role] + " login";
    subtitle =
      urdu && role === "parent"
        ? "اپنے بچے کے سفر کی معلومات دیکھنے کے لیے لاگ اِن کریں۔"
        : "Sign in to your VanMate workspace.";
    content =
      form(
        "login",
        '<input type="hidden" name="role" value="' +
          role +
          '">' +
          field(
            "contact",
            urdu ? "ای میل یا فون" : "Email or phone",
            "",
            "text",
            'required autocomplete="username"',
          ) +
          field(
            "password",
            urdu ? "پاس ورڈ" : "Password",
            "",
            "password",
            'required autocomplete="current-password"',
          ),
        urdu && role === "parent" ? "لاگ اِن" : "Log in",
      ) +
      action("demo", "Fill demo credentials", role, "secondary") +
      link("welcome", "Change role") +
      link("register", "Create an account");
  } else if (page === "register") {
    title = "Create an account";
    subtitle = "Choose your role and enter your contact details.";
    content =
      form(
        "register",
        select("role", "Role", roles) +
          field(
            "name",
            "Full name",
            "",
            "text",
            'required maxlength="70" autocomplete="name"',
          ) +
          field(
            "contact",
            "Email or phone",
            "",
            "text",
            'required maxlength="120" autocomplete="username"',
          ) +
          field(
            "password",
            "Password",
            "",
            "password",
            'required minlength="8" maxlength="100" autocomplete="new-password"',
          ),
        "Create account",
      ) + link("welcome", "Back to sign in");
  } else {
    title = urdu ? "اپنے بچے کے سفر کی معلومات" : "School transport, in view";
    subtitle = urdu
      ? "سائن اِن کرنے کے لیے اپنا کردار منتخب کریں۔"
      : "Choose a workspace to sign in.";
    content =
      roles
        .map(([key, name], index) =>
          link(
            "login/" + key,
            urdu ? labels[key] : name,
            index ? "secondary" : "",
          ),
        )
        .join("") +
      action("language", urdu ? "English" : "اردو", "", "secondary") +
      link("register", "Create an account");
  }
  return (
    '<div class="auth"><aside class="identity"><div class="brand">VanMate</div><h1>Every school trip, accounted for.</h1>' +
    "<p>Follow pickups, attendance and school drop-offs from one workspace.</p></aside>" +
    '<main id="main" class="login" tabindex="-1"' +
    (urdu ? ' dir="rtl" lang="ur"' : "") +
    ">" +
    heading(title, subtitle, "VanMate / School transport") +
    (message
      ? '<p class="message" role="alert">' + esc(message) + "</p>"
      : "") +
    content +
    "</main></div>"
  );
}

function shell(user, page, data) {
  const options = navs[user.role]
    .map(
      ([id, label]) =>
        '<a href="#/' +
        id +
        '"' +
        (id === page ? ' aria-current="page"' : "") +
        ">" +
        label +
        "</a>",
    )
    .join("");
  return (
    '<div class="shell"><aside class="sidebar"><div class="header"><div><div class="brand">VanMate</div><p>' +
    esc(names[user.role]) +
    "</p></div>" +
    action("logout", "Switch role", "", "secondary") +
    '</div><nav aria-label="Main navigation">' +
    options +
    '</nav></aside><main class="workspace" id="main" tabindex="-1">' +
    heading(data.title, data.subtitle, names[user.role] + " / VanMate") +
    (message
      ? '<div class="message" role="alert">' + esc(message) + "</div>"
      : "") +
    '<div class="columns"><section class="panel stack" aria-label="Details">' +
    data.body +
    "</section>" +
    (data.actions.length
      ? '<section class="panel stack actions"><h3 class="actions-title">Actions</h3>' +
        data.actions.join("") +
        "</section>"
      : "") +
    "</div></main></div>"
  );
}

function render() {
  const user = Store.session();
  const [page, id, param] = location.hash.startsWith("#/")
    ? location.hash.slice(2).split("/")
    : [];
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
  const currentPage =
    !page || ["welcome", "login", "register"].includes(page) ? "home" : page;
  const result =
    user.role === "parent"
      ? parentPage(state, user, currentPage, id, month)
      : user.role === "admin"
        ? adminPage(state, currentPage, id)
        : operationsPage(state, user, currentPage, id);
  app.innerHTML = shell(user, currentPage, result);
}

function requireText(value, label) {
  if (!value) throw new Error("Enter " + label + ".");
  return value;
}

function requireRole(user, ...roles) {
  if (!user || !roles.includes(user.role))
    throw new Error("Sign in with an account that has access to this action.");
}

function contactId(value) {
  return value.includes("@")
    ? value.toLowerCase()
    : value.replace(/[\s()-]/g, "");
}

async function signIn(data) {
  if (!Object.hasOwn(names, data.role))
    throw new Error("Choose a sign-in role.");
  const demo = Store.demos[data.role];
  const contact = contactId(data.contact);
  if (
    contact === data.role + "@example.com" &&
    data.password === "VanMate123"
  ) {
    Store.signIn({ ...demo, role: data.role });
    go("home");
    return;
  }
  const user = Store.read().accounts.find(
    (a) => a.role === data.role && a.contact === contact,
  );
  if (!user || (await Store.hash(data.password, user.salt)) !== user.hash) {
    throw new Error(
      "Invalid credentials. Check your email or phone and password.",
    );
  }
  Store.signIn(user);
  go("home");
}

async function register(data) {
  const name = requireText(data.name, "your name");
  const contact = contactId(
    requireText(data.contact, "an email address or phone number"),
  );
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$|^\+?\d{7,15}$/.test(contact))
    throw new Error("Enter a valid email address or phone number.");
  if (!Object.hasOwn(names, data.role) || data.password.length < 8)
    throw new Error(
      "Choose a role and use at least eight characters for the password.",
    );
  const salt = Store.id();
  const hash = await Store.hash(data.password, salt);
  Store.update((s) => {
    if (
      Object.keys(names).some((role) => contact === role + "@example.com") ||
      s.accounts.some((a) => a.contact === contact && a.role === data.role)
    )
      throw new Error("An account already uses those details for this role.");
    s.accounts.push({
      id: Store.id(),
      role: data.role,
      name,
      contact,
      salt,
      hash,
    });
  });
  notify("Account created. Sign in to continue.");
  go("login/" + data.role);
}

function submitSeat(s, user, data) {
  const child = parentChildren(s, user).find((c) => c.id === data.child);
  const van = s.vans.find((v) => v.id === data.van);
  if (!child || !van || !van.stops.some((stop) => stop[0] === data.stop))
    throw new Error("Choose a valid child, van and pickup stop.");
  if (capacity(s, van) >= van.capacity) throw new Error("This van is full.");
  if (
    s.seats.some(
      (item) =>
        item.child === child.id &&
        (item.status === "Approved" || item.status === "Pending"),
    )
  ) {
    throw new Error("This child already has a seat or a pending request.");
  }
  s.seats.unshift({
    id: Store.id(),
    child: child.id,
    van: van.id,
    stop: data.stop,
    status: "Pending",
  });
  audit(s, user, "Seat requested", child.name + " · " + van.id);
}

function submitAbsence(s, user, data) {
  const child = parentChildren(s, user).find((c) => c.id === data.child);
  const seat =
    child &&
    s.seats.find(
      (item) => item.child === child.id && item.status === "Approved",
    );
  if (
    !seat ||
    data.date < dateKey() ||
    !["Morning", "Afternoon"].includes(data.run)
  )
    throw new Error("Choose an approved rider, a valid date and a run.");
  if (
    s.absences.some(
      (a) => a.child === child.id && a.date === data.date && a.run === data.run,
    )
  )
    throw new Error("This absence was already reported.");
  const cutoff = data.run === "Morning" ? "07:00" : "12:00";
  const started =
    s.trip?.date === data.date &&
    s.trip.run === data.run &&
    s.trip.van === seat.van;
  const status =
    started || Date.now() >= new Date(data.date + "T" + cutoff).getTime()
      ? "Late notice"
      : "Confirmed";
  s.absences.unshift({
    id: Store.id(),
    child: child.id,
    date: data.date,
    run: data.run,
    status,
  });
  audit(
    s,
    user,
    "Absence reported",
    child.name + " · " + data.date + " · " + status,
  );
  return status;
}

function updateRoute(s, user, data) {
  const van = s.vans.find((v) => v.id === data.van);
  const limit = Number(data.capacity);
  if (
    !van ||
    !Number.isInteger(limit) ||
    limit < capacity(s, van) ||
    limit < 1 ||
    limit > 60
  ) {
    throw new Error(
      "Capacity must cover allocated seats and be between 1 and 60.",
    );
  }
  const stops = Object.keys(data)
    .filter((k) => /^stop\d+$/.test(k))
    .map((k) => [data[k], data["time" + k.slice(4)]]);
  if (stops.some(([stop, time]) => Boolean(stop) !== Boolean(time)))
    throw new Error("Enter both name and time for each stop.");
  const configured = stops.filter(([stop]) => stop);
  const stopNames = configured.map(([stop]) => stop);
  if (configured.length < 2 || new Set(stopNames).size !== configured.length)
    throw new Error("Add at least two uniquely named stops.");
  if (
    s.seats.some(
      (seat) =>
        seat.van === van.id &&
        seat.status !== "Rejected" &&
        !stopNames.includes(seat.stop),
    )
  ) {
    throw new Error(
      "Keep pickup stops with approved or pending seat requests.",
    );
  }
  van.plate = requireText(data.plate, "a plate number");
  van.route = requireText(data.route, "a route name");
  van.capacity = limit;
  van.stops = configured;
  audit(s, user, "Route updated", van.id + " · " + van.route);
}

function recipients(s, roster) {
  return roster
    .map((item) => s.children.find((c) => c.id === item.child)?.parent)
    .filter(Boolean);
}

function startTrip(s, user, data) {
  if (s.trip) throw new Error("A trip is already in progress.");
  if (
    !s.vans.some((v) => v.id === data.van) ||
    !["Morning", "Afternoon"].includes(data.run)
  )
    throw new Error("Choose a valid van and run.");
  const date = dateKey();
  const roster = approvedSeats(s, data.van)
    .filter(
      (seat) =>
        !s.absences.some(
          (a) =>
            a.child === seat.child &&
            a.date === date &&
            a.run === data.run &&
            a.status === "Confirmed",
        ),
    )
    .map((seat) => ({
      child: seat.child,
      stop: seat.stop,
      status: "Waiting",
      at: null,
      pending: false,
    }));
  s.trip = {
    id: Store.id(),
    van: data.van,
    run: data.run,
    date,
    started: Date.now(),
    roster,
  };
  post(
    s,
    "Trip started",
    data.van + " · " + data.run + " run",
    recipients(s, roster),
  );
  audit(s, user, "Trip started", data.van + " · " + data.run);
}

function recordPayment(s, user, data) {
  const child = s.children.find((c) => c.id === data.child);
  if (
    !child ||
    !s.seats.some(
      (seat) => seat.child === child.id && seat.status === "Approved",
    )
  )
    throw new Error("Choose an approved student.");
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(data.month))
    throw new Error("Choose a valid fee month.");
  const amount = Number(data.amount);
  const fee = ledger(s, child.id, data.month);
  if (!Number.isInteger(amount) || amount < 1 || amount > fee.balance)
    throw new Error(
      "Enter an amount between PKR 1 and the remaining balance of " +
        money(fee.balance) +
        ".",
    );
  const reference = "VM-R" + Store.id().slice(0, 8).toUpperCase();
  s.payments.unshift({
    id: reference,
    child: child.id,
    amount,
    method: data.method,
    month: data.month,
    date: dateKey(),
    reference: data.reference,
  });
  post(
    s,
    "Payment recorded",
    money(amount) + " received · Receipt " + reference,
    [child.parent],
  );
  audit(s, user, "Payment recorded", child.name + " · " + reference);
}

async function handleSubmit(name, data, user) {
  switch (name) {
    case "login":
      return signIn(data);
    case "register":
      return register(data);
    case "search":
      requireRole(user, "parent");
      filter = data.query.toLowerCase();
      return render();
    case "child":
      requireRole(user, "parent");
      Store.update((s) => {
        const child = {
          id: Store.id(),
          parent: user.id,
          name: requireText(data.name, "the child’s name"),
          school: requireText(data.school, "the school"),
          grade: requireText(data.grade, "the grade"),
        };
        s.children.push(child);
        audit(s, user, "Child profile created", child.name);
      });
      notify("Child profile saved.");
      return go("children");
    case "fee-month":
      requireRole(user, "parent");
      return go("fees/" + data.child + "/" + data.month);
    case "seat":
      requireRole(user, "parent");
      Store.update((s) => submitSeat(s, user, data));
      notify("Request sent to the driver.");
      return go("requests");
    case "absence": {
      requireRole(user, "parent");
      const status = Store.update((s) => submitAbsence(s, user, data));
      notify(
        status === "Late notice"
          ? "Late notice saved. The driver is not obliged to wait."
          : "Absence reported.",
      );
      return go("absences");
    }
    case "route":
      requireRole(user, "driver", "owner");
      Store.update((s) => updateRoute(s, user, data));
      notify("Route saved.");
      return go("route/" + data.van);
    case "trip":
      requireRole(user, "driver");
      Store.update((s) => startTrip(s, user, data));
      notify("Trip started.");
      return go("active-trip");
    case "delay":
      requireRole(user, "driver");
      Store.update((s) => {
        if (!s.trip) throw new Error("Start a trip before reporting a delay.");
        post(
          s,
          "Trip delay",
          data.minutes + " minutes · " + requireText(data.reason, "a reason"),
          recipients(s, s.trip.roster),
        );
        audit(s, user, "Delay sent", s.trip.van);
      });
      notify("Delay update sent.");
      return go("active-trip");
    case "payment":
      requireRole(user, "driver", "owner");
      Store.update((s) => recordPayment(s, user, data));
      notify("Payment recorded. A receipt is available to the parent.");
      return go("fees");
    case "support":
      requireRole(user, "parent", "admin");
      Store.update((s) => {
        const detail = requireText(data.detail, "incident details");
        s.reports.unshift({
          id: Store.id(),
          van: data.van,
          type: data.type,
          detail,
          at: Date.now(),
          reviewed: false,
        });
        audit(s, user, "Incident submitted", data.van + " · " + data.type);
      });
      notify("Your report was sent to transport management.");
      return go(user.role === "admin" ? "incidents" : "home");
    case "announce":
      requireRole(user, "driver", "owner");
      Store.update((s) => {
        const seats = s.seats.filter(
          (seat) =>
            seat.status === "Approved" &&
            (data.van === "all" || seat.van === data.van),
        );
        post(
          s,
          "Announcement",
          requireText(data.detail, "an announcement"),
          recipients(s, seats),
        );
        audit(s, user, "Announcement sent", data.van);
      });
      notify("Announcement sent.");
      return go("home");
    case "report":
      requireRole(user, "owner");
      if (data.from > data.to)
        throw new Error("The start date must come before the end date.");
      reportQuery = data;
      return go("results");
  }
}

function reviewSeat(state, user, id, approve) {
  const seat = state.seats.find((s) => s.id === id && s.status === "Pending");
  if (!seat) throw new Error("This seat request is no longer pending.");
  const van = state.vans.find((v) => v.id === seat.van);
  if (approve && capacity(state, van) >= van.capacity)
    throw new Error("This van is full.");
  seat.status = approve ? "Approved" : "Rejected";
  const child = state.children.find((c) => c.id === seat.child);
  post(
    state,
    "Seat " + seat.status.toLowerCase(),
    child.name + " · " + seat.van,
    [child.parent],
  );
  audit(
    state,
    user,
    "Seat " + seat.status.toLowerCase(),
    child.name + " · " + seat.van,
  );
}

function recordAttendance(state, user, id, kind) {
  const trip = state.trip;
  const entry = trip?.roster.find((r) => r.child === id);
  if (
    !entry ||
    (kind === "drop" ? entry.status !== "Boarded" : entry.status !== "Waiting")
  ) {
    throw new Error("This attendance action is no longer available.");
  }
  entry.status = { board: "Boarded", absent: "Not present", drop: "Dropped" }[
    kind
  ];
  entry.at = Date.now();
  trip.updated = entry.at;
  const child = state.children.find((c) => c.id === id);
  if (navigator.onLine) {
    post(state, entry.status, child.name + " · " + trip.van, [child.parent]);
  } else {
    entry.pending = true;
    entry.pendingEvents ??= [];
    entry.pendingEvents.push({ status: entry.status, at: entry.at });
  }
  audit(state, user, "Attendance recorded", child.name + " · " + entry.status);
}

function syncAttendance() {
  if (!navigator.onLine) return;
  const snapshot = Store.read();
  if (
    ![snapshot.trip, ...snapshot.trips].some((t) =>
      t?.roster.some((r) => r.pending),
    )
  )
    return;
  Store.update((s) => {
    for (const trip of [s.trip, ...s.trips].filter(Boolean)) {
      for (const entry of trip.roster.filter((r) => r.pending)) {
        const child = s.children.find((c) => c.id === entry.child);
        for (const event of entry.pendingEvents ?? [entry]) {
          post(
            s,
            event.status,
            child.name + " · " + trip.van + " · Recorded " + clock(event.at),
            [child.parent],
          );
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
  dialog.innerHTML =
    '<div class="stack"><h2>Send an emergency alert</h2><p>Parents on this run and the school administrator will be notified.</p>' +
    '<p class="message" data-countdown>Sending in 5 seconds</p>' +
    field("reason", "Reason (optional)", "", "text", "maxlength=100") +
    '<button type="button" class="btn danger" data-send>Send now</button><button type="button" class="btn secondary" data-cancel>Cancel alert</button></div>';
  app.append(dialog);
  let sent = false;
  const deadline = Date.now() + 5000;
  function send() {
    if (sent || !dialog.open) return;
    sent = true;
    try {
      Store.update((s) => {
        if (s.trip?.id !== trip.id) throw new Error("That trip has ended.");
        const detail =
          dialog.querySelector("input").value.trim() ||
          "The driver requested immediate attention.";
        s.reports.unshift({
          id: Store.id(),
          van: trip.van,
          type: "Emergency",
          detail,
          at: Date.now(),
          reviewed: false,
        });
        post(
          s,
          "Emergency alert",
          trip.van + " · " + detail,
          recipients(s, s.trip.roster),
          ["admin"],
        );
        audit(s, user, "Emergency alert sent", trip.van);
      });
      notify("Emergency alert sent.");
    } catch (error) {
      notify(error.message);
    }
    dialog.close();
  }
  dialog.addEventListener(
    "close",
    () => {
      clearInterval(emergencyTimer);
      dialog.remove();
    },
    { once: true },
  );
  dialog
    .querySelector("[data-cancel]")
    .addEventListener("click", () => dialog.close());
  dialog.querySelector("[data-send]").addEventListener("click", send);
  dialog.showModal();
  dialog.querySelector("[data-cancel]").focus();
  emergencyTimer = setInterval(() => {
    const left = Math.ceil((deadline - Date.now()) / 1000);
    if (left <= 0) send();
    else
      dialog.querySelector("[data-countdown]").textContent =
        "Sending in " + left + " seconds";
  }, 150);
}

function downloadPdf(filename, title, lines) {
  const safe = (text) =>
    String(text)
      .normalize("NFKD")
      .replace(/[^\x20-\x7e]/g, "-")
      .replace(/[\\()]/g, "\\$&");
  const wrap = (line) => String(line).match(/.{1,82}(?:\s|$)|.{1,82}/g) || [""];
  const all = lines.flatMap(wrap);
  const pages = [];
  for (let i = 0; i < Math.max(1, all.length); i += 40)
    pages.push(all.slice(i, i + 40));
  const objects = [
    "",
    "<< /Type /Catalog /Pages 2 0 R >>",
    "",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  const refs = [];
  for (const lines of pages) {
    const page = objects.length;
    refs.push(page + " 0 R");
    objects.push(
      "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents " +
        (page + 1) +
        " 0 R >>",
    );
    const content =
      "BT /F1 20 Tf 48 790 Td (" +
      safe(title) +
      ") Tj /F1 11 Tf " +
      lines.map((line) => "0 -17 Td (" + safe(line) + ") Tj").join("\n") +
      " ET";
    objects.push(
      "<< /Length " +
        content.length +
        " >>\nstream\n" +
        content +
        "\nendstream",
    );
  }
  objects[2] =
    "<< /Type /Pages /Count " +
    refs.length +
    " /Kids [" +
    refs.join(" ") +
    "] >>";
  let output = "%PDF-1.4\n";
  const offsets = [0];
  for (let i = 1; i < objects.length; i++) {
    offsets.push(output.length);
    output += i + " 0 obj\n" + objects[i] + "\nendobj\n";
  }
  const xref = output.length;
  output += "xref\n0 " + offsets.length + "\n0000000000 65535 f \n";
  output += offsets
    .slice(1)
    .map((n) => String(n).padStart(10, "0") + " 00000 n \n")
    .join("");
  output +=
    "trailer\n<< /Size " +
    offsets.length +
    " /Root 1 0 R >>\nstartxref\n" +
    xref +
    "\n%%EOF\n";
  const href = URL.createObjectURL(
    new Blob([output], { type: "application/pdf" }),
  );
  const anchor = document.createElement("a");
  anchor.href = href;
  anchor.download = filename;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}

function handleClick(name, id, user, button) {
  switch (name) {
    case "demo": {
      const form = button.parentElement.querySelector('[data-form="login"]');
      form.elements.contact.value = id + "@example.com";
      form.elements.password.value = "VanMate123";
      form.querySelector('[type="submit"]').focus();
      return;
    }
    case "language":
      urdu = !urdu;
      sessionStorage.setItem("vanmate-language", urdu ? "ur" : "en");
      return render();
    case "logout":
      Store.signOut();
      reportQuery = undefined;
      filter = "";
      return go("welcome");
    case "approve":
    case "reject":
      requireRole(user, "driver");
      Store.update((s) => reviewSeat(s, user, id, name === "approve"));
      notify(
        name === "approve"
          ? "Seat approved. Roster updated."
          : "Request rejected.",
      );
      return render();
    case "board":
    case "absent":
    case "drop":
      requireRole(user, "driver");
      Store.update((s) => recordAttendance(s, user, id, name));
      notify(
        navigator.onLine ? "Attendance recorded." : "Attendance saved offline.",
      );
      return render();
    case "end-trip": {
      requireRole(user, "driver");
      const tripId = Store.update((s) => {
        if (!s.trip) throw new Error("There is no active trip.");
        const trip = s.trip;
        trip.ended = Date.now();
        s.trips.unshift(trip);
        s.trip = null;
        post(
          s,
          "Trip completed",
          trip.van + " · " + trip.run + " run",
          recipients(s, trip.roster),
        );
        audit(s, user, "Trip completed", trip.van);
        return trip.id;
      });
      return go("trip-record/" + tripId);
    }
    case "sos":
      requireRole(user, "driver");
      return showSos(user);
    case "remind":
      requireRole(user, "driver", "owner");
      Store.update((s) => {
        const child = s.children.find((c) => c.id === id);
        const fee = child && ledger(s, id, defaultMonth);
        if (
          !fee ||
          !fee.balance ||
          !s.seats.some((u) => u.child === id && u.status === "Approved")
        )
          throw new Error("There is no overdue balance for this child.");
        post(
          s,
          "Fee reminder",
          child.name + " · " + money(fee.balance) + " due for November",
          [child.parent],
        );
        audit(s, user, "Fee reminder sent", child.name);
      });
      return notify("Fee reminder sent.");
    case "review":
      requireRole(user, "owner");
      Store.update((s) => {
        const incident = s.reports.find((r) => r.id === id);
        if (!incident) throw new Error("Incident not found.");
        incident.reviewed = true;
        audit(
          s,
          user,
          "Incident reviewed",
          incident.van + " · " + incident.type,
        );
      });
      return render();
    case "receipt": {
      requireRole(user, "parent");
      const state = Store.read();
      const p = state.payments.find(
        (payment) =>
          payment.id === id &&
          parentChildren(state, user).some((c) => c.id === payment.child),
      );
      if (!p) throw new Error("Receipt not available.");
      return downloadPdf(p.id + ".pdf", "VanMate | Payment receipt", [
        p.id,
        "Student: " + childName(state, p.child),
        "Received: " + money(p.amount),
        "Method: " + p.method,
        "Fee month: " + p.month,
        "Payment date: " + p.date,
        "Reference: " + (p.reference || "None"),
        "Current balance: " + money(ledger(state, p.child, p.month).balance),
      ]);
    }
    case "export": {
      requireRole(user, "owner");
      if (!reportQuery) throw new Error("Generate a report first.");
      const rows = reportRows(Store.read(), reportQuery);
      return downloadPdf(
        "VanMate-" + reportQuery.type.toLowerCase() + "-report.pdf",
        "VanMate | " + reportQuery.type + " report",
        [
          reportQuery.from + " to " + reportQuery.to,
          ...(rows.length
            ? rows.map(([label, value]) => label + ": " + value)
            : ["No records in selected period."]),
        ],
      );
    }
  }
}

app.addEventListener("submit", async (event) => {
  const target = event.target;
  if (!target.dataset.form) return;
  event.preventDefault();
  const button = target.querySelector('[type="submit"]');
  button.disabled = true;
  message = "";
  const values = Object.fromEntries(new FormData(target));
  const data = Object.fromEntries(
    Object.entries(values).map(([k, v]) => [
      k,
      k === "password" ? v : v.trim(),
    ]),
  );
  try {
    await handleSubmit(target.dataset.form, data, Store.session());
  } catch (error) {
    const alert =
      app.querySelector(".message[role=alert]") ||
      document.createElement("div");
    alert.className = "message";
    alert.setAttribute("role", "alert");
    alert.textContent = error.message;
    if (!alert.isConnected) target.before(alert);
  } finally {
    button.disabled = false;
  }
});

app.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button || button.disabled) return;
  try {
    handleClick(
      button.dataset.action,
      button.dataset.id,
      Store.session(),
      button,
    );
  } catch (error) {
    notify(error.message);
  }
});

document.querySelector(".skip").addEventListener("click", (event) => {
  event.preventDefault();
  app.querySelector("main")?.focus();
});

window.addEventListener("hashchange", () => {
  message = "";
  render();
  window.scrollTo(0, 0);
});
window.addEventListener("online", () => {
  syncAttendance();
  render();
});
window.addEventListener("offline", render);
window.addEventListener("storage", (event) => {
  if (
    event.key === "vanmate-demo-v1" &&
    !app.querySelector("dialog[open]") &&
    !app.contains(document.activeElement)
  )
    render();
});

syncAttendance();
render();
