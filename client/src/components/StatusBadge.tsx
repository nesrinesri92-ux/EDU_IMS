 import {useEffect, useRef, useState} from "react";
const STYLE_MAP: Record<string, { bg: string; fg: string; border: string; dot: string; label: string }> = {
  // Pending Approvals — Yellow #F1C40F
  PENDING_DEPT_HEAD: { bg: "#FEF9C3", fg: "#713F12", border: "#F1C40F", dot: "#F1C40F", label: "Pending Dept Head" },
  PENDING_COLLEGE: { bg: "#FEF9C3", fg: "#713F12", border: "#F1C40F", dot: "#F1C40F", label: "Pending College" },
  PENDING_UNIVERSITY: { bg: "#FEF9C3", fg: "#713F12", border: "#F1C40F", dot: "#F1C40F", label: "Pending University" },
  PENDING_ADMIN_PURCHASE: { bg: "#FEF9C3", fg: "#713F12", border: "#F1C40F", dot: "#F1C40F", label: "Ask Admin Purchase" },

  // Store & Fulfilled — Green #2ECC71 / Dark Green #1E8449
  APPROVED_FOR_STORE: { bg: "#DCFCE7", fg: "#14532D", border: "#2ECC71", dot: "#2ECC71", label: "Approved for Store" },
  ADMIN_APPROVED_FOR_PO: { bg: "#DCFCE7", fg: "#14532D", border: "#2ECC71", dot: "#2ECC71", label: "Admin Approved PO" },
  READY_FOR_ISSUE: { bg: "#DCFCE7", fg: "#14532D", border: "#2ECC71", dot: "#2ECC71", label: "Ready for Issue" },
  ISSUED_PENDING_CONFIRMATION: { bg: "#DBEAFE", fg: "#1E3A8A", border: "#1A73E8", dot: "#1A73E8", label: "Confirm Receipt" },
  COMPLETED: { bg: "#1E8449", fg: "#FFFFFF", border: "#1E8449", dot: "#2ECC71", label: "Completed" },

  // Attention / Procurement — Orange #E67E22
  CHANGES_REQUESTED: { bg: "#FFEDD5", fg: "#7C2D12", border: "#E67E22", dot: "#E67E22", label: "Changes Requested" },
  AWAITING_PROCUREMENT: { bg: "#FFEDD5", fg: "#7C2D12", border: "#E67E22", dot: "#E67E22", label: "Awaiting Procurement" },
  PARTIALLY_ISSUED: { bg: "#FFEDD5", fg: "#7C2D12", border: "#E67E22", dot: "#E67E22", label: "Partially Issued" },
  PENDING_SUPPLIER_CHECK: { bg: "#FFEDD5", fg: "#7C2D12", border: "#E67E22", dot: "#E67E22", label: "Supplier Check" },

  // Finance — Blue #1A73E8 & Teal #1ABC9C
  PENDING_FINANCE: { bg: "#DBEAFE", fg: "#1E3A8A", border: "#1A73E8", dot: "#1A73E8", label: "Pending Finance" },
  FUNDS_TRANSFERRED: { bg: "#CCFBF1", fg: "#115E59", border: "#1ABC9C", dot: "#1ABC9C", label: "Funds Transferred" },
  PAYMENT_AND_DRIVER: { bg: "#DBEAFE", fg: "#1E3A8A", border: "#1A73E8", dot: "#1A73E8", label: "Payment & Driver" },

  // Supplier / Ordered — Purple #9B59B6 & Green #2ECC71
  ORDERED: { bg: "#F3E8FF", fg: "#581C87", border: "#9B59B6", dot: "#9B59B6", label: "Ordered" },
  DELIVERY_REQUESTED: { bg: "#F3E8FF", fg: "#581C87", border: "#9B59B6", dot: "#9B59B6", label: "Delivery Requested" },
  PARTIALLY_RECEIVED: { bg: "#F3E8FF", fg: "#581C87", border: "#9B59B6", dot: "#9B59B6", label: "Partially Received" },
  SUPPLIER_DELIVERED: { bg: "#DCFCE7", fg: "#14532D", border: "#2ECC71", dot: "#2ECC71", label: "Delivered" },
  RECEIVED: { bg: "#1E8449", fg: "#FFFFFF", border: "#1E8449", dot: "#2ECC71", label: "Received" },

  // Rejected / Error — Red #E74C3C
  REJECTED: { bg: "#FEE2E2", fg: "#7F1D1D", border: "#E74C3C", dot: "#E74C3C", label: "Rejected" },
  PAYMENT_UNVERIFIED: { bg: "#FEE2E2", fg: "#7F1D1D", border: "#E74C3C", dot: "#E74C3C", label: "Payment Unverified" },
  SUPPLIER_UNAVAILABLE: { bg: "#FEE2E2", fg: "#7F1D1D", border: "#E74C3C", dot: "#E74C3C", label: "Supplier Unavailable" },
  SUPPLIER_REJECTED: { bg: "#FEE2E2", fg: "#7F1D1D", border: "#E74C3C", dot: "#E74C3C", label: "Supplier Rejected" },
  CANCELLED: { bg: "#E5E7EB", fg: "#4F5B67", border: "#D1D5DB", dot: "#4F5B67", label: "Cancelled" },
  DRAFT: { bg: "#E5E7EB", fg: "#4F5B67", border: "#D1D5DB", dot: "#4F5B67", label: "Draft" },

  // Assets & Maintenance
  AVAILABLE: { bg: "#DCFCE7", fg: "#14532D", border: "#2ECC71", dot: "#2ECC71", label: "Available" },
  ISSUED: { bg: "#DBEAFE", fg: "#1E3A8A", border: "#1A73E8", dot: "#1A73E8", label: "Issued" },
  MAINTENANCE: { bg: "#FFEDD5", fg: "#7C2D12", border: "#E67E22", dot: "#E67E22", label: "Maintenance" },
  RETIRED: { bg: "#E5E7EB", fg: "#4F5B67", border: "#D1D5DB", dot: "#4F5B67", label: "Retired" },
  OPEN: { bg: "#FEF9C3", fg: "#713F12", border: "#F1C40F", dot: "#F1C40F", label: "Open" },
  IN_PROGRESS: { bg: "#DBEAFE", fg: "#1E3A8A", border: "#1A73E8", dot: "#1A73E8", label: "In Progress" },
  IN_REPAIR: { bg: "#FFEDD5", fg: "#7C2D12", border: "#E67E22", dot: "#E67E22", label: "In Repair" },
  FIXED: { bg: "#CCFBF1", fg: "#115E59", border: "#1ABC9C", dot: "#1ABC9C", label: "Fixed" },
  RETURNED: { bg: "#1E8449", fg: "#FFFFFF", border: "#1E8449", dot: "#2ECC71", label: "Returned" },

  // Priority
  URGENT: { bg: "#FEE2E2", fg: "#7F1D1D", border: "#E74C3C", dot: "#E74C3C", label: "URGENT" },
  NORMAL: { bg: "#E5E7EB", fg: "#374151", border: "#D1D5DB", dot: "#4F5B67", label: "Normal" },
  LOW: { bg: "#F9FAFB", fg: "#6B7280", border: "#E5E7EB", dot: "#6B7280", label: "Low" },
};

 
// ...keep STYLE_MAP unchanged...

export default function StatusBadge({ status }: { status: string }) {
  const prevStatus = useRef(status);
  const [pulsing, setPulsing] = useState(false);

  useEffect(() => {
    if (prevStatus.current !== status) {
      prevStatus.current = status;
      setPulsing(true);
      const t = window.setTimeout(() => setPulsing(false), 200);
      return () => window.clearTimeout(t);
    }
  }, [status]);

  const s = STYLE_MAP[status] ?? {
    bg: "#E5E7EB",
    fg: "#374151",
    border: "#D1D5DB",
    dot: "#4F5B67",
    label: status.replaceAll("_", " "),
  };

  return (
    <span
      className={`status-chip ${pulsing ? "status-chip-pulse" : ""}`}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        padding: "3px 10px",
        borderRadius: 999,
        fontSize: 12,
        fontWeight: 600,
        background: s.bg,
        color: s.fg,
        border: `1px solid ${s.border}`,
        whiteSpace: "nowrap",
      }}
    >
      <span style={{ width: 7, height: 7, borderRadius: "50%", background: s.dot, flexShrink: 0 }} />
      {s.label}
    </span>
  );
}

  