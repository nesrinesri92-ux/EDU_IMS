import { useEffect, useState } from "react";
import { apiFetch } from "../lib/api";

interface AuditEntry {
  id: string;
  action: string;
  entityType: string;
  createdAt: string;
  details: unknown;
  actor: { username: string; role: string } | null;
}

export default function AuditLogPage() {
  const [logs, setLogs] = useState<AuditEntry[]>([]);

  useEffect(() => {
    apiFetch<{ logs: AuditEntry[] }>("/api/users/audit-logs").then((r) => setLogs(r.logs));
  }, []);

  return (
    <div>
      <h2 style={{ marginTop: 0 }}>Security & Admin Audit Log</h2>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
        <thead>
          <tr style={{ textAlign: "left", borderBottom: "2px solid #cbd5e1" }}>
            <th style={{ padding: 8 }}>Time</th>
            <th style={{ padding: 8 }}>Actor</th>
            <th style={{ padding: 8 }}>Action</th>
            <th style={{ padding: 8 }}>Entity</th>
            <th style={{ padding: 8 }}>Details</th>
          </tr>
        </thead>
        <tbody>
          {logs.map((l) => (
            <tr key={l.id} style={{ borderBottom: "1px solid #e2e8f0" }}>
              <td style={{ padding: 8 }}>{new Date(l.createdAt).toLocaleString()}</td>
              <td style={{ padding: 8 }}>{l.actor ? `${l.actor.username} (${l.actor.role})` : "System"}</td>
              <td style={{ padding: 8 }}><code>{l.action}</code></td>
              <td style={{ padding: 8 }}>{l.entityType}</td>
              <td style={{ padding: 8 }}><code>{l.details ? JSON.stringify(l.details) : "-"}</code></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}