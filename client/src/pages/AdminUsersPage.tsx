import { useEffect, useState, type FormEvent } from "react";
import { Plus, Search } from "lucide-react";
import { apiFetch } from "../lib/api";
import { useToast } from "../context/ToastContext";
import { useModal } from "../context/ModalContext";
import AppModal from "../components/AppModal";
import UserAvatar from "../components/UserAvatar";
import ShimmerLoader from "../components/ShimmerLoader";
import type { CollegeWithDepts, ManagedUser, Role, SupplierSummary } from "../types";

const ROLES: Role[] = [
  "ADMIN",
  "STORE_KEEPER",
  "STAFF",
  "DEPT_HEAD",
  "COLLEGE_APPROVER",
  "UNIVERSITY_APPROVER",
  "PROCUREMENT",
  "FINANCE",
  "SUPPLIER",
];

const ROLE_RING_COLORS: Record<string, string> = {
  ADMIN: "#F3E8FF",
  STORE_KEEPER: "#CCFBF1",
  STAFF: "#DBEAFE",
  DEPT_HEAD: "#FEF9C3",
  COLLEGE_APPROVER: "#E0E7FF",
  UNIVERSITY_APPROVER: "#FCE7F3",
  PROCUREMENT: "#FFEDD5",
  FINANCE: "#DCFCE7",
  SUPPLIER: "#F1F5F9",
};

