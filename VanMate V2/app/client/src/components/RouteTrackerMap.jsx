import React from "react";

export default function RouteTrackerMap({ stops = [], currentStopIdx = 0, stale = false, vanId = "VM-204" }) {
  const safeStops = stops.length
    ? stops
    : [
        { name: "D-Ground", scheduled_time: "07:12" },
        { name: "Peoples Colony", scheduled_time: "07:22" },
        { name: "Canal Road", scheduled_time: "07:30" },
        { name: "FAST-NUCES CFD", scheduled_time: "07:45" },
      ];

  const count = safeStops.length;
  const points = safeStops.map((stop, idx) => {
    const t = count > 1 ? idx / (count - 1) : 0;
    const x = 58 + t * 444;
    const y = idx % 2 === 0 ? 158 : 88;
    return { ...stop, x, y, idx };
  });

  const pathD = points
    .map((p, i) => (i === 0 ? `M ${p.x} ${p.y}` : `L ${p.x} ${p.y}`))
    .join(" ");

  const clampedIdx = Math.min(Math.max(0, currentStopIdx), points.length - 1);
  const vanPoint = points[clampedIdx];

  return (
    <div style={{ display: "grid", gap: "10px" }}>
      <svg
        viewBox="0 0 560 240"
        style={{
          width: "100%",
          height: "auto",
          borderRadius: "14px",
          border: "1px solid var(--border)",
          background: stale ? "var(--bg-subtle)" : "#e8f3ef",
        }}
        role="img"
        aria-label={`Route map for ${vanId}`}
      >
        {/* Urban road grid */}
        <g stroke={stale ? "#cbd5e1" : "#ffffff"} strokeWidth="11" opacity={stale ? 0.35 : 0.9}>
          <line x1="0" y1="68" x2="560" y2="68" />
          <line x1="0" y1="158" x2="560" y2="158" />
          <line x1="120" y1="0" x2="120" y2="240" />
          <line x1="280" y1="0" x2="280" y2="240" />
          <line x1="435" y1="0" x2="435" y2="240" />
        </g>

        {/* Canal waterway */}
        <path
          d="M 0 210 C 140 185, 240 228, 380 198 S 500 186, 560 212"
          fill="none"
          stroke={stale ? "#94a3b8" : "#99d6d8"}
          strokeWidth="14"
          opacity={stale ? 0.25 : 0.75}
        />

        {/* Route line */}
        <path
          d={pathD}
          fill="none"
          stroke={stale ? "#64748b" : "#006b5d"}
          strokeWidth="6"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray={stale ? "8 6" : "none"}
        />

        {/* Completed portion highlight */}
        {clampedIdx > 0 && (
          <path
            d={points
              .slice(0, clampedIdx + 1)
              .map((p, i) => (i === 0 ? `M ${p.x} ${p.y}` : `L ${p.x} ${p.y}`))
              .join(" ")}
            fill="none"
            stroke="#f3be59"
            strokeWidth="6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {/* Stops */}
        {points.map((p) => {
          const passed = p.idx < clampedIdx;
          const isNow = p.idx === clampedIdx;
          return (
            <g key={p.name}>
              <circle
                cx={p.x}
                cy={p.y}
                r={isNow ? 10 : 7}
                fill={passed ? "#006b5d" : isNow ? "#f3be59" : "#102b31"}
                stroke="#ffffff"
                strokeWidth="3"
              />
              <rect
                x={p.x - 48}
                y={p.y > 120 ? p.y + 14 : p.y - 38}
                width="96"
                height="22"
                rx="6"
                fill="#102b31"
                opacity="0.9"
              />
              <text
                x={p.x}
                y={p.y > 120 ? p.y + 28 : p.y - 24}
                textAnchor="middle"
                fill="#ffffff"
                fontSize="10"
                fontWeight="700"
              >
                {p.name.length > 15 ? p.name.slice(0, 14) + "…" : p.name}
              </text>
            </g>
          );
        })}

        {/* Active Van Marker */}
        {!stale && vanPoint && (
          <g transform={`translate(${vanPoint.x}, ${vanPoint.y})`}>
            <circle r="19" fill="#f3be59" opacity="0.28">
              <animate attributeName="r" values="14;24;14" dur="2s" repeatCount="indefinite" />
              <animate attributeName="opacity" values="0.45;0.1;0.45" dur="2s" repeatCount="indefinite" />
            </circle>
            <rect x="-15" y="-11" width="30" height="22" rx="7" fill="#006b5d" stroke="#ffffff" strokeWidth="2.5" />
            <text x="0" y="3.5" textAnchor="middle" fill="#ffffff" fontSize="9.5" fontWeight="800">
              VAN
            </text>
          </g>
        )}
      </svg>
    </div>
  );
}
