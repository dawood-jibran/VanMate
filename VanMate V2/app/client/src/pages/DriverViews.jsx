import React, { useState } from "react";
import {
  Play,
  Square,
  AlertTriangle,
  Clock,
  Check,
  X,
  Send,
  Users,
  MapPin,
  Plus,
  Trash2,
} from "lucide-react";
import { apiRequest, formatClock, formatDate, formatMoney, todayKey } from "../api";
import RouteTrackerMap from "../components/RouteTrackerMap";
import { DelayModal, SosCountdownModal } from "../components/Modals";

export default function DriverViews({ tab, setTab, state, month, setMonth, refresh, notify }) {
  const [runChoice, setRunChoice] = useState("Morning");
  const [showSos, setShowSos] = useState(false);
  const [showDelay, setShowDelay] = useState(false);
  const [announceText, setAnnounceText] = useState("");
  const [paymentModal, setPaymentModal] = useState(null);
  const [payForm, setPayForm] = useState({ amount: "", method: "Cash", reference: "" });
  const [selectedHistoryTrip, setSelectedHistoryTrip] = useState(null);

  const myVan = (state.vans || []).find((v) => v.driver_id === state.user.id);
  const activeTrip = myVan
    ? (state.activeTrips || []).find((t) => t.van_id === myVan.id)
    : null;

  const mySeats = myVan ? (state.seats || []).filter((s) => s.van_id === myVan.id) : [];
  const approvedSeats = mySeats.filter((s) => s.status === "Approved");
  const pendingRequests = mySeats.filter((s) => s.status === "Pending");

  // Route editing state
  const [routeEdit, setRouteEdit] = useState(null);

  function openRouteEdit() {
    if (!myVan) return;
    setRouteEdit({
      plate: myVan.plate,
      route_name: myVan.route_name,
      capacity: myVan.capacity,
      monthly_fee: myVan.monthly_fee,
      stops: myVan.stops.map((s) => ({ name: s.name, scheduled_time: s.scheduled_time })),
    });
  }

  async function handleStartTrip() {
    try {
      await apiRequest("/api/trips/start", {
        method: "POST",
        body: { van_id: myVan.id, run: runChoice },
      });
      notify(`${runChoice} trip started for ${myVan.id}.`);
      setTab("trip");
      await refresh();
    } catch (err) {
      notify(err.message, true);
    }
  }

  async function handleAttendance(childId, status) {
    try {
      await apiRequest(`/api/trips/${activeTrip.id}/attendance`, {
        method: "POST",
        body: { child_id: childId, status },
      });
      notify(`Marked ${status}.`);
      await refresh();
    } catch (err) {
      notify(err.message, true);
    }
  }

  async function handleDropAll() {
    try {
      const res = await apiRequest(`/api/trips/${activeTrip.id}/drop-all`, { method: "POST" });
      notify(`Marked ${res.count} boarded students as dropped.`);
      await refresh();
    } catch (err) {
      notify(err.message, true);
    }
  }

  async function handleAdvanceStop() {
    try {
      await apiRequest(`/api/trips/${activeTrip.id}/advance`, { method: "POST" });
      notify("Advanced to next stop.");
      await refresh();
    } catch (err) {
      notify(err.message, true);
    }
  }

  async function handleEndTrip() {
    try {
      await apiRequest(`/api/trips/${activeTrip.id}/end`, { method: "POST" });
      notify("Trip completed and archived.");
      setTab("history");
      await refresh();
    } catch (err) {
      notify(err.message, true);
    }
  }

  async function handleSosConfirm(reason) {
    try {
      await apiRequest(`/api/trips/${activeTrip.id}/sos`, {
        method: "POST",
        body: { reason },
      });
      setShowSos(false);
      notify("Emergency SOS alert sent to parents, owner, and transport office.");
      await refresh();
    } catch (err) {
      notify(err.message, true);
    }
  }

  async function handleDelayConfirm(minutes, reason) {
    try {
      await apiRequest(`/api/trips/${activeTrip.id}/delay`, {
        method: "POST",
        body: { minutes, reason },
      });
      setShowDelay(false);
      notify("Delay alert sent to parents.");
      await refresh();
    } catch (err) {
      notify(err.message, true);
    }
  }

  async function handleSeatDecision(seatId, status) {
    try {
      await apiRequest(`/api/seats/${seatId}`, {
        method: "PATCH",
        body: { status },
      });
      notify(`Seat request ${status.toLowerCase()}.`);
      await refresh();
    } catch (err) {
      notify(err.message, true);
    }
  }

  async function handleSaveRoute(e) {
    e.preventDefault();
    try {
      await apiRequest(`/api/vans/${myVan.id}`, {
        method: "PUT",
        body: routeEdit,
      });
      setRouteEdit(null);
      notify("Route and stops saved.");
      await refresh();
    } catch (err) {
      notify(err.message, true);
    }
  }

  async function handleRecordPayment(e) {
    e.preventDefault();
    try {
      const res = await apiRequest("/api/payments", {
        method: "POST",
        body: {
          child_id: paymentModal.id,
          month,
          amount: Number(payForm.amount),
          method: payForm.method,
          reference: payForm.reference,
        },
      });
      setPaymentModal(null);
      setPayForm({ amount: "", method: "Cash", reference: "" });
      notify(`Payment recorded · Receipt ${res.receipt_no}`);
      await refresh();
    } catch (err) {
      notify(err.message, true);
    }
  }

  async function handleRemind(childId) {
    try {
      await apiRequest("/api/payments/remind", {
        method: "POST",
        body: { child_id: childId, month },
      });
      notify("Fee reminder sent to parent.");
      await refresh();
    } catch (err) {
      notify(err.message, true);
    }
  }

  async function handleAnnounce(e) {
    e.preventDefault();
    try {
      await apiRequest("/api/alerts/announce", {
        method: "POST",
        body: { van_id: myVan.id, detail: announceText },
      });
      setAnnounceText("");
      notify(`Announcement sent to ${myVan.id} parents.`);
      await refresh();
    } catch (err) {
      notify(err.message, true);
    }
  }

  if (!myVan) {
    return (
      <div className="card">
        <h2 className="card-title">No Vehicle Allocated</h2>
        <p className="muted">
          Your driver account ({state.user.name}) is not currently assigned to a van. Ask the Van
          Owner to allocate a vehicle in Fleet Management.
        </p>
      </div>
    );
  }

  // --- TAB: HOME ---
  if (tab === "home") {
    return (
      <>
        <section className="hero-banner">
          <div>
            <span className="hero-eyebrow">Driver Console · {myVan.id}</span>
            <h1>{myVan.route_name}</h1>
            <p>
              Plate {myVan.plate} · {myVan.occupied}/{myVan.capacity} seats allocated ·{" "}
              {pendingRequests.length} pending requests
            </p>
          </div>
          <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
            {activeTrip ? (
              <button type="button" className="btn" onClick={() => setTab("trip")}>
                Open Active Trip
              </button>
            ) : (
              <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                <select
                  className="btn secondary"
                  value={runChoice}
                  onChange={(e) => setRunChoice(e.target.value)}
                >
                  <option value="Morning">Morning Run</option>
                  <option value="Afternoon">Afternoon Run</option>
                </select>
                <button type="button" className="btn" onClick={handleStartTrip}>
                  <Play size={15} /> Start Trip
                </button>
              </div>
            )}
          </div>
        </section>

        <div className="kpi-grid">
          <div className="kpi-card">
            <div className="kpi-top">
              <span>Run Status</span>
              <span className="kpi-icon">
                <MapPin size={16} />
              </span>
            </div>
            <div className="kpi-value">{activeTrip ? "In Progress" : "Ready"}</div>
            <div className="kpi-sub">
              {activeTrip
                ? `${activeTrip.run} · Started ${formatClock(activeTrip.started_at)}`
                : `First stop: ${myVan.stops[0]?.name} (${myVan.stops[0]?.scheduled_time})`}
            </div>
          </div>

          <div className="kpi-card">
            <div className="kpi-top">
              <span>Approved Riders</span>
              <span className="kpi-icon">
                <Users size={16} />
              </span>
            </div>
            <div className="kpi-value">{approvedSeats.length}</div>
            <div className="kpi-sub">Assigned student profiles on {myVan.id}</div>
          </div>

          <div className="kpi-card">
            <div className="kpi-top">
              <span>Seat Requests</span>
            </div>
            <div className="kpi-value">{pendingRequests.length}</div>
            <div className="kpi-sub">Awaiting approval</div>
          </div>
        </div>

        <div className="grid-2">
          <div className="card">
            <div className="card-header">
              <h2 className="card-title">Route Schedule ({myVan.id})</h2>
              <button
                type="button"
                className="btn secondary sm"
                onClick={() => {
                  openRouteEdit();
                  setTab("route");
                }}
              >
                Edit Stops
              </button>
            </div>
            <div className="list-stack">
              {myVan.stops.map((s) => (
                <div className="list-item" key={s.name}>
                  <div className="list-item-main">
                    <strong>
                      Stop {s.seq} · {s.name}
                    </strong>
                    <span>Morning pickup/drop: {s.scheduled_time}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <h2 className="card-title">Pending Seat Requests</h2>
              <button type="button" className="btn secondary sm" onClick={() => setTab("roster")}>
                View All
              </button>
            </div>
            <div className="list-stack">
              {pendingRequests.length === 0 ? (
                <p className="muted">No pending requests.</p>
              ) : (
                pendingRequests.map((s) => (
                  <div className="list-item" key={s.id}>
                    <div className="list-item-main">
                      <strong>{s.child_name}</strong>
                      <span>Pickup stop: {s.stop_name}</span>
                    </div>
                    <div style={{ display: "flex", gap: "6px" }}>
                      <button
                        type="button"
                        className="btn sm"
                        disabled={myVan.available <= 0}
                        onClick={() => handleSeatDecision(s.id, "Approved")}
                      >
                        <Check size={14} /> Approve
                      </button>
                      <button
                        type="button"
                        className="btn danger-outline sm"
                        onClick={() => handleSeatDecision(s.id, "Rejected")}
                      >
                        <X size={14} /> Reject
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </>
    );
  }

  // --- TAB: ACTIVE TRIP ---
  if (tab === "trip") {
    if (!activeTrip) {
      return (
        <div className="card">
          <h2 className="card-title">Start a Trip on {myVan.id}</h2>
          <p className="muted">
            Confirmed absences for today are automatically excluded from the pickup roster. Afternoon
            runs automatically reverse stop order.
          </p>
          <div style={{ display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap" }}>
            <select
              className="btn secondary"
              value={runChoice}
              onChange={(e) => setRunChoice(e.target.value)}
            >
              <option value="Morning">Morning Run</option>
              <option value="Afternoon">Afternoon Run</option>
            </select>
            <button type="button" className="btn" onClick={handleStartTrip}>
              <Play size={15} /> Start {runChoice} Trip
            </button>
          </div>
        </div>
      );
    }

    const boardedCount = activeTrip.roster.filter((r) => r.status === "Boarded").length;
    const isLastStop = activeTrip.current_stop_idx >= activeTrip.stops.length - 1;

    return (
      <>
        <div className="card">
          <div className="card-header">
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                <h2 className="card-title">
                  Active {activeTrip.run} Trip · {activeTrip.van_id}
                </h2>
                <span className="badge">
                  <span className="pulse-dot" /> Live
                </span>
              </div>
              <p className="card-sub">
                Started {formatClock(activeTrip.started_at)} · Stop{" "}
                {activeTrip.current_stop_idx + 1} of {activeTrip.stops.length}:{" "}
                <strong>{activeTrip.stops[activeTrip.current_stop_idx]?.name}</strong>
              </p>
            </div>
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              <button
                type="button"
                className="btn secondary sm"
                disabled={isLastStop}
                onClick={handleAdvanceStop}
              >
                Next Stop →
              </button>
              <button
                type="button"
                className="btn secondary sm"
                onClick={() => setShowDelay(true)}
              >
                <Clock size={14} /> Flag Delay
              </button>
              <button type="button" className="btn danger sm" onClick={() => setShowSos(true)}>
                <AlertTriangle size={14} /> SOS
              </button>
              <button type="button" className="btn secondary sm" onClick={handleEndTrip}>
                <Square size={14} /> End Trip
              </button>
            </div>
          </div>

          <RouteTrackerMap
            stops={activeTrip.stops}
            currentStopIdx={activeTrip.current_stop_idx}
            vanId={activeTrip.van_id}
          />
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Student Attendance Roster</h2>
              <p className="card-sub">
                Tap to record boarding, absence, or drop-off. Parents receive instant alerts.
              </p>
            </div>
            {activeTrip.run === "Morning" && boardedCount > 0 && (
              <button type="button" className="btn sm" onClick={handleDropAll}>
                Drop All at Campus ({boardedCount})
              </button>
            )}
          </div>

          <div className="list-stack">
            {activeTrip.roster.length === 0 ? (
              <p className="muted">No students scheduled for this run.</p>
            ) : (
              activeTrip.roster.map((r) => (
                <div className="list-item" key={r.child_id}>
                  <div className="list-item-main">
                    <strong>
                      {r.child_name} · {r.stop_name}
                    </strong>
                    <span>
                      Status: {r.status}
                      {r.marked_at ? ` · Recorded at ${formatClock(r.marked_at)}` : ""}
                    </span>
                  </div>
                  <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                    {r.status === "Waiting" && (
                      <>
                        <button
                          type="button"
                          className="btn sm"
                          onClick={() => handleAttendance(r.child_id, "Boarded")}
                        >
                          Boarded
                        </button>
                        <button
                          type="button"
                          className="btn secondary sm"
                          onClick={() => handleAttendance(r.child_id, "Not present")}
                        >
                          Not Present
                        </button>
                      </>
                    )}
                    {r.status === "Boarded" && (
                      <button
                        type="button"
                        className="btn sm"
                        onClick={() => handleAttendance(r.child_id, "Dropped")}
                      >
                        Mark Dropped
                      </button>
                    )}
                    {(r.status === "Dropped" || r.status === "Not present") && (
                      <span className={`badge ${r.status === "Dropped" ? "" : "danger"}`}>
                        {r.status}
                      </span>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {showSos && (
          <SosCountdownModal
            vanId={activeTrip.van_id}
            onConfirm={handleSosConfirm}
            onCancel={() => setShowSos(false)}
          />
        )}
        {showDelay && (
          <DelayModal
            vanId={activeTrip.van_id}
            onConfirm={handleDelayConfirm}
            onCancel={() => setShowDelay(false)}
          />
        )}
      </>
    );
  }

  // --- TAB: ROSTER & REQUESTS ---
  if (tab === "roster") {
    const todayAbsences = (state.absences || []).filter(
      (a) => a.date >= todayKey() && approvedSeats.some((s) => s.child_id === a.child_id)
    );

    return (
      <div className="grid-2">
        <div className="card">
          <h2 className="card-title">Approved Student Roster ({myVan.id})</h2>
          <p className="card-sub">
            {myVan.occupied} of {myVan.capacity} seats occupied.
          </p>
          <div className="list-stack">
            {approvedSeats.length === 0 ? (
              <p className="muted">No approved students yet.</p>
            ) : (
              approvedSeats.map((s) => (
                <div className="list-item" key={s.id}>
                  <div className="list-item-main">
                    <strong>{s.child_name}</strong>
                    <span>
                      Stop: {s.stop_name} · {s.grade}
                    </span>
                  </div>
                  <span className="badge">Approved</span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="list-stack">
          <div className="card">
            <h2 className="card-title">Pending Seat Requests</h2>
            <div className="list-stack">
              {pendingRequests.length === 0 ? (
                <p className="muted">No pending requests.</p>
              ) : (
                pendingRequests.map((s) => (
                  <div className="list-item" key={s.id}>
                    <div className="list-item-main">
                      <strong>{s.child_name}</strong>
                      <span>Stop: {s.stop_name}</span>
                    </div>
                    <div style={{ display: "flex", gap: "6px" }}>
                      <button
                        type="button"
                        className="btn sm"
                        disabled={myVan.available <= 0}
                        onClick={() => handleSeatDecision(s.id, "Approved")}
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        className="btn danger-outline sm"
                        onClick={() => handleSeatDecision(s.id, "Rejected")}
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="card">
            <h2 className="card-title">Upcoming Absences</h2>
            <div className="list-stack">
              {todayAbsences.length === 0 ? (
                <p className="muted">No reported absences.</p>
              ) : (
                todayAbsences.map((a) => (
                  <div className="list-item" key={a.id}>
                    <div className="list-item-main">
                      <strong>{a.child_name}</strong>
                      <span>
                        {formatDate(a.date)} · {a.run}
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
      </div>
    );
  }

  // --- TAB: ROUTE ---
  if (tab === "route") {
    const formState = routeEdit || {
      plate: myVan.plate,
      route_name: myVan.route_name,
      capacity: myVan.capacity,
      monthly_fee: myVan.monthly_fee,
      stops: myVan.stops.map((s) => ({ name: s.name, scheduled_time: s.scheduled_time })),
    };

    return (
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Edit Van Route & Stops ({myVan.id})</h2>
            <p className="card-sub">Keep stop names unique; stops with assigned riders cannot be deleted.</p>
          </div>
        </div>
        <form
          className="form-stack"
          onSubmit={(e) => {
            if (!routeEdit) setRouteEdit(formState);
            handleSaveRoute(e);
          }}
        >
          <div className="grid-2">
            <label className="field">
              <span>Plate Number</span>
              <input
                type="text"
                required
                value={formState.plate}
                onChange={(e) => setRouteEdit({ ...formState, plate: e.target.value })}
              />
            </label>
            <label className="field">
              <span>Capacity</span>
              <input
                type="number"
                required
                min={myVan.occupied}
                max={60}
                value={formState.capacity}
                onChange={(e) => setRouteEdit({ ...formState, capacity: Number(e.target.value) })}
              />
            </label>
          </div>
          <label className="field">
            <span>Route Name</span>
            <input
              type="text"
              required
              value={formState.route_name}
              onChange={(e) => setRouteEdit({ ...formState, route_name: e.target.value })}
            />
          </label>

          <div className="list-stack">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <strong style={{ fontSize: "13px" }}>Stops in Order</strong>
              <button
                type="button"
                className="btn secondary sm"
                onClick={() =>
                  setRouteEdit({
                    ...formState,
                    stops: [...formState.stops, { name: "", scheduled_time: "07:35" }],
                  })
                }
              >
                <Plus size={14} /> Add Stop
              </button>
            </div>
            {formState.stops.map((st, idx) => (
              <div
                key={idx}
                style={{ display: "grid", gridTemplateColumns: "1fr 140px auto", gap: "8px", alignItems: "end" }}
              >
                <label className="field">
                  <span>Stop {idx + 1} Name</span>
                  <input
                    type="text"
                    required
                    value={st.name}
                    onChange={(e) => {
                      const next = [...formState.stops];
                      next[idx] = { ...next[idx], name: e.target.value };
                      setRouteEdit({ ...formState, stops: next });
                    }}
                  />
                </label>
                <label className="field">
                  <span>Time</span>
                  <input
                    type="time"
                    required
                    value={st.scheduled_time}
                    onChange={(e) => {
                      const next = [...formState.stops];
                      next[idx] = { ...next[idx], scheduled_time: e.target.value };
                      setRouteEdit({ ...formState, stops: next });
                    }}
                  />
                </label>
                <button
                  type="button"
                  className="icon-btn"
                  disabled={formState.stops.length <= 2}
                  onClick={() => {
                    const next = formState.stops.filter((_, i) => i !== idx);
                    setRouteEdit({ ...formState, stops: next });
                  }}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>

          <button type="submit" className="btn">
            Save Route Changes
          </button>
        </form>
      </div>
    );
  }

  // --- TAB: FEES ---
  if (tab === "fees") {
    const riders = (state.children || []).filter((c) =>
      approvedSeats.some((s) => s.child_id === c.id)
    );

    return (
      <>
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Fee Collection ({myVan.id})</h2>
              <p className="card-sub">Record cash or bank payments and send fee reminders.</p>
            </div>
            <input
              type="month"
              className="btn secondary sm"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
            />
          </div>

          <div className="list-stack">
            {riders.map((c) => {
              const ledger = state.ledgers?.[c.id] || { paid: 0, balance: myVan.monthly_fee };
              return (
                <div className="list-item" key={c.id}>
                  <div className="list-item-main">
                    <strong>{c.name}</strong>
                    <span>
                      Paid {formatMoney(ledger.paid)} · Outstanding {formatMoney(ledger.balance)}
                    </span>
                  </div>
                  <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                    {ledger.balance > 0 ? (
                      <>
                        <button
                          type="button"
                          className="btn sm"
                          onClick={() => {
                            setPaymentModal(c);
                            setPayForm({ amount: String(ledger.balance), method: "Cash", reference: "" });
                          }}
                        >
                          Record Payment
                        </button>
                        <button
                          type="button"
                          className="btn secondary sm"
                          onClick={() => handleRemind(c.id)}
                        >
                          Send Reminder
                        </button>
                      </>
                    ) : (
                      <span className="badge">Paid in full</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {paymentModal && (
          <div className="modal-backdrop" role="dialog" aria-modal="true">
            <form className="modal-card" onSubmit={handleRecordPayment}>
              <div className="card-header">
                <h2 style={{ fontSize: "18px" }}>Record Payment · {paymentModal.name}</h2>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => setPaymentModal(null)}
                >
                  <X size={16} />
                </button>
              </div>
              <label className="field">
                <span>Amount (PKR)</span>
                <input
                  type="number"
                  required
                  min={1}
                  max={state.ledgers?.[paymentModal.id]?.balance || 5000}
                  value={payForm.amount}
                  onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })}
                />
              </label>
              <label className="field">
                <span>Method</span>
                <select
                  value={payForm.method}
                  onChange={(e) => setPayForm({ ...payForm, method: e.target.value })}
                >
                  <option value="Cash">Cash</option>
                  <option value="Bank transfer">Bank transfer</option>
                  <option value="JazzCash / EasyPaisa">JazzCash / EasyPaisa</option>
                </select>
              </label>
              <label className="field">
                <span>Reference (optional)</span>
                <input
                  type="text"
                  maxLength={50}
                  value={payForm.reference}
                  onChange={(e) => setPayForm({ ...payForm, reference: e.target.value })}
                />
              </label>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
                <button
                  type="button"
                  className="btn secondary"
                  onClick={() => setPaymentModal(null)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn">
                  Save Payment
                </button>
              </div>
            </form>
          </div>
        )}
      </>
    );
  }

  // --- TAB: HISTORY ---
  if (tab === "history") {
    const myTrips = (state.completedTrips || []).filter((t) => t.van_id === myVan.id);
    return (
      <div className="grid-2">
        <div className="card">
          <h2 className="card-title">Completed Trips</h2>
          <div className="list-stack">
            {myTrips.length === 0 ? (
              <p className="muted">No completed trips yet.</p>
            ) : (
              myTrips.map((t) => (
                <div className="list-item" key={t.id}>
                  <div className="list-item-main">
                    <strong>
                      {formatDate(t.date)} · {t.run} run
                    </strong>
                    <span>
                      {formatClock(t.started_at)} – {formatClock(t.ended_at)} · {t.roster.length}{" "}
                      students
                    </span>
                  </div>
                  <button
                    type="button"
                    className="btn secondary sm"
                    onClick={() => setSelectedHistoryTrip(t)}
                  >
                    Inspect
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="card">
          <h2 className="card-title">Trip Attendance Log</h2>
          {!selectedHistoryTrip ? (
            <p className="muted">Select a completed trip to inspect student attendance.</p>
          ) : (
            <div className="list-stack">
              <div className="muted" style={{ fontSize: "12.5px" }}>
                {selectedHistoryTrip.van_id} · {formatDate(selectedHistoryTrip.date)} ·{" "}
                {selectedHistoryTrip.run}
              </div>
              {selectedHistoryTrip.roster.map((r) => (
                <div className="list-item" key={r.child_id}>
                  <div className="list-item-main">
                    <strong>{r.child_name}</strong>
                    <span>{r.stop_name}</span>
                  </div>
                  <span className={`badge ${r.status === "Dropped" ? "" : "warn"}`}>
                    {r.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // --- TAB: ANNOUNCE ---
  return (
    <div className="card" style={{ maxWidth: "640px" }}>
      <h2 className="card-title">Broadcast Announcement to {myVan.id} Parents</h2>
      <p className="card-sub">Send schedule adjustments or route notices to linked families.</p>
      <form className="form-stack" onSubmit={handleAnnounce}>
        <label className="field">
          <span>Announcement Message</span>
          <textarea
            rows={4}
            required
            maxLength={300}
            value={announceText}
            onChange={(e) => setAnnounceText(e.target.value)}
            placeholder="e.g. Tomorrow morning pickup is 10 minutes earlier due to exam week."
          />
        </label>
        <button type="submit" className="btn">
          <Send size={15} /> Send Announcement
        </button>
      </form>
    </div>
  );
}
