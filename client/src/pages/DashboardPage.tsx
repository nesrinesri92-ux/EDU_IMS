import { useEffect, useState, type ReactNode } from "react";
import {
  Bell,
  TriangleAlert,
  Download,
  CheckCircle2,
  RefreshCw,
  Truck,
  Cpu,
  ClipboardList,
  Package,
  ShoppingCart,
  Wrench,
  Check,
} from "lucide-react";
import { apiFetch } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { CoeEmblem, EduOfficialCrest } from "../components/EduEmblems";
import ShimmerLoader from "../components/ShimmerLoader";

type DashboardTarget =
  | "requests"
  | "procurement"
  | "catalogue"
  | "assets"
  | "supplierPortal"
  | "maintenance"
  | "finance"
  | "ledger"
  | "audit";

interface NotificationItem {
  id: string;
  title: string;
  detail: string;
  targetTab: DashboardTarget;
  severity: "info" | "warning";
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
    availabilityChecks: number;
    activeOrders: number;
    pendingDispatch: number;
    completedOrders: number;
    totalOrderValue: number;
  };
  storeMetrics?: {
    readyToIssueCount: number;
    incomingDeliveriesCount: number;
    lowStockCount: number;
    totalItemsCount: number;
    openMaintenanceCount: number;
  } | null;
  usageBreakdown?: UsageRow[];
  heldAssets?: Array<{ id: string }>;
  poSummary?: {
    openCount: number;
    acknowledgedCount: number;
  } | null;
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

function ProgressRing({
  percent,
  label,
  color = "#1A73E8",
}: {
  percent: number;
  label: string;
  color?: string;
}) {
  const r = 34;
  const circ = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, percent));
  const offset = circ - (clamped / 100) * circ;

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
      <svg width="86" height="86" viewBox="0 0 86 86">
        <circle cx="43" cy="43" r={r} fill="none" stroke="#E5E7EB" strokeWidth="8" />
        <circle
          cx="43"
          cy="43"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={offset}
          transform="rotate(-90 43 43)"
          style={{ transition: "stroke-dashoffset 0.5s ease" }}
        />
        <text x="43" y="47" textAnchor="middle" fontSize="15" fontWeight="700" fill="#0D1B2A" fontFamily="var(--font-mono)">
          {clamped}%
        </text>
      </svg>
      <div>
        <div style={{ fontSize: 13, fontWeight: 700, color: "#0D1B2A" }}>{label}</div>
        <div style={{ fontSize: 12, color: "#6B7280", marginTop: 2 }}>Live operational metric</div>
      </div>
    </div>
  );
}

