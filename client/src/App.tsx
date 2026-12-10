import { Component, useEffect, useState, type ErrorInfo, type ReactNode } from "react";
import {
  LogOut,
  Users,
  Building2,
  ShieldAlert,
  UserCircle,
  LayoutDashboard,
  Package,
  ArrowLeftRight,
  ClipboardList,
  ShoppingCart,
  Cpu,
} from "lucide-react";
 import AssetsCenterPage from "./pages/AssetsCenterPage";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { apiFetch } from "./lib/api";
import LoginPage from "./pages/LoginPage";
import DashboardPage from "./pages/DashboardPage";
import CataloguePage from "./pages/CataloguePage";
import RequestsPage from "./pages/RequestsPage";
import ProcurementPage from "./pages/ProcurementPage";
import StockLedgerPage from "./pages/StockLedgerPage";
import AdminUsersPage from "./pages/AdminUsersPage";
import AdminOrgPage from "./pages/AdminOrgPage";
import AuditLogPage from "./pages/AuditLogPage";
import AccountPage from "./pages/AccountPage";

type Tab =
  | "home"
  | "catalogue"
  | "assets"
  | "requests"
  | "procurement"
  | "ledger"
  | "users"
  | "org"
  | "audit"
  | "account";

class ErrorBoundary extends Component<
  { children: ReactNode },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("UI Error:", error, info);
  }

  render() {
    if (this.state.error) {
      return (
        <div style={{ padding: 32, fontFamily: "system-ui", color: "#991b1b", background: "#fef2f2", minHeight: "100vh" }}>
          <h2>Something went wrong in the UI</h2>
          <pre style={{ background: "#fff", padding: 16, borderRadius: 8, overflowX: "auto" }}>
            {this.state.error.message}
          </pre>
        </div>
      );
    }
    return this.props.children;
  }
}

function Workspace() {
  const { user, logout } = useAuth();
  const [tab, setTab] = useState<Tab>("home");
  const [reqAlertCount, setReqAlertCount] = useState(0);
  const [procAlertCount, setProcAlertCount] = useState(0);

  useEffect(() => {
    if (!user) return;
    apiFetch<{ notifications: Array<{ targetTab: string }> }>("/api/reports/dashboard")
      .then((res) => {
        setReqAlertCount(res.notifications.filter((n) => n.targetTab === "requests").length);
        setProcAlertCount(res.notifications.filter((n) => n.targetTab === "procurement").length);
      })
      .catch(() => {});
  }, [user, tab]);

  if (!user) return null;

  const isAdmin = user.role === "ADMIN";
  const canSeeLedger = ["ADMIN", "STORE_KEEPER", "PROCUREMENT", "UNIVERSITY_APPROVER"].includes(user.role);
  const canSeeProcurement = ["ADMIN", "PROCUREMENT", "STORE_KEEPER", "UNIVERSITY_APPROVER"].includes(user.role);

  return (
    <div style={{ display: "flex", minHeight: "100vh", fontFamily: "system-ui, sans-serif" }}>
      <aside style={{ width: 245, background: "#0f172a", color: "#fff", padding: 20, display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
        <div>
          <h2 style={{ fontSize: 16, marginTop: 0, color: "#fff" }}>University Inventory</h2>
          <div style={{ fontSize: 12, color: "#94a3b8", marginBottom: 20 }}>
            <div>{user.fullName}</div>
            <div style={{ color: "#38bdf8", marginTop: 2 }}>{user.role}</div>
          </div>

          <nav style={{ display: "grid", gap: 6 }}>
            <NavBtn active={tab === "home"} onClick={() => setTab("home")} icon={<LayoutDashboard size={16} />} label="Overview" />
            <NavBtn active={tab === "catalogue"} onClick={() => setTab("catalogue")} icon={<Package size={16} />} label="Catalogue" />
            <NavBtn active={tab === "assets"} onClick={() => setTab("assets")} icon={<Cpu size={16} />} label="Assets & Barcodes" />
            <NavBtn
              active={tab === "requests"}
              onClick={() => setTab("requests")}
              icon={<ClipboardList size={16} />}
              label="Requests"
              badge={reqAlertCount}
            />
            {canSeeProcurement && (
              <NavBtn
                active={tab === "procurement"}
                onClick={() => setTab("procurement")}
                icon={<ShoppingCart size={16} />}
                label="Procurement"
                badge={procAlertCount}
              />
            )}
            {canSeeLedger && (
              <NavBtn active={tab === "ledger"} onClick={() => setTab("ledger")} icon={<ArrowLeftRight size={16} />} label="Stock Ledger" />
            )}
            {isAdmin && (
              <>
                <NavBtn active={tab === "users"} onClick={() => setTab("users")} icon={<Users size={16} />} label="Users" />
                <NavBtn active={tab === "org"} onClick={() => setTab("org")} icon={<Building2 size={16} />} label="Colleges & Depts" />
                <NavBtn active={tab === "audit"} onClick={() => setTab("audit")} icon={<ShieldAlert size={16} />} label="Audit Log" />
              </>
            )}
            <NavBtn active={tab === "account"} onClick={() => setTab("account")} icon={<UserCircle size={16} />} label="My Account" />
          </nav>
        </div>

        <button
          onClick={() => logout()}
          style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 12px", background: "#1e293b", color: "#f8fafc", border: "none", borderRadius: 8, cursor: "pointer" }}
        >
          <LogOut size={16} /> Sign Out
        </button>
      </aside>

      <main style={{ flex: 1, padding: 28, background: "#fff" }}>
        {tab === "home" && <DashboardPage onNavigate={(t: Tab) => setTab(t)} />} 
        {tab === "catalogue" && <CataloguePage />}
        {tab === "assets" && <AssetsCenterPage />}
        {tab === "requests" && <RequestsPage />}
        {tab === "procurement" && canSeeProcurement && <ProcurementPage />}
        {tab === "ledger" && canSeeLedger && <StockLedgerPage />}
        {tab === "users" && isAdmin && <AdminUsersPage />}
        {tab === "org" && isAdmin && <AdminOrgPage />}
        {tab === "audit" && isAdmin && <AuditLogPage />}
        {tab === "account" && <AccountPage />}
      </main>
    </div>
  );
}

function NavBtn({
  active,
  onClick,
  icon,
  label,
  badge,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
  badge?: number;
}) {
  return (
    <button
      onClick={onClick}
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "9px 12px",
        borderRadius: 8,
        border: "none",
        background: active ? "#1d4ed8" : "transparent",
        color: "#fff",
        cursor: "pointer",
        textAlign: "left",
        fontSize: 14,
      }}
    >
      <span style={{ display: "flex", alignItems: "center", gap: 10 }}>
        {icon} {label}
      </span>
      {badge !== undefined && badge > 0 && (
        <span style={{ background: "#ef4444", color: "#fff", fontSize: 11, fontWeight: 700, padding: "2px 7px", borderRadius: 999 }}>
          {badge}
        </span>
      )}
    </button>
  );
}

function AppGate() {
  const { user, loading } = useAuth();
  if (loading) return <div style={{ padding: 40, fontFamily: "system-ui" }}>Loading session...</div>;
  if (!user) return <LoginPage />;
  return <Workspace key={user.id} />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <AppGate />
      </AuthProvider>
    </ErrorBoundary>
  );
}