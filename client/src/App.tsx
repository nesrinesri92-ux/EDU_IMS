import { Component, useEffect, useState, type ErrorInfo, type ReactNode } from "react";
import {
  LogOut, Users, Building2, ShieldAlert, UserCircle, LayoutDashboard,
  Package, ArrowLeftRight, ClipboardList, ShoppingCart, Cpu, Bell, Clock, Truck, Wrench, Landmark,
} from "lucide-react";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { ToastProvider } from "./context/ToastContext";
import { apiFetch } from "./lib/api";
import UserAvatar from "./components/UserAvatar";
import LoginPage from "./pages/LoginPage";
import DashboardPage from "./pages/DashboardPage";
import CataloguePage from "./pages/CataloguePage";
import AssetsCenterPage from "./pages/AssetsCenterPage";
import MaintenancePage from "./pages/MaintenancePage";
import RequestsPage from "./pages/RequestsPage";
import ProcurementPage from "./pages/ProcurementPage";
import FinancePage from "./pages/FinancePage";
import SupplierPortalPage from "./pages/SupplierPortalPage";
import StockLedgerPage from "./pages/StockLedgerPage";
import AdminUsersPage from "./pages/AdminUsersPage";
import AdminOrgPage from "./pages/AdminOrgPage";
import AuditLogPage from "./pages/AuditLogPage";
import AccountPage from "./pages/AccountPage";


type Tab =
  | "home" | "catalogue" | "assets" | "maintenance" | "requests"
  | "procurement" | "finance" | "supplierPortal" | "ledger" | "users" | "org" | "audit" | "account";

