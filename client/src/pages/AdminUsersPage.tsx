import { useEffect, useState, type FormEvent } from "react";
import { apiFetch } from "../lib/api";
import type { CollegeWithDepts, ManagedUser, Role, SupplierSummary } from "../types";

const ROLES: Role[] = [
  "ADMIN",
  "STORE_KEEPER",
  "STAFF",
  "DEPT_HEAD",
  "COLLEGE_APPROVER",
  "UNIVERSITY_APPROVER",
  "PROCUREMENT",
  "SUPPLIER",
  "FINANCE",
];

export default function AdminUsersPage() {
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [colleges, setColleges] = useState<CollegeWithDepts[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierSummary[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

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
      setErr(error instanceof Error ? error.message : "Failed to load users");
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
    setMsg(null);
    setErr(null);

    const effectiveCollegeId = needsCollege ? (collegeId || colleges[0]?.id || null) : null;
    const effectiveDeptId = needsDept
      ? (departmentId || selectedCollege?.departments[0]?.id || null)
      : null;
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
      setMsg(
        isDemoAccount
          ? "User created and added to Login Demo Accounts!"
          : "User created successfully!"
      );
      await load();
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Failed to create user");
    }
  };

  const toggleActive = async (u: ManagedUser) => {
    setErr(null);
    setMsg(null);
    try {
      await apiFetch(`/api/users/${u.id}`, {
        method: "PATCH",
        body: JSON.stringify({ isActive: !u.isActive }),
      });
      await load();
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Update failed");
    }
  };

  const toggleDemo = async (u: ManagedUser) => {
    setErr(null);
    setMsg(null);
    try {
      await apiFetch(`/api/users/${u.id}`, {
        method: "PATCH",
        body: JSON.stringify({ isDemoAccount: !u.isDemoAccount }),
      });
      await load();
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Update failed");
    }
  };

  const resetPassword = async (u: ManagedUser) => {
    const newPassword = window.prompt(`Enter new temporary password (min 8 chars) for ${u.username}:`);
    if (!newPassword) return;
    setErr(null);
    setMsg(null);
    try {
      const res = await apiFetch<{ message: string }>(`/api/users/${u.id}/reset-password`, {
        method: "POST",
        body: JSON.stringify({ newPassword }),
      });
      setMsg(res.message);
      await load();
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Reset failed");
    }
  };

  return (
    <div>
      <h2 style={{ marginTop: 0 }}>User Management</h2>
      {msg && <p style={{ color: "#15803d", background: "#dcfce7", padding: 10, borderRadius: 8 }}>{msg}</p>}
      {err && <p style={{ color: "#991b1b", background: "#fee2e2", padding: 10, borderRadius: 8 }}>{err}</p>}

      <form onSubmit={createUser} style={{ background: "#f8fafc", padding: 16, borderRadius: 10, border: "1px solid #e2e8f0", marginBottom: 24, display: "grid", gap: 10 }}>
        <div style={{ fontWeight: 600, fontSize: 14 }}>Create New Account</div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10 }}>
          <input placeholder="Username (min 3, no spaces)" value={username} onChange={(e) => setUsername(e.target.value)} required />
          <input placeholder="Full Name" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
          <input placeholder="Email (optional)" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <input placeholder="Password (min 8 chars)" type="text" value={password} onChange={(e) => setPassword(e.target.value)} required />

          <select value={role} onChange={(e) => handleRoleChange(e.target.value as Role)}>
            {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>

          {needsCollege && (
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
          )}

          {needsDept && (
            <select value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
              {selectedCollege?.departments.map((d) => <option key={d.id} value={d.id}>{d.code} - {d.name}</option>)}
            </select>
          )}

          {needsSupplier && (
            <select value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
              {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          )}
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
          <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13, cursor: "pointer" }}>
            <input
              type="checkbox"
              checked={isDemoAccount}
              onChange={(e) => setIsDemoAccount(e.target.checked)}
            />
            Show in Login Demo Accounts switcher
          </label>

          <button type="submit" style={{ background: "#1d4ed8", color: "#fff", border: "none", padding: "9px 16px" }}>
            + Create User
          </button>
        </div>
      </form>

      <table>
        <thead>
          <tr>
            <th>Username</th>
            <th>Full Name</th>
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
              <td style={{ fontWeight: 600 }}>{u.username}</td>
              <td>{u.fullName}</td>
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
                <span style={{ color: u.isActive ? "#15803d" : "#b91c1c", fontWeight: 600 }}>
                  {u.isActive ? "Active" : "Disabled"}
                </span>
              </td>
              <td style={{ display: "flex", gap: 6 }}>
                <button onClick={() => toggleActive(u)}>
                  {u.isActive ? "Disable" : "Enable"}
                </button>
                <button onClick={() => resetPassword(u)}>
                  Reset PW
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}