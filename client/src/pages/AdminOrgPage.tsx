import { useEffect, useState } from "react";
import { apiFetch } from "../lib/api";
import type { CollegeWithDepts } from "../types";

export default function AdminOrgPage() {
  const [colleges, setColleges] = useState<CollegeWithDepts[]>([]);
  const [msg, setMsg] = useState<string | null>(null);

  const load = async () => {
    const res = await apiFetch<{ colleges: CollegeWithDepts[] }>("/api/org/colleges");
    setColleges(res.colleges);
  };

  useEffect(() => { load(); }, []);

  const renameCollege = async (c: CollegeWithDepts) => {
    const name = window.prompt("New College Name:", c.name);
    if (!name || name === c.name) return;
    await apiFetch(`/api/org/colleges/${c.id}`, { method: "PATCH", body: JSON.stringify({ name }) });
    setMsg("College updated.");
    await load();
  };

  const addDepartment = async (collegeId: string) => {
    const code = window.prompt("Department Code (e.g., BIO):");
    if (!code) return;
    const name = window.prompt("Department Name (e.g., Biology):");
    if (!name) return;
    await apiFetch("/api/org/departments", { method: "POST", body: JSON.stringify({ collegeId, code, name }) });
    setMsg("Department added.");
    await load();
  };

  return (
    <div>
      <h2 style={{ marginTop: 0 }}>3 Colleges & Departments</h2>
      {msg && <p style={{ color: "#15803d", background: "#dcfce7", padding: 10, borderRadius: 8 }}>{msg}</p>}

      <div style={{ display: "grid", gap: 16 }}>
        {colleges.map((c) => (
          <div key={c.id} style={{ border: "1px solid #e2e8f0", borderRadius: 10, padding: 16 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 style={{ margin: 0 }}>{c.code} — {c.name}</h3>
              <div style={{ display: "flex", gap: 8 }}>
                <button onClick={() => renameCollege(c)} style={{ padding: "6px 10px", cursor: "pointer" }}>Rename College</button>
                <button onClick={() => addDepartment(c.id)} style={{ padding: "6px 10px", cursor: "pointer" }}>+ Add Department</button>
              </div>
            </div>
            <ul style={{ marginTop: 12, marginBottom: 0 }}>
              {c.departments.map((d) => (
                <li key={d.id}><strong>{d.code}</strong> — {d.name}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}