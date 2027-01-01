import { Component, useCallback, useEffect, useRef, useState, type ErrorInfo, type ReactNode } from "react";
import {
  LogOut, Users, Building2, ShieldAlert, UserCircle, LayoutDashboard,
  Package, ArrowLeftRight, ClipboardList, ShoppingCart, Cpu, Bell, Clock,
  Truck, Wrench, Search, Menu, Check, Layers,
} from "lucide-react";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { ToastProvider } from "./context/ToastContext";
import { ModalProvider } from "./context/ModalContext";
import { I18nProvider, useI18n } from "./context/I18nContext";
import { apiFetch } from "./lib/api";
import UserAvatar from "./components/UserAvatar";
import { EduLogoImage } from "./components/EduEmblems";
import ShimmerLoader from "./components/ShimmerLoader";
import AppModal from "./components/AppModal";
import LoginPage from "./pages/LoginPage";
import DashboardPage from "./pages/DashboardPage";
import CataloguePage from "./pages/CataloguePage";
import AssetsCenterPage from "./pages/AssetsCenterPage";
import MaintenancePage from "./pages/MaintenancePage";
import RequestsPage from "./pages/RequestsPage";
import DistributionPage from "./pages/DistributionPage";
import ProcurementPage from "./pages/ProcurementPage";
import FinancePage from "./pages/FinancePage";
import SupplierPortalPage from "./pages/SupplierPortalPage";
import StockLedgerPage from "./pages/StockLedgerPage";
import ActivityPage from "./pages/ActivityPage";
import AdminUsersPage from "./pages/AdminUsersPage";
import AdminOrgPage from "./pages/AdminOrgPage";
import AuditLogPage from "./pages/AuditLogPage";
import BackupRestorePage from "./pages/BackupRestorePage";
import AccountPage from "./pages/AccountPage";

type Tab =
  | "home" | "catalogue" | "assets" | "maintenance" | "requests"
  | "distribution" | "procurement" | "finance" | "supplierPortal"
  | "ledger" | "activity" | "users" | "org" | "audit" | "backups" | "account";

interface AppNotification {
  id: string;
  title: string;
  detail: string;
  targetTab: Tab;
  severity: "info" | "warning";
}

