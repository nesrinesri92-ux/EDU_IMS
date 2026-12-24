import { useEffect, useState, type ReactNode } from "react";
import {
  Bell, TriangleAlert, Download, CheckCircle2, RefreshCw, Truck,
  ShieldAlert, Cpu, ClipboardList, Package, ShoppingCart, Wrench, Users, Building2,
} from "lucide-react";
import { apiFetch } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import StatusBadge from "../components/StatusBadge";
import { CoeEmblem, EduOfficialCrest } from "../components/EduEmblems";

type DashboardTarget =
  | "requests" | "procurement" | "catalogue" | "assets"
  | "supplierPortal" | "maintenance" | "finance" | "ledger" | "users" | "org" | "audit";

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
  adminMetrics?: {
    totalUsers: number;
    activeUsers: number;
    lockedUsers: number;
    totalColleges: number;
    totalDepartments: number;
    totalAuditEvents: number;
  };
  storeMetrics?: {
    totalItems: number;
    lowStockCount: number;
    requestsToIssueCount: number;
    incomingDeliveriesCount: number;
    openMaintenanceCount: number;
    incomingTrucks: Array<{
      id: string;
      poNumber: string;
      supplierName: string;
      status: string;
      carInfo: string | null;
      driverName: string | null;
      itemsSummary: string;
    }>;
  };
  financeMetrics?: {
    pendingTransfersCount: number;
    unpaidAlertsCount: number;
    totalAllocated: number;
    totalSpent: number;
    totalRemaining: number;
    collegeBudgets: Array<{
      id: string;
      code: string;
      name: string;
      allocatedBudget: number;
      spentBudget: number;
    }>;
    pendingOrders: Array<{
      id: string;
      poNumber: string;
      supplierName: string;
      status: string;
      totalCost: number;
    }>;
  };
  procurementMetrics?: {
    shortagesCount: number;
    awaitingFinanceCount: number;
    readyToSendCount: number;
    supplierAlertsCount: number;
    activePoCount: number;
  };
  supplierMetrics?: {
    totalOrders: number;
    needsConfirmation: number;
    readyToDeliver: number;
    completedOrders: number;
    unreadMessagesCount: number;
    totalOrderValue: number;
    recentOrders: Array<{
      id: string;
      poNumber: string;
      status: string;
      totalCost: number;
      paid: boolean;
      carInfo: string | null;
      itemsSummary: string;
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
  };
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
  };
}

const ROLE_OPEN_MENU: Record<string, Array<{ label: string; tab: DashboardTarget }>> = {
  ADMIN: [
    { label: "Manage Users", tab: "users" },
    { label: "Colleges, Depts & Logo", tab: "org" },
    { label: "Security Audit Log", tab: "audit" },
  ],
  STORE_KEEPER: [
    { label: "Incoming Deliveries", tab: "procurement" },
    { label: "Requests to Issue", tab: "requests" },
    { label: "Store Catalogue", tab: "catalogue" },
    { label: "Assets & Barcodes", tab: "assets" },
    { label: "Service & Garage", tab: "maintenance" },
    { label: "Stock Ledger", tab: "ledger" },
  ],
  SUPPLIER: [
    { label: "Open Supplier Portal", tab: "supplierPortal" },
  ],
  FINANCE: [
    { label: "Finance & Budgets", tab: "finance" },
    { label: "Payment Requests", tab: "requests" },
  ],
  PROCUREMENT: [
    { label: "Procurement & POs", tab: "procurement" },
    { label: "Requests Queue", tab: "requests" },
    { label: "Browse Catalogue", tab: "catalogue" },
  ],
  STAFF: [
    { label: "My Requests", tab: "requests" },
    { label: "Browse Catalogue", tab: "catalogue" },
  ],
  DEPT_HEAD: [
    { label: "Dept Requests", tab: "requests" },
    { label: "Browse Catalogue", tab: "catalogue" },
  ],
  COLLEGE_APPROVER: [
    { label: "College Requests", tab: "requests" },
    { label: "College Budgets", tab: "finance" },
    { label: "Browse Catalogue", tab: "catalogue" },
  ],
  UNIVERSITY_APPROVER: [
    { label: "University Requests", tab: "requests" },
    { label: "Budgets Overview", tab: "finance" },
    { label: "Procurement", tab: "procurement" },
  ],
};

