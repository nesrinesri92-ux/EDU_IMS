const STYLE_MAP: Record<string, { bg: string; fg: string; border: string; label?: string }> = {
  PENDING_DEPT_HEAD: { bg: "#fef3c7", fg: "#92400e", border: "#fde68a", label: "Pending Dept Head" },
  PENDING_COLLEGE: { bg: "#fef3c7", fg: "#92400e", border: "#fde68a", label: "Pending College" },
  PENDING_UNIVERSITY: { bg: "#fef3c7", fg: "#92400e", border: "#fde68a", label: "Pending University" },
  CHANGES_REQUESTED: { bg: "#ffedd5", fg: "#9a3412", border: "#fed7aa", label: "Changes Requested" },
  APPROVED_FOR_STORE: { bg: "#dbeafe", fg: "#1e40af", border: "#bfdbfe", label: "Approved for Store" },
  PARTIALLY_ISSUED: { bg: "#e0e7ff", fg: "#3730a3", border: "#c7d2fe", label: "Partially Issued" },
  AWAITING_PROCUREMENT: { bg: "#f3e8ff", fg: "#6b21a8", border: "#e9d5ff", label: "Awaiting Procurement" },
  READY_FOR_ISSUE: { bg: "#cffafe", fg: "#155e75", border: "#a5f3fc", label: "Ready for Issue" },
  ISSUED_PENDING_CONFIRMATION: { bg: "#dbeafe", fg: "#1e3a8a", border: "#bfdbfe", label: "Confirm Receipt" },
  COMPLETED: { bg: "#dcfce7", fg: "#166534", border: "#bbf7d0", label: "Completed" },
  REJECTED: { bg: "#fee2e2", fg: "#991b1b", border: "#fecaca", label: "Rejected" },
  CANCELLED: { bg: "#f1f5f9", fg: "#475569", border: "#cbd5e1", label: "Cancelled" },
  AVAILABLE: { bg: "#dcfce7", fg: "#166534", border: "#bbf7d0", label: "Available" },
  ISSUED: { bg: "#dbeafe", fg: "#1e40af", border: "#bfdbfe", label: "Issued" },
  MAINTENANCE: { bg: "#ffedd5", fg: "#9a3412", border: "#fed7aa", label: "Maintenance" },
  RETIRED: { bg: "#f1f5f9", fg: "#475569", border: "#cbd5e1", label: "Retired" },
  DRAFT: { bg: "#f1f5f9", fg: "#475569", border: "#cbd5e1", label: "Draft" },
  ORDERED: { bg: "#dbeafe", fg: "#1e40af", border: "#bfdbfe", label: "Ordered" },
  PARTIALLY_RECEIVED: { bg: "#e0e7ff", fg: "#3730a3", border: "#c7d2fe", label: "Partially Received" },
  RECEIVED: { bg: "#dcfce7", fg: "#166534", border: "#bbf7d0", label: "Received" },
  OPEN: { bg: "#fef3c7", fg: "#92400e", border: "#fde68a", label: "Open" },
  IN_PROGRESS: { bg: "#dbeafe", fg: "#1e40af", border: "#bfdbfe", label: "In Progress" },
  URGENT: { bg: "#fee2e2", fg: "#991b1b", border: "#fecaca", label: "URGENT" },
  NORMAL: { bg: "#f1f5f9", fg: "#334155", border: "#cbd5e1", label: "Normal" },
  LOW: { bg: "#f8fafc", fg: "#64748b", border: "#e2e8f0", label: "Low" },
  PENDING_FINANCE: { bg: "#fef3c7", fg: "#92400e", border: "#fde68a", label: "Pending Finance" },
FUNDS_TRANSFERRED: { bg: "#dcfce7", fg: "#166534", border: "#bbf7d0", label: "Funds Transferred" },
SUPPLIER_REJECTED: { bg: "#fee2e2", fg: "#991b1b", border: "#fecaca", label: "Supplier Rejected" },
PAYMENT_AND_DRIVER: { bg: "#e0e7ff", fg: "#3730a3", border: "#c7d2fe", label: "Payment & Driver" },
PENDING_SUPPLIER_CHECK: { bg: "#ffedd5", fg: "#9a3412", border: "#fed7aa", label: "Supplier Check" },
 SUPPLIER_DELIVERED: { bg: "#cffafe", fg: "#155e75", border: "#a5f3fc", label: "Supplier Delivered" }, 

IN_REPAIR: { bg: "#fef3c7", fg: "#92400e", border: "#fde68a", label: "In Repair" },
FIXED: { bg: "#cffafe", fg: "#155e75", border: "#a5f3fc", label: "Fixed" },
RETURNED: { bg: "#dcfce7", fg: "#166534", border: "#bbf7d0", label: "Returned" },
};
  
export default function StatusBadge({ status }: { status: string }) {
  const s = STYLE_MAP[status] ?? {
    bg: "#f1f5f9",
    fg: "#334155",
    border: "#cbd5e1",
    label: status.replaceAll("_", " "),
  };

  return (
    <span
      style={{
        display: "inline-block",
        padding: "3px 10px",
        borderRadius: 999,
        fontSize: 11,
        fontWeight: 700,
        background: s.bg,
        color: s.fg,
        border: `1px solid ${s.border}`,
        whiteSpace: "nowrap",
      }}
    >
      {s.label ?? status}
    </span>
  );
}
