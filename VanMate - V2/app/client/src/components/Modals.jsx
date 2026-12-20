import React, { useEffect, useState } from "react";
import { AlertTriangle, Printer, X } from "lucide-react";
import { formatDate, formatMoney } from "../api";

export function SosCountdownModal({ vanId, onConfirm, onCancel }) {
  const [secondsLeft, setSecondsLeft] = useState(5);
  const [reason, setReason] = useState("");
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (secondsLeft <= 0) {
      handleSend();
      return;
    }
    const timer = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [secondsLeft]);

  async function handleSend() {
    if (sending) return;
    setSending(true);
    await onConfirm(reason);
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="sos-title">
      <div className="modal-card">
        <div className="card-header">
          <div style={{ display: "flex", alignItems: "center", gap: "10px", color: "var(--danger)" }}>
            <AlertTriangle size={22} />
            <h2 id="sos-title" style={{ fontSize: "18px" }}>
              Emergency SOS Alert
            </h2>
          </div>
          <button type="button" className="icon-btn" onClick={onCancel} aria-label="Cancel SOS">
            <X size={16} />
          </button>
        </div>

        <p className="muted">
          Parents on <strong>{vanId}</strong>, the Van Owner, and the Transport Office will be
          notified immediately.
        </p>

        <div className="error-box" style={{ textAlign: "center", fontSize: "15px" }}>
          Sending automatically in {secondsLeft} second{secondsLeft === 1 ? "" : "s"}…
        </div>

        <label className="field">
          <span>Reason / Location details (optional)</span>
          <input
            type="text"
            maxLength={120}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Tire puncture near Canal Road"
          />
        </label>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
          <button type="button" className="btn secondary" onClick={onCancel} disabled={sending}>
            Cancel alert
          </button>
          <button type="button" className="btn danger" onClick={handleSend} disabled={sending}>
            {sending ? "Sending…" : "Send SOS now"}
          </button>
        </div>
      </div>
    </div>
  );
}

export function DelayModal({ vanId, onConfirm, onCancel }) {
  const [minutes, setMinutes] = useState(10);
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    try {
      await onConfirm(Number(minutes), reason);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <form className="modal-card" onSubmit={submit}>
        <div className="card-header">
          <h2 style={{ fontSize: "18px" }}>Flag Trip Delay · {vanId}</h2>
          <button type="button" className="icon-btn" onClick={onCancel}>
            <X size={16} />
          </button>
        </div>
        <label className="field">
          <span>Estimated delay (minutes)</span>
          <input
            type="number"
            min="1"
            max="180"
            required
            value={minutes}
            onChange={(e) => setMinutes(e.target.value)}
          />
        </label>
        <label className="field">
          <span>Reason for delay</span>
          <input
            type="text"
            required
            maxLength={100}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Heavy traffic near D-Ground"
          />
        </label>
        <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px" }}>
          <button type="button" className="btn secondary" onClick={onCancel}>
            Cancel
          </button>
          <button type="submit" className="btn" disabled={saving}>
            {saving ? "Sending…" : "Notify Parents"}
          </button>
        </div>
      </form>
    </div>
  );
}

export function ReceiptModal({ payment, childName, balance, onClose }) {
  if (!payment) return null;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="modal-card">
        <div className="card-header no-print">
          <h2 style={{ fontSize: "18px" }}>Official Fee Receipt</h2>
          <button type="button" className="icon-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div
          style={{
            border: "1px dashed var(--border)",
            borderRadius: "14px",
            padding: "18px",
            display: "grid",
            gap: "12px",
            background: "var(--bg-subtle)",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div>
              <div className="brand-sub">VanMate Transport Receipt</div>
              <strong style={{ fontSize: "18px" }}>{payment.receipt_no}</strong>
            </div>
            {/* Verification QR SVG */}
            <svg width="64" height="64" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <rect width="24" height="24" rx="4" fill="#ffffff" />
              <path
                d="M4 4h6v6H4V4zm2 2v2h2V6H6zm8-2h6v6h-6V4zm2 2v2h2V6h-2zM4 14h6v6H4v-6zm2 2v2h2v-2H6zm8 0h2v2h-2v-2zm4-2h2v4h-2v-4zm-2 4h4v2h-4v-2zm-2-4h2v2h-2v-2z"
                fill="#102b31"
              />
            </svg>
          </div>

          <div className="list-stack" style={{ fontSize: "13px" }}>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span className="muted">Student</span>
              <strong>{childName}</strong>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span className="muted">Fee Month</span>
              <strong>{payment.month}</strong>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span className="muted">Amount Paid</span>
              <strong style={{ color: "var(--primary)" }}>{formatMoney(payment.amount)}</strong>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span className="muted">Payment Method</span>
              <strong>{payment.method}</strong>
            </div>
            {payment.reference && (
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span className="muted">Reference</span>
                <strong>{payment.reference}</strong>
              </div>
            )}
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span className="muted">Paid Date</span>
              <strong>{formatDate(payment.paid_date)}</strong>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span className="muted">Remaining Balance</span>
              <strong>{formatMoney(balance)}</strong>
            </div>
          </div>
        </div>

        <div className="no-print" style={{ display: "flex", justifyContent: "flex-end", gap: "10px" }}>
          <button type="button" className="btn secondary" onClick={onClose}>
            Close
          </button>
          <button type="button" className="btn" onClick={() => window.print()}>
            <Printer size={15} /> Print / Save PDF
          </button>
        </div>
      </div>
    </div>
  );
}
