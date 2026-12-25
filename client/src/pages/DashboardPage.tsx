import { useEffect, useState } from "react";
import { Bell, Download, RefreshCw, Check } from "lucide-react";
import { apiFetch } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { CoeEmblem, EduOfficialCrest } from "../components/EduEmblems";
import ShimmerLoader from "../components/ShimmerLoader";
import {
  HorizontalCostBars,
  MiniMetricTile,
  MonthlyComboChart,
  PieBreakdownChart,
  TreemapStrip,
} from "../components/ExecutiveCharts";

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

interface RoleAnalytics {
  showCollegeFilter: boolean;
  collegesList: Array<{ id: string; code: string; name: string }>;
  chartTitles: {
    bar: string;
    pie: string;
    combo: string;
    treemap: string;
  };
  kpis: Array<{
    label: string;
    value: string | number;
    sub: string;
    pct: number;
  }>;
  barRows: Array<{
    code: string;
    name: string;
    allocated: number;
    spent: number;
    requestedValue: number;
  }>;
  pieSlices: Array<{ label: string; count: number; color: string }>;
  monthlySeries: Array<{ month: string; approved: number; rejected: number; total: number }>;
  stageTreemap: Array<{ label: string; count: number; color: string }>;
}

interface DashboardResponse {
  role: string;
  notifications: NotificationItem[];
  usageBreakdown?: UsageRow[];
  roleAnalytics: RoleAnalytics;
}

export default function DashboardPage({
  onNavigate,
}: {
  onNavigate: (tab: DashboardTarget) => void;
}) {
  const { user } = useAuth();
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [collegeIdFilter, setCollegeIdFilter] = useState("");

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
      const params = new URLSearchParams();
      if (fromDate) params.set("from", fromDate);
      if (toDate) params.set("to", toDate);
      if (collegeIdFilter) params.set("collegeId", collegeIdFilter);
      const query = params.toString() ? `?${params.toString()}` : "";
      const res = await apiFetch<DashboardResponse>(`/api/reports/dashboard${query}`);
      setData(res);
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Failed to load dashboard");
    }
  };

  useEffect(() => {
    load();
    const timer = window.setInterval(load, 30000);
    return () => window.clearInterval(timer);
  }, [fromDate, toDate, collegeIdFilter]);

  if (err) return <p style={{ color: "#E74C3C" }}>{err}</p>;
  if (!data) return <ShimmerLoader rows={4} />;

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

  const analytics = data.roleAnalytics;
  const maxUsageVal = Math.max(1, ...(data.usageBreakdown ?? []).map((u) => u.totalIssuedValue));

  return (
    <div>
      {/* EDU Defence Command Hero */}
      <div
        style={{
          background: "linear-gradient(125deg, #0D1B2A 0%, #1A73E8 100%)",
          color: "#fff",
          borderRadius: 14,
          padding: "20px 24px",
          marginBottom: 20,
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

      {/* Notifications: Automatically removed when 0 unseen */}
      {(visibleNotifs.length > 0 || (data.notifications.length > 0 && showSeen)) ? (
        <section style={{ marginBottom: 22 }}>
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

      {/* UNIVERSAL ROLE-RESPECTIVE ANALYTICS DASHBOARD (ALL USERS) */}
      {analytics && (
        <section style={{ display: "grid", gap: 16, marginBottom: 22 }}>
          {/* Filter Strip */}
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end", background: "#F9FAFB", padding: 14, borderRadius: 12, border: "1px solid #E5E7EB" }}>
            <label style={{ display: "grid", gap: 4, fontSize: 12, fontWeight: 600 }}>
              Start Date
              <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
            </label>
            <label style={{ display: "grid", gap: 4, fontSize: 12, fontWeight: 600 }}>
              End Date
              <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
            </label>
            {analytics.showCollegeFilter && (
              <label style={{ display: "grid", gap: 4, fontSize: 12, fontWeight: 600 }}>
                College Scope
                <select value={collegeIdFilter} onChange={(e) => setCollegeIdFilter(e.target.value)}>
                  <option value="">All Colleges</option>
                  {analytics.collegesList.map((c) => (
                    <option key={c.id} value={c.id}>{c.code} — {c.name}</option>
                  ))}
                </select>
              </label>
            )}
            {(fromDate || toDate || collegeIdFilter) && (
              <button onClick={() => { setFromDate(""); setToDate(""); setCollegeIdFilter(""); }}>
                Reset Filters
              </button>
            )}
          </div>

          {/* Mini KPI Progress Tiles */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12 }}>
            {analytics.kpis.map((k) => (
              <MiniMetricTile key={k.label} label={k.label} value={k.value} sub={k.sub} pct={k.pct} />
            ))}
          </div>

          {/* 3-Column Visual Charts */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 16 }}>
            <div className="hover-card" style={{ background: "#fff", border: "1px solid #E5E7EB", borderRadius: 12, padding: 16 }}>
              <h4 style={{ marginTop: 0, color: "#1E1B4B" }}>{analytics.chartTitles.bar}</h4>
              {analytics.barRows.length === 0 ? (
                <p style={{ color: "#6B7280", fontSize: 13 }}>No records yet.</p>
              ) : (
                <HorizontalCostBars rows={analytics.barRows} />
              )}
            </div>

            <div className="hover-card" style={{ background: "#fff", border: "1px solid #E5E7EB", borderRadius: 12, padding: 16 }}>
              <h4 style={{ marginTop: 0, color: "#1E1B4B" }}>{analytics.chartTitles.pie}</h4>
              <PieBreakdownChart slices={analytics.pieSlices} />
            </div>

            <div className="hover-card" style={{ background: "#fff", border: "1px solid #E5E7EB", borderRadius: 12, padding: 16 }}>
              <h4 style={{ marginTop: 0, color: "#1E1B4B" }}>{analytics.chartTitles.combo}</h4>
              <MonthlyComboChart series={analytics.monthlySeries} />
            </div>
          </div>

          {/* Stage Distribution Treemap */}
          <div className="hover-card" style={{ background: "#fff", border: "1px solid #E5E7EB", borderRadius: 12, padding: 16 }}>
            <h4 style={{ marginTop: 0, color: "#1E1B4B" }}>{analytics.chartTitles.treemap}</h4>
            <TreemapStrip blocks={analytics.stageTreemap} />
          </div>
        </section>
      )}

      {/* Exports & Usage Breakdown (Hidden from Supplier, Staff & Storekeeper) */}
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