class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error, info: ErrorInfo) { console.error("UI Error:", error, info); }
  render() {
    if (this.state.error) {
      return (
        <div style={{ padding: 32, fontFamily: "system-ui", color: "#991b1b", background: "#fef2f2", minHeight: "100vh" }}>
          <h2>Something went wrong in the UI</h2>
          <pre style={{ background: "#fff", padding: 16, borderRadius: 8 }}>{this.state.error.message}</pre>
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
  const [financeAlertCount, setFinanceAlertCount] = useState(0);
  const [supAlertCount, setSupAlertCount] = useState(0);
  const [universityName, setUniversityName] = useState("University Inventory");
  const [logoUrl, setLogoUrl] = useState<string | null>(null);

  const loadBranding = () => {
    fetch("/api/auth/branding")
      .then((r) => r.json())
      .then((b) => {
        if (b.universityName) setUniversityName(b.universityName);
        setLogoUrl(b.logoUrl ?? null);
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadBranding();
  }, []);

  useEffect(() => {
    if (!user) return;
    apiFetch<{ notifications: Array<{ targetTab: string }> }>("/api/reports/dashboard")
      .then((res) => {
        const nextFinanceAlerts = res.notifications.filter((n) => n.targetTab === "finance").length;
        setFinanceAlertCount(nextFinanceAlerts);
        setReqAlertCount(res.notifications.filter((n) => n.targetTab === "requests").length);
        setProcAlertCount(res.notifications.filter((n) => n.targetTab === "procurement").length);
        setSupAlertCount(res.notifications.filter((n) => n.targetTab === "supplierPortal").length);
      })
      .catch(() => {});
  }, [user, tab]);

  if (!user) return null;

  const isAdmin = user.role === "ADMIN";
  const isSupplier = user.role === "SUPPLIER";
  const canSeeCatalogue = !isSupplier;
  const canSeeRequests = !isSupplier;
  const canSeeMaintenance = !isSupplier;
  const canSeeAssets = ["ADMIN", "STORE_KEEPER", "UNIVERSITY_APPROVER"].includes(user.role);
  const canSeeLedger = ["ADMIN", "STORE_KEEPER", "PROCUREMENT", "UNIVERSITY_APPROVER"].includes(user.role);
  const canSeeProcurement = ["ADMIN", "PROCUREMENT", "STORE_KEEPER", "UNIVERSITY_APPROVER"].includes(user.role);
  const canSeeFinance = ["ADMIN", "FINANCE", "UNIVERSITY_APPROVER", "COLLEGE_APPROVER"].includes(user.role);
  const totalAlerts = reqAlertCount + procAlertCount + financeAlertCount + supAlertCount;

  return (
    <div style={{ display: "flex", minHeight: "100vh", fontFamily: "system-ui, sans-serif" }}>
      <aside style={{ width: 250, background: "#0f172a", color: "#fff", padding: 20, display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 18 }}>
            {logoUrl && (
              <img src={logoUrl} alt="Logo" style={{ width: 34, height: 34, objectFit: "contain", borderRadius: 6, background: "#fff", padding: 2 }} />
            )}
            <h2 style={{ fontSize: 15, margin: 0, color: "#fff" }}>{universityName}</h2>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 20, padding: "8px 10px", background: "#1e293b", borderRadius: 8 }}>
            <UserAvatar fullName={user.fullName} avatarUrl={user.avatarUrl} size={34} />
            <div style={{ fontSize: 12, overflow: "hidden" }}>
              <div style={{ fontWeight: 600, color: "#fff", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{user.fullName}</div>
              <div style={{ color: "#38bdf8" }}>{user.role}</div>
            </div>
          </div>

          <nav style={{ display: "grid", gap: 6 }}>
            <NavBtn active={tab === "home"} onClick={() => setTab("home")} icon={<LayoutDashboard size={16} />} label="Overview" />
            {isSupplier && (
              <NavBtn active={tab === "supplierPortal"} onClick={() => setTab("supplierPortal")} icon={<Truck size={16} />} label="Supplier Portal" badge={supAlertCount} />
            )}
            {canSeeCatalogue && (
              <NavBtn active={tab === "catalogue"} onClick={() => setTab("catalogue")} icon={<Package size={16} />} label="Catalogue" />
            )}
            {canSeeAssets && (
              <NavBtn active={tab === "assets"} onClick={() => setTab("assets")} icon={<Cpu size={16} />} label="Assets & Barcodes" />
            )}
            {canSeeMaintenance && (
              <NavBtn active={tab === "maintenance"} onClick={() => setTab("maintenance")} icon={<Wrench size={16} />} label="Service & Garage" />
            )}
            {canSeeRequests && (
              <NavBtn active={tab === "requests"} onClick={() => setTab("requests")} icon={<ClipboardList size={16} />} label="Requests" badge={reqAlertCount} />
            )}
            {canSeeProcurement && (
              <NavBtn active={tab === "procurement"} onClick={() => setTab("procurement")} icon={<ShoppingCart size={16} />} label="Procurement" badge={procAlertCount} />
            )}
            {canSeeFinance && (
              <NavBtn active={tab === "finance"} onClick={() => setTab("finance")} icon={<Landmark size={16} />} label="Finance & Budgets" badge={financeAlertCount} />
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
            <NavBtn active={tab === "account"} onClick={() => setTab("account")} icon={<UserCircle size={16} />} label="My Profile" />
          </nav>
        </div>

        <button
          onClick={() => logout()}
          style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 12px", background: "#1e293b", color: "#f8fafc", border: "none", borderRadius: 8 }}
        >
          <LogOut size={16} /> Sign Out
        </button>
      </aside>

      <div style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, background: "#f1f5f9" }}>
        <header style={{ background: "#ffffff", borderBottom: "1px solid #e2e8f0", padding: "12px 28px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
          <div style={{ fontSize: 13, color: "#475569" }}>
            <strong style={{ color: "#0f172a" }}>
              {user.supplier
                ? `Vendor Portal • ${user.supplier.name}`
                : user.department
                ? `${user.college?.code} • ${user.department.name}`
                : user.college
                ? user.college.name
                : "Central University Administration"}
            </strong>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12, color: "#64748b", background: "#f8fafc", padding: "5px 10px", borderRadius: 999, border: "1px solid #e2e8f0" }}>
              <Clock size={13} /> Auto-Lock: 15m
            </span>
            <button
              onClick={() =>
                setTab(
                  supAlertCount > 0
                    ? "supplierPortal"
                    : reqAlertCount > 0
                    ? "requests"
                    : procAlertCount > 0
                    ? "procurement"
                    : financeAlertCount > 0
                    ? "finance"
                    : "home"
                )
              }
              style={{
                display: "inline-flex", alignItems: "center", gap: 6,
                background: totalAlerts > 0 ? "#fef3c7" : "#f8fafc",
                borderColor: totalAlerts > 0 ? "#fcd34d" : "#e2e8f0",
                color: totalAlerts > 0 ? "#92400e" : "#475569",
              }}
            >
              <Bell size={14} />
              {totalAlerts > 0 ? `${totalAlerts} Pending Action(s)` : "No Alerts"}
            </button>
          </div>
        </header>

        <main style={{ flex: 1, padding: 28 }}>
          <div style={{ maxWidth: 1240, margin: "0 auto", background: "#ffffff", borderRadius: 12, padding: 24, border: "1px solid #e2e8f0", boxShadow: "0 1px 4px rgba(15, 23, 42, 0.04)" }}>
            {tab === "home" && <DashboardPage onNavigate={(t: Tab) => setTab(t)} />}
            {tab === "supplierPortal" && isSupplier && <SupplierPortalPage />}
            {tab === "catalogue" && canSeeCatalogue && <CataloguePage />}
            {tab === "assets" && canSeeAssets && <AssetsCenterPage />}
            {tab === "maintenance" && canSeeMaintenance && <MaintenancePage />}
            {tab === "requests" && canSeeRequests && <RequestsPage />}
            {tab === "procurement" && canSeeProcurement && <ProcurementPage />}
            {tab === "finance" && canSeeFinance && <FinancePage />}
            {tab === "ledger" && canSeeLedger && <StockLedgerPage />}
            {tab === "users" && isAdmin && <AdminUsersPage />}
            {tab === "org" && isAdmin && <AdminOrgPage onBrandingChanged={loadBranding} />}
            {tab === "audit" && isAdmin && <AuditLogPage />}
            {tab === "account" && <AccountPage />}
          </div>
        </main>
      </div>
    </div>
  );
}

function NavBtn({ active, onClick, icon, label, badge }: { active: boolean; onClick: () => void; icon: React.ReactNode; label: string; badge?: number }) {
  return (
    <button
      onClick={onClick}
      style={{
        display: "flex", alignItems: "center", justifyContent: "space-between",
        padding: "9px 12px", borderRadius: 8, border: "none",
        background: active ? "#1d4ed8" : "transparent", color: "#fff", cursor: "pointer", textAlign: "left", fontSize: 14,
      }}
    >
      <span style={{ display: "flex", alignItems: "center", gap: 10 }}>{icon} {label}</span>
      {badge !== undefined && badge > 0 && (
        <span style={{ background: "#ef4444", color: "#fff", fontSize: 11, fontWeight: 700, padding: "2px 7px", borderRadius: 999 }}>{badge}</span>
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
      <ToastProvider>
        <AuthProvider>
          <AppGate />
        </AuthProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}