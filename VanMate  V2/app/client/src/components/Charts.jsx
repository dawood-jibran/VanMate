import React from "react";
import { formatMoney } from "../api";

export function MonthlyBarChart({ data = [] }) {
  if (!data.length) {
    return <p className="muted">No payment history available yet.</p>;
  }
  const maxVal = Math.max(...data.map((d) => d.total), 1);

  return (
    <div style={{ display: "grid", gap: "10px" }}>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: `repeat(${data.length}, minmax(0, 1fr))`,
          gap: "12px",
          alignItems: "end",
          height: "170px",
          paddingTop: "16px",
        }}
      >
        {data.map((item) => {
          const pct = Math.max(8, Math.round((item.total / maxVal) * 100));
          return (
            <div
              key={item.month}
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "flex-end",
                height: "100%",
                gap: "6px",
              }}
            >
              <span style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)" }}>
                {formatMoney(item.total)}
              </span>
              <div
                style={{
                  width: "100%",
                  maxWidth: "56px",
                  height: `${pct}%`,
                  borderRadius: "10px 10px 4px 4px",
                  background: "linear-gradient(180deg, var(--primary) 0%, #0d3c3b 100%)",
                  transition: "height 0.3s ease",
                }}
                title={`${item.month}: ${formatMoney(item.total)}`}
              />
              <span style={{ fontSize: "12px", fontWeight: 800 }}>{item.month}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function BreakdownBars({ title, items = [], formatter = (v) => v }) {
  const total = items.reduce((s, i) => s + i.value, 0) || 1;
  return (
    <div className="list-stack">
      {title && <h4 style={{ fontSize: "13px", fontWeight: 800 }}>{title}</h4>}
      {items.length === 0 ? (
        <p className="muted">No records in selected period.</p>
      ) : (
        items.map((item) => {
          const pct = Math.round((item.value / total) * 100);
          return (
            <div key={item.label} style={{ display: "grid", gap: "5px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: "12.5px", fontWeight: 700 }}>
                <span>{item.label}</span>
                <span>
                  {formatter(item.value)} ({pct}%)
                </span>
              </div>
              <div className="progress-track">
                <div
                  className="progress-fill"
                  style={{
                    width: `${pct}%`,
                    background: item.color || "var(--primary)",
                  }}
                />
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}
