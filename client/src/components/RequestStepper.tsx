const STAGES = [
  { key: "SUBMITTED", label: "1. Submitted" },
  { key: "DEPT", label: "2. Dept Head" },
  { key: "COLLEGE", label: "3. College" },
  { key: "UNIVERSITY", label: "4. University" },
  { key: "STORE", label: "5. Store & Done" },
];

function getActiveIndex(status: string): number {
  switch (status) {
    case "CHANGES_REQUESTED":
      return 0;
    case "PENDING_DEPT_HEAD":
      return 1;
    case "PENDING_COLLEGE":
      return 2;
    case "PENDING_UNIVERSITY":
      return 3;
    case "APPROVED_FOR_STORE":
    case "PARTIALLY_ISSUED":
    case "AWAITING_PROCUREMENT":
    case "READY_FOR_ISSUE":
    case "ISSUED_PENDING_CONFIRMATION":
      return 4;
    case "COMPLETED":
      return 5;
    default:
      return -1;
  }
}

export default function RequestStepper({ status }: { status: string }) {
  const activeIdx = getActiveIndex(status);
  const isTerminalBad = status === "REJECTED" || status === "CANCELLED";

  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 8, margin: "14px 0 18px" }}>
      {STAGES.map((st, idx) => {
        const done = !isTerminalBad && idx < activeIdx;
        const current = !isTerminalBad && idx === activeIdx;

        const bg = isTerminalBad
          ? "#fef2f2"
          : done
          ? "#dcfce7"
          : current
          ? "#dbeafe"
          : "#f1f5f9";
        const border = isTerminalBad
          ? "#fecaca"
          : done
          ? "#86efac"
          : current
          ? "#60a5fa"
          : "#e2e8f0";
        const color = isTerminalBad
          ? "#991b1b"
          : done
          ? "#166534"
          : current
          ? "#1e40af"
          : "#64748b";

        return (
          <div
            key={st.key}
            style={{
              padding: "8px 10px",
              borderRadius: 8,
              border: `1px solid ${border}`,
              background: bg,
              color,
              fontSize: 12,
              fontWeight: current || done ? 700 : 500,
              textAlign: "center",
            }}
          >
            {done ? "✓ " : ""}
            {st.label}
          </div>
        );
      })}
    </div>
  );
}