export default function AdminUsersPage() {
  const toast = useToast();
  const modal = useModal();

  const [loading, setLoading] = useState(true);
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [colleges, setColleges] = useState<CollegeWithDepts[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierSummary[]>([]);
  const [search, setSearch] = useState("");
  const [sortOrder, setSortOrder] = useState<"desc" | "asc">("desc");
  const [viewMode, setViewMode] = useState<"cards" | "table">("cards");
  const [showCreateModal, setShowCreateModal] = useState(false);

  const [username, setUsername] = useState("");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("Inventory@2026");
  const [role, setRole] = useState<Role>("STAFF");
  const [collegeId, setCollegeId] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [supplierId, setSupplierId] = useState("");
  const [isDemoAccount, setIsDemoAccount] = useState(true);

  const load = async () => {
    try {
      const [uRes, cRes, sRes] = await Promise.all([
        apiFetch<{ users: ManagedUser[] }>("/api/users"),
        apiFetch<{ colleges: CollegeWithDepts[] }>("/api/org/colleges"),
        apiFetch<{ suppliers: SupplierSummary[] }>("/api/suppliers"),
      ]);
      setUsers(uRes.users);
      setColleges(cRes.colleges);
      setSuppliers(sRes.suppliers);

      if (cRes.colleges[0] && !collegeId) {
        setCollegeId(cRes.colleges[0].id);
        setDepartmentId(cRes.colleges[0].departments[0]?.id ?? "");
      }
      if (sRes.suppliers[0] && !supplierId) {
        setSupplierId(sRes.suppliers[0].id);
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to load users");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const selectedCollege = colleges.find((c) => c.id === collegeId) ?? colleges[0];
  const needsDept = role === "STAFF" || role === "DEPT_HEAD";
  const needsCollege = role === "COLLEGE_APPROVER" || needsDept;
  const needsSupplier = role === "SUPPLIER";

  const handleRoleChange = (nextRole: Role) => {
    setRole(nextRole);
    const col = colleges.find((c) => c.id === collegeId) ?? colleges[0];
    if (col) {
      setCollegeId(col.id);
      if (!col.departments.some((d) => d.id === departmentId)) {
        setDepartmentId(col.departments[0]?.id ?? "");
      }
    }
    if (nextRole === "SUPPLIER" && !supplierId && suppliers[0]) {
      setSupplierId(suppliers[0].id);
    }
  };

  const createUser = async (e: FormEvent) => {
    e.preventDefault();
    const effectiveCollegeId = needsCollege ? (collegeId || colleges[0]?.id || null) : null;
    const effectiveDeptId = needsDept ? (departmentId || selectedCollege?.departments[0]?.id || null) : null;
    const effectiveSupplierId = needsSupplier ? (supplierId || suppliers[0]?.id || null) : null;

    try {
      await apiFetch("/api/users", {
        method: "POST",
        body: JSON.stringify({
          username: username.trim(),
          fullName: fullName.trim(),
          email: email.trim(),
          password,
          role,
          isDemoAccount,
          collegeId: effectiveCollegeId,
          departmentId: effectiveDeptId,
          supplierId: effectiveSupplierId,
        }),
      });
      setUsername("");
      setFullName("");
      setEmail("");
      setShowCreateModal(false);
      toast.success(isDemoAccount ? "User created & added to Demo Accounts!" : "User created!");
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to create user");
    }
  };

  const toggleActive = async (u: ManagedUser) => {
    const ok = await modal.confirm({
      title: u.isActive ? `Disable ${u.username}?` : `Enable ${u.username}?`,
      message: u.isActive
        ? "This user will immediately lose access to the system."
        : "This user will be allowed to sign in again.",
      confirmLabel: u.isActive ? "Disable User" : "Enable User",
      tone: u.isActive ? "danger" : "success",
    });
    if (!ok) return;
    try {
      await apiFetch(`/api/users/${u.id}`, { method: "PATCH", body: JSON.stringify({ isActive: !u.isActive }) });
      toast.success(`Updated ${u.username}.`);
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Update failed");
    }
  };

  const toggleDemo = async (u: ManagedUser) => {
    try {
      await apiFetch(`/api/users/${u.id}`, { method: "PATCH", body: JSON.stringify({ isDemoAccount: !u.isDemoAccount }) });
      toast.success(`Demo switcher updated for ${u.username}.`);
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Update failed");
    }
  };

  const resetPassword = async (u: ManagedUser) => {
    const res = await modal.prompt({
      title: `Reset Password — ${u.username}`,
      message: "Set a temporary password (at least 8 characters) and clear any login lockout.",
      tone: "warning",
      confirmLabel: "Reset Password",
      fields: [
        { name: "newPassword", label: "New Temporary Password", type: "text", defaultValue: "Inventory@2026", required: true, minLength: 8 },
      ],
    });
    if (!res) return;
    try {
      const out = await apiFetch<{ message: string }>(`/api/users/${u.id}/reset-password`, {
        method: "POST",
        body: JSON.stringify({ newPassword: res.newPassword }),
      });
      toast.success(out.message);
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Reset failed");
    }
  };

  if (loading) return <ShimmerLoader rows={5} />;

  const filtered = users
    .filter((u) => {
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return (
        u.fullName.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q)
      );
    })
    .sort((a, b) => {
      const tA = new Date(a.createdAt ?? 0).getTime();
      const tB = new Date(b.createdAt ?? 0).getTime();
      return sortOrder === "desc" ? tB - tA : tA - tB;
    });

  const scopeOf = (u: ManagedUser) =>
    u.supplier
      ? u.supplier.name
      : u.department
      ? `${u.college?.code} / ${u.department.name}`
      : u.college
      ? u.college.name
      : "Central University";

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 18 }}>
        <h2 style={{ margin: 0 }}>Directory & User Accounts ({filtered.length})</h2>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <div style={{ display: "flex", alignItems: "center", border: "1px solid #D1D5DB", borderRadius: 8, padding: "2px 10px", background: "#fff" }}>
            <Search size={14} color="#6B7280" />
            <input placeholder="Search users..." value={search} onChange={(e) => setSearch(e.target.value)} style={{ border: "none", boxShadow: "none", width: 140 }} />
          </div>
          <select value={sortOrder} onChange={(e) => setSortOrder(e.target.value as "desc" | "asc")}>
            <option value="desc">Newest First (Date & Time ↓)</option>
            <option value="asc">Oldest First (Date & Time ↑)</option>
          </select>
          <button onClick={() => setViewMode(viewMode === "cards" ? "table" : "cards")}>
            {viewMode === "cards" ? "Table View" : "Card Grid"}
          </button>
          <button
            onClick={() => setShowCreateModal(true)}
            style={{ background: "#1A73E8", color: "#fff", border: "none", display: "inline-flex", alignItems: "center", gap: 6 }}
          >
            <Plus size={16} /> Create User
          </button>
        </div>
      </div>

      {viewMode === "cards" ? (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: 16 }}>
          {filtered.map((u, idx) => (
            <div
              key={u.id}
              className="hover-card"
              style={{
                background: "#FFFFFF",
                border: "1px solid #E5E7EB",
                borderRadius: 12,
                padding: 20,
                boxShadow: "0 2px 10px rgba(13, 27, 42, 0.05)",
                display: "grid",
                gap: 14,
                animation: "rowSlideIn 180ms ease-out both",
                animationDelay: `${Math.min(idx, 10) * 20}ms`,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                <div
                  style={{
                    width: 56,
                    height: 56,
                    borderRadius: "50%",
                    background: ROLE_RING_COLORS[u.role] ?? "#EFF6FF",
                    display: "grid",
                    placeItems: "center",
                    flexShrink: 0,
                  }}
                >
                  <UserAvatar fullName={u.fullName} avatarUrl={u.avatarUrl} size={46} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 16, fontWeight: 700, color: "#0D1B2A" }}>{u.fullName}</div>
                  <div style={{ fontSize: 13, color: "#6B7280", marginTop: 2 }}>
                    {u.role.replaceAll("_", " ")} @ {scopeOf(u)}
                  </div>
                </div>
              </div>

              <div style={{ fontSize: 13, color: "#4F5B67", lineHeight: 1.5 }}>
                <div style={{ fontWeight: 600, color: "#1F2937", marginBottom: 4 }}>
                  Username: <code className="mono-id">{u.username}</code>
                </div>
                <div>
                  Status:{" "}
                  <strong style={{ color: u.isActive ? "#1E8449" : "#E74C3C" }}>
                    {u.isActive ? "Active Account" : "Disabled"}
                  </strong>{" "}
                  • Demo Switcher: <strong>{u.isDemoAccount ? "ON" : "OFF"}</strong>
                </div>
                {u.createdAt && (
                  <div style={{ fontSize: 11, color: "#6B7280", fontFamily: "var(--font-mono)", marginTop: 4 }}>
                    Created: {new Date(u.createdAt).toLocaleString()}
                  </div>
                )}
              </div>

              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", paddingTop: 10, borderTop: "1px solid #F3F4F6" }}>
                <button onClick={() => toggleDemo(u)} style={{ fontSize: 12, padding: "5px 10px" }}>
                  {u.isDemoAccount ? "Hide Demo" : "Add Demo"}
                </button>
                <button onClick={() => resetPassword(u)} style={{ fontSize: 12, padding: "5px 10px" }}>
                  Reset PW
                </button>
                <button
                  onClick={() => toggleActive(u)}
                  style={{
                    fontSize: 12,
                    padding: "5px 10px",
                    color: u.isActive ? "#E74C3C" : "#1E8449",
                    borderColor: u.isActive ? "#FECACA" : "#BBF7D0",
                  }}
                >
                  {u.isActive ? "Disable" : "Enable"}
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <table>
          <thead>
            <tr>
              <th>User</th>
              <th>Role</th>
              <th>Scope</th>
              <th>Created</th>
              <th>Demo Switcher</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((u) => (
              <tr key={u.id}>
                <td>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <UserAvatar fullName={u.fullName} avatarUrl={u.avatarUrl} size={32} />
                    <div>
                      <div style={{ fontWeight: 600 }}>{u.fullName}</div>
                      <code className="mono-id">{u.username}</code>
                    </div>
                  </div>
                </td>
                <td><code>{u.role}</code></td>
                <td>{scopeOf(u)}</td>
                <td style={{ fontFamily: "var(--font-mono)", fontSize: 12 }}>{u.createdAt ? new Date(u.createdAt).toLocaleString() : "-"}</td>
                <td><button onClick={() => toggleDemo(u)} style={{ fontSize: 12 }}>{u.isDemoAccount ? "Demo: ON" : "Demo: OFF"}</button></td>
                <td><span style={{ color: u.isActive ? "#1E8449" : "#E74C3C", fontWeight: 600 }}>{u.isActive ? "Active" : "Disabled"}</span></td>
                <td>
                  <div style={{ display: "flex", gap: 6 }}>
                    <button onClick={() => toggleActive(u)}>{u.isActive ? "Disable" : "Enable"}</button>
                    <button onClick={() => resetPassword(u)}>Reset PW</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {showCreateModal && (
        <AppModal
          title="Create New User Account"
          subtitle="Assign role, college/department or supplier scope"
          accent="#1A73E8"
          onClose={() => setShowCreateModal(false)}
        >
          <form onSubmit={createUser} style={{ display: "grid", gap: 12 }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 10 }}>
              <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
                Username (min 3, no spaces)
                <input value={username} onChange={(e) => setUsername(e.target.value)} required minLength={3} autoFocus />
              </label>
              <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
                Full Name
                <input value={fullName} onChange={(e) => setFullName(e.target.value)} required />
              </label>
              <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
                Email (optional)
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              </label>
              <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
                Password (min 8 chars)
                <input type="text" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} />
              </label>
              <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
                Role
                <select value={role} onChange={(e) => handleRoleChange(e.target.value as Role)}>
                  {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
              </label>

              {needsCollege && (
                <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
                  College
                  <select
                    value={collegeId}
                    onChange={(e) => {
                      const cid = e.target.value;
                      setCollegeId(cid);
                      const col = colleges.find((c) => c.id === cid);
                      setDepartmentId(col?.departments[0]?.id ?? "");
                    }}
                  >
                    {colleges.map((c) => <option key={c.id} value={c.id}>{c.code} - {c.name}</option>)}
                  </select>
                </label>
              )}

              {needsDept && (
                <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
                  Department
                  <select value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
                    {selectedCollege?.departments.map((d) => <option key={d.id} value={d.id}>{d.code} - {d.name}</option>)}
                  </select>
                </label>
              )}

              {needsSupplier && (
                <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
                  Linked Supplier
                  <select value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
                    {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </label>
              )}
            </div>

            <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 13, cursor: "pointer" }}>
              <input type="checkbox" checked={isDemoAccount} onChange={(e) => setIsDemoAccount(e.target.checked)} />
              Show in Login Demo Accounts switcher
            </label>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 6 }}>
              <button type="button" onClick={() => setShowCreateModal(false)}>Cancel</button>
              <button type="submit" style={{ background: "#1A73E8", color: "#fff", border: "none", fontWeight: 600 }}>
                Create Account
              </button>
            </div>
          </form>
        </AppModal>
      )}
    </div>
  );
}