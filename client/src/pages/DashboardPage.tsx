import { useEffect, useState, type ReactNode } from "react";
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
  Package,
  ShoppingCart,
  Wrench,
} from "lucide-react";
import { apiFetch } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import StatusBadge from "../components/StatusBadge";

type DashboardTarget =
  | "requests"
  | "procurement"
  | "catalogue"
  | "assets"
  | "supplierPortal"
  | "maintenance"
  | "ledger"
  | "audit";

interface NotificationItem {
  id: string;
  title: string;
  detail: string;
  targetTab: DashboardTarget;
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
  inDelivery: number;
  awaitingAcknowledgement: number;
  totalOrders: number;
  availabilityChecks: number;
  activeOrders: number;
  pendingDispatch: number;
  completedOrders: number;
  totalOrderValue: number;
  recentOrders: Array<{
    id: string;
    poNumber: string;
    status: string;
    totalCost: number;
    acknowledged: boolean;
    paid: boolean;
    expectedDelivery: string | null;
  }>;
};
storeMetrics?: {
  readyToIssueCount: number;
  incomingDeliveriesCount: number;
  lowStockCount: number;
  totalItemsCount: number;
  openMaintenanceCount: number;
  issueQueue: Array<{
    id: string;
    requestNumber: string;
    requesterName: string;
    collegeCode: string;
    status: string;
  }>;
  incomingTrucks: Array<{
    id: string;
    poNumber: string;
    supplierName: string;
    status: string;
    vehicle: string;
    plate: string;
    driver: string;
    itemsSummary: string;
  }>;
} | null;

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
    totalItems: number;
    lowStockCount: number;
    scopedRequestsTotal: number;
    openRequestsCount: number;
    completedRequestsCount: number;
    urgentPendingCount: number;
    openPoCount: number;
    openMaintenanceCount?: number;
  };
}
  
