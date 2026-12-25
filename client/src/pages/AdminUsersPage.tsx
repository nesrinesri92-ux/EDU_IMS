import { useEffect, useState, type FormEvent } from "react";
import { Plus } from "lucide-react";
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

export default function AdminUsersPage() {
  const toast = useToast();
  const modal = useModal();

  const [loading, setLoading] = useState(true);
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [colleges, setColleges] = useState<CollegeWithDepts[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierSummary[]>([]);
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

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18 }}>
        <h2 style={{ margin: 0 }}>User Management ({users.length})</h2>
        <button
          onClick={() => setShowCreateModal(true)}
          style={{ background: "#1A73E8", color: "#fff", border: "none", display: "inline-flex", alignItems: "center", gap: 6 }}
        >
          <Plus size={16} /> Create User
        </button>
      </div>

      <table>
        <thead>
          <tr>
            <th>User</th>
            <th>Role</th>
            <th>Scope</th>
            <th>Demo Switcher</th>
            <th>Status</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {users.map((u) => (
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
              <td>
                {u.supplier
                  ? `Supplier: ${u.supplier.name}`
                  : u.department
                  ? `${u.college?.code} / ${u.department.name}`
                  : u.college
                  ? u.college.name
                  : "University-wide"}
              </td>
              <td>
                <button onClick={() => toggleDemo(u)} style={{ fontSize: 12 }}>
                  {u.isDemoAccount ? "Demo: ON" : "Demo: OFF"}
                </button>
              </td>
              <td>
                <span style={{ color: u.isActive ? "#1E8449" : "#E74C3C", fontWeight: 600 }}>
                  {u.isActive ? "Active" : "Disabled"}
                </span>
              </td>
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

      {/* Create User Popup Modal */}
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