const PO_STAGES = [
  { key: "CHECK", label: "1. Ask Supplier" },
  { key: "ORDER", label: "2. Ordered" },
  { key: "DELIVER", label: "3. Car Delivered" },
  { key: "STORE", label: "4. Store Received" },
  { key: "PAID", label: "5. Finance & Paid" },
];

export default function PoStepper({
  status,
  hasReceipt = false,
  supplierPaid = false,
}: {
  status: string;
  hasReceipt?: boolean;
  supplierPaid?: boolean;
}) {
  let activeIdx = 0;
  if (status === "ORDERED" || status === "DELIVERY_REQUESTED") activeIdx = 1;
  else if (status === "SUPPLIER_DELIVERED") activeIdx = 2;
  else if (hasReceipt || status === "RECEIVED" || status === "PARTIALLY_RECEIVED") {
    activeIdx = supplierPaid ? 5 : 4;
  }

  const isError =
    status === "SUPPLIER_REJECTED" ||
    status === "SUPPLIER_UNAVAILABLE" ||
    status === "CANCELLED";

  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 6, margin: "10px 0" }}>
      {PO_STAGES.map((st, idx) => {
        const done = !isError && idx < activeIdx;
        const current = !isError && idx === activeIdx;
        return (
          <div
            key={st.key}
            style={{
              padding: "6px 8px",
              borderRadius: 7,
              background: isError ? "#FEE2E2" : done ? "#DCFCE7" : current ? "#DBEAFE" : "#F9FAFB",
              color: isError ? "#991B1B" : done ? "#14532D" : current ? "#1E40AF" : "#4F5B67",
              fontSize: 11,
              fontWeight: done || current ? 700 : 500,
              textAlign: "center",
              border: "1px solid #E5E7EB",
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