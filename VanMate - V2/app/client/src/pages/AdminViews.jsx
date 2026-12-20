import React, { useState } from "react";
import { Bus, ShieldAlert, CheckCircle2, FileWarning } from "lucide-react";
import { apiRequest } from "../api";

export default function AdminViews({ tab, setTab, state, refresh, notify }) {
  const [selectedVanId, setSelectedVanId] = useState(null);
  const [reportForm, setReportForm] = useState({
    van_id: "",
    type: "Safety incident",
    detail: "",
  });

  const vans = state.vans || [];
  const reports = state.reports || [];
  const emergencyCount = reports.filter((r) => r.type === "Emergency").length;
  const openCount = reports.filter((r) => !r.reviewed).length;

  async function handleReview(id) {
    try {
      await apiRequest(`/api/reports/${id}/review`, { method: "PATCH" });
      notify("Incident marked as reviewed.");
      await refresh();
    } catch (err) {
      notify(err.message, true);
    }
  }

  async function handleSubmitReport(e) {
    e.preventDefault();
    try {
      await apiRequest("/api/reports", {
        method: "POST",
        body: {
          van_id: reportForm.van_id || vans[0]?.id,
          type: reportForm.type,
          detail: reportForm.detail,
        },
      });
      setReportForm({ ...reportForm, detail: "" });
      notify("Official incident logged.");
      setTab("incidents");
      await refresh();
    } catch (err) {
      notify(err.message, true);
    }
  }

  if (tab === "home") {
    return (
      <>
        <section className="hero-banner">
          <div>
            <span className="hero-eyebrow">Transport Office Oversight</span>
            <h1>{state.user.name}</h1>
            <p>Monitor registered campus vans, safety reports, and emergency SOS alerts.</p>
          </div>
          <div style={{ display: "flex", gap: "8px" }}>
            <button type="button" className="btn" onClick={() => setTab("incidents")}>
              Emergency & Safety Alerts
            </button>
            <button type="button" className="btn secondary" onClick={() => setTab("vans")}>
              Registered Vans
            </button>
          </div>
        </section>

        <div className="kpi-grid">
          <div className="kpi-card">
            <div className="kpi-top">
              <span>Registered Vans</span>
              <span className="kpi-icon">
                <Bus size={16} />
              </span>
            </div>
            <div className="kpi-value">{vans.length}</div>
            <div className="kpi-sub">Active campus transport fleet</div>
          </div>

          <div className="kpi-card">
            <div className="kpi-top">
              <span>Active Trips</span>
              <span className="kpi-icon">
                <CheckCircle2 size={16} />
              </span>
            </div>
            <div className="kpi-value">{(state.activeTrips || []).length}</div>
            <div className="kpi-sub">Runs currently in progress</div>
          </div>

          <div className="kpi-card">
            <div className="kpi-top">
              <span>Emergency SOS Logged</span>
              <span className="kpi-icon">
                <ShieldAlert size={16} />
              </span>
            </div>
            <div className="kpi-value">{emergencyCount}</div>
            <div className="kpi-sub">{openCount} total alerts awaiting review</div>
          </div>
        </div>
      </>
    );
  }

  if (tab === "vans") {
    const activeVan = vans.find((v) => v.id === selectedVanId) || vans[0];
    return (
      <div className="grid-2">
        <div className="card">
          <h2 className="card-title">Registered Vehicles</h2>
          <div className="list-stack">
            {vans.map((v) => (
              <div className="list-item" key={v.id}>
                <div className="list-item-main">
                  <strong>
                    {v.id} · {v.route_name}
                  </strong>
                  <span>
                    Plate {v.plate} · Driver: {v.driver?.name || "Unassigned"} · {v.occupied}/
                    {v.capacity} seats
                  </span>
                </div>
                <button
                  type="button"
                  className="btn secondary sm"
                  onClick={() => setSelectedVanId(v.id)}
                >
                  Inspect
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="card">
          <h2 className="card-title">
            {activeVan ? `${activeVan.id} Profile` : "Select a Van"}
          </h2>
          {activeVan && (
            <div className="list-stack">
              <div className="list-item">
                <div className="list-item-main">
                  <strong>Plate: {activeVan.plate}</strong>
                  <span>
                    Capacity: {activeVan.capacity} seats · Driver:{" "}
                    {activeVan.driver?.name || "Unassigned"}
                  </span>
                </div>
              </div>
              {activeVan.stops.map((s) => (
                <div className="list-item" key={s.name}>
                  <div className="list-item-main">
                    <strong>
                      Stop {s.seq} · {s.name}
                    </strong>
                    <span>Scheduled {s.scheduled_time}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  if (tab === "incidents") {
    return (
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Emergency Alerts & Safety Incidents</h2>
            <p className="card-sub">Safety incidents and SOS alerts across registered vans.</p>
          </div>
          <button type="button" className="btn sm" onClick={() => setTab("report")}>
            <FileWarning size={14} /> Log Official Incident
          </button>
        </div>

        <div className="list-stack">
          {reports.length === 0 ? (
            <p className="muted">No safety or emergency alerts recorded.</p>
          ) : (
            reports.map((r) => (
              <div className="list-item" key={r.id}>
                <div className="list-item-main">
                  <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                    <strong>
                      {r.type} · {r.van_id}
                    </strong>
                    <span className={`badge ${r.type === "Emergency" ? "danger" : "warn"}`}>
                      {r.type}
                    </span>
                  </div>
                  <span>{r.detail}</span>
                </div>
                {r.reviewed ? (
                  <span className="badge">Reviewed</span>
                ) : (
                  <button
                    type="button"
                    className="btn sm"
                    onClick={() => handleReview(r.id)}
                  >
                    Acknowledge
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="card" style={{ maxWidth: "620px" }}>
      <h2 className="card-title">Submit Official Incident Report</h2>
      <p className="card-sub">Log a safety inspection or emergency incident for a campus van.</p>
      <form className="form-stack" onSubmit={handleSubmitReport}>
        <label className="field">
          <span>Van</span>
          <select
            value={reportForm.van_id || vans[0]?.id}
            onChange={(e) => setReportForm({ ...reportForm, van_id: e.target.value })}
          >
            {vans.map((v) => (
              <option key={v.id} value={v.id}>
                {v.id} · {v.route_name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Incident Type</span>
          <select
            value={reportForm.type}
            onChange={(e) => setReportForm({ ...reportForm, type: e.target.value })}
          >
            <option value="Safety incident">Safety incident</option>
            <option value="Emergency">Emergency</option>
          </select>
        </label>
        <label className="field">
          <span>Details</span>
          <textarea
            rows={4}
            required
            value={reportForm.detail}
            onChange={(e) => setReportForm({ ...reportForm, detail: e.target.value })}
            placeholder="Describe safety observation or incident..."
          />
        </label>
        <button type="submit" className="btn">
          Submit Incident
        </button>
      </form>
    </div>
  );
}
