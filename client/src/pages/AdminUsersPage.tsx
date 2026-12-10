import { useEffect, useState, type FormEvent } from "react";
import { apiFetch } from "../lib/api";
import type { CollegeWithDepts, ManagedUser, Role } from "../types";

const ROLES: Role[] = [
  "ADMIN",
  "STORE_KEEPER",
  "STAFF",
  "DEPT_HEAD",
  "COLLEGE_APPROVER",
  "UNIVERSITY_APPROVER",
  "PROCUREMENT",
];

export default function AdminUsersPage() {
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [colleges, setColleges] = useState<CollegeWithDepts[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const [username, setUsername] = useState("");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("Inventory@2026");
  const [role, setRole] = useState<Role>("STAFF");
  const [collegeId, setCollegeId] = useState("");
  const [departmentId, setDepartmentId] = useState("");

  const load = async () => {
    const [uRes, cRes] = await Promise.all([
      apiFetch<{ users: ManagedUser[] }>("/api/users"),
      apiFetch<{ colleges: CollegeWithDepts[] }>("/api/org/colleges"),
    ]);
    setUsers(uRes.users);
    setColleges(cRes.colleges);
    if (!collegeId && cRes.colleges[0]) {
      setCollegeId(cRes.colleges[0].id);
      setDepartmentId(cRes.colleges[0].departments[0]?.id ?? "");
    }
  };

  useEffect(() => {
    load();
  }, []);

  const selectedCollege = colleges.find((c) => c.id === collegeId);
  const needsDept = role === "STAFF" || role === "DEPT_HEAD";
  const needsCollege = role === "COLLEGE_APPROVER" || needsDept;

  const createUser = async (e: FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    try {
      await apiFetch("/api/users", {
        method: "POST",
        body: JSON.stringify({
          username,
          fullName,
          password,
          role,
          collegeId: needsCollege ? collegeId || null : null,
          departmentId: needsDept ? departmentId || null : null,
        }),
      });
      setUsername("");
      setFullName("");
      setMsg("User created.");
      await load();
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Failed to create user");
    }
  };

  const toggleActive = async (u: ManagedUser) => {
    setErr(null);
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

  const resetPassword = async (u: ManagedUser) => {
    const newPassword = window.prompt(`Enter new temporary password (min 8 chars) for ${u.username}:`);
    if (!newPassword) return;
    setErr(null);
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

      <form onSubmit={createUser} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10, background: "#f8fafc", padding: 16, borderRadius: 10, border: "1px solid #e2e8f0", marginBottom: 24 }}>
        <input placeholder="Username" value={username} onChange={(e) => setUsername(e.target.value)} required style={{ padding: 8 }} />
        <input placeholder="Full Name" value={fullName} onChange={(e) => setFullName(e.target.value)} required style={{ padding: 8 }} />
        <input placeholder="Initial Password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required style={{ padding: 8 }} />
        <select value={role} onChange={(e) => setRole(e.target.value as Role)} style={{ padding: 8 }}>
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
            style={{ padding: 8 }}
          >
            {colleges.map((c) => <option key={c.id} value={c.id}>{c.code} - {c.name}</option>)}
          </select>
        )}

        {needsDept && (
          <select value={departmentId} onChange={(e) => setDepartmentId(e.target.value)} style={{ padding: 8 }}>
            {selectedCollege?.departments.map((d) => <option key={d.id} value={d.id}>{d.code} - {d.name}</option>)}
          </select>
        )}

        <button type="submit" style={{ padding: "8px 14px", background: "#1d4ed8", color: "#fff", border: "none", borderRadius: 6, cursor: "pointer" }}>
          + Add User
        </button>
      </form>

      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
        <thead>
          <tr style={{ textAlign: "left", borderBottom: "2px solid #cbd5e1" }}>
            <th style={{ padding: 8 }}>Username</th>
            <th style={{ padding: 8 }}>Full Name</th>
            <th style={{ padding: 8 }}>Role</th>
            <th style={{ padding: 8 }}>Scope</th>
            <th style={{ padding: 8 }}>Status</th>
            <th style={{ padding: 8 }}>Actions</th>
          </tr>
        </thead>
        <tbody>
          {users.map((u) => (
            <tr key={u.id} style={{ borderBottom: "1px solid #e2e8f0" }}>
              <td style={{ padding: 8, fontWeight: 600 }}>{u.username}</td>
              <td style={{ padding: 8 }}>{u.fullName}</td>
              <td style={{ padding: 8 }}><code>{u.role}</code></td>
              <td style={{ padding: 8 }}>
                {u.department ? `${u.college?.code} / ${u.department.name}` : u.college ? u.college.name : "University-wide"}
              </td>
              <td style={{ padding: 8 }}>
                <span style={{ color: u.isActive ? "#15803d" : "#b91c1c" }}>
                  {u.isActive ? "Active" : "Disabled"}
                </span>
              </td>
              <td style={{ padding: 8, display: "flex", gap: 6 }}>
                <button onClick={() => toggleActive(u)} style={{ padding: "4px 8px", cursor: "pointer" }}>
                  {u.isActive ? "Disable" : "Enable"}
                </button>
                <button onClick={() => resetPassword(u)} style={{ padding: "4px 8px", cursor: "pointer" }}>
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