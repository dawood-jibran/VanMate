import React, { useEffect, useState } from "react";
import {
  Bus,
  CreditCard,
  AlertTriangle,
  BarChart3,
  Plus,
  Download,
  Printer,
  Check,
  X,
  Trash2,
  Send,
} from "lucide-react";
import { apiRequest, formatDate, formatMoney, todayKey } from "../api";
import { BreakdownBars, MonthlyBarChart } from "../components/Charts";

export default function OwnerViews({ tab, setTab, state, month, setMonth, refresh, notify }) {
  const [analytics, setAnalytics] = useState(null);
  const [range, setRange] = useState({ from: "2026-01-01", to: todayKey() });
  const [feeVanFilter, setFeeVanFilter] = useState("all");
  const [auditFilter, setAuditFilter] = useState("");
  const [showAddVan, setShowAddVan] = useState(false);
  const [newVan, setNewVan] = useState({
    id: "",
    plate: "",
    route_name: "",
    capacity: 14,
    monthly_fee: 5000,
    stops: [
      { name: "", scheduled_time: "07:10" },
      { name: "", scheduled_time: "07:25" },
      { name: "FAST-NUCES CFD", scheduled_time: "07:45" },
    ],
  });
  const [paymentModal, setPaymentModal] = useState(null);
  const [payForm, setPayForm] = useState({ amount: "", method: "Bank transfer", reference: "" });
  const [announceForm, setAnnounceForm] = useState({ van_id: "all", detail: "" });

  const vans = state.vans || [];
  const drivers = state.drivers || [];
  const seats = state.seats || [];
  const reports = state.reports || [];
  const pendingSeats = seats.filter((s) => s.status === "Pending");
  const approvedSeats = seats.filter((s) => s.status === "Approved");
  const unreviewedReports = reports.filter((r) => !r.reviewed);

  async function loadAnalytics(from = range.from, to = range.to) {
    try {
      const data = await apiRequest(`/api/analytics?from=${from}&to=${to}`);
      setAnalytics(data);
    } catch {
      // ignore if offline
    }
  }

  useEffect(() => {
    if (tab === "home" || tab === "reports") {
      loadAnalytics();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  async function handleAddVan(e) {
    e.preventDefault();
    try {
      await apiRequest("/api/vans", { method: "POST", body: newVan });
      setShowAddVan(false);
      setNewVan({
        id: "",
        plate: "",
        route_name: "",
        capacity: 14,
        monthly_fee: 5000,
        stops: [
          { name: "", scheduled_time: "07:10" },
          { name: "", scheduled_time: "07:25" },
          { name: "FAST-NUCES CFD", scheduled_time: "07:45" },
        ],
      });
      notify("New van added to fleet.");
      await refresh();
    } catch (err) {
      notify(err.message, true);
    }
  }

  async function handleAllocateDriver(vanId, driverId) {
    try {
      await apiRequest(`/api/vans/${vanId}/driver`, {
        method: "PATCH",
        body: { driver_id: driverId || null },
      });
      notify(`Updated driver assignment for ${vanId}.`);
      await refresh();
    } catch (err) {
      notify(err.message, true);
    }
  }

  async function handleSeatDecision(seatId, status) {
    try {
      await apiRequest(`/api/seats/${seatId}`, { method: "PATCH", body: { status } });
      notify(`Seat request ${status.toLowerCase()}.`);
      await refresh();
    } catch (err) {
      notify(err.message, true);
    }
  }

  async function handleRemoveSeat(seatId) {
    try {
      await apiRequest(`/api/seats/${seatId}`, { method: "DELETE" });
      notify("Seat removed from roster.");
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
      notify(`Payment recorded · Receipt ${res.receipt_no}`);
      await refresh();
    } catch (err) {
      notify(err.message, true);
    }
  }

  async function handleReviewReport(id) {
    try {
      await apiRequest(`/api/reports/${id}/review`, { method: "PATCH" });
      notify("Incident marked as reviewed.");
      await refresh();
    } catch (err) {
      notify(err.message, true);
    }
  }

  async function handleAnnounce(e) {
    e.preventDefault();
    try {
      await apiRequest("/api/alerts/announce", { method: "POST", body: announceForm });
      setAnnounceForm({ ...announceForm, detail: "" });
      notify("Announcement broadcasted.");
      await refresh();
    } catch (err) {
      notify(err.message, true);
    }
  }

  function exportCsv() {
    if (!analytics?.paymentEntries?.length) {
      notify("No payment rows in selected date range.", true);
      return;
    }
    const header = "Receipt,Student,Month,Date,Method,Reference,Amount\n";
    const rows = analytics.paymentEntries
      .map(
        (p) =>
          `"${p.receipt_no}","${p.child_name}","${p.month}","${p.paid_date}","${p.method}","${p.reference || ""}",${p.amount}`
      )
      .join("\n");
    const blob = new Blob([header + rows], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `vanmate-report-${range.from}-to-${range.to}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const totalCollectedThisMonth = Object.values(state.ledgers || {}).reduce(
    (sum, l) => sum + l.paid,
    0
  );
  const totalBalanceThisMonth = Object.values(state.ledgers || {}).reduce(
    (sum, l) => sum + l.balance,
    0
  );

  // --- TAB: HOME ---
  if (tab === "home") {
    return (
      <>
        <section className="hero-banner">
          <div>
            <span className="hero-eyebrow">Van Owner · Fleet Executive</span>
            <h1>Transport Overview</h1>
            <p>
              {vans.length} registered vans · {(state.activeTrips || []).length} active trips ·{" "}
              {pendingSeats.length} pending seat requests
            </p>
          </div>
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            <button type="button" className="btn" onClick={() => setTab("fleet")}>
              Manage Fleet
            </button>
            <button type="button" className="btn secondary" onClick={() => setTab("reports")}>
              Analytics & Reports
            </button>
          </div>
        </section>

        <div className="kpi-grid">
          <div className="kpi-card">
            <div className="kpi-top">
              <span>Fleet Size</span>
              <span className="kpi-icon">
                <Bus size={16} />
              </span>
            </div>
            <div className="kpi-value">{vans.length} Vans</div>
            <div className="kpi-sub">{(state.activeTrips || []).length} currently on road</div>
          </div>

          <div className="kpi-card">
            <div className="kpi-top">
              <span>Collected ({month})</span>
              <span className="kpi-icon">
                <CreditCard size={16} />
              </span>
            </div>
            <div className="kpi-value" style={{ color: "var(--primary)" }}>
              {formatMoney(totalCollectedThisMonth)}
            </div>
            <div className="kpi-sub">{formatMoney(totalBalanceThisMonth)} outstanding</div>
          </div>

          <div className="kpi-card">
            <div className="kpi-top">
              <span>Seat Requests</span>
            </div>
            <div className="kpi-value">{pendingSeats.length}</div>
            <div className="kpi-sub">{approvedSeats.length} active student seats</div>
          </div>

          <div className="kpi-card">
            <div className="kpi-top">
              <span>Open Incidents</span>
              <span className="kpi-icon">
                <AlertTriangle size={16} />
              </span>
            </div>
            <div className="kpi-value">{unreviewedReports.length}</div>
            <div className="kpi-sub">Complaints & safety alerts awaiting review</div>
          </div>
        </div>

        <div className="grid-2">
          <div className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">Monthly Fee Collection Trend</h2>
                <p className="card-sub">Aggregated across all student accounts</p>
              </div>
              <BarChart3 size={18} className="muted" />
            </div>
            <MonthlyBarChart data={analytics?.paymentsByMonth || []} />
          </div>

          <div className="card">
            <div className="card-header">
              <h2 className="card-title">Broadcast Fleet Announcement</h2>
            </div>
            <form className="form-stack" onSubmit={handleAnnounce}>
              <label className="field">
                <span>Target Audience</span>
                <select
                  value={announceForm.van_id}
                  onChange={(e) => setAnnounceForm({ ...announceForm, van_id: e.target.value })}
                >
                  <option value="all">All linked parents</option>
                  {vans.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.id} · {v.route_name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Message</span>
                <textarea
                  rows={3}
                  required
                  value={announceForm.detail}
                  onChange={(e) => setAnnounceForm({ ...announceForm, detail: e.target.value })}
                  placeholder="Share schedule changes or fee notices..."
                />
              </label>
              <button type="submit" className="btn">
                <Send size={15} /> Send Announcement
              </button>
            </form>
          </div>
        </div>
      </>
    );
  }

  // --- TAB: FLEET ---
  if (tab === "fleet") {
    return (
      <>
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Fleet & Driver Allocation</h2>
              <p className="card-sub">Add vehicles, assign drivers, and monitor capacity.</p>
            </div>
            <button type="button" className="btn sm" onClick={() => setShowAddVan(true)}>
              <Plus size={15} /> Add New Van
            </button>
          </div>

          <div className="list-stack">
            {vans.map((v) => {
              const pct = Math.min(100, Math.round((v.occupied / v.capacity) * 100));
              return (
                <div className="list-item" key={v.id} style={{ alignItems: "center" }}>
                  <div className="list-item-main" style={{ flex: 1 }}>
                    <strong>
                      {v.id} · {v.route_name}
                    </strong>
                    <span>
                      Plate {v.plate} · {v.occupied}/{v.capacity} seats · {formatMoney(v.monthly_fee)}/mo
                    </span>
                    <span>Stops: {v.stops.map((s) => `${s.name} (${s.scheduled_time})`).join(" → ")}</span>
                    <div className="progress-track" style={{ marginTop: "6px", maxWidth: "360px" }}>
                      <div className="progress-fill" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                  <div style={{ display: "grid", gap: "4px", minWidth: "200px" }}>
                    <span style={{ fontSize: "11px", fontWeight: 800, color: "var(--text-muted)" }}>
                      Assigned Driver
                    </span>
                    <select
                      className="btn secondary sm"
                      value={v.driver_id || ""}
                      onChange={(e) => handleAllocateDriver(v.id, e.target.value)}
                    >
                      <option value="">Unassigned</option>
                      {drivers.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {showAddVan && (
          <div className="modal-backdrop" role="dialog" aria-modal="true">
            <form className="modal-card" onSubmit={handleAddVan}>
              <div className="card-header">
                <h2 style={{ fontSize: "18px" }}>Register New Van</h2>
                <button type="button" className="icon-btn" onClick={() => setShowAddVan(false)}>
                  <X size={16} />
                </button>
              </div>
              <div className="grid-2">
                <label className="field">
                  <span>Van ID</span>
                  <input
                    type="text"
                    required
                    placeholder="e.g. VM-405"
                    value={newVan.id}
                    onChange={(e) => setNewVan({ ...newVan, id: e.target.value })}
                  />
                </label>
                <label className="field">
                  <span>Plate Number</span>
                  <input
                    type="text"
                    required
                    placeholder="e.g. FDV-405"
                    value={newVan.plate}
                    onChange={(e) => setNewVan({ ...newVan, plate: e.target.value })}
                  />
                </label>
              </div>
              <label className="field">
                <span>Route Name</span>
                <input
                  type="text"
                  required
                  placeholder="e.g. Samanabad – FAST-NUCES CFD"
                  value={newVan.route_name}
                  onChange={(e) => setNewVan({ ...newVan, route_name: e.target.value })}
                />
              </label>
              <div className="grid-2">
                <label className="field">
                  <span>Capacity</span>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    required
                    value={newVan.capacity}
                    onChange={(e) => setNewVan({ ...newVan, capacity: Number(e.target.value) })}
                  />
                </label>
                <label className="field">
                  <span>Monthly Fee (PKR)</span>
                  <input
                    type="number"
                    min={500}
                    required
                    value={newVan.monthly_fee}
                    onChange={(e) => setNewVan({ ...newVan, monthly_fee: Number(e.target.value) })}
                  />
                </label>
              </div>
              {newVan.stops.map((st, idx) => (
                <div key={idx} style={{ display: "grid", gridTemplateColumns: "1fr 120px", gap: "8px" }}>
                  <label className="field">
                    <span>Stop {idx + 1}</span>
                    <input
                      type="text"
                      required
                      value={st.name}
                      onChange={(e) => {
                        const stops = [...newVan.stops];
                        stops[idx] = { ...stops[idx], name: e.target.value };
                        setNewVan({ ...newVan, stops });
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
                        const stops = [...newVan.stops];
                        stops[idx] = { ...stops[idx], scheduled_time: e.target.value };
                        setNewVan({ ...newVan, stops });
                      }}
                    />
                  </label>
                </div>
              ))}
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
                <button type="button" className="btn secondary" onClick={() => setShowAddVan(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn">
                  Add Van
                </button>
              </div>
            </form>
          </div>
        )}
      </>
    );
  }

  // --- TAB: REQUESTS ---
  if (tab === "requests") {
    return (
      <div className="grid-2">
        <div className="card">
          <h2 className="card-title">Pending Seat Requests ({pendingSeats.length})</h2>
          <div className="list-stack">
            {pendingSeats.length === 0 ? (
              <p className="muted">No pending seat requests across the fleet.</p>
            ) : (
              pendingSeats.map((s) => (
                <div className="list-item" key={s.id}>
                  <div className="list-item-main">
                    <strong>{s.child_name}</strong>
                    <span>
                      {s.van_id} · Stop: {s.stop_name}
                    </span>
                  </div>
                  <div style={{ display: "flex", gap: "6px" }}>
                    <button
                      type="button"
                      className="btn sm"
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

        <div className="card">
          <h2 className="card-title">Approved Seats ({approvedSeats.length})</h2>
          <div className="list-stack">
            {approvedSeats.map((s) => (
              <div className="list-item" key={s.id}>
                <div className="list-item-main">
                  <strong>{s.child_name}</strong>
                  <span>
                    {s.van_id} · Stop: {s.stop_name}
                  </span>
                </div>
                <button
                  type="button"
                  className="btn danger-outline sm"
                  onClick={() => handleRemoveSeat(s.id)}
                >
                  <Trash2 size={14} /> Remove
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // --- TAB: FEES ---
  if (tab === "fees") {
    const filteredSeats = approvedSeats.filter(
      (s) => feeVanFilter === "all" || s.van_id === feeVanFilter
    );
    return (
      <>
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Fleet Fee Ledger</h2>
              <p className="card-sub">Filter by van and month, record payments, or send reminders.</p>
            </div>
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              <select
                className="btn secondary sm"
                value={feeVanFilter}
                onChange={(e) => setFeeVanFilter(e.target.value)}
              >
                <option value="all">All Vans</option>
                {vans.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.id}
                  </option>
                ))}
              </select>
              <input
                type="month"
                className="btn secondary sm"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
              />
            </div>
          </div>

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Van</th>
                  <th>Paid</th>
                  <th>Balance</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredSeats.map((s) => {
                  const ledger = state.ledgers?.[s.child_id] || {
                    paid: 0,
                    balance: 5000,
                  };
                  return (
                    <tr key={s.id}>
                      <td>
                        <strong>{s.child_name}</strong>
                      </td>
                      <td>{s.van_id}</td>
                      <td>{formatMoney(ledger.paid)}</td>
                      <td>
                        <span className={`badge ${ledger.balance ? "warn" : ""}`}>
                          {ledger.balance ? formatMoney(ledger.balance) : "Paid"}
                        </span>
                      </td>
                      <td>
                        {ledger.balance > 0 ? (
                          <button
                            type="button"
                            className="btn sm"
                            onClick={() => {
                              setPaymentModal({ id: s.child_id, name: s.child_name });
                              setPayForm({
                                amount: String(ledger.balance),
                                method: "Bank transfer",
                                reference: "",
                              });
                            }}
                          >
                            Record Payment
                          </button>
                        ) : (
                          <span className="muted">Settled</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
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
                  <option value="Bank transfer">Bank transfer</option>
                  <option value="Cash">Cash</option>
                  <option value="JazzCash / EasyPaisa">JazzCash / EasyPaisa</option>
                </select>
              </label>
              <label className="field">
                <span>Bank / Transaction Reference</span>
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

  // --- TAB: REPORTS & ANALYTICS ---
  if (tab === "reports") {
    const methodItems = (analytics?.paymentsByMethod || []).map((m) => ({
      label: m.method,
      value: m.total,
    }));
    const attendanceItems = (analytics?.attendanceSummary || []).map((a) => ({
      label: a.status,
      value: a.count,
      color: a.status === "Not present" ? "var(--danger)" : "var(--primary)",
    }));

    return (
      <>
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Analytics & Financial Reports</h2>
              <p className="card-sub">Query any date window and export CSV or printable PDF.</p>
            </div>
            <div className="no-print" style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              <input
                type="date"
                className="btn secondary sm"
                value={range.from}
                onChange={(e) => setRange({ ...range, from: e.target.value })}
              />
              <input
                type="date"
                className="btn secondary sm"
                value={range.to}
                onChange={(e) => setRange({ ...range, to: e.target.value })}
              />
              <button
                type="button"
                className="btn sm"
                onClick={() => loadAnalytics(range.from, range.to)}
              >
                Apply Range
              </button>
              <button type="button" className="btn secondary sm" onClick={exportCsv}>
                <Download size={14} /> Export CSV
              </button>
              <button type="button" className="btn secondary sm" onClick={() => window.print()}>
                <Printer size={14} /> Print PDF
              </button>
            </div>
          </div>

          <div className="grid-2">
            <BreakdownBars
              title="Collections by Payment Method"
              items={methodItems}
              formatter={formatMoney}
            />
            <BreakdownBars
              title={`Trip Attendance (${analytics?.tripCount || 0} trips · ${analytics?.absenceCount || 0} absences)`}
              items={attendanceItems}
            />
          </div>

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Receipt</th>
                  <th>Student</th>
                  <th>Date</th>
                  <th>Method</th>
                  <th>Amount</th>
                </tr>
              </thead>
              <tbody>
                {(analytics?.paymentEntries || []).map((p) => (
                  <tr key={p.id}>
                    <td>
                      <strong>{p.receipt_no}</strong>
                    </td>
                    <td>{p.child_name}</td>
                    <td>{formatDate(p.paid_date)}</td>
                    <td>{p.method}</td>
                    <td>
                      <strong>{formatMoney(p.amount)}</strong>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </>
    );
  }

  // --- TAB: INCIDENTS & AUDIT ---
  const filteredAudit = (state.audit || []).filter(
    (a) =>
      !auditFilter ||
      `${a.title} ${a.detail} ${a.actor_name}`.toLowerCase().includes(auditFilter.toLowerCase())
  );

  return (
    <div className="grid-2">
      <div className="card">
        <h2 className="card-title">Complaints & Safety Incidents</h2>
        <div className="list-stack">
          {reports.length === 0 ? (
            <p className="muted">No incidents logged.</p>
          ) : (
            reports.map((r) => (
              <div className="list-item" key={r.id}>
                <div className="list-item-main">
                  <strong>
                    {r.type} · {r.van_id}
                  </strong>
                  <span>{r.detail}</span>
                  <span>Reported by {r.reporter_name || "User"}</span>
                </div>
                {r.reviewed ? (
                  <span className="badge">Reviewed</span>
                ) : (
                  <button
                    type="button"
                    className="btn sm"
                    onClick={() => handleReviewReport(r.id)}
                  >
                    Mark Reviewed
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h2 className="card-title">System Audit Trail</h2>
          <input
            type="search"
            className="btn secondary sm"
            placeholder="Filter logs..."
            value={auditFilter}
            onChange={(e) => setAuditFilter(e.target.value)}
          />
        </div>
        <div className="list-stack">
          {filteredAudit.map((a) => (
            <div className="list-item" key={a.id}>
              <div className="list-item-main">
                <strong>{a.title}</strong>
                <span>
                  {a.detail} · {a.actor_name} ({a.actor_role})
                </span>
              </div>
              <span className="muted" style={{ fontSize: "11px" }}>
                {new Date(a.created_at).toLocaleString("en-PK")}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