class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error, info: ErrorInfo) { console.error("UI Error:", error, info); }
  render() {
    if (this.state.error) {
      return (
        <div style={{ padding: 32, fontFamily: "var(--font-sans)", color: "#991b1b", background: "#fef2f2", minHeight: "100vh" }}>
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
  const { lang, toggleLang, t } = useI18n();
  const [tab, setTab] = useState<Tab>("home");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [globalSearch, setGlobalSearch] = useState("");
  const [allNotifications, setAllNotifications] = useState<AppNotification[]>([]);
  const [seenIds, setSeenIds] = useState<string[]>([]);
  const [bellOpen, setBellOpen] = useState(false);
  const [universityName, setUniversityName] = useState("EDU Inventory & Procurement");
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const loadBranding = () => {
    fetch("/api/auth/branding")
      .then((r) => r.json())
      .then((b) => {
        if (b.universityName && b.universityName !== "University Inventory System") {
          setUniversityName(b.universityName);
        }
        setLogoUrl(b.logoUrl || null);
      })
      .catch(() => {});
  };

  // Load persistent seen notification keys from PostgreSQL
  const loadSeenKeys = useCallback(() => {
    if (!user) return;
    apiFetch<{ seenKeys: string[] }>("/api/notifications/seen")
      .then((r) => setSeenIds(r.seenKeys ?? []))
      .catch(() => {});
  }, [user]);

  const fetchNotifications = useCallback(() => {
    if (!user) return;
    apiFetch<{ notifications: AppNotification[] }>("/api/reports/dashboard")
      .then((res) => setAllNotifications(res.notifications ?? []))
      .catch(() => {});
  }, [user]);

  useEffect(() => {
    loadBranding();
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
    loadSeenKeys();
  }, [loadSeenKeys]);

  useEffect(() => {
    fetchNotifications();
    const timer = window.setInterval(fetchNotifications, 20000);
    return () => window.clearInterval(timer);
  }, [fetchNotifications, tab]);

  const markSeenAndOpen = (notif: AppNotification) => {
    setSeenIds((prev) => (prev.includes(notif.id) ? prev : [...prev, notif.id]));
    apiFetch("/api/notifications/mark-seen", {
      method: "POST",
      body: JSON.stringify({ key: notif.id }),
    }).catch(() => {});
    setBellOpen(false);
    setTab(notif.targetTab);
  };

  const markAllSeen = () => {
    const keys = allNotifications.map((n) => n.id);
    setSeenIds((prev) => Array.from(new Set([...prev, ...keys])));
    apiFetch("/api/notifications/mark-all-seen", {
      method: "POST",
      body: JSON.stringify({ keys }),
    }).catch(() => {});
    setBellOpen(false);
  };

  if (!user) return null;

  const unseenNotifs = allNotifications.filter((n) => !seenIds.includes(n.id));
  const reqAlertCount = unseenNotifs.filter((n) => n.targetTab === "requests").length;
  const procAlertCount = unseenNotifs.filter((n) => n.targetTab === "procurement").length;
  const finAlertCount = unseenNotifs.filter((n) => n.targetTab === "finance").length;
  const supAlertCount = unseenNotifs.filter((n) => n.targetTab === "supplierPortal").length;
  const totalUnseen = unseenNotifs.length;

  const isAdmin = user.role === "ADMIN";
  const isSupplier = user.role === "SUPPLIER";
  const canSeeCatalogue = !isSupplier && !isAdmin;
  const canSeeRequests = !isSupplier && user.role !== "FINANCE";
  const canSeeDistribution = ["ADMIN", "UNIVERSITY_APPROVER", "COLLEGE_APPROVER", "DEPT_HEAD"].includes(user.role);
  const canSeeAssets = user.role === "STORE_KEEPER";
  const canSeeMaintenance = user.role === "STORE_KEEPER";
  const canSeeLedger = user.role === "STORE_KEEPER";
  const canSeeProcurement = ["ADMIN", "PROCUREMENT", "STORE_KEEPER", "UNIVERSITY_APPROVER"].includes(user.role);
  const canSeeFinance = ["FINANCE", "COLLEGE_APPROVER", "UNIVERSITY_APPROVER"].includes(user.role);

  const navItems: Array<{ id: Tab; label: string; icon: ReactNode; badge?: number }> = [
    { id: "home", label: t("overview"), icon: <LayoutDashboard size={17} /> },
    ...(isSupplier ? [{ id: "supplierPortal" as Tab, label: t("supplierPortal"), icon: <Truck size={17} />, badge: supAlertCount }] : []),
    ...(canSeeCatalogue ? [{ id: "catalogue" as Tab, label: t("catalogue"), icon: <Package size={17} /> }] : []),
    ...(canSeeAssets ? [{ id: "assets" as Tab, label: t("assets"), icon: <Cpu size={17} /> }] : []),
    ...(canSeeMaintenance ? [{ id: "maintenance" as Tab, label: t("maintenance"), icon: <Wrench size={17} /> }] : []),
    ...(canSeeRequests ? [{ id: "requests" as Tab, label: t("requests"), icon: <ClipboardList size={17} />, badge: reqAlertCount }] : []),
    ...(canSeeDistribution ? [{ id: "distribution" as Tab, label: t("distribution"), icon: <Layers size={17} /> }] : []),
    ...(canSeeProcurement
      ? [{
          id: "procurement" as Tab,
          label:
            user.role === "STORE_KEEPER"
              ? t("incomingDeliveries")
              : user.role === "ADMIN"
              ? t("purchaseApprovals")
              : t("procurement"),
          icon: <ShoppingCart size={17} />,
          badge: procAlertCount,
        }]
      : []),
    ...(canSeeFinance ? [{ id: "finance" as Tab, label: t("finance"), icon: <ClipboardList size={17} />, badge: finAlertCount }] : []),
    ...(canSeeLedger ? [{ id: "ledger" as Tab, label: t("ledger"), icon: <ArrowLeftRight size={17} /> }] : []),
    ...(!isSupplier ? [{ id: "activity" as Tab, label: t("activity"), icon: <Clock size={17} /> }] : []),
    ...(isAdmin
      ? [
          { id: "users" as Tab, label: t("users"), icon: <Users size={17} /> },
          { id: "org" as Tab, label: t("org"), icon: <Building2 size={17} /> },
          { id: "audit" as Tab, label: t("audit"), icon: <ShieldAlert size={17} /> },
          { id: "backups" as Tab, label: t("backups"), icon: <ShieldAlert size={17} /> },
        ]
      : []),
    { id: "account", label: t("profile"), icon: <UserCircle size={17} /> },
  ];

  const activeIdx = Math.max(0, navItems.findIndex((n) => n.id === tab));

  return (
    <div style={{ display: "flex", minHeight: "100vh" }}>
      <aside
        className="app-sidebar"
        style={{
          width: sidebarCollapsed ? 76 : 248,
          padding: sidebarCollapsed ? "18px 12px" : 20,
          display: "flex",
          flexDirection: "column",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 18 }}>
          <EduLogoImage size={38} customUrl={logoUrl} />
          {!sidebarCollapsed && (
            <div style={{ overflow: "hidden" }}>
              <div style={{ fontSize: 10, color: "#F1C40F", fontWeight: 700, letterSpacing: "0.05em" }}>EDU • BISHOFTU</div>
              <h2 style={{ fontSize: 13, margin: 0, color: "#fff", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                {lang === "am" ? t("appTitle") : universityName}
              </h2>
            </div>
          )}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 18, padding: "8px", background: "#162638", borderRadius: 8 }}>
          <UserAvatar fullName={user.fullName} avatarUrl={user.avatarUrl} size={34} />
          {!sidebarCollapsed && (
            <div style={{ fontSize: 12, overflow: "hidden" }}>
              <div style={{ fontWeight: 600, color: "#fff", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{user.fullName}</div>
              <div style={{ color: "#38bdf8" }}>{user.role}</div>
            </div>
          )}
        </div>

        <nav className="nav-list">
          <span className="nav-active-bar" style={{ transform: `translateY(${activeIdx * 42 + 2}px)` }} />
          {navItems.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                title={item.label}
                onClick={() => setTab(item.id)}
                style={{
                  height: 38,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: sidebarCollapsed ? "center" : "space-between",
                  padding: sidebarCollapsed ? "0 8px" : "0 12px 0 14px",
                  borderRadius: 8,
                  border: "none",
                  background: active ? "#1A73E8" : "transparent",
                  color: "#fff",
                  fontSize: 14,
                  fontWeight: 500,
                }}
              >
                <span style={{ display: "flex", alignItems: "center", gap: 10, whiteSpace: "nowrap" }}>
                  {item.icon}
                  {!sidebarCollapsed && <span>{item.label}</span>}
                </span>
                {!sidebarCollapsed && item.badge !== undefined && item.badge > 0 && (
                  <span style={{ background: "#F1C40F", color: "#0D1B2A", fontSize: 11, fontWeight: 800, padding: "1px 7px", borderRadius: 999 }}>
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </aside>

      <div style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, background: "#F9FAFB" }}>
        <header
          style={{
            background: "#0D1B2A",
            borderBottom: "1px solid #1E293B",
            padding: "11px 24px",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 12,
            color: "#FFFFFF",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            <button
              onClick={() => setSidebarCollapsed((c) => !c)}
              title="Toggle Sidebar"
              style={{ background: "#162638", borderColor: "#334155", color: "#fff", padding: "6px 9px", display: "inline-flex", alignItems: "center" }}
            >
              <Menu size={16} />
            </button>

            <strong style={{ color: "#FFFFFF", fontSize: 13 }}>
              {user.supplier
                ? `Vendor Portal • ${user.supplier.name}`
                : user.department
                ? `${user.college?.code} • ${user.department.name}`
                : user.college
                ? user.college.name
                : t("appTitle")}
            </strong>

            {canSeeRequests && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setTab("requests");
                }}
                style={{ display: "flex", alignItems: "center", border: "1px solid #334155", borderRadius: 8, padding: "2px 10px", background: "#162638" }}
              >
                <Search size={14} color="#94A3B8" />
                <input
                  ref={searchInputRef}
                  placeholder={t("searchPlaceholder")}
                  value={globalSearch}
                  onChange={(e) => setGlobalSearch(e.target.value)}
                  style={{ border: "none", background: "transparent", color: "#FFFFFF", boxShadow: "none", padding: "4px 8px", fontSize: 13, width: 150 }}
                />
                <span style={{ fontSize: 10, fontFamily: "var(--font-mono)", color: "#94A3B8", border: "1px solid #334155", borderRadius: 4, padding: "1px 5px" }}>
                  Ctrl+K
                </span>
              </form>
            )}
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <button
              onClick={toggleLang}
              title="Switch Language (English / Amharic)"
              style={{ background: "#162638", borderColor: "#334155", color: "#F1C40F", fontSize: 12, fontWeight: 700, padding: "6px 10px" }}
            >
              {lang === "en" ? "አማርኛ" : "EN"}
            </button>

            <span style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12, color: "#CBD5E1", background: "#162638", padding: "5px 10px", borderRadius: 999, border: "1px solid #334155" }}>
              <Clock size={13} /> 15m
            </span>

            <button
              onClick={() => setBellOpen(true)}
              title={t("notifications")}
              className={totalUnseen > 0 ? "bell-alert-btn" : undefined}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                padding: "6px 11px",
                background: totalUnseen > 0 ? "#F1C40F" : "#162638",
                borderColor: totalUnseen > 0 ? "#F1C40F" : "#334155",
                color: totalUnseen > 0 ? "#0D1B2A" : "#94A3B8",
                fontWeight: 800,
                fontFamily: "var(--font-mono)",
                fontSize: 13,
              }}
            >
              <span className={totalUnseen > 0 ? "bell-icon-ring" : undefined}>
                <Bell size={16} color={totalUnseen > 0 ? "#0D1B2A" : "#F1C40F"} />
              </span>
              <span>{totalUnseen}</span>
            </button>

            <button
              onClick={() => setTab("account")}
              title={t("profile")}
              style={{ display: "inline-flex", alignItems: "center", gap: 7, padding: "4px 10px", background: "#162638", borderColor: "#334155", color: "#FFFFFF" }}
            >
              <UserAvatar fullName={user.fullName} avatarUrl={user.avatarUrl} size={22} />
              <span style={{ fontSize: 12, fontWeight: 600 }}>{user.username}</span>
            </button>

            <button
              onClick={() => logout()}
              title={t("signOut")}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                padding: "6px 12px",
                background: "#E74C3C",
                borderColor: "#E74C3C",
                color: "#FFFFFF",
                fontSize: 13,
                fontWeight: 600,
              }}
            >
              <LogOut size={14} /> {t("signOut")}
            </button>
          </div>
        </header>

        <main style={{ flex: 1, padding: 26 }}>
          <div style={{ maxWidth: 1280, margin: "0 auto", background: "#ffffff", borderRadius: 12, padding: 24, border: "1px solid #E5E7EB", boxShadow: "0 1px 4px rgba(13, 27, 42, 0.05)" }}>
            {tab === "home" && <DashboardPage onNavigate={(nextTab: Tab) => setTab(nextTab)} />}
            {tab === "supplierPortal" && isSupplier && <SupplierPortalPage />}
            {tab === "catalogue" && canSeeCatalogue && <CataloguePage />}
            {tab === "assets" && canSeeAssets && <AssetsCenterPage />}
            {tab === "maintenance" && canSeeMaintenance && <MaintenancePage />}
            {tab === "requests" && canSeeRequests && <RequestsPage externalSearch={globalSearch} />}
            {tab === "distribution" && canSeeDistribution && <DistributionPage />}
            {tab === "procurement" && canSeeProcurement && <ProcurementPage />}
            {tab === "finance" && canSeeFinance && <FinancePage />}
            {tab === "ledger" && canSeeLedger && <StockLedgerPage />}
            {tab === "activity" && !isSupplier && <ActivityPage />}
            {tab === "users" && isAdmin && <AdminUsersPage />}
            {tab === "org" && isAdmin && <AdminOrgPage onBrandingChanged={loadBranding} />}
            {tab === "audit" && isAdmin && <AuditLogPage />}
            {tab === "backups" && isAdmin && <BackupRestorePage />}
            {tab === "account" && <AccountPage />}
          </div>
        </main>
      </div>

      {bellOpen && (
        <AppModal
          title={`${t("notifications")} (${unseenNotifs.length})`}
          subtitle="Synced with PostgreSQL across all devices — click any item to open and clear"
          accent="#F1C40F"
          onClose={() => setBellOpen(false)}
        >
          {unseenNotifs.length === 0 ? (
            <p style={{ color: "#6B7280", margin: 0 }}>{t("noNotifs")}</p>
          ) : (
            <div style={{ display: "grid", gap: 8 }}>
              <div style={{ display: "flex", justifyContent: "flex-end" }}>
                <button onClick={markAllSeen} style={{ fontSize: 12 }}>✓ {t("clearAll")}</button>
              </div>
              {unseenNotifs.map((n) => (
                <div
                  key={n.id}
                  className="hover-card"
                  onClick={() => markSeenAndOpen(n)}
                  style={{
                    cursor: "pointer",
                    background: "#F9FAFB",
                    border: "1px solid #E5E7EB",
                    borderLeft: `5px solid ${n.severity === "warning" ? "#E67E22" : "#1A73E8"}`,
                    borderRadius: 10,
                    padding: "10px 14px",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 10,
                  }}
                >
                  <div>
                    <strong style={{ fontSize: 14, color: "#0D1B2A" }}>{n.title}</strong>
                    <div style={{ fontSize: 12, color: "#4F5B67", marginTop: 2 }}>{n.detail}</div>
                  </div>
                  <span style={{ fontSize: 12, fontWeight: 700, color: "#1A73E8", whiteSpace: "nowrap", display: "inline-flex", alignItems: "center", gap: 4 }}>
                    <Check size={13} /> Open →
                  </span>
                </div>
              ))}
            </div>
          )}
        </AppModal>
      )}
    </div>
  );
}

function AppGate() {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div style={{ padding: 40, maxWidth: 800, margin: "40px auto" }}>
        <ShimmerLoader rows={3} />
      </div>
    );
  }
  if (!user) return <LoginPage />;
  return <Workspace key={user.id} />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <I18nProvider>
        <ToastProvider>
          <ModalProvider>
            <AuthProvider>
              <AppGate />
            </AuthProvider>
          </ModalProvider>
        </ToastProvider>
      </I18nProvider>
    </ErrorBoundary>
  );
}