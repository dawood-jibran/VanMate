import React, { useState } from "react";
import {
  Bus,
  MapPin,
  CreditCard,
  Bell,
  UserPlus,
  CalendarOff,
  CheckCircle2,
  Clock,
  WifiOff,
  Search,
  Trash2,
} from "lucide-react";
import { apiRequest, formatClock, formatDate, formatMoney, todayKey } from "../api";
import RouteTrackerMap from "../components/RouteTrackerMap";
import { ReceiptModal } from "../components/Modals";

export default function ParentViews({
  tab,
  setTab,
  state,
  month,
  setMonth,
  refresh,
  notify,
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedVanId, setSelectedVanId] = useState(null);
  const [staleMode, setStaleMode] = useState(false);
  const [selectedReceipt, setSelectedReceipt] = useState(null);

  // Forms
  const [childForm, setChildForm] = useState({ name: "", school: "FAST-NUCES CFD", grade: "" });
  const [seatForm, setSeatForm] = useState({ child_id: "", stop_name: "" });
  const [absForm, setAbsForm] = useState({ child_id: "", date: todayKey(), run: "Morning", reason: "" });
  const [supportForm, setSupportForm] = useState({ van_id: "", type: "Service complaint", detail: "" });
  const [selectedFeeChild, setSelectedFeeChild] = useState("");

  const children = state.children || [];
  const seats = state.seats || [];
  const vans = state.vans || [];
  const activeTrip = state.parentActiveTrip;
  const unreadAlerts = (state.alerts || []).filter((a) => !a.read_at);

  const approvedSeats = seats.filter((s) => s.status === "Approved");
  const primaryChild = children.find((c) => c.id === selectedFeeChild) || children[0];
  const primaryLedger = primaryChild ? state.ledgers?.[primaryChild.id] : null;

  async function handleAddChild(e) {
    e.preventDefault();
    try {
      await apiRequest("/api/children", { method: "POST", body: childForm });
      setChildForm({ name: "", school: "FAST-NUCES CFD", grade: "" });
      notify("Student profile added.");
      await refresh();
    } catch (err) {
      notify(err.message, true);
    }
  }

  async function handleDeleteChild(id) {
    try {
      await apiRequest(`/api/children/${id}`, { method: "DELETE" });
      notify("Student profile removed.");
      await refresh();
    } catch (err) {
      notify(err.message, true);
    }
  }

  async function handleRequestSeat(e) {
    e.preventDefault();
    try {
      await apiRequest("/api/seats", {
        method: "POST",
        body: {
          child_id: seatForm.child_id || children[0]?.id,
          van_id: selectedVanId,
          stop_name: seatForm.stop_name || vans.find((v) => v.id === selectedVanId)?.stops[0]?.name,
        },
      });
      notify("Seat request submitted for approval.");
      setSelectedVanId(null);
      setTab("children");
      await refresh();
    } catch (err) {
      notify(err.message, true);
    }
  }

  async function handleCancelSeat(seatId) {
    try {
      await apiRequest(`/api/seats/${seatId}`, { method: "DELETE" });
      notify("Pending seat request cancelled.");
      await refresh();
    } catch (err) {
      notify(err.message, true);
    }
  }

  async function handleReportAbsence(e) {
    e.preventDefault();
    const riderChildId = absForm.child_id || approvedSeats[0]?.child_id;
    try {
      const res = await apiRequest("/api/absences", {
        method: "POST",
        body: { ...absForm, child_id: riderChildId },
      });
      notify(
        res.status === "Late notice"
          ? "Recorded as Late notice (past cutoff time)."
          : "Absence confirmed. Driver notified."
      );
      setAbsForm({ ...absForm, reason: "" });
      await refresh();
    } catch (err) {
      notify(err.message, true);
    }
  }

  async function handleSupport(e) {
    e.preventDefault();
    try {
      await apiRequest("/api/reports", {
        method: "POST",
        body: {
          van_id: supportForm.van_id || vans[0]?.id,
          type: supportForm.type,
          detail: supportForm.detail,
        },
      });
      setSupportForm({ ...supportForm, detail: "" });
      notify("Report submitted to management.");
      await refresh();
    } catch (err) {
      notify(err.message, true);
    }
  }

  // --- TAB: HOME ---
  if (tab === "home") {
    const firstChild = children[0];
    const firstSeat = firstChild && approvedSeats.find((s) => s.child_id === firstChild.id);
    const firstVan = firstSeat && vans.find((v) => v.id === firstSeat.van_id);
    const activeRosterItem =
      activeTrip && firstChild && activeTrip.roster.find((r) => r.child_id === firstChild.id);
    const etaStop = activeTrip?.stops?.[activeTrip.stops.length - 1];

    return (
      <>
        <section className="hero-banner">
          <div>
            <span className="hero-eyebrow">Parent Workspace</span>
            <h1>Good day, {state.user.name}</h1>
            <p>
              {formatDate(todayKey())} ·{" "}
              {activeTrip
                ? `${activeTrip.van_id} ${activeTrip.run} run in progress`
                : "No active trip right now"}
            </p>
          </div>
          {activeTrip && etaStop && (
            <div className="hero-eta">
              <span>{activeTrip.run === "Morning" ? "Campus ETA" : "Final Stop ETA"}</span>
              <strong>{etaStop.scheduled_time}</strong>
            </div>
          )}
        </section>

        <div className="kpi-grid">
          <div className="kpi-card">
            <div className="kpi-top">
              <span>Trip Status</span>
              <span className="kpi-icon">
                <Bus size={16} />
              </span>
            </div>
            <div className="kpi-value">{activeTrip ? activeTrip.van_id : "Idle"}</div>
            <div className="kpi-sub">
              {activeTrip
                ? `Stop ${activeTrip.current_stop_idx + 1} of ${activeTrip.stops.length}`
                : "Next trip starts on schedule"}
            </div>
          </div>

          <div className="kpi-card">
            <div className="kpi-top">
              <span>Assigned Students</span>
              <span className="kpi-icon">
                <CheckCircle2 size={16} />
              </span>
            </div>
            <div className="kpi-value">
              {approvedSeats.length} / {children.length}
            </div>
            <div className="kpi-sub">Students with approved van seats</div>
          </div>

          <div className="kpi-card">
            <div className="kpi-top">
              <span>Monthly Balance</span>
              <span className="kpi-icon">
                <CreditCard size={16} />
              </span>
            </div>
            <div className="kpi-value">
              {primaryLedger ? formatMoney(primaryLedger.balance) : "PKR 0"}
            </div>
            <div className="kpi-sub">{primaryChild ? `${primaryChild.name} · ${month}` : "No student yet"}</div>
          </div>

          <div className="kpi-card">
            <div className="kpi-top">
              <span>Unread Alerts</span>
              <span className="kpi-icon">
                <Bell size={16} />
              </span>
            </div>
            <div className="kpi-value">{unreadAlerts.length}</div>
            <div className="kpi-sub">Trip, fee & schedule updates</div>
          </div>
        </div>

        <div className="grid-sidebar">
          <div className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">Live Route Overview</h2>
                <p className="card-sub">
                  {activeTrip
                    ? `${activeTrip.van_id} · Driver: ${activeTrip.driver?.name || "Assigned"}`
                    : "Preview of assigned route stops"}
                </p>
              </div>
              <button type="button" className="btn sm" onClick={() => setTab("track")}>
                Open Live Tracker
              </button>
            </div>

            <RouteTrackerMap
              stops={activeTrip?.stops || firstVan?.stops || vans[0]?.stops}
              currentStopIdx={activeTrip ? activeTrip.current_stop_idx : 0}
              vanId={activeTrip?.van_id || firstVan?.id || "VM-204"}
            />

            {firstChild && (
              <div className="list-item">
                <div className="list-item-main">
                  <strong>
                    {firstChild.name} — {activeRosterItem ? activeRosterItem.status : "Scheduled"}
                  </strong>
                  <span>
                    {firstSeat
                      ? `${firstSeat.van_id} · Stop: ${firstSeat.stop_name}`
                      : "No approved van seat yet"}
                    {activeRosterItem?.marked_at
                      ? ` · Updated ${formatClock(activeRosterItem.marked_at)}`
                      : ""}
                  </span>
                </div>
                <span className={`badge ${activeTrip ? "" : "warn"}`}>
                  {activeTrip ? (
                    <>
                      <span className="pulse-dot" /> Live
                    </>
                  ) : (
                    "Standby"
                  )}
                </span>
              </div>
            )}
          </div>

          <div className="card">
            <div className="card-header">
              <h2 className="card-title">Quick Actions</h2>
            </div>
            <div className="list-stack">
              <button type="button" className="btn" onClick={() => setTab("track")}>
                <MapPin size={15} /> Track Van Live
              </button>
              <button type="button" className="btn secondary" onClick={() => setTab("vans")}>
                <Bus size={15} /> Browse Vans & Request Seat
              </button>
              <button type="button" className="btn secondary" onClick={() => setTab("absences")}>
                <CalendarOff size={15} /> Report an Absence
              </button>
              <button type="button" className="btn secondary" onClick={() => setTab("fees")}>
                <CreditCard size={15} /> View Fee Statement & Receipts
              </button>
            </div>
          </div>
        </div>
      </>
    );
  }

  // --- TAB: TRACK ---
  if (tab === "track") {
    const trip = activeTrip;
    const lastTrip = !trip ? state.completedTrips?.[0] : null;
    const stops = trip?.stops || lastTrip?.stops || [];
    const currentIdx = trip ? trip.current_stop_idx : Math.max(0, stops.length - 1);

    return (
      <div className="grid-sidebar">
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">
                {trip
                  ? staleMode
                    ? "Last Known Location (Offline Fallback)"
                    : `Live Tracking · ${trip.van_id}`
                  : lastTrip
                  ? `Last Completed Trip · ${lastTrip.van_id}`
                  : "Trip Tracker"}
              </h2>
              <p className="card-sub">
                {trip
                  ? `${trip.run} run · Started ${formatClock(trip.started_at)} · Driver: ${trip.driver?.name || "Assigned"}`
                  : "Real-time GPS tracking activates automatically when your driver starts the run."}
              </p>
            </div>
            {trip && (
              <button
                type="button"
                className="btn secondary sm"
                onClick={() => setStaleMode((s) => !s)}
              >
                <WifiOff size={14} /> {staleMode ? "Back to Live GPS" : "Simulate Offline Fallback"}
              </button>
            )}
          </div>

          {trip?.delay_minutes > 0 && (
            <div className="error-box">
              Delay Alert: {trip.delay_minutes} min — {trip.delay_reason}
            </div>
          )}

          <RouteTrackerMap
            stops={stops}
            currentStopIdx={currentIdx}
            stale={staleMode || !trip}
            vanId={trip?.van_id || lastTrip?.van_id || "VM-204"}
          />

          <div className="list-stack">
            <h3 style={{ fontSize: "14px", fontWeight: 800 }}>Your Children on This Run</h3>
            {(trip || lastTrip)?.roster
              .filter((r) => children.some((c) => c.id === r.child_id))
              .map((r) => (
                <div className="list-item" key={r.child_id}>
                  <div className="list-item-main">
                    <strong>{r.child_name}</strong>
                    <span>
                      Pickup: {r.stop_name}
                      {r.marked_at ? ` · Marked at ${formatClock(r.marked_at)}` : ""}
                    </span>
                  </div>
                  <span
                    className={`badge ${
                      r.status === "Boarded" || r.status === "Dropped"
                        ? ""
                        : r.status === "Not present"
                        ? "danger"
                        : "warn"
                    }`}
                  >
                    {r.status}
                  </span>
                </div>
              )) || <p className="muted">No trip roster records available yet.</p>}
          </div>
        </div>

        <div className="card">
          <h2 className="card-title">Stop-by-Stop Timeline</h2>
          <div className="stop-timeline">
            {stops.map((stop, idx) => {
              const cls = idx < currentIdx ? "done" : idx === currentIdx && trip ? "current" : "";
              return (
                <div key={stop.name} className={`stop-step ${cls}`}>
                  <div className="stop-rail">
                    <div className="stop-circle" />
                    {idx < stops.length - 1 && <div className="stop-line" />}
                  </div>
                  <div>
                    <strong style={{ fontSize: "13.5px" }}>{stop.name}</strong>
                    <div className="muted" style={{ fontSize: "12px" }}>
                      Scheduled {stop.scheduled_time} ·{" "}
                      {idx < currentIdx
                        ? "Departed"
                        : idx === currentIdx && trip
                        ? "Current stop"
                        : "Upcoming"}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // --- TAB: CHILDREN & SEATS ---
  if (tab === "children") {
    return (
      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">My Children & Seat Status</h2>
              <p className="card-sub">Manage student profiles and assigned vans.</p>
            </div>
            <button type="button" className="btn sm" onClick={() => setTab("vans")}>
              Find a Van
            </button>
          </div>
          <div className="list-stack">
            {children.length === 0 ? (
              <p className="muted">No student profiles yet. Add one on the right.</p>
            ) : (
              children.map((c) => {
                const seat = seats.find((s) => s.child_id === c.id);
                return (
                  <div className="list-item" key={c.id}>
                    <div className="list-item-main">
                      <strong>{c.name}</strong>
                      <span>
                        {c.grade} · {c.school}
                      </span>
                      {seat && (
                        <span>
                          {seat.van_id} · Stop: {seat.stop_name}
                        </span>
                      )}
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                      <span
                        className={`badge ${
                          seat?.status === "Approved"
                            ? ""
                            : seat?.status === "Rejected"
                            ? "danger"
                            : "warn"
                        }`}
                      >
                        {seat ? seat.status : "Unassigned"}
                      </span>
                      {seat?.status === "Pending" && (
                        <button
                          type="button"
                          className="btn danger-outline sm"
                          onClick={() => handleCancelSeat(seat.id)}
                        >
                          Cancel
                        </button>
                      )}
                      {!seat && (
                        <button
                          type="button"
                          className="icon-btn"
                          title="Remove student"
                          onClick={() => handleDeleteChild(c.id)}
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Add Student Profile</h2>
              <p className="card-sub">Required before requesting a van seat.</p>
            </div>
            <UserPlus size={18} className="muted" />
          </div>
          <form className="form-stack" onSubmit={handleAddChild}>
            <label className="field">
              <span>Student Full Name</span>
              <input
                type="text"
                required
                value={childForm.name}
                onChange={(e) => setChildForm({ ...childForm, name: e.target.value })}
                placeholder="e.g. Zoya Ali"
              />
            </label>
            <label className="field">
              <span>School / Campus</span>
              <input
                type="text"
                required
                value={childForm.school}
                onChange={(e) => setChildForm({ ...childForm, school: e.target.value })}
              />
            </label>
            <label className="field">
              <span>Grade / Program & Batch</span>
              <input
                type="text"
                required
                value={childForm.grade}
                onChange={(e) => setChildForm({ ...childForm, grade: e.target.value })}
                placeholder="e.g. BS SE · Fall 25"
              />
            </label>
            <button type="submit" className="btn">
              Save Student Profile
            </button>
          </form>
        </div>
      </div>
    );
  }

  // --- TAB: VANS ---
  if (tab === "vans") {
    const q = searchQuery.toLowerCase();
    const filtered = vans.filter(
      (v) =>
        !q ||
        v.id.toLowerCase().includes(q) ||
        v.route_name.toLowerCase().includes(q) ||
        v.stops.some((s) => s.name.toLowerCase().includes(q))
    );
    const activeVan = vans.find((v) => v.id === selectedVanId);

    return (
      <div className="grid-sidebar">
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Available Vans & Routes</h2>
              <p className="card-sub">Search by van code, route, or pickup stop.</p>
            </div>
          </div>

          <label className="field">
            <span style={{ display: "flex", alignItems: "center", gap: "6px" }}>
              <Search size={13} /> Search routes or stops
            </span>
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="e.g. D-Ground, Peoples Colony, VM-204"
            />
          </label>

          <div className="list-stack">
            {filtered.map((v) => {
              const pct = Math.min(100, Math.round((v.occupied / v.capacity) * 100));
              return (
                <div className="list-item" key={v.id} style={{ alignItems: "stretch" }}>
                  <div className="list-item-main" style={{ flex: 1 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                      <strong>
                        {v.id} · {v.route_name}
                      </strong>
                      <span className={`badge ${v.available > 0 ? "" : "danger"}`}>
                        {v.available > 0 ? `${v.available} seats left` : "Full"}
                      </span>
                    </div>
                    <span>
                      Plate {v.plate} · Driver: {v.driver?.name || "Unassigned"} ·{" "}
                      {formatMoney(v.monthly_fee)}/month
                    </span>
                    <span>Stops: {v.stops.map((s) => `${s.name} (${s.scheduled_time})`).join(" → ")}</span>
                    <div className="progress-track" style={{ marginTop: "6px" }}>
                      <div className="progress-fill" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn sm"
                    disabled={v.available <= 0 || children.length === 0}
                    onClick={() => {
                      setSelectedVanId(v.id);
                      setSeatForm({
                        child_id: children[0]?.id || "",
                        stop_name: v.stops[0]?.name || "",
                      });
                    }}
                  >
                    Request Seat
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        <div className="card">
          <h2 className="card-title">
            {activeVan ? `Request Seat on ${activeVan.id}` : "Seat Request"}
          </h2>
          {!activeVan ? (
            <p className="muted">
              Select a van from the list to pick your child and preferred pickup stop.
            </p>
          ) : (
            <form className="form-stack" onSubmit={handleRequestSeat}>
              <label className="field">
                <span>Student</span>
                <select
                  value={seatForm.child_id}
                  onChange={(e) => setSeatForm({ ...seatForm, child_id: e.target.value })}
                >
                  {children.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Pickup Stop</span>
                <select
                  value={seatForm.stop_name}
                  onChange={(e) => setSeatForm({ ...seatForm, stop_name: e.target.value })}
                >
                  {activeVan.stops.slice(0, -1).map((s) => (
                    <option key={s.name} value={s.name}>
                      {s.name} ({s.scheduled_time})
                    </option>
                  ))}
                </select>
              </label>
              <div style={{ display: "flex", gap: "8px" }}>
                <button
                  type="button"
                  className="btn secondary"
                  onClick={() => setSelectedVanId(null)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn" style={{ flex: 1 }}>
                  Submit Request
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    );
  }

  // --- TAB: ABSENCES ---
  if (tab === "absences") {
    const riders = children.filter((c) => approvedSeats.some((s) => s.child_id === c.id));
    return (
      <div className="grid-2">
        <div className="card">
          <h2 className="card-title">Report an Absence</h2>
          <p className="card-sub">
            Morning notices before 07:00 and Afternoon notices before 12:00 are confirmed
            automatically.
          </p>
          {riders.length === 0 ? (
            <p className="muted">A student must have an approved seat to report an absence.</p>
          ) : (
            <form className="form-stack" onSubmit={handleReportAbsence}>
              <label className="field">
                <span>Student</span>
                <select
                  value={absForm.child_id || riders[0]?.id}
                  onChange={(e) => setAbsForm({ ...absForm, child_id: e.target.value })}
                >
                  {riders.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <div className="grid-2">
                <label className="field">
                  <span>Date</span>
                  <input
                    type="date"
                    min={todayKey()}
                    required
                    value={absForm.date}
                    onChange={(e) => setAbsForm({ ...absForm, date: e.target.value })}
                  />
                </label>
                <label className="field">
                  <span>Run</span>
                  <select
                    value={absForm.run}
                    onChange={(e) => setAbsForm({ ...absForm, run: e.target.value })}
                  >
                    <option value="Morning">Morning</option>
                    <option value="Afternoon">Afternoon</option>
                  </select>
                </label>
              </div>
              <label className="field">
                <span>Reason (optional)</span>
                <input
                  type="text"
                  maxLength={120}
                  value={absForm.reason}
                  onChange={(e) => setAbsForm({ ...absForm, reason: e.target.value })}
                  placeholder="e.g. Medical checkup"
                />
              </label>
              <button type="submit" className="btn">
                Submit Absence Notice
              </button>
            </form>
          )}
        </div>

        <div className="card">
          <h2 className="card-title">Absence History</h2>
          <div className="list-stack">
            {(state.absences || []).length === 0 ? (
              <p className="muted">No absences recorded.</p>
            ) : (
              state.absences.map((a) => (
                <div className="list-item" key={a.id}>
                  <div className="list-item-main">
                    <strong>{a.child_name}</strong>
                    <span>
                      {formatDate(a.date)} · {a.run} run
                      {a.reason ? ` · ${a.reason}` : ""}
                    </span>
                  </div>
                  <span className={`badge ${a.status === "Confirmed" ? "" : "warn"}`}>
                    {a.status}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    );
  }

  // --- TAB: FEES ---
  if (tab === "fees") {
    const ledger = primaryLedger || { monthlyFee: 5000, paid: 0, balance: 5000, payments: [] };
    const paidPct = Math.min(100, Math.round((ledger.paid / (ledger.monthlyFee || 1)) * 100));

    return (
      <>
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Fee Statement & Receipts</h2>
              <p className="card-sub">View monthly ledger and download printable receipts.</p>
            </div>
            <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
              {children.length > 0 && (
                <select
                  className="btn secondary sm"
                  value={primaryChild?.id || ""}
                  onChange={(e) => setSelectedFeeChild(e.target.value)}
                >
                  {children.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              )}
              <input
                type="month"
                className="btn secondary sm"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
              />
            </div>
          </div>

          <div className="kpi-grid">
            <div className="kpi-card">
              <div className="kpi-top">
                <span>Monthly Fee</span>
              </div>
              <div className="kpi-value">{formatMoney(ledger.monthlyFee)}</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-top">
                <span>Paid ({month})</span>
              </div>
              <div className="kpi-value" style={{ color: "var(--primary)" }}>
                {formatMoney(ledger.paid)}
              </div>
            </div>
            <div className="kpi-card">
              <div className="kpi-top">
                <span>Outstanding Balance</span>
              </div>
              <div className="kpi-value" style={{ color: ledger.balance ? "var(--danger)" : "var(--primary)" }}>
                {formatMoney(ledger.balance)}
              </div>
            </div>
          </div>

          <div className="progress-track">
            <div className="progress-fill" style={{ width: `${paidPct}%` }} />
          </div>

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Receipt #</th>
                  <th>Date</th>
                  <th>Method</th>
                  <th>Reference</th>
                  <th>Amount</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {ledger.payments.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="muted">
                      No payments recorded for {month}.
                    </td>
                  </tr>
                ) : (
                  ledger.payments.map((p) => (
                    <tr key={p.id}>
                      <td>
                        <strong>{p.receipt_no}</strong>
                      </td>
                      <td>{formatDate(p.paid_date)}</td>
                      <td>{p.method}</td>
                      <td>{p.reference || "—"}</td>
                      <td>
                        <strong>{formatMoney(p.amount)}</strong>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn secondary sm"
                          onClick={() => setSelectedReceipt(p)}
                        >
                          View Receipt
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <ReceiptModal
          payment={selectedReceipt}
          childName={primaryChild?.name || ""}
          balance={ledger.balance}
          onClose={() => setSelectedReceipt(null)}
        />
      </>
    );
  }

  // --- TAB: SUPPORT ---
  return (
    <div className="grid-2">
      <div className="card">
        <h2 className="card-title">Report a Concern or Incident</h2>
        <p className="card-sub">
          Send a service complaint or safety incident directly to fleet management.
        </p>
        <form className="form-stack" onSubmit={handleSupport}>
          <label className="field">
            <span>Van</span>
            <select
              value={supportForm.van_id || vans[0]?.id}
              onChange={(e) => setSupportForm({ ...supportForm, van_id: e.target.value })}
            >
              {vans.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.id} · {v.route_name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Issue Type</span>
            <select
              value={supportForm.type}
              onChange={(e) => setSupportForm({ ...supportForm, type: e.target.value })}
            >
              <option value="Service complaint">Service complaint</option>
              <option value="Safety incident">Safety incident</option>
            </select>
          </label>
          <label className="field">
            <span>Details</span>
            <textarea
              rows={4}
              required
              maxLength={300}
              value={supportForm.detail}
              onChange={(e) => setSupportForm({ ...supportForm, detail: e.target.value })}
              placeholder="Describe what happened, stop name, and approximate time..."
            />
          </label>
          <button type="submit" className="btn">
            Submit Report
          </button>
        </form>
      </div>

      <div className="card">
        <h2 className="card-title">My Submitted Reports</h2>
        <div className="list-stack">
          {(state.reports || []).length === 0 ? (
            <p className="muted">No reports submitted yet.</p>
          ) : (
            state.reports.map((r) => (
              <div className="list-item" key={r.id}>
                <div className="list-item-main">
                  <strong>
                    {r.type} · {r.van_id}
                  </strong>
                  <span>{r.detail}</span>
                </div>
                <span className={`badge ${r.reviewed ? "" : "warn"}`}>
                  {r.reviewed ? "Reviewed" : "Pending review"}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
