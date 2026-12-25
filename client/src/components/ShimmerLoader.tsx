export default function ShimmerLoader({ rows = 4 }: { rows?: number }) {
  return (
    <div style={{ display: "grid", gap: 12, padding: "8px 0" }}>
      <div className="shimmer-bar" style={{ height: 28, width: "38%" }} />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12 }}>
        <div className="shimmer-bar" style={{ height: 84 }} />
        <div className="shimmer-bar" style={{ height: 84 }} />
        <div className="shimmer-bar" style={{ height: 84 }} />
      </div>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="shimmer-bar" style={{ height: 42 }} />
      ))}
    </div>
  );
}