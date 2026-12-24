const PO_STAGES = [
  { key: "SUPPLIER_CHECK", label: "1. Ask Supplier" },
  { key: "FINANCE", label: "2. Finance Funds" },
  { key: "ORDER", label: "3. Release Order" },
  { key: "DELIVER", label: "4. Car Delivery" },
  { key: "STORE", label: "5. Store Received" },
];

function getPoStageIndex(status: string): number {
  switch (status) {
    case "DRAFT":
    case "PENDING_SUPPLIER_CHECK":
      return 0;
    case "PENDING_FINANCE":
    case "PAYMENT_UNVERIFIED":
      return 1;
    case "FUNDS_TRANSFERRED":
    case "ORDERED":
    case "DELIVERY_REQUESTED":
      return 2;
    case "SUPPLIER_DELIVERED":
    case "PARTIALLY_RECEIVED":
      return 3;
    case "RECEIVED":
      return 5;
    default:
      return -1;
  }
}

export default function PoStepper({ status }: { status: string }) {
  const activeIdx = getPoStageIndex(status);
  const isError =
    status === "SUPPLIER_REJECTED" ||
    status === "SUPPLIER_UNAVAILABLE" ||
    status === "CANCELLED" ||
    status === "PAYMENT_UNVERIFIED";

  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 6, margin: "10px 0" }}>
      {PO_STAGES.map((st, idx) => {
        const done = !isError && idx < activeIdx;
        const current = !isError && idx === activeIdx;

        const bg = isError && idx === 1 && status === "PAYMENT_UNVERIFIED"
          ? "#fee2e2"
          : isError && (status === "SUPPLIER_REJECTED" || status === "SUPPLIER_UNAVAILABLE")
          ? "#fef2f2"
          : done
          ? "#dcfce7"
          : current
          ? "#dbeafe"
          : "#f1f5f9";

        const color = isError && status === "PAYMENT_UNVERIFIED" && idx === 1
          ? "#991b1b"
          : isError && (status === "SUPPLIER_REJECTED" || status === "SUPPLIER_UNAVAILABLE")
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
              padding: "6px 8px",
              borderRadius: 7,
              background: bg,
              color,
              fontSize: 11,
              fontWeight: done || current ? 700 : 500,
              textAlign: "center",
              border: "1px solid #e2e8f0",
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