export default function DashboardPage({
  onNavigate,
}: {
  onNavigate: (tab: DashboardTarget) => void;
}) {
  const { user } = useAuth();
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const storageKey = `seen_notifs_${user?.id ?? "anon"}`;
  const [seenIds, setSeenIds] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(storageKey) || "[]");
    } catch {
      return [];
    }
  });
  const [showSeen, setShowSeen] = useState(false);

  const markSeen = (id: string) => {
    setSeenIds((prev) => {
      const next = prev.includes(id) ? prev : [...prev, id];
      localStorage.setItem(storageKey, JSON.stringify(next));
      return next;
    });
  };

  const markAllSeen = () => {
    const allIds = data?.notifications.map((n) => n.id) ?? [];
    localStorage.setItem(storageKey, JSON.stringify(allIds));
    setSeenIds(allIds);
  };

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
    const timer = window.setInterval(load, 30000);
    return () => window.clearInterval(timer);
  }, []);

  if (err) return <p style={{ color: "#E74C3C" }}>{err}</p>;
  if (!data) return <ShimmerLoader rows={3} />;

  const isSupplier = data.role === "SUPPLIER";
  const isStaff = data.role === "STAFF";
  const isDeptHead = data.role === "DEPT_HEAD";
  const isCollegeApprover = data.role === "COLLEGE_APPROVER";
  const isStoreKeeper = data.role === "STORE_KEEPER";
  const isAdmin = data.role === "ADMIN";

  const visibleNotifs = showSeen
    ? data.notifications
    : data.notifications.filter((n) => !seenIds.includes(n.id));
  const unseenCount = data.notifications.filter((n) => !seenIds.includes(n.id)).length;

  const maxUsageVal = Math.max(1, ...(data.usageBreakdown ?? []).map((u) => u.totalIssuedValue));
  const totalReqs = data.summary?.scopedRequestsTotal ?? 0;
  const completedReqs = data.summary?.completedRequestsCount ?? 0;
  const completionRate = totalReqs > 0 ? Math.round((completedReqs / totalReqs) * 100) : 100;

  const storeHealthPct =
    data.storeMetrics && data.storeMetrics.totalItemsCount > 0
      ? Math.round(
          ((data.storeMetrics.totalItemsCount - data.storeMetrics.lowStockCount) /
            data.storeMetrics.totalItemsCount) *
            100
        )
      : 100;

  const supplierCompletionPct =
    data.supplierMetrics && data.supplierMetrics.totalOrders > 0
      ? Math.round(
          (data.supplierMetrics.completedOrders / data.supplierMetrics.totalOrders) * 100
        )
      : 0;

  return (
    <div>
      {/* Modern EDU Defence Command Hero */}
      <div
        style={{
          background: "linear-gradient(125deg, #0D1B2A 0%, #1A73E8 100%)",
          color: "#fff",
          borderRadius: 14,
          padding: "20px 24px",
          marginBottom: 22,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 14,
          boxShadow: "0 8px 24px rgba(13, 27, 42, 0.16)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <EduOfficialCrest size={52} />
          <div>
            <div style={{ fontSize: 11, color: "#F1C40F", fontWeight: 700, letterSpacing: "0.06em" }}>
              ETHIOPIAN DEFENCE UNIVERSITY • LOGISTICS & PROCUREMENT
            </div>
            <div style={{ fontSize: 22, fontWeight: 700, marginTop: 2 }}>
              Welcome, {user?.fullName}
            </div>
            <div style={{ fontSize: 13, color: "#E5E7EB", marginTop: 2 }}>
              Role: <strong>{user?.role}</strong>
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

        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <CoeEmblem size={38} />
          {(isStaff || isDeptHead) && (
            <button onClick={() => onNavigate("requests")} style={{ background: "#F1C40F", color: "#0D1B2A", border: "none", fontWeight: 700 }}>
              + New Request
            </button>
          )}
          <button onClick={load} style={{ display: "inline-flex", alignItems: "center", gap: 6, background: "rgba(255,255,255,0.14)", color: "#fff", border: "1px solid rgba(255,255,255,0.28)" }}>
            <RefreshCw size={14} /> Refresh
          </button>
        </div>
      </div>

      {/* Notifications: Automatically hidden when 0 unseen (only shows clean subtle toggle if seen items exist) */}
      {(visibleNotifs.length > 0 || (data.notifications.length > 0 && showSeen)) ? (
        <section style={{ marginBottom: 24 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 12 }}>
            <h3 style={{ display: "flex", alignItems: "center", gap: 8, margin: 0 }}>
              <Bell size={18} color="#E67E22" /> Live Notifications ({unseenCount} unseen)
            </h3>
            <div style={{ display: "flex", gap: 8 }}>
              {unseenCount > 0 && (
                <button onClick={markAllSeen} style={{ fontSize: 12, padding: "5px 10px" }}>
                  ✓ Mark All Seen
                </button>
              )}
              {data.notifications.length > 0 && (
                <button onClick={() => setShowSeen((s) => !s)} style={{ fontSize: 12, padding: "5px 10px" }}>
                  {showSeen ? "Hide Seen" : `History (${data.notifications.length})`}
                </button>
              )}
            </div>
          </div>

          <div style={{ display: "grid", gap: 10 }}>
            {visibleNotifs.map((n, idx) => {
              const isSeen = seenIds.includes(n.id);
              const accent = n.severity === "warning" ? "#E67E22" : "#1A73E8";
              return (
                <div
                  key={n.id}
                  className="hover-card"
                  style={{
                    background: isSeen ? "#F9FAFB" : "#FFFFFF",
                    border: "1px solid #E5E7EB",
                    borderLeft: `5px solid ${isSeen ? "#94A3B8" : accent}`,
                    borderRadius: 10,
                    padding: "12px 16px",
                    opacity: isSeen ? 0.72 : 1,
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: 12,
                    animation: "rowSlideIn 180ms ease-out both",
                    animationDelay: `${idx * 25}ms`,
                  }}
                >
                  <div
                    onClick={() => {
                      markSeen(n.id);
                      onNavigate(n.targetTab);
                    }}
                    style={{ cursor: "pointer", flex: 1 }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      {!isSeen && <span style={{ width: 8, height: 8, borderRadius: "50%", background: accent }} />}
                      <strong style={{ fontSize: 14, color: "#0D1B2A" }}>{n.title}</strong>
                    </div>
                    <div style={{ fontSize: 13, color: "#4F5B67", marginTop: 3 }}>{n.detail}</div>
                  </div>

                  <div style={{ display: "flex", gap: 8 }}>
                    {!isSeen && (
                      <button onClick={() => markSeen(n.id)} style={{ fontSize: 12, padding: "5px 10px", display: "inline-flex", alignItems: "center", gap: 4 }}>
                        <Check size={13} /> Seen
                      </button>
                    )}
                    <button
                      onClick={() => {
                        markSeen(n.id);
                        onNavigate(n.targetTab);
                      }}
                      style={{ fontSize: 12, padding: "5px 12px", background: "#1A73E8", color: "#fff", border: "none" }}
                    >
                      Open →
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ) : data.notifications.length > 0 ? (
        <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 12 }}>
          <button onClick={() => setShowSeen(true)} style={{ fontSize: 12, padding: "4px 10px", color: "#4F5B67" }}>
            <Bell size={12} style={{ marginRight: 5, verticalAlign: "middle" }} />
            Show Seen Alerts ({data.notifications.length})
          </button>
        </div>
      ) : null}

      {/* SUPPLIER KPI CARDS */}
      {isSupplier && data.supplierMetrics && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 14, marginBottom: 22 }}>
          <KpiCard label="Availability Checks" subtitle="Confirm stock or reject" value={data.supplierMetrics.availabilityChecks} accent="#E67E22" highlight={data.supplierMetrics.availabilityChecks > 0} icon={<Bell size={18} />} onClick={() => onNavigate("supplierPortal")} />
          <KpiCard label="Active Orders" subtitle="Placed by Procurement" value={data.supplierMetrics.activeOrders} accent="#9B59B6" icon={<Truck size={18} />} onClick={() => onNavigate("supplierPortal")} />
          <KpiCard label="Pending Car Dispatch" subtitle="Send vehicle & driver info" value={data.supplierMetrics.pendingDispatch} accent="#1ABC9C" highlight={data.supplierMetrics.pendingDispatch > 0} icon={<Package size={18} />} onClick={() => onNavigate("supplierPortal")} />
          <KpiCard label="Completed Deliveries" subtitle="Received by store" value={data.supplierMetrics.completedOrders} accent="#1E8449" icon={<CheckCircle2 size={18} />} onClick={() => onNavigate("supplierPortal")} />
          <KpiCard label="Total Order Value (ETB)" subtitle="Assigned orders" value={data.supplierMetrics.totalOrderValue} formatLocale accent="#1A73E8" icon={<ShoppingCart size={18} />} onClick={() => onNavigate("supplierPortal")} />
        </div>
      )}

      {/* STOREKEEPER TASK-ONLY KPI CARDS */}
      {isStoreKeeper && data.storeMetrics && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 14, marginBottom: 22 }}>
          <KpiCard label="Ready to Issue" subtitle="Requests to hand to staff" value={data.storeMetrics.readyToIssueCount} accent="#1A73E8" highlight={data.storeMetrics.readyToIssueCount > 0} icon={<ClipboardList size={18} />} onClick={() => onNavigate("requests")} />
          <KpiCard label="Incoming Deliveries" subtitle="Physical trucks to stock" value={data.storeMetrics.incomingDeliveriesCount} accent="#1ABC9C" highlight={data.storeMetrics.incomingDeliveriesCount > 0} icon={<Truck size={18} />} onClick={() => onNavigate("procurement")} />
          <KpiCard label="Low-Stock Alerts" subtitle="Items below minimum" value={data.storeMetrics.lowStockCount} accent="#E74C3C" highlight={data.storeMetrics.lowStockCount > 0} icon={<TriangleAlert size={18} />} onClick={() => onNavigate("catalogue")} />
          <KpiCard label="Catalogue Items" subtitle="Consumables & assets" value={data.storeMetrics.totalItemsCount} accent="#9B59B6" icon={<Package size={18} />} onClick={() => onNavigate("catalogue")} />
          <KpiCard label="Open Maintenance" subtitle="Service & garage tickets" value={data.storeMetrics.openMaintenanceCount} accent="#E67E22" icon={<Wrench size={18} />} onClick={() => onNavigate("maintenance")} />
        </div>
      )}

      {/* ALL OTHER ROLES KPI CARDS */}
      {!isSupplier && !isStoreKeeper && data.summary && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 14, marginBottom: 22 }}>
          {isStaff ? (
            <>
              <KpiCard label="My Total Requests" subtitle="View request history" value={data.summary.scopedRequestsTotal} accent="#1A73E8" icon={<ClipboardList size={18} />} onClick={() => onNavigate("requests")} />
              <KpiCard label="My Open Requests" subtitle="In approval or store" value={data.summary.openRequestsCount} accent="#F1C40F" icon={<Bell size={18} />} onClick={() => onNavigate("requests")} />
              <KpiCard label="Completed Requests" subtitle={`${completionRate}% completion`} value={data.summary.completedRequestsCount} accent="#1E8449" icon={<CheckCircle2 size={18} />} onClick={() => onNavigate("requests")} />
              <KpiCard label="Assets Held by Me" subtitle="Assigned equipment" value={data.heldAssets?.length ?? 0} accent="#9B59B6" icon={<Cpu size={18} />} onClick={() => onNavigate("catalogue")} />
            </>
          ) : isDeptHead ? (
            <>
              <KpiCard label="Dept Total Requests" subtitle="My department only" value={data.summary.scopedRequestsTotal} accent="#1A73E8" icon={<ClipboardList size={18} />} onClick={() => onNavigate("requests")} />
              <KpiCard label="Open Dept Requests" subtitle="Review & approve" value={data.summary.openRequestsCount} accent="#F1C40F" icon={<Bell size={18} />} onClick={() => onNavigate("requests")} />
              <KpiCard label="Urgent Dept Requests" subtitle="Priority queue" value={data.summary.urgentPendingCount} accent="#E74C3C" highlight={data.summary.urgentPendingCount > 0} icon={<TriangleAlert size={18} />} onClick={() => onNavigate("requests")} />
              <KpiCard label="Dept Completed" subtitle={`${completionRate}% fulfilled`} value={data.summary.completedRequestsCount} accent="#1E8449" icon={<CheckCircle2 size={18} />} onClick={() => onNavigate("requests")} />
            </>
          ) : (
            <>
              <KpiCard label="Open Requests" subtitle={`${completionRate}% fulfilled`} value={data.summary.openRequestsCount} accent="#1A73E8" icon={<ClipboardList size={18} />} onClick={() => onNavigate("requests")} />
              <KpiCard label="Urgent Requests" subtitle="Priority review" value={data.summary.urgentPendingCount} accent="#E74C3C" highlight={data.summary.urgentPendingCount > 0} icon={<Bell size={18} />} onClick={() => onNavigate("requests")} />
              {!isCollegeApprover && (
                <KpiCard label="Active POs" subtitle="Supplier orders" value={data.summary.openPoCount} accent="#9B59B6" icon={<ShoppingCart size={18} />} onClick={() => onNavigate("procurement")} />
              )}
              <KpiCard label="Low-Stock Items" subtitle="Below reorder level" value={data.summary.lowStockCount} accent="#E67E22" highlight={data.summary.lowStockCount > 0} icon={<TriangleAlert size={18} />} onClick={() => onNavigate("catalogue")} />
              <KpiCard label="Catalogue Items" subtitle="Active inventory" value={data.summary.totalItems} accent="#1ABC9C" icon={<Package size={18} />} onClick={() => onNavigate("catalogue")} />
            </>
          )}
        </div>
      )}

      {/* Advanced Visual Analytics Row (Tailored Ring + Usage / Reports) */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(290px, 1fr))", gap: 16 }}>
        <div style={{ background: "#F9FAFB", border: "1px solid #E5E7EB", borderRadius: 12, padding: 18, display: "grid", gap: 14, alignContent: "center" }}>
          {isStoreKeeper ? (
            <ProgressRing percent={storeHealthPct} label="Inventory Stock Health (% Above Minimum)" color="#1ABC9C" />
          ) : isSupplier ? (
            <ProgressRing percent={supplierCompletionPct} label="Order Delivery Completion Rate" color="#9B59B6" />
          ) : (
            <ProgressRing percent={completionRate} label={`Request Fulfillment Rate (${completedReqs}/${totalReqs})`} color="#1A73E8" />
          )}
        </div>

        {!isSupplier && !isStaff && !isStoreKeeper && (data.usageBreakdown?.length ?? 0) > 0 && (
          <div style={{ background: "#F9FAFB", border: "1px solid #E5E7EB", borderRadius: 12, padding: 18 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
              <h3 style={{ margin: 0, fontSize: 16 }}>
                {isDeptHead ? "My Department Usage" : isCollegeApprover ? "College Department Usage" : "3-College Usage & Reports"}
              </h3>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <a href="/api/reports/export/stock.csv" style={exportBtnStyle}><Download size={13} /> Stock CSV</a>
                <a href="/api/reports/export/usage-by-college.csv" style={exportBtnStyle}><Download size={13} /> Usage CSV</a>
                {isAdmin && (
                  <a href="/api/reports/backup" style={{ ...exportBtnStyle, background: "#0D1B2A", color: "#fff", borderColor: "#0D1B2A" }}>
                    <Download size={13} /> Backup
                  </a>
                )}
              </div>
            </div>

            <div style={{ display: "grid", gap: 10 }}>
              {data.usageBreakdown?.map((row) => {
                const pct = Math.round((row.totalIssuedValue / maxUsageVal) * 100);
                return (
                  <div key={row.id} onClick={() => onNavigate("requests")} style={{ cursor: "pointer" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
                      <span><strong>{row.code}</strong> — {row.name}</span>
                      <strong className="tabular-num">{row.totalIssuedValue.toLocaleString()} ETB</strong>
                    </div>
                    <div style={{ height: 7, background: "#E5E7EB", borderRadius: 999, marginTop: 4, overflow: "hidden" }}>
                      <div style={{ width: `${pct}%`, height: "100%", background: "#1A73E8", transition: "width 0.35s ease" }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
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
        border: `1px solid ${highlight ? accent : "#E5E7EB"}`,
        borderTop: `4px solid ${accent}`,
        background: highlight ? "#FFFDF7" : "#FFFFFF",
        borderRadius: 12,
        padding: 16,
        cursor: onClick ? "pointer" : "default",
        boxShadow: "0 2px 6px rgba(13, 27, 42, 0.05)",
        display: "grid",
        gap: 8,
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: "#4F5B67" }}>{label}</span>
        <span style={{ width: 34, height: 34, borderRadius: 8, background: `${accent}1A`, color: accent, display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
          {icon}
        </span>
      </div>
      <div className="tabular-num" style={{ fontSize: 28, fontWeight: 700, color: highlight ? accent : "#0D1B2A", lineHeight: 1.1 }}>
        {formatLocale ? value.toLocaleString() : value}
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12, color: "#6B7280" }}>
        <span>{subtitle}</span>
        {onClick && <span style={{ color: accent, fontWeight: 600 }}>Open →</span>}
      </div>
    </div>
  );
}

const exportBtnStyle: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 5,
  padding: "5px 10px",
  borderRadius: 8,
  border: "1px solid #D1D5DB",
  background: "#FFFFFF",
  color: "#1F2937",
  textDecoration: "none",
  fontSize: 12,
  fontWeight: 500,
};