import { useEffect, useState } from "react";
import { Bell, TriangleAlert, Download, CheckCircle2, RefreshCw } from "lucide-react";
import { apiFetch } from "../lib/api";
import { useAuth } from "../context/AuthContext";

interface NotificationItem {
  id: string;
  title: string;
  detail: string;
  targetTab: "requests" | "procurement" | "catalogue";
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

interface CollegeUsage {
  collegeId: string;
  code: string;
  name: string;
  totalRequests: number;
  completedRequests: number;
  totalUnitsIssued: number;
  totalIssuedValue: number;
}

interface DashboardData {
  notifications: NotificationItem[];
  lowStockItems: LowStockItem[];
  collegeUsage: CollegeUsage[];
  summary: {
    totalItems: number;
    lowStockCount: number;
    openRequestsCount: number;
    completedRequestsCount: number;
    openPoCount: number;
  };
}

export default function DashboardPage({
  onNavigate,
}: {
  onNavigate: (tab: "requests" | "procurement" | "catalogue") => void;
}) {
  const { user } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = async () => {
    setErr(null);
    try {
      const res = await apiFetch<DashboardData>("/api/reports/dashboard");
      setData(res);
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Failed to load dashboard");
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (err) return <p style={{ color: "#991b1b" }}>{err}</p>;
  if (!data) return <p>Loading dashboard...</p>;

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18 }}>
        <div>
          <h1 style={{ margin: 0 }}>Welcome, {user?.fullName}</h1>
          <div style={{ color: "#475569", fontSize: 14, marginTop: 4 }}>
            Role: <strong>{user?.role}</strong>{" "}
            {user?.department
              ? `(${user.college?.code} — ${user.department.name})`
              : user?.college
              ? `(${user.college.name})`
              : "(University-wide)"}
          </div>
        </div>
        <button onClick={load} style={{ padding: "7px 12px", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 6 }}>
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      {/* Live Notifications / Action Inbox */}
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
                onClick={() => onNavigate(n.targetTab)}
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

      {/* Summary KPI Cards */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 12, marginBottom: 24 }}>
        <KpiCard label="Catalogue Items" value={data.summary.totalItems} />
        <KpiCard label="Low-Stock Alerts" value={data.summary.lowStockCount} highlight={data.summary.lowStockCount > 0} />
        <KpiCard label="Open Requests" value={data.summary.openRequestsCount} />
        <KpiCard label="Completed Requests" value={data.summary.completedRequestsCount} />
        <KpiCard label="Active Purchase Orders" value={data.summary.openPoCount} />
      </div>

      {/* Low Stock Alerts */}
      <section style={{ marginBottom: 26 }}>
        <h3 style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <TriangleAlert size={18} color="#b91c1c" /> Low-Stock Alerts ({data.lowStockItems.length})
        </h3>
        {data.lowStockItems.length === 0 ? (
          <p style={{ color: "#64748b", fontSize: 14 }}>All items are above their minimum reorder levels.</p>
        ) : (
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
            <thead>
              <tr style={{ textAlign: "left", borderBottom: "2px solid #cbd5e1" }}>
                <th style={{ padding: 8 }}>SKU</th>
                <th style={{ padding: 8 }}>Item</th>
                <th style={{ padding: 8 }}>Category</th>
                <th style={{ padding: 8 }}>Current Stock</th>
                <th style={{ padding: 8 }}>Reorder Level</th>
              </tr>
            </thead>
            <tbody>
              {data.lowStockItems.map((i) => (
                <tr key={i.id} style={{ borderBottom: "1px solid #e2e8f0", background: "#fef2f2" }}>
                  <td style={{ padding: 8 }}><code>{i.sku}</code></td>
                  <td style={{ padding: 8, fontWeight: 600 }}>{i.name}</td>
                  <td style={{ padding: 8 }}>{i.categoryName}</td>
                  <td style={{ padding: 8, fontWeight: 700, color: "#b91c1c" }}>{i.currentStock} {i.unit}</td>
                  <td style={{ padding: 8 }}>{i.reorderLevel} {i.unit}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {/* Usage by College Report + Exports */}
      <section>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 10 }}>
          <h3 style={{ margin: 0 }}>Usage Summary by College (3 Colleges)</h3>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <a href="/api/reports/export/stock.csv" style={exportBtnStyle}>
              <Download size={14} /> Stock CSV
            </a>
            <a href="/api/reports/export/usage-by-college.csv" style={exportBtnStyle}>
              <Download size={14} /> College Usage CSV
            </a>
            {user?.role === "ADMIN" && (
              <a href="/api/reports/backup" style={{ ...exportBtnStyle, background: "#0f172a", color: "#fff" }}>
                <Download size={14} /> Full JSON Backup
              </a>
            )}
          </div>
        </div>

        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead>
            <tr style={{ textAlign: "left", borderBottom: "2px solid #cbd5e1" }}>
              <th style={{ padding: 8 }}>Code</th>
              <th style={{ padding: 8 }}>College</th>
              <th style={{ padding: 8 }}>Total Requests</th>
              <th style={{ padding: 8 }}>Completed</th>
              <th style={{ padding: 8 }}>Units Issued</th>
              <th style={{ padding: 8 }}>Est. Value Issued</th>
            </tr>
          </thead>
          <tbody>
            {data.collegeUsage.map((c) => (
              <tr key={c.collegeId} style={{ borderBottom: "1px solid #e2e8f0" }}>
                <td style={{ padding: 8, fontWeight: 700 }}>{c.code}</td>
                <td style={{ padding: 8 }}>{c.name}</td>
                <td style={{ padding: 8 }}>{c.totalRequests}</td>
                <td style={{ padding: 8 }}>{c.completedRequests}</td>
                <td style={{ padding: 8 }}>{c.totalUnitsIssued}</td>
                <td style={{ padding: 8 }}>{c.totalIssuedValue.toLocaleString()} ETB</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}

function KpiCard({ label, value, highlight }: { label: string; value: number; highlight?: boolean }) {
  return (
    <div style={{ border: `1px solid ${highlight ? "#fca5a5" : "#e2e8f0"}`, background: highlight ? "#fef2f2" : "#f8fafc", borderRadius: 10, padding: 14 }}>
      <div style={{ fontSize: 12, color: "#64748b" }}>{label}</div>
      <div style={{ fontSize: 26, fontWeight: 700, color: highlight ? "#b91c1c" : "#0f172a", marginTop: 4 }}>{value}</div>
    </div>
  );
}

const exportBtnStyle: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
  padding: "6px 12px",
  borderRadius: 6,
  border: "1px solid #cbd5e1",
  background: "#fff",
  color: "#0f172a",
  textDecoration: "none",
  fontSize: 13,
  fontWeight: 500,
};