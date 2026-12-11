import { useEffect, useState } from "react";
import {
  Bell,
  TriangleAlert,
  Download,
  CheckCircle2,
  RefreshCw,
  Truck,
  ShieldAlert,
  Cpu,
  ClipboardList,
} from "lucide-react";
import { apiFetch } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import StatusBadge from "../components/StatusBadge";

interface NotificationItem {
  id: string;
  title: string;
  detail: string;
  targetTab: "requests" | "procurement" | "catalogue" | "assets" | "supplierPortal";
  severity: "info" | "warning";
}

interface LowStockItem {
  id: string;
  sku: string;
  name: string;
  unit: string;
  currentStock: number;
  reorderLevel: number;
  categoryName: string;
}

interface UsageRow {
  id: string;
  code: string;
  name: string;
  totalRequests: number;
  completedRequests: number;
  totalUnitsIssued: number;
  totalIssuedValue: number;
}

interface DashboardResponse {
  role: string;
  notifications: NotificationItem[];
  supplierMetrics?: {
    totalOrders: number;
    awaitingAcknowledgement: number;
    inDelivery: number;
    completedOrders: number;
    totalOrderValue: number;
    recentOrders: Array<{
      id: string;
      poNumber: string;
      status: string;
      totalCost: number;
      acknowledged: boolean;
      expectedDelivery: string | null;
    }>;
  };
  lowStockItems?: LowStockItem[];
  usageBreakdown?: UsageRow[];
  heldAssets?: Array<{
    id: string;
    assetTag: string;
    serialNumber: string;
    condition: string;
    itemName: string;
  }>;
  recentRequests?: Array<{
    id: string;
    requestNumber: string;
    purpose: string;
    priority: string;
    status: string;
    totalEstimatedCost: number;
    departmentName: string;
    requesterName: string;
    submittedAt: string;
  }>;
  poSummary?: {
    openCount: number;
    acknowledgedCount: number;
    recentOrders: Array<{
      id: string;
      poNumber: string;
      supplierName: string;
      status: string;
      totalCost: number;
      acknowledged: boolean;
      expectedDelivery: string | null;
    }>;
  } | null;
  recentAudits?: Array<{
    id: string;
    action: string;
    entityType: string;
    actor: string;
    createdAt: string;
  }>;
  summary?: {
    openMaintenanceCount?: number;
    totalItems: number;
    lowStockCount: number;
    scopedRequestsTotal: number;
    openRequestsCount: number;
    completedRequestsCount: number;
    urgentPendingCount: number;
    openPoCount: number;
  };
}
 
