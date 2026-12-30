import { useEffect, useState } from "react";
import { Clock, Search } from "lucide-react";
import { apiFetch } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import UserAvatar from "../components/UserAvatar";
import ShimmerLoader from "../components/ShimmerLoader";

interface ActivityEntry {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  unitLevel: "UNIVERSITY" | "COLLEGE" | "DEPARTMENT" | null;
  collegeId: string | null;
  departmentId: string | null;
  details: Record<string, unknown> | null;
  createdAt: string;
  actor: {
    username: string;
    fullName: string;
    role: string;
    avatarUrl?: string | null;
  } | null;
}

/**
 * Displays activity strictly scoped by the backend (/api/org/activity):
 *  - DEPT_HEAD / STAFF -> ONLY their own Department's activity
 *  - COLLEGE_APPROVER  -> ONLY their own College + its Departments' activity
 *  - University-wide   -> All organizational activity
 */
export default function ActivityPage() {
  const { user } = useAuth();
  const toast = useToast();

  const [loading, setLoading] = useState(true);
  const [logs, setLogs] = useState<ActivityEntry[]>([]);
  const [search, setSearch] = useState("");
  const [sortOrder, setSortOrder] = useState<"desc" | "asc">("desc");

  const load = async () => {
    try {
      const res = await apiFetch<{ logs: ActivityEntry[] }>("/api/org/activity");
      setLogs(res.logs);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to load activity");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (loading) return <ShimmerLoader rows={5} />;

  const filtered = logs
    .filter((l) => {
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return (
        l.action.toLowerCase().includes(q) ||
        l.entityType.toLowerCase().includes(q) ||
        (l.actor?.fullName.toLowerCase().includes(q) ?? false) ||
        (l.actor?.username.toLowerCase().includes(q) ?? false)
      );
    })
    .sort((a, b) => {
      const tA = new Date(a.createdAt).getTime();
      const tB = new Date(b.createdAt).getTime();
      return sortOrder === "desc" ? tB - tA : tA - tB;
    });

  const scopeLabel =
    user?.role === "DEPT_HEAD" || user?.role === "STAFF"
      ? `My Department Only (${user.department?.name ?? "-"})`
      : user?.role === "COLLEGE_APPROVER"
      ? `My College & Departments (${user.college?.code ?? "-"})`
      : "University-Wide Activity";

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 16 }}>
        <div>
          <h2 style={{ margin: 0, display: "flex", alignItems: "center", gap: 8 }}>
            <Clock size={20} color="#1A73E8" /> Unit Activity Log
          </h2>
          <div style={{ fontSize: 13, color: "#6B7280", marginTop: 4 }}>
            Scope: <strong>{scopeLabel}</strong> ({filtered.length} events)
          </div>
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <div style={{ display: "flex", alignItems: "center", border: "1px solid #D1D5DB", borderRadius: 8, padding: "2px 10px", background: "#fff" }}>
            <Search size={14} color="#6B7280" />
            <input
              placeholder="Search action, user..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{ border: "none", boxShadow: "none", width: 160 }}
            />
          </div>
          <select value={sortOrder} onChange={(e) => setSortOrder(e.target.value as "desc" | "asc")}>
            <option value="desc">Newest First (Date & Time ↓)</option>
            <option value="asc">Oldest First (Date & Time ↑)</option>
          </select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <p style={{ color: "#6B7280", fontSize: 14 }}>No activity recorded for your unit yet.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Date & Time</th>
              <th>Actor</th>
              <th>Unit Level</th>
              <th>Action</th>
              <th>Entity</th>
              <th>Details</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((l) => (
              <tr key={l.id}>
                <td style={{ fontFamily: "var(--font-mono)", fontSize: 12, whiteSpace: "nowrap" }}>
                  {new Date(l.createdAt).toLocaleString()}
                </td>
                <td>
                  {l.actor ? (
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <UserAvatar fullName={l.actor.fullName} avatarUrl={l.actor.avatarUrl} size={26} />
                      <div>
                        <div style={{ fontWeight: 600, fontSize: 13 }}>{l.actor.fullName}</div>
                        <code style={{ fontSize: 11 }}>{l.actor.role}</code>
                      </div>
                    </div>
                  ) : (
                    <span>System</span>
                  )}
                </td>
                <td><code>{l.unitLevel ?? "UNIVERSITY"}</code></td>
                <td><code className="mono-id">{l.action}</code></td>
                <td>{l.entityType}</td>
                <td>
                  <code style={{ fontSize: 11 }}>
                    {l.details ? JSON.stringify(l.details) : "-"}
                  </code>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}