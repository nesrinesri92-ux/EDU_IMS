export function MiniMetricTile({
  label,
  value,
  sub,
  pct,
}: {
  label: string;
  value: string | number;
  sub: string;
  pct: number;
}) {
  const safePct = Math.max(8, Math.min(100, pct));
  return (
    <div className="hover-card" style={{ background: "#fff", border: "1px solid #E5E7EB", borderRadius: 10, padding: "14px 14px 12px", textAlign: "center" }}>
      <div style={{ fontSize: 12, fontWeight: 700, color: "#1E1B4B" }}>{label}</div>
      <div className="tabular-num" style={{ fontSize: 22, fontWeight: 800, color: "#0D1B2A", marginTop: 6 }}>
        {value}
      </div>
      <div style={{ fontSize: 11, color: "#6B7280", marginBottom: 10 }}>{sub}</div>
      <div style={{ height: 7, background: "#E5E7EB", borderRadius: 4, overflow: "hidden" }}>
        <div style={{ width: `${safePct}%`, height: "100%", background: "#1E1B4B", transition: "width 0.4s ease" }} />
      </div>
    </div>
  );
}

export function HorizontalCostBars({
  rows,
}: {
  rows: Array<{ code: string; name: string; allocated: number; spent: number; requestedValue: number }>;
}) {
  const max = Math.max(1, ...rows.map((r) => Math.max(r.allocated, r.requestedValue)));
  return (
    <div style={{ display: "grid", gap: 12 }}>
      {rows.map((r) => {
        const val = r.spent > 0 ? r.spent : r.requestedValue;
        const pct = Math.max(10, Math.round((val / max) * 100));
        return (
          <div key={r.code} style={{ display: "grid", gridTemplateColumns: "64px 1fr", alignItems: "center", gap: 10 }}>
            <strong style={{ fontSize: 12, color: "#374151" }}>{r.code}</strong>
            <div style={{ background: "#EEF2FF", borderRadius: 6, height: 26, position: "relative", overflow: "hidden" }}>
              <div
                style={{
                  width: `${pct}%`,
                  height: "100%",
                  background: "#312E81",
                  borderRadius: 6,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "flex-end",
                  paddingRight: 8,
                  color: "#fff",
                  fontSize: 11,
                  fontWeight: 700,
                  fontFamily: "var(--font-mono)",
                  transition: "width 0.4s ease",
                }}
              >
                {val.toLocaleString()}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function PieBreakdownChart({
  slices,
}: {
  slices: Array<{ label: string; count: number; color: string }>;
}) {
  const total = slices.reduce((s, x) => s + x.count, 0);
  if (total === 0) {
    return <p style={{ color: "#6B7280", fontSize: 13 }}>No data in selected range.</p>;
  }

  let currentAngle = 0;
  const cx = 75;
  const cy = 75;
  const r = 62;

  const paths = slices.map((s) => {
    const angle = (s.count / total) * 360;
    const startRad = ((currentAngle - 90) * Math.PI) / 180;
    const endRad = ((currentAngle + angle - 90) * Math.PI) / 180;
    const x1 = cx + r * Math.cos(startRad);
    const y1 = cy + r * Math.sin(startRad);
    const x2 = cx + r * Math.cos(endRad);
    const y2 = cy + r * Math.sin(endRad);
    const largeArc = angle > 180 ? 1 : 0;
    currentAngle += angle;

    if (angle >= 359.9) {
      return (
        <circle key={s.label} cx={cx} cy={cy} r={r} fill={s.color}>
          <title>{`${s.label}: ${s.count}`}</title>
        </circle>
      );
    }

    const d = `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} Z`;
    return (
      <path key={s.label} d={d} fill={s.color} stroke="#fff" strokeWidth="1.5">
        <title>{`${s.label}: ${s.count}`}</title>
      </path>
    );
  });

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 18, flexWrap: "wrap", justifyContent: "center" }}>
      <svg width="150" height="150" viewBox="0 0 150 150">{paths}</svg>
      <div style={{ display: "grid", gap: 6, fontSize: 12 }}>
        {slices.map((s) => (
          <div key={s.label} style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span style={{ width: 10, height: 10, borderRadius: 2, background: s.color }} />
            <span style={{ color: "#374151" }}>
              {s.label} <strong>({Math.round((s.count / total) * 100)}%)</strong>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function MonthlyComboChart({
  series,
}: {
  series: Array<{ month: string; approved: number; rejected: number; total: number }>;
}) {
  const max = Math.max(1, ...series.map((s) => Math.max(s.total, s.approved, s.rejected)));
  const w = 360;
  const h = 155;
  const barGroupW = w / Math.max(1, series.length);

  const linePoints = series
    .map((s, idx) => {
      const x = idx * barGroupW + barGroupW / 2;
      const y = h - 22 - (s.total / max) * (h - 36);
      return `${x},${y}`;
    })
    .join(" ");

  return (
    <div>
      <div style={{ display: "flex", gap: 12, fontSize: 11, color: "#4F5B67", marginBottom: 6 }}>
        <span><strong style={{ color: "#14B8A6" }}>●</strong> Total</span>
        <span><strong style={{ color: "#312E81" }}>■</strong> Approved</span>
        <span><strong style={{ color: "#818CF8" }}>■</strong> Rejected</span>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} style={{ width: "100%", height: "auto" }}>
        {series.map((s, idx) => {
          const xBase = idx * barGroupW + barGroupW * 0.22;
          const bw = barGroupW * 0.25;
          const appH = (s.approved / max) * (h - 36);
          const rejH = (s.rejected / max) * (h - 36);
          return (
            <g key={s.month}>
              <rect x={xBase} y={h - 22 - appH} width={bw} height={appH} fill="#312E81" rx="2">
                <title>{`${s.month} Approved: ${s.approved}`}</title>
              </rect>
              <rect x={xBase + bw + 3} y={h - 22 - rejH} width={bw} height={rejH} fill="#818CF8" rx="2">
                <title>{`${s.month} Rejected: ${s.rejected}`}</title>
              </rect>
              <text x={idx * barGroupW + barGroupW / 2} y={h - 6} textAnchor="middle" fontSize="10" fill="#6B7280">
                {s.month}
              </text>
            </g>
          );
        })}
        <polyline fill="none" stroke="#14B8A6" strokeWidth="2.2" points={linePoints} />
        {series.map((s, idx) => {
          const x = idx * barGroupW + barGroupW / 2;
          const y = h - 22 - (s.total / max) * (h - 36);
          return <circle key={s.month} cx={x} cy={y} r="3.5" fill="#14B8A6" />;
        })}
      </svg>
    </div>
  );
}

export function TreemapStrip({
  blocks,
}: {
  blocks: Array<{ label: string; count: number; color: string }>;
}) {
  const total = Math.max(1, blocks.reduce((s, b) => s + b.count, 0));
  return (
    <div style={{ display: "flex", borderRadius: 10, overflow: "hidden", minHeight: 110, border: "1px solid #E5E7EB" }}>
      {blocks.map((b) => {
        const flex = Math.max(1, Math.round((b.count / total) * 100));
        return (
          <div
            key={b.label}
            style={{
              flex,
              background: b.color,
              color: "#fff",
              padding: 12,
              display: "grid",
              placeItems: "center",
              textAlign: "center",
              borderRight: "1px solid rgba(255,255,255,0.25)",
            }}
          >
            <div>
              <div style={{ fontSize: 13, fontWeight: 700 }}>{b.label}</div>
              <div className="tabular-num" style={{ fontSize: 18, fontWeight: 800, marginTop: 4 }}>
                ({b.count})
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}