export default function DashboardPage({
  onNavigate,
}: {
  onNavigate: (tab: "requests" | "procurement" | "catalogue" | "assets" | "supplierPortal" | "maintenance") => void
}) {
   
  const { user } = useAuth();
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = async () => {
    setErr(null);
    try {
      const res = await apiFetch<DashboardResponse>("/api/reports/dashboard");
      setData(res);
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Failed to load dashboard");
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (err) return <p style={{ color: "#991b1b" }}>{err}</p>;
  if (!data) return <p>Loading your dashboard...</p>;

  const isSupplier = data.role === "SUPPLIER";
  const isStaff = data.role === "STAFF";
  const isDeptHead = data.role === "DEPT_HEAD";
  const isCollegeApprover = data.role === "COLLEGE_APPROVER";

  const maxUsageVal = Math.max(
    1,
    ...(data.usageBreakdown ?? []).map((u) => u.totalIssuedValue)
  );

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18 }}>
        <div>
          <h1 style={{ margin: 0 }}>Welcome, {user?.fullName}</h1>
          <div style={{ color: "#475569", fontSize: 14, marginTop: 4 }}>
            Role: <strong>{user?.role}</strong>{" "}
            {user?.supplier
              ? `(${user.supplier.name})`
              : user?.department
              ? `(${user.college?.code} — ${user.department.name})`
              : user?.college
              ? `(${user.college.name})`
              : "(University-wide)"}
          </div>
        </div>
        <button onClick={() => onNavigate("catalogue")} style={{ cursor: "pointer", background: "#1d4ed8", color: "#fff", border: "none" }}>
  Catalogue
</button>

<button onClick={() => onNavigate("requests")} style={{ cursor: "pointer", background: "#1d4ed8", color: "#fff", border: "none" }}>
  Requests
</button>

<button onClick={() => onNavigate("procurement")} style={{ cursor: "pointer", background: "#1d4ed8", color: "#fff", border: "none" }}>
  Procurement
</button>
        <button onClick={load} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      {/* Action Inbox (Shown for every role) */}
      <section style={{ marginBottom: 24 }}>
        <h3 style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
          <Bell size={18} color="#d97706" /> Action Inbox & Notifications ({data.notifications.length})
        </h3>
        {data.notifications.length === 0 ? (
          <div style={{ background: "#f0fdf4", border: "1px solid #bbf7d0", padding: 14, borderRadius: 10, display: "flex", alignItems: "center", gap: 8, color: "#166534" }}>
            <CheckCircle2 size={18} /> You are all caught up! No pending actions waiting on you.
          </div>
        ) : (
          <div style={{ display: "grid", gap: 8 }}>
            {data.notifications.map((n) => (
              <div
                key={n.id}
                onClick={() => onNavigate(n.targetTab)} //
                style={{
                  background: n.severity === "warning" ? "#fffbeb" : "#eff6ff",
                  border: `1px solid ${n.severity === "warning" ? "#fcd34d" : "#bfdbfe"}`,
                  padding: "12px 14px",
                  borderRadius: 10,
                  cursor: "pointer",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <div>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>{n.title}</div>
                  <div style={{ fontSize: 13, color: "#475569", marginTop: 2 }}>{n.detail}</div>
                </div>
                <span style={{ fontSize: 12, fontWeight: 600, color: "#1d4ed8" }}>Open →</span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* SUPPLIER DEDICATED DASHBOARD */}
      {isSupplier && data.supplierMetrics && (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 12, marginBottom: 24 }}>
            <KpiCard label="Assigned POs" value={data.supplierMetrics.totalOrders} />
            <KpiCard label="Needs Confirmation" value={data.supplierMetrics.awaitingAcknowledgement} highlight={data.supplierMetrics.awaitingAcknowledgement > 0} />
            <KpiCard label="In Delivery" value={data.supplierMetrics.inDelivery} />
            <KpiCard label="Completed Deliveries" value={data.supplierMetrics.completedOrders} />
            <KpiCard label="Total PO Value (ETB)" value={data.supplierMetrics.totalOrderValue} formatLocale />
          </div>

          <section>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
              <h3 style={{ display: "flex", alignItems: "center", gap: 8, margin: 0 }}>
                <Truck size={18} color="#1d4ed8" /> Recent Purchase Orders for Your Company
              </h3>
              <button onClick={() => onNavigate("supplierPortal")} style={{ cursor: "pointer", background: "#1d4ed8", color: "#fff", border: "none" }}> // 
                Open Supplier Portal →
              </button>
            </div>
            <table>
              <thead>
                <tr>
                  <th>PO #</th>
                  <th>Status</th>
                  <th>Total Cost</th>
                  <th>Confirmed by You</th>
                  <th>ETA</th>
                </tr>
              </thead>
              <tbody>
                {data.supplierMetrics.recentOrders.map((po) => (
                  <tr key={po.id}>
                    <td style={{ fontWeight: 700 }}>{po.poNumber}</td>
                    <td><StatusBadge status={po.status} /></td>
                    <td>{po.totalCost.toLocaleString()} ETB</td>
                    <td>{po.acknowledged ? "✓ Confirmed" : "Pending"}</td>
                    <td>{po.expectedDelivery ? new Date(po.expectedDelivery).toLocaleDateString() : "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      )}

      {/* INTERNAL ROLES KPI CARDS */}
      {!isSupplier && data.summary && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(165px, 1fr))", gap: 12, marginBottom: 24 }}>
          {isStaff ? (
            <>
              <KpiCard label="My Total Requests" value={data.summary.scopedRequestsTotal} />
              <KpiCard label="My Open Requests" value={data.summary.openRequestsCount} />
              <KpiCard label="Completed Requests" value={data.summary.completedRequestsCount} />
              <KpiCard label="Assets Held by Me" value={data.heldAssets?.length ?? 0} />
            </>
          ) : isDeptHead ? (
            <>
              <KpiCard label="Dept Total Requests" value={data.summary.scopedRequestsTotal} />
              <KpiCard label="Open Dept Requests" value={data.summary.openRequestsCount} />
              <KpiCard label="Urgent Dept Requests" value={data.summary.urgentPendingCount} highlight={data.summary.urgentPendingCount > 0} />
              <KpiCard label="Dept Completed" value={data.summary.completedRequestsCount} />
            </>
          ) : (
            <>
              <KpiCard label="Catalogue Items" value={data.summary.totalItems} />
              <KpiCard label="Low-Stock Alerts" value={data.summary.lowStockCount} highlight={data.summary.lowStockCount > 0} />
              <KpiCard label={isCollegeApprover ? "College Open Reqs" : "Open Requests"} value={data.summary.openRequestsCount} />
              <KpiCard label="Urgent Open Reqs" value={data.summary.urgentPendingCount} highlight={data.summary.urgentPendingCount > 0} />
              <KpiCard label="Active POs" value={data.summary.openPoCount} />
              <KpiCard label="Open Maintenance" value={data.summary.openMaintenanceCount ?? 0} onClick={() => onNavigate("maintenance")} />
            </>
          )}
        </div>
      )}

      {/* STAFF: Equipment Currently Held by Me */}
      {isStaff && (
        <section style={{ marginBottom: 24 }}>
          <h3 style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Cpu size={18} color="#1d4ed8" /> Equipment Currently Assigned to Me ({data.heldAssets?.length ?? 0})
          </h3>
          {(data.heldAssets?.length ?? 0) === 0 ? (
            <p style={{ color: "#64748b", fontSize: 14 }}>You currently hold no university assets.</p>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Asset Tag</th>
                  <th>Equipment</th>
                  <th>Serial #</th>
                  <th>Condition</th>
                </tr>
              </thead>
              <tbody>
                {data.heldAssets?.map((a) => (
                  <tr key={a.id}>
                    <td style={{ fontWeight: 700 }}>{a.assetTag}</td>
                    <td>{a.itemName}</td>
                    <td><code>{a.serialNumber}</code></td>
                    <td>{a.condition}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}

      {/* STAFF / DEPT_HEAD / COLLEGE_APPROVER: Scoped Recent Requests */}
      {!isSupplier && (isStaff || isDeptHead || isCollegeApprover) && (
        <section style={{ marginBottom: 24 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
            <h3 style={{ display: "flex", alignItems: "center", gap: 8, margin: 0 }}>
              <ClipboardList size={18} color="#1d4ed8" />{" "}
              {isDeptHead
                ? "Recent Requests in My Department"
                : isCollegeApprover
                ? "Recent Requests in My College"
                : "My Recent Requests"}
            </h3>
            <button onClick={() => onNavigate("requests")} style={{ cursor: "pointer", background: "#1d4ed8", color: "#fff", border: "none" }} >
              Open Requests →
            </button>
          </div>
          <table>
            <thead>
              <tr>
                <th>Req #</th>
                <th>Priority</th>
                <th>Requester</th>
                <th>Purpose</th>
                <th>Est. Cost</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {(data.recentRequests ?? []).map((r) => (
                <tr key={r.id}>
                  <td style={{ fontWeight: 700 }}>{r.requestNumber}</td>
                  <td><code>{r.priority}</code></td>
                  <td>{r.requesterName}</td>
                  <td>{r.purpose}</td>
                  <td>{r.totalEstimatedCost.toLocaleString()} ETB</td>
                  <td><StatusBadge status={r.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {/* LOW STOCK ALERTS (Store Keeper, Admin, Procurement, Approvers) */}
      {!isSupplier && !isStaff && (data.lowStockItems?.length ?? 0) > 0 && (
        <section style={{ marginBottom: 26 }}>
          <h3 style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <TriangleAlert onClick={() => onNavigate("catalogue")} style={{ cursor: "pointer" }} size={18} color="#b91c1c" /> Low-Stock Alerts ({data.lowStockItems?.length})
          </h3>
          <table>
            <thead>
              <tr>
                <th>SKU</th>
                <th>Item</th>
                <th>Category</th>
                <th>Current Stock</th>
                <th>Reorder Level</th>
              </tr>
            </thead>
            <tbody>
              {data.lowStockItems?.map((i) => (
                <tr key={i.id} style={{ background: "#fef2f2" }}>
                  <td><code>{i.sku}</code></td>
                  <td style={{ fontWeight: 600 }}>{i.name}</td>
                  <td>{i.categoryName}</td>
                  <td style={{ fontWeight: 700, color: "#b91c1c" }}>{i.currentStock} {i.unit}</td>
                  <td>{i.reorderLevel} {i.unit}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
 
      {/* PO & SUPPLIER DELIVERY TRACKER (Procurement / Store / Admin / Univ Approver) */}
      {data.poSummary && (
        <section style={{ marginBottom: 26 }}>
          <h3 style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Truck onClick={() => onNavigate("procurement")} style={{ cursor: "pointer" }} size={18} color="#0f766e" /> Purchase Orders & Supplier Acknowledgements
          </h3>
          <table>
            <thead>
              <tr>
                <th>PO #</th>
                <th>Supplier</th>
                <th>Status</th>
                <th>Vendor Confirmed</th>
                <th>Delivery ETA</th>
                <th>Total Cost</th>
              </tr>
            </thead>
            <tbody>
              {data.poSummary.recentOrders.map((p) => (
                <tr key={p.id}>
                  <td style={{ fontWeight: 700 }}>{p.poNumber}</td>
                  <td>{p.supplierName}</td>
                  <td><StatusBadge status={p.status} /></td>
                  <td>{p.acknowledged ? "✓ Confirmed" : "Awaiting Vendor"}</td>
                  <td>{p.expectedDelivery ? new Date(p.expectedDelivery).toLocaleDateString() : "-"}</td>
                  <td>{p.totalCost.toLocaleString()} ETB</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {/* SCOPED USAGE SUMMARY & EXPORTS */}
      {!isSupplier && !isStaff && (data.usageBreakdown?.length ?? 0) > 0 && (
        <section style={{ marginBottom: 26 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 10 }}>
            <h3 style={{ margin: 0 }}>
              {isDeptHead
                ? "My Department Usage Summary"
                : isCollegeApprover
                ? "Department Usage in My College"
                : "Usage Summary by College (3 Colleges)"}
            </h3>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <a href="/api/reports/export/stock.csv" style={exportBtnStyle}>
                <Download size={14} /> Stock CSV
              </a>
              <a href="/api/reports/export/usage-by-college.csv" style={exportBtnStyle}>
                <Download size={14} /> Usage CSV
              </a>
              {user?.role === "ADMIN" && (
                <a href="/api/reports/backup" style={{ ...exportBtnStyle, background: "#0f172a", color: "#fff", borderColor: "#0f172a" }}>
                  <Download size={14} /> Full JSON Backup
                </a>
              )}
            </div>
          </div>

          <table>
            <thead>
              <tr>
                <th>Code</th>
                <th>Name</th>
                <th>Total Reqs</th>
                <th>Completed</th>
                <th>Units Issued</th>
                <th>Value Issued & Share</th>
              </tr>
            </thead>
            <tbody>
              {data.usageBreakdown?.map((row) => {
                const pct = Math.round((row.totalIssuedValue / maxUsageVal) * 100);
                return (
                  <tr key={row.id}>
                    <td style={{ fontWeight: 700 }}>{row.code}</td>
                    <td>{row.name}</td>
                    <td>{row.totalRequests}</td>
                    <td>{row.completedRequests}</td>
                    <td>{row.totalUnitsIssued}</td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{row.totalIssuedValue.toLocaleString()} ETB</div>
                      <div style={{ height: 6, background: "#e2e8f0", borderRadius: 999, marginTop: 4, overflow: "hidden" }}>
                        <div style={{ width: `${pct}%`, height: "100%", background: "#2563eb" }} />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      )}

      {/* ADMIN ONLY: Recent Security Audit Events */}
      {user?.role === "ADMIN" && (data.recentAudits?.length ?? 0) > 0 && (
        <section>
          <h3 style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <ShieldAlert size={18} color="#475569" /> Recent Security & System Events
          </h3>
          <table>
            <thead>
              <tr>
                <th>Time</th>
                <th>Actor</th>
                <th>Action</th>
                <th>Entity</th>
              </tr>
            </thead>
            <tbody>
              {data.recentAudits?.map((a) => (
                <tr key={a.id}>
                  <td>{new Date(a.createdAt).toLocaleString()}</td>
                  <td>{a.actor}</td>
                  <td><code>{a.action}</code></td>
                  <td>{a.entityType}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}

function KpiCard({


  label,
  value,
  highlight,
  formatLocale,
  onClick ,
}: {
  label: string;
  value: number;
  highlight?: boolean;
  formatLocale?: boolean;
  onClick?: () => void;

}) {
  return (
    
    <div
  onClick={onClick}
  style={{
    border: `1px solid ${highlight ? "#fca5a5" : "#e2e8f0"}`,
    background: highlight ? "#fef2f2" : "#f8fafc",
    borderRadius: 10,
    padding: 14,
    cursor: onClick ? "pointer" : "default",
    
  }}
>
      <div style={{ fontSize: 12, color: "#64748b" }}>{label}</div>
      <div style={{ fontSize: 24, fontWeight: 700, color: highlight ? "#b91c1c" : "#0f172a", marginTop: 4 }}>
        {formatLocale ? value.toLocaleString() : value}
      </div>
      
    </div>
    
  );
}
 
const exportBtnStyle: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
  padding: "6px 12px",
  borderRadius: 8,
  border: "1px solid #cbd5e1",
  background: "#fff",
  color: "#0f172a",
  textDecoration: "none",
  fontSize: 13,
  fontWeight: 500,
};