export default function DashboardPage({
  onNavigate,
}: {
  onNavigate: (tab: DashboardTarget) => void;
}) {
  const { user } = useAuth();
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [openMenu, setOpenMenu] = useState(false);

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

  const menuOptions = ROLE_OPEN_MENU[data.role] ?? [];
  const maxUsageVal = Math.max(1, ...(data.usageBreakdown ?? []).map((u) => u.totalIssuedValue));

  return (
    <div>
      {/* Header + "Open ▾" Role Dropdown */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 12, marginBottom: 20 }}>
        <div>
          <div
     style={{
       background: "linear-gradient(120deg, #0f172a 0%, #1e3a8a 65%, #1e293b 100%)",
       color: "#fff",
       borderRadius: 12,
       padding: "16px 20px",
       marginBottom: 20,
       display: "flex",
       justifyContent: "space-between",
       alignItems: "center",
       flexWrap: "wrap",
       gap: 14,
     }}
   >
     <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
       <EduOfficialCrest size={48} />
       <div>
         <div style={{ fontSize: 11, color: "#facc15", fontWeight: 700, letterSpacing: "0.06em" }}>
           ETHIOPIAN DEFENCE UNIVERSITY • LOGISTICS & PROCUREMENT PORTAL
         </div>
         <div style={{ fontSize: 18, fontWeight: 700, marginTop: 2 }}>
           Welcome, {user?.fullName}
         </div>
         <div style={{ fontSize: 12, color: "#cbd5e1", marginTop: 2 }}>
           Role: <strong style={{ color: "#fff" }}>{user?.role}</strong>
           {user?.supplier
             ? ` • ${user.supplier.name}`
             : user?.department
             ? ` • ${user.college?.code} — ${user.department.name}`
             : user?.college
             ? ` • ${user.college.name}`
             : " • Central Administration"}
         </div>
       </div>
     </div>

     <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
       <CoeEmblem size={36} />
       <div style={{ fontSize: 11, color: "#cbd5e1", lineHeight: 1.4 }}>
         <strong style={{ color: "#fff", display: "block" }}>Colleges & Institutes</strong>
         Engineering • Health/Sciences • Business & IRD
       </div>
     </div>
   </div>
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

        <div style={{ display: "flex", gap: 8, alignItems: "center", position: "relative" }}>
          <div style={{ position: "relative" }}>
            <button
              onClick={() => setOpenMenu((o) => !o)}
              style={{ background: "#1d4ed8", color: "#fff", border: "none", padding: "8px 14px" }}
            >
              Open Task ▾
            </button>
            {openMenu && (
              <div
                style={{
                  position: "absolute",
                  right: 0,
                  top: "110%",
                  background: "#fff",
                  border: "1px solid #cbd5e1",
                  borderRadius: 10,
                  boxShadow: "0 10px 25px rgba(15, 23, 42, 0.14)",
                  minWidth: 210,
                  zIndex: 30,
                  padding: 6,
                  display: "grid",
                  gap: 4,
                }}
              >
                {menuOptions.map((opt) => (
                  <button
                    key={opt.label}
                    onClick={() => {
                      setOpenMenu(false);
                      onNavigate(opt.tab);
                    }}
                    style={{ textAlign: "left", border: "none", background: "transparent", padding: "8px 10px" }}
                  >
                    {opt.label} →
                  </button>
                ))}
              </div>
            )}
          </div>

          <button onClick={load} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <RefreshCw size={14} /> Refresh
          </button>
        </div>
      </div>

      {/* Role-Specific Action Inbox */}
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

      {/* ==================== 1. ADMIN GOVERNANCE VIEW ==================== */}
      {data.role === "ADMIN" && data.adminMetrics && (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 14, marginBottom: 24 }}>
            <KpiCard label="Total Users" subtitle={`${data.adminMetrics.activeUsers} active`} value={data.adminMetrics.totalUsers} accent="#2563eb" icon={<Users size={18} />} onClick={() => onNavigate("users")} />
            <KpiCard label="Locked Accounts" subtitle="Failed login lockouts" value={data.adminMetrics.lockedUsers} accent="#dc2626" highlight={data.adminMetrics.lockedUsers > 0} icon={<ShieldAlert size={18} />} onClick={() => onNavigate("users")} />
            <KpiCard label="Colleges & Depts" subtitle={`${data.adminMetrics.totalColleges} colleges / ${data.adminMetrics.totalDepartments} depts`} value={data.adminMetrics.totalDepartments} accent="#0d9488" icon={<Building2 size={18} />} onClick={() => onNavigate("org")} />
            <KpiCard label="Audit Log Events" subtitle="System & security trail" value={data.adminMetrics.totalAuditEvents} accent="#4f46e5" icon={<ClipboardList size={18} />} onClick={() => onNavigate("audit")} />
          </div>
 
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
            <h3 style={{ margin: 0 }}>Recent Security & System Audit Events</h3>
            <a href="/api/reports/backup" style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "7px 14px", borderRadius: 8, background: "#0f172a", color: "#fff", textDecoration: "none", fontSize: 13, fontWeight: 600 }}>
              <Download size={14} /> Download Full JSON Backup
            </a>
          </div>
          <table>
            <thead>
              <tr><th>Time</th><th>Actor</th><th>Action</th><th>Entity</th></tr>
            </thead>
            <tbody>
              {(data.recentAudits ?? []).map((a) => (
                <tr key={a.id} className="clickable-row" onClick={() => onNavigate("audit")}>
                  <td>{new Date(a.createdAt).toLocaleString()}</td>
                  <td>{a.actor}</td>
                  <td><code>{a.action}</code></td>
                  <td>{a.entityType}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      {/* ==================== 2. STOREKEEPER INVENTORY-ONLY VIEW ==================== */}
      {data.role === "STORE_KEEPER" && data.storeMetrics && (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 14, marginBottom: 24 }}>
            <KpiCard label="Store Items" subtitle="Consumables & assets" value={data.storeMetrics.totalItems} accent="#2563eb" icon={<Package size={18} />} onClick={() => onNavigate("catalogue")} />
            <KpiCard label="Low-Stock Alerts" subtitle="Below reorder level" value={data.storeMetrics.lowStockCount} accent="#dc2626" highlight={data.storeMetrics.lowStockCount > 0} icon={<TriangleAlert size={18} />} onClick={() => onNavigate("catalogue")} />
            <KpiCard label="Requests to Issue" subtitle="Approved for store" value={data.storeMetrics.requestsToIssueCount} accent="#4f46e5" highlight={data.storeMetrics.requestsToIssueCount > 0} icon={<ClipboardList size={18} />} onClick={() => onNavigate("requests")} />
            <KpiCard label="Incoming Deliveries" subtitle="Physical goods to receive" value={data.storeMetrics.incomingDeliveriesCount} accent="#0d9488" highlight={data.storeMetrics.incomingDeliveriesCount > 0} icon={<Truck size={18} />} onClick={() => onNavigate("procurement")} />
            <KpiCard label="Open Maintenance" subtitle="Service & garage upkeep" value={data.storeMetrics.openMaintenanceCount} accent="#ea580c" icon={<Wrench size={18} />} onClick={() => onNavigate("maintenance")} />
          </div>

          <section style={{ marginBottom: 24 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
              <h3 style={{ margin: 0, display: "flex", alignItems: "center", gap: 8 }}>
                <Truck size={18} color="#0d9488" /> Incoming Supplier Deliveries (Physical Quantities Only)
              </h3>
              <button onClick={() => onNavigate("procurement")}>Open Incoming Deliveries →</button>
            </div>
            <table>
              <thead>
                <tr><th>PO #</th><th>Supplier</th><th>Items & Qty</th><th>Car & Driver Info</th><th>Status</th></tr>
              </thead>
              <tbody>
                {data.storeMetrics.incomingTrucks.length === 0 ? (
                  <tr><td colSpan={5} style={{ color: "#64748b" }}>No incoming deliveries right now.</td></tr>
                ) : (
                  data.storeMetrics.incomingTrucks.map((t) => (
                    <tr key={t.id} className="clickable-row" onClick={() => onNavigate("procurement")}>
                      <td style={{ fontWeight: 700 }}>{t.poNumber}</td>
                      <td>{t.supplierName}</td>
                      <td>{t.itemsSummary}</td>
                      <td>{t.carInfo ? `${t.carInfo} (${t.driverName})` : "Awaiting dispatch"}</td>
                      <td><StatusBadge status={t.status} /></td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </section>

          {(data.lowStockItems?.length ?? 0) > 0 && (
            <section>
              <h3>Low-Stock Store Items ({data.lowStockItems?.length})</h3>
              <table>
                <thead><tr><th>SKU</th><th>Item</th><th>Stock</th><th>Min Level</th></tr></thead>
                <tbody>
                  {data.lowStockItems?.map((i) => (
                    <tr key={i.id} className="clickable-row" onClick={() => onNavigate("catalogue")} style={{ background: "#fef2f2" }}>
                      <td><code>{i.sku}</code></td>
                      <td style={{ fontWeight: 600 }}>{i.name}</td>
                      <td style={{ fontWeight: 700, color: "#b91c1c" }}>{i.currentStock} {i.unit}</td>
                      <td>{i.reorderLevel} {i.unit}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
        </>
      )}

      {/* ==================== 3. SUPPLIER PORTAL CARDS & ORDERS ==================== */}
      {data.role === "SUPPLIER" && data.supplierMetrics && (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 14, marginBottom: 24 }}>
            <KpiCard label="Assigned Orders" subtitle="Total orders in your box" value={data.supplierMetrics.totalOrders} accent="#2563eb" icon={<ShoppingCart size={18} />} onClick={() => onNavigate("supplierPortal")} />
            <KpiCard label="Needs Confirmation" subtitle="Check stock / set ETA" value={data.supplierMetrics.needsConfirmation} accent="#d97706" highlight={data.supplierMetrics.needsConfirmation > 0} icon={<Bell size={18} />} onClick={() => onNavigate("supplierPortal")} />
            <KpiCard label="Ready to Deliver" subtitle="Submit car & driver info" value={data.supplierMetrics.readyToDeliver} accent="#0d9488" icon={<Truck size={18} />} onClick={() => onNavigate("supplierPortal")} />
            <KpiCard label="Completed Deliveries" subtitle="Received by store" value={data.supplierMetrics.completedOrders} accent="#16a34a" icon={<CheckCircle2 size={18} />} onClick={() => onNavigate("supplierPortal")} />
            <KpiCard label="Unread Messages" subtitle="From University / Finance" value={data.supplierMetrics.unreadMessagesCount} accent="#4f46e5" highlight={data.supplierMetrics.unreadMessagesCount > 0} icon={<ClipboardList size={18} />} onClick={() => onNavigate("supplierPortal")} />
          </div>

          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
            <h3 style={{ margin: 0 }}>Recent Orders in Your Box</h3>
            <button onClick={() => onNavigate("supplierPortal")} style={{ background: "#1d4ed8", color: "#fff", border: "none" }}>
              Open Supplier Portal →
            </button>
          </div>
          <table>
            <thead>
              <tr><th>PO #</th><th>Items</th><th>Payment</th><th>Car / Transport</th><th>Total</th><th>Status</th></tr>
            </thead>
            <tbody>
              {data.supplierMetrics.recentOrders.map((po) => (
                <tr key={po.id} className="clickable-row" onClick={() => onNavigate("supplierPortal")}>
                  <td style={{ fontWeight: 700 }}>{po.poNumber}</td>
                  <td>{po.itemsSummary}</td>
                  <td>{po.paid ? "✓ Paid" : "Not Sent Yet"}</td>
                  <td>{po.carInfo ?? "-"}</td>
                  <td>{po.totalCost.toLocaleString()} ETB</td>
                  <td><StatusBadge status={po.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      {/* ==================== 4. FINANCE DASHBOARD ==================== */}
      {data.role === "FINANCE" && data.financeMetrics && (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 14, marginBottom: 24 }}>
            <KpiCard label="Awaiting Transfer" subtitle="POs needing funds" value={data.financeMetrics.pendingTransfersCount} accent="#d97706" highlight={data.financeMetrics.pendingTransfersCount > 0} icon={<Bell size={18} />} onClick={() => onNavigate("finance")} />
            <KpiCard label="Unpaid Supplier Alerts" subtitle="Reported unpaid" value={data.financeMetrics.unpaidAlertsCount} accent="#dc2626" highlight={data.financeMetrics.unpaidAlertsCount > 0} icon={<TriangleAlert size={18} />} onClick={() => onNavigate("finance")} />
            <KpiCard label="Remaining Budget (ETB)" subtitle="Across all 3 colleges" value={data.financeMetrics.totalRemaining} formatLocale accent="#16a34a" icon={<Building2 size={18} />} onClick={() => onNavigate("finance")} />
            <KpiCard label="Total Spent (ETB)" subtitle="Committed & paid" value={data.financeMetrics.totalSpent} formatLocale accent="#2563eb" icon={<ShoppingCart size={18} />} onClick={() => onNavigate("finance")} />
          </div>

          <h3>Purchase Orders Awaiting Transfer</h3>
          <table>
            <thead><tr><th>PO #</th><th>Supplier</th><th>Amount</th><th>Status</th></tr></thead>
            <tbody>
              {data.financeMetrics.pendingOrders.map((po) => (
                <tr key={po.id} className="clickable-row" onClick={() => onNavigate("finance")}>
                  <td style={{ fontWeight: 700 }}>{po.poNumber}</td>
                  <td>{po.supplierName}</td>
                  <td style={{ fontWeight: 700 }}>{po.totalCost.toLocaleString()} ETB</td>
                  <td><StatusBadge status={po.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      {/* ==================== 5. PROCUREMENT DASHBOARD ==================== */}
      {data.role === "PROCUREMENT" && data.procurementMetrics && data.poSummary && (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 14, marginBottom: 24 }}>
            <KpiCard label="Approved Shortages" subtitle="Ready to create PO" value={data.procurementMetrics.shortagesCount} accent="#d97706" highlight={data.procurementMetrics.shortagesCount > 0} icon={<ClipboardList size={18} />} onClick={() => onNavigate("procurement")} />
            <KpiCard label="Awaiting Finance" subtitle="Waiting for funds" value={data.procurementMetrics.awaitingFinanceCount} accent="#4f46e5" icon={<Building2 size={18} />} onClick={() => onNavigate("procurement")} />
            <KpiCard label="Ready to Send Order" subtitle="Funds transferred" value={data.procurementMetrics.readyToSendCount} accent="#16a34a" highlight={data.procurementMetrics.readyToSendCount > 0} icon={<Truck size={18} />} onClick={() => onNavigate("procurement")} />
            <KpiCard label="Supplier Alerts" subtitle="Rejected / Unpaid" value={data.procurementMetrics.supplierAlertsCount} accent="#dc2626" highlight={data.procurementMetrics.supplierAlertsCount > 0} icon={<TriangleAlert size={18} />} onClick={() => onNavigate("procurement")} />
            <KpiCard label="Active POs" subtitle="Total open orders" value={data.procurementMetrics.activePoCount} accent="#2563eb" icon={<ShoppingCart size={18} />} onClick={() => onNavigate("procurement")} />
          </div>

          <h3>Recent Purchase Orders</h3>
          <table>
            <thead><tr><th>PO #</th><th>Supplier</th><th>Status</th><th>Vendor Confirmed</th><th>Total Cost</th></tr></thead>
            <tbody>
              {data.poSummary.recentOrders.map((p) => (
                <tr key={p.id} className="clickable-row" onClick={() => onNavigate("procurement")}>
                  <td style={{ fontWeight: 700 }}>{p.poNumber}</td>
                  <td>{p.supplierName}</td>
                  <td><StatusBadge status={p.status} /></td>
                  <td>{p.acknowledged ? "✓ Confirmed" : "Awaiting Vendor"}</td>
                  <td>{p.totalCost.toLocaleString()} ETB</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      {/* ==================== 6. STAFF / DEPT_HEAD / COLLEGE / UNIVERSITY APPROVER ==================== */}
      {data.summary && (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 14, marginBottom: 24 }}>
            <KpiCard label="Scoped Requests" subtitle="Total in your scope" value={data.summary.scopedRequestsTotal} accent="#2563eb" icon={<ClipboardList size={18} />} onClick={() => onNavigate("requests")} />
            <KpiCard label="Open Requests" subtitle="In progress" value={data.summary.openRequestsCount} accent="#d97706" icon={<Bell size={18} />} onClick={() => onNavigate("requests")} />
            <KpiCard label="Urgent Open" subtitle="High priority" value={data.summary.urgentPendingCount} accent="#dc2626" highlight={data.summary.urgentPendingCount > 0} icon={<TriangleAlert size={18} />} onClick={() => onNavigate("requests")} />
            <KpiCard label="Completed" subtitle="Fulfilled & closed" value={data.summary.completedRequestsCount} accent="#16a34a" icon={<CheckCircle2 size={18} />} onClick={() => onNavigate("requests")} />
            {data.role === "STAFF" && (
              <KpiCard label="Assets Held by Me" subtitle="Assigned equipment" value={data.heldAssets?.length ?? 0} accent="#4f46e5" icon={<Cpu size={18} />} onClick={() => onNavigate("catalogue")} />
            )}
          </div>

          {data.role === "STAFF" && (data.heldAssets?.length ?? 0) > 0 && (
            <section style={{ marginBottom: 24 }}>
              <h3>Equipment Currently Assigned to Me</h3>
              <table>
                <thead><tr><th>Asset Tag</th><th>Equipment</th><th>Serial #</th><th>Condition</th></tr></thead>
                <tbody>
                  {data.heldAssets?.map((a) => (
                    <tr key={a.id}>
                      <td style={{ fontWeight: 700 }}>{a.assetTag}</td>
                      <td>{a.itemName}</td>
                      <td><code>{a.serialNumber}</code></td>
                      <td><StatusBadge status={a.condition} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          <section style={{ marginBottom: 24 }}>
            <h3>Recent Requests</h3>
            <table>
              <thead><tr><th>Req #</th><th>Priority</th><th>Requester</th><th>Purpose</th><th>Est. Cost</th><th>Status</th></tr></thead>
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

          {data.role !== "STAFF" && (data.usageBreakdown?.length ?? 0) > 0 && (
            <section>
              <h3>
                {data.role === "DEPT_HEAD"
                  ? "My Department Usage Summary"
                  : data.role === "COLLEGE_APPROVER"
                  ? "Department Usage in My College"
                  : "Usage Summary by College (3 Colleges)"}
              </h3>
              <table>
                <thead><tr><th>Code</th><th>Name</th><th>Reqs</th><th>Completed</th><th>Units</th><th>Value & Share</th></tr></thead>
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
        </>
      )}
    </div>
  );
}

function KpiCard({
  label, subtitle, value, accent, icon, highlight, formatLocale, onClick,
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
        <span style={{ width: 34, height: 34, borderRadius: 8, background: `${accent}18`, color: accent, display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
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