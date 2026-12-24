import { Component, useEffect,useRef, useState, type ErrorInfo, type ReactNode } from "react";
import {
  LogOut, Users, Building2, ShieldAlert, UserCircle, LayoutDashboard,
  Package,Search, ArrowLeftRight, ClipboardList, ShoppingCart, Cpu, Bell, Clock, Truck, Wrench,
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
import { EduOfficialCrest } from "./components/EduEmblems";
 import { ModalProvider } from "./context/ModalContext";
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
  const [finAlertCount, setFinAlertCount] = useState(0);
  const [supAlertCount, setSupAlertCount] = useState(0);
  const [universityName, setUniversityName] = useState("University Inventory");
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
 const [globalSearch, setGlobalSearch] = useState("");
  const loadBranding = () => {
    fetch("/api/auth/branding")
      .then((r) => r.json())
      .then((b) => {
        if (b.universityName) setUniversityName(b.universityName);
        setLogoUrl(b.logoUrl || null);
      })
      .catch(() => {});
  };
const searchInputRef = useRef<HTMLInputElement | null>(null);

useEffect(() => {
  const onKeyDown = (e: KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      searchInputRef.current?.focus();
    }
  };
  window.addEventListener("keydown", onKeyDown);
  return () => window.removeEventListener("keydown", onKeyDown);
}, []);
  useEffect(() => {
    loadBranding();
  }, []);

  useEffect(() => {
    if (!user) return;
    apiFetch<{ notifications: Array<{ targetTab: string }> }>("/api/reports/dashboard")
      .then((res) => {
        setReqAlertCount(res.notifications.filter((n) => n.targetTab === "requests").length);
        setProcAlertCount(res.notifications.filter((n) => n.targetTab === "procurement").length);
        setFinAlertCount(res.notifications.filter((n) => n.targetTab === "finance").length);
        setSupAlertCount(res.notifications.filter((n) => n.targetTab === "supplierPortal").length);
      })
      .catch(() => {});
  }, [user, tab]);

  if (!user) return null;
  
  const isAdmin = user.role === "ADMIN";
  const isSupplier = user.role === "SUPPLIER";
  const isStorekeeper = user.role === "STORE_KEEPER";
  const canSeeCatalogue = !isSupplier;
  const canSeeRequests = !isSupplier && user.role !== "FINANCE";
  const canSeeMaintenance = !isSupplier && user.role !== "FINANCE";
  const canSeeAssets = ["ADMIN", "STORE_KEEPER", "UNIVERSITY_APPROVER"].includes(user.role);
  const canSeeLedger = ["ADMIN", "STORE_KEEPER", "PROCUREMENT", "UNIVERSITY_APPROVER"].includes(user.role);
  const canSeeProcurement = ["ADMIN", "PROCUREMENT", "STORE_KEEPER", "UNIVERSITY_APPROVER", ].includes(user.role);
  const canSeeFinance = ["ADMIN", "FINANCE", "UNIVERSITY_APPROVER", "COLLEGE_APPROVER"].includes(user.role);
  const totalAlerts = reqAlertCount + procAlertCount + finAlertCount + supAlertCount;

  return (
    <div style={{ display: "flex", minHeight: "100vh", fontFamily: "system-ui, sans-serif" }}>
      <aside style={{ width: 255, background: "linear-gradient(180deg, #0f172a 0%, #111827 100%)", color: "#fff", padding: 20, display: "flex", flexDirection: "column", justifyContent: "space-between", flexShrink: 0 }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 18 }}>
         {logoUrl ? (
           <img
             src={logoUrl}
             alt="EDU Logo"
             onError={() => setLogoUrl(null)}
             style={{ width: 38, height: 38, objectFit: "contain", borderRadius: 8, background: "#fff", padding: 2 }}
           />
         ) : (
           <EduOfficialCrest size={38} />
         )}
         <div>
           <div style={{ fontSize: 10, color: "#facc15", fontWeight: 700, letterSpacing: "0.05em" }}>EDU • BISHOFTU</div>
           <h2 style={{ fontSize: 14, margin: 0, color: "#fff" }}>
             {universityName === "University Inventory System" ? "Ethiopian Defence Univ." : universityName}
           </h2>
         </div>
       </div>

          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 20, padding: "10px 12px", background: "rgba(255,255,255,0.06)", borderRadius: 10, border: "1px solid rgba(255,255,255,0.08)" }}>
            <UserAvatar fullName={user.fullName} avatarUrl={user.avatarUrl} size={36} />
            <div style={{ fontSize: 12, overflow: "hidden" }}>
              <div style={{ fontWeight: 700, color: "#fff", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{user.fullName}</div>
              <div style={{ color: "#38bdf8", fontWeight: 600, marginTop: 1 }}>{user.role}</div>
            </div>
          </div>
  
          <nav style={{ display: "grid", gap: 5 }}>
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
            {canSeeFinance && (
              <NavBtn active={tab === "finance"} onClick={() => setTab("finance")} icon={<Building2 size={16} />} label="Finance & Budgets" badge={finAlertCount} />
            )}
            {canSeeProcurement && (
              <NavBtn
                active={tab === "procurement"}
                onClick={() => setTab("procurement")}
                icon={isStorekeeper ? <Truck size={16} /> : <ShoppingCart size={16} />}
               // label={isStorekeeper ? "Incoming Deliveries" : "Procurement"}
                
                label={
                user.role === "STORE_KEEPER"
                  ? "Incoming Deliveries"
                  : user.role === "ADMIN"
                  ? "Purchase Approvals"
                  : "Procurement"
                  
}badge={procAlertCount}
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
            <NavBtn active={tab === "account"} onClick={() => setTab("account")} icon={<UserCircle size={16} />} label="My Profile" />
          </nav>
        </div>
 
        <button
          onClick={() => logout()}
          style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 12px", background: "rgba(255,255,255,0.08)", color: "#f8fafc", border: "none", borderRadius: 8 }}
        >
          <LogOut size={16} /> Sign Out
        </button>
      </aside>
       <div style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, background: "#f1f5f9" }}>
        <header
       style={{
         background: "#0D1B2A",
         borderBottom: "1px solid #1E293B",
         padding: "11px 28px",
         display: "flex",
         justifyContent: "space-between",
         alignItems: "center",
         gap: 12,
         color: "#FFFFFF",
       }}
     >
       <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
         <strong style={{ color: "#FFFFFF", fontSize: 13 }}>
           {user.supplier
             ? `Vendor Portal • ${user.supplier.name}`
             : user.department
             ? `${user.college?.code} • ${user.department.name}`
             : user.college
             ? user.college.name
             : "Ethiopian Defence University • Central Command"}
         </strong>

         {canSeeRequests && (
           <form
             onSubmit={(e) => {
               e.preventDefault();
               setTab("requests");
             }}
             style={{
               display: "flex",
               alignItems: "center",
               border: "1px solid #334155",
               borderRadius: 8,
               padding: "2px 10px",
               background: "#162638",
             }}
           >
             <Search size={14} color="#94A3B8" />
             <input
               ref={searchInputRef}
               placeholder="Search requests..."
               value={globalSearch}
               onChange={(e) => setGlobalSearch(e.target.value)}
               style={{
                 border: "none",
                 background: "transparent",
                 color: "#FFFFFF",
                 boxShadow: "none",
                 padding: "4px 8px",
                 fontSize: 13,
                 width: 170,
               }}
             />
             <span style={{ fontSize: 10, fontFamily: "var(--font-mono)", color: "#94A3B8", border: "1px solid #334155", borderRadius: 4, padding: "1px 5px" }}>
               Ctrl+K
             </span>
           </form>
         )}
       </div>

       <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
         <span
           style={{
             display: "inline-flex",
             alignItems: "center",
             gap: 5,
             fontSize: 12,
             color: "#CBD5E1",
             background: "#162638",
             padding: "5px 10px",
             borderRadius: 999,
             border: "1px solid #334155",
           }}
         >
           <Clock size={13} /> Auto-Lock: 15m
         </span>

         <button
           onClick={() =>
             setTab(
               supAlertCount > 0
                 ? "supplierPortal"
                 : finAlertCount > 0
                 ? "finance"
                 : reqAlertCount > 0
                 ? "requests"
                 : procAlertCount > 0
                 ? "procurement"
                 : "home"
             )
           }
           style={{
             display: "inline-flex",
             alignItems: "center",
             gap: 6,
             fontSize: 13,
             background: totalAlerts > 0 ? "#F1C40F" : "#162638",
             borderColor: totalAlerts > 0 ? "#F1C40F" : "#334155",
             color: totalAlerts > 0 ? "#0D1B2A" : "#E2E8F0",
             fontWeight: 600,
           }}
         >
           <Bell size={14} />
           {totalAlerts > 0 ? `${totalAlerts} Alerts` : "Inbox Clear"}
         </button>

         <button
           onClick={() => setTab("account")}
           style={{
             display: "inline-flex",
             alignItems: "center",
             gap: 7,
             padding: "4px 10px",
             background: "#162638",
             borderColor: "#334155",
             color: "#FFFFFF",
           }}
           title="Open My Profile"
         >
           <UserAvatar fullName={user.fullName} avatarUrl={user.avatarUrl} size={22} />
           <span style={{ fontSize: 12, fontWeight: 600 }}>{user.username}</span>
         </button>
       </div>
     </header>

        <main style={{ flex: 1, padding: 28 }}>
          <div style={{ maxWidth: 1280, margin: "0 auto", background: "#ffffff", borderRadius: 14, padding: 26, border: "1px solid #e2e8f0", boxShadow: "0 4px 16px rgba(15, 23, 42, 0.04)" }}>
            {tab === "home" && <DashboardPage onNavigate={(t: Tab) => setTab(t)} />}
            {tab === "supplierPortal" && isSupplier && <SupplierPortalPage />}
            {tab === "catalogue" && canSeeCatalogue && <CataloguePage />}
            {tab === "assets" && canSeeAssets && <AssetsCenterPage />}
            {tab === "maintenance" && canSeeMaintenance && <MaintenancePage />}
            {tab === "requests" && canSeeRequests && <RequestsPage />}
            {tab === "finance" && canSeeFinance && <FinancePage />}
            {tab === "procurement" && canSeeProcurement && <ProcurementPage />}
            {tab === "ledger" && canSeeLedger && <StockLedgerPage />}
            {tab === "users" && isAdmin && <AdminUsersPage />}
            {tab === "org" && isAdmin && <AdminOrgPage onBrandingChanged={loadBranding} />}
            {tab === "audit" && isAdmin && <AuditLogPage />}
            {tab === "account" && <AccountPage />}
            {tab === "requests" && canSeeRequests && <RequestsPage externalSearch={globalSearch} />}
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
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "10px 12px",
        borderRadius: 8,
        border: "none",
        background: active ? "linear-gradient(90deg, #2563eb, #1d4ed8)" : "transparent",
        color: active ? "#fff" : "#cbd5e1",
        cursor: "pointer",
        textAlign: "left",
        fontSize: 13,
        boxShadow: active ? "0 4px 12px rgba(37, 99, 235, 0.35)" : "none",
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
        <ModalProvider>
          <AuthProvider>
            <AppGate />
          </AuthProvider>
        </ModalProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}