export default function DashboardPage({
  onNavigate,
}: {
  onNavigate: (tab: DashboardTarget) => void;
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
  const isStoreKeeper = data.role === "STORE_KEEPER";

  const maxUsageVal = Math.max(
    1,
    ...(data.usageBreakdown ?? []).map((u) => u.totalIssuedValue)
  );

  const totalReqs = data.summary?.scopedRequestsTotal ?? 0;
  const completedReqs = data.summary?.completedRequestsCount ?? 0;
  const completionRate = totalReqs > 0 ? Math.round((completedReqs / totalReqs) * 100) : 0;

  const exportBtnStyle = {
    display: "inline-flex",
    alignItems: "center",
    gap: 6,
    padding: "8px 10px",
    borderRadius: 8,
    border: "1px solid #e2e8f0",
    background: "#ffffff",
    color: "#1d4ed8",
    textDecoration: "none",
    fontSize: 12,
    fontWeight: 700,
  };

  return (
    <div>
      {/* Header + Quick Actions */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 12, marginBottom: 20 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 24 }}>Welcome, {user?.fullName}</h1>
          <div style={{ color: "#475569", fontSize: 14, marginTop: 4 }}>
            Role: <code>{user?.role}</code>{" "}
            {user?.supplier
              ? `• ${user.supplier.name}`
              : user?.department
              ? `• ${user.college?.code} — ${user.department.name}`
              : user?.college
              ? `• ${user.college.name}`
              : "• University-wide"}
          </div>
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {!isSupplier && (
            <button onClick={() => onNavigate("catalogue")}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                <Package size={14} /> Browse Catalogue
              </span>
            </button>
          )}
          {(isStaff || isDeptHead) && (
            <button onClick={() => onNavigate("requests")} style={{ background: "#1d4ed8", color: "#fff", border: "none" }}>
              + New Request
            </button>
          )}
          {["ADMIN", "STORE_KEEPER"].includes(data.role) && (
            <button onClick={() => onNavigate("maintenance")} style={{ background: "#c2410c", color: "#fff", border: "none" }}>
              + Log Maintenance
            </button>
          )}
          <button onClick={load} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <RefreshCw size={14} /> Refresh
          </button>
        </div>
      </div>

      {/* Action Inbox */}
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
                className="kpi-card"
                onClick={() => onNavigate(n.targetTab)}
                style={{
                  background: n.severity === "warning" ? "#fffbeb" : "#eff6ff",
                  border: `1px solid ${n.severity === "warning" ? "#fcd34d" : "#bfdbfe"}`,
                  borderLeft: `4px solid ${n.severity === "warning" ? "#d97706" : "#2563eb"}`,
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
                <span style={{ fontSize: 12, fontWeight: 700, color: "#1d4ed8", whiteSpace: "nowrap" }}>Open →</span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* SUPPLIER DEDICATED CLICKABLE KPI CARDS */}
      {isSupplier && data.supplierMetrics && (
  <>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 14, marginBottom: 24 }}>
      <KpiCard label="Availability Checks" subtitle="Confirm stock or reject" value={data.supplierMetrics.availabilityChecks} accent="#d97706" highlight={data.supplierMetrics.availabilityChecks > 0} icon={<Bell size={18} />} onClick={() => onNavigate("supplierPortal")} />
      <KpiCard label="Active Orders" subtitle="Placed by Procurement" value={data.supplierMetrics.activeOrders} accent="#2563eb" icon={<Truck size={18} />} onClick={() => onNavigate("supplierPortal")} />
      <KpiCard label="Pending Car Dispatch" subtitle="Send vehicle & driver info" value={data.supplierMetrics.pendingDispatch} accent="#0d9488" highlight={data.supplierMetrics.pendingDispatch > 0} icon={<Package size={18} />} onClick={() => onNavigate("supplierPortal")} />
      <KpiCard label="Completed Deliveries" subtitle="Received by store" value={data.supplierMetrics.completedOrders} accent="#16a34a" icon={<CheckCircle2 size={18} />} onClick={() => onNavigate("supplierPortal")} />
      <KpiCard label="Total Order Value (ETB)" subtitle="Assigned orders" value={data.supplierMetrics.totalOrderValue} formatLocale accent="#4f46e5" icon={<ShoppingCart size={18} />} onClick={() => onNavigate("supplierPortal")} />
    </div>
    {/* Keep your existing Recent Purchase Orders table right here */}
  
 

          <section>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
              <h3 style={{ display: "flex", alignItems: "center", gap: 8, margin: 0 }}>
                <Truck size={18} color="#1d4ed8" /> Recent Purchase Orders for Your Company
              </h3>
              <button onClick={() => onNavigate("supplierPortal")} style={{ background: "#1d4ed8", color: "#fff", border: "none" }}>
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
                  <tr key={po.id} className="clickable-row" onClick={() => onNavigate("supplierPortal")}>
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
{isStoreKeeper && data.storeMetrics && (
  <>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 14, marginBottom: 24 }}>
      <KpiCard label="Ready to Issue" subtitle="Requests to hand to staff" value={data.storeMetrics.readyToIssueCount} accent="#2563eb" highlight={data.storeMetrics.readyToIssueCount > 0} icon={<ClipboardList size={18} />} onClick={() => onNavigate("requests")} />
      <KpiCard label="Incoming Trucks" subtitle="Physical deliveries to stock" value={data.storeMetrics.incomingDeliveriesCount} accent="#0d9488" highlight={data.storeMetrics.incomingDeliveriesCount > 0} icon={<Truck size={18} />} onClick={() => onNavigate("procurement")} />
      <KpiCard label="Low-Stock Alerts" subtitle="Items below minimum" value={data.storeMetrics.lowStockCount} accent="#dc2626" highlight={data.storeMetrics.lowStockCount > 0} icon={<TriangleAlert size={18} />} onClick={() => onNavigate("catalogue")} />
      <KpiCard label="Catalogue Items" subtitle="Consumables & assets" value={data.storeMetrics.totalItemsCount} accent="#4f46e5" icon={<Package size={18} />} onClick={() => onNavigate("catalogue")} />
      <KpiCard label="Open Maintenance" subtitle="Service & garage tickets" value={data.storeMetrics.openMaintenanceCount} accent="#ea580c" icon={<Wrench size={18} />} onClick={() => onNavigate("maintenance")} />
    </div>

    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", gap: 18, marginBottom: 24 }}>
      <section>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
          <h3 style={{ margin: 0 }}>Requests Waiting for Store Issue</h3>
          <button onClick={() => onNavigate("requests")}>Open Queue →</button>
        </div>
        <table>
          <thead>
            <tr><th>Req #</th><th>Requester</th><th>College</th><th>Status</th></tr>
          </thead>
          <tbody>
            {data.storeMetrics.issueQueue.map((r) => (
              <tr key={r.id} className="clickable-row" onClick={() => onNavigate("requests")}>
                <td style={{ fontWeight: 700 }}>{r.requestNumber}</td>
                <td>{r.requesterName}</td>
                <td>{r.collegeCode}</td>
                <td><StatusBadge status={r.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
          <h3 style={{ margin: 0 }}>Incoming Physical Deliveries</h3>
          <button onClick={() => onNavigate("procurement")}>Receive Goods →</button>
        </div>
        <table>
          <thead>
            <tr><th>Order #</th><th>Supplier</th><th>Car / Driver</th><th>Status</th></tr>
          </thead>
          <tbody>
            {data.storeMetrics.incomingTrucks.map((t) => (
              <tr key={t.id} className="clickable-row" onClick={() => onNavigate("procurement")}>
                <td style={{ fontWeight: 700 }}>{t.poNumber}</td>
                <td>{t.supplierName}</td>
                <td>{t.vehicle} ({t.plate}) • {t.driver}</td>
                <td><StatusBadge status={t.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  </>
)}
      {/* INTERNAL ROLES CLICKABLE KPI CARDS */}
       
      {!isSupplier && !isStoreKeeper && data.summary && (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 14, marginBottom: 20 }}>
            {isStaff ? (
              <>
                <KpiCard
                  label="My Total Requests"
                  subtitle="View request history"
                  value={data.summary.scopedRequestsTotal}
                  accent="#2563eb"
                  icon={<ClipboardList size={18} />}
                  onClick={() => onNavigate("requests")}
                />
                <KpiCard
                  label="My Open Requests"
                  subtitle="In approval or store"
                  value={data.summary.openRequestsCount}
                  accent="#d97706"
                  icon={<Bell size={18} />}
                  onClick={() => onNavigate("requests")}
                />
                <KpiCard
                  label="Completed Requests"
                  subtitle={`${completionRate}% completion rate`}
                  value={data.summary.completedRequestsCount}
                  accent="#16a34a"
                  icon={<CheckCircle2 size={18} />}
                  onClick={() => onNavigate("requests")}
                />
                <KpiCard
                  label="Assets Held by Me"
                  subtitle="Assigned equipment"
                  value={data.heldAssets?.length ?? 0}
                  accent="#4f46e5"
                  icon={<Cpu size={18} />}
                  onClick={() => onNavigate("catalogue")}
                />
              </>
            ) : isDeptHead ? (
              <>
                <KpiCard
                  label="Dept Total Requests"
                  subtitle="My department only"
                  value={data.summary.scopedRequestsTotal}
                  accent="#2563eb"
                  icon={<ClipboardList size={18} />}
                  onClick={() => onNavigate("requests")}
                />
                <KpiCard
                  label="Open Dept Requests"
                  subtitle="Review & approve"
                  value={data.summary.openRequestsCount}
                  accent="#d97706"
                  icon={<Bell size={18} />}
                  onClick={() => onNavigate("requests")}
                />
                <KpiCard
                  label="Urgent Dept Requests"
                  subtitle="Needs priority attention"
                  value={data.summary.urgentPendingCount}
                  accent="#dc2626"
                  highlight={data.summary.urgentPendingCount > 0}
                  icon={<TriangleAlert size={18} />}
                  onClick={() => onNavigate("requests")}
                />
                <KpiCard
                  label="Dept Completed"
                  subtitle={`${completionRate}% fulfilled`}
                  value={data.summary.completedRequestsCount}
                  accent="#16a34a"
                  icon={<CheckCircle2 size={18} />}
                  onClick={() => onNavigate("requests")}
                />
              </>
            ) : (
              <>
                <KpiCard
                  label="Catalogue Items"
                  subtitle="Browse consumables & assets"
                  value={data.summary.totalItems}
                  accent="#2563eb"
                  icon={<Package size={18} />}
                  onClick={() => onNavigate("catalogue")}
                />
                <KpiCard
                  label="Low-Stock Alerts"
                  subtitle="Items at or below minimum"
                  value={data.summary.lowStockCount}
                  accent="#dc2626"
                  highlight={data.summary.lowStockCount > 0}
                  icon={<TriangleAlert size={18} />}
                  onClick={() => onNavigate("catalogue")}
                />
                <KpiCard
                  label={isCollegeApprover ? "College Open Reqs" : "Open Requests"}
                  subtitle={`${completionRate}% overall completion`}
                  value={data.summary.openRequestsCount}
                  accent="#4f46e5"
                  icon={<ClipboardList size={18} />}
                  onClick={() => onNavigate("requests")}
                />
                <KpiCard
                  label="Urgent Open Reqs"
                  subtitle="High-priority requests"
                  value={data.summary.urgentPendingCount}
                  accent="#d97706"
                  highlight={data.summary.urgentPendingCount > 0}
                  icon={<Bell size={18} />}
                  onClick={() => onNavigate("requests")}
                />
                {!isCollegeApprover && (
                  <KpiCard
                    label="Active POs"
                    subtitle="Supplier orders & receiving"
                    value={data.summary.openPoCount}
                    accent="#0d9488"
                    icon={<ShoppingCart size={18} />}
                    onClick={() => onNavigate("procurement")}
                  />
                )}
                <KpiCard
                  label="Open Maintenance"
                  subtitle="Service care & garage"
                  value={data.summary.openMaintenanceCount ?? 0}
                  accent="#ea580c"
                  highlight={(data.summary.openMaintenanceCount ?? 0) > 0}
                  icon={<Wrench size={18} />}
                  onClick={() => onNavigate("maintenance")}
                />
              </>
            )}
          </div>

          {/* Fulfillment Progress Strip */}
          <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 10, padding: "12px 16px", marginBottom: 24 }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, marginBottom: 6 }}>
              <span style={{ fontWeight: 600 }}>Request Fulfillment Rate ({completedReqs} of {totalReqs} completed)</span>
              <span style={{ fontWeight: 700, color: "#1d4ed8" }}>{completionRate}%</span>
            </div>
            <div style={{ height: 8, background: "#e2e8f0", borderRadius: 999, overflow: "hidden" }}>
              <div style={{ width: `${completionRate}%`, height: "100%", background: "linear-gradient(90deg, #2563eb, #16a34a)", transition: "width 0.3s ease" }} />
            </div>
          </div>
        </>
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
                  <tr key={a.id} className="clickable-row" onClick={() => onNavigate("catalogue")}>
                    <td style={{ fontWeight: 700 }}>{a.assetTag}</td>
                    <td>{a.itemName}</td>
                    <td><code>{a.serialNumber}</code></td>
                    <td><StatusBadge status={a.condition} /></td>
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
            <button onClick={() => onNavigate("requests")} style={{ background: "#1d4ed8", color: "#fff", border: "none" }}>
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
                <tr key={r.id} className="clickable-row" onClick={() => onNavigate("requests")}>
                  <td style={{ fontWeight: 700 }}>{r.requestNumber}</td>
                  <td><StatusBadge status={r.priority} /></td>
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

      {/* LOW STOCK ALERTS (Clickable rows -> Catalogue) */}
      {!isSupplier && !isStaff && (data.lowStockItems?.length ?? 0) > 0 && (
        <section style={{ marginBottom: 26 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
            <h3 style={{ display: "flex", alignItems: "center", gap: 8, margin: 0 }}>
              <TriangleAlert size={18} color="#b91c1c" /> Low-Stock Alerts ({data.lowStockItems?.length})
            </h3>
            <button onClick={() => onNavigate("catalogue")}>View in Catalogue →</button>
          </div>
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
                <tr key={i.id} className="clickable-row" onClick={() => onNavigate("catalogue")} style={{ background: "#fef2f2" }}>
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

      {/* PO & SUPPLIER DELIVERY TRACKER (Clickable rows -> Procurement) */}
      {data.poSummary && (
        <section style={{ marginBottom: 26 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
            <h3 style={{ display: "flex", alignItems: "center", gap: 8, margin: 0 }}>
              <Truck size={18} color="#0f766e" /> Purchase Orders & Supplier Acknowledgements
            </h3>
            <button onClick={() => onNavigate("procurement")}>Manage POs →</button>
          </div>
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
                <tr key={p.id} className="clickable-row" onClick={() => onNavigate("procurement")}>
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
                  <tr key={row.id} className="clickable-row" onClick={() => onNavigate("requests")}>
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

      {/* ADMIN ONLY: Recent Security Audit Events (Clickable -> Audit Log) */}
      {user?.role === "ADMIN" && (data.recentAudits?.length ?? 0) > 0 && (
        <section>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
            <h3 style={{ display: "flex", alignItems: "center", gap: 8, margin: 0 }}>
              <ShieldAlert size={18} color="#475569" /> Recent Security & System Events
            </h3>
            <button onClick={() => onNavigate("audit")}>Full Audit Log →</button>
          </div>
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
                <tr key={a.id} className="clickable-row" onClick={() => onNavigate("audit")}>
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
  subtitle,
  value,
  accent,
  icon,
  highlight,
  formatLocale,
  onClick,
}: {
  label: string;
  subtitle: string;
  value: number;
  accent: string;
  icon: ReactNode;
  highlight?: boolean;
  formatLocale?: boolean;
  onClick?: () => void;
}) {
  return (
    <div
      className="kpi-card"
      onClick={onClick}
      style={{
        border: `1px solid ${highlight ? "#fca5a5" : "#e2e8f0"}`,
        borderTop: `4px solid ${accent}`,
        background: highlight ? "#fef2f2" : "#ffffff",
        borderRadius: 12,
        padding: 16,
        cursor: onClick ? "pointer" : "default",
        boxShadow: "0 2px 6px rgba(15, 23, 42, 0.04)",
        display: "grid",
        gap: 8,
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: "#475569" }}>{label}</span>
        <span
          style={{
            width: 34,
            height: 34,
            borderRadius: 8,
            background: `${accent}18`,
            color: accent,
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {icon}
        </span>
      </div>
 
      <div style={{ fontSize: 28, fontWeight: 800, color: highlight ? "#b91c1c" : "#0f172a", lineHeight: 1.1 }}>
        {formatLocale ? value.toLocaleString() : value}
      </div>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12, color: "#64748b" }}>
        <span>{subtitle}</span>
        {onClick && <span style={{ color: accent, fontWeight: 700 }}>Open →</span>}
      </div>
    </div>
  );
}

 