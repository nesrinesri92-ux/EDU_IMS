import { useEffect, useState } from "react";
import { Download, Plus, RefreshCw } from "lucide-react";
import { apiFetch } from "../lib/api";
import { useToast } from "../context/ToastContext";
import { useModal } from "../context/ModalContext";
import ShimmerLoader from "../components/ShimmerLoader";

interface BackupFile {
  name: string;
  sizeBytes: number;
  createdAt: string;
}

export default function BackupRestorePage() {
  const toast = useToast();
  const modal = useModal();
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [backups, setBackups] = useState<BackupFile[]>([]);

  const load = async () => {
    try {
      const res = await apiFetch<{ backups: BackupFile[] }>("/api/admin/backups");
      setBackups(res.backups);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to load backups");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const createBackup = async () => {
    setRunning(true);
    try {
      const res = await apiFetch<{ fileName: string }>("/api/admin/backups/run", { method: "POST" });
      toast.success(`Compressed backup created: ${res.fileName}`);
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Backup failed");
    } finally {
      setRunning(false);
    }
  };

  const restoreBackup = async (fileName: string) => {
    const ok = await modal.confirm({
      title: `Restore from ${fileName}?`,
      message: "Safely upserts system settings, categories, and suppliers from this snapshot without deleting live requests.",
      tone: "warning",
      confirmLabel: "Restore Snapshot",
    });
    if (!ok) return;
    try {
      const res = await apiFetch<{ message: string }>("/api/admin/backups/restore", {
        method: "POST",
        body: JSON.stringify({ fileName }),
      });
      toast.success(res.message);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Restore failed");
    }
  };

  if (loading) return <ShimmerLoader rows={4} />;

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 16 }}>
        <div>
          <h2 style={{ margin: 0 }}>Database Backup & Restore</h2>
          <div style={{ fontSize: 13, color: "#6B7280", marginTop: 4 }}>
            Compressed snapshots saved to <code>C:\university-inventory\backups\</code> (run <code>server\scripts\schedule-nightly-backup.ps1</code> as Admin for 2:00 AM nightly automation).
          </div>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button onClick={load} style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
            <RefreshCw size={14} /> Refresh
          </button>
          <button onClick={createBackup} disabled={running} style={{ background: "#1E8449", color: "#fff", border: "none", display: "inline-flex", alignItems: "center", gap: 5 }}>
            <Plus size={14} /> {running ? "Backing up..." : "Create Backup Now"}
          </button>
        </div>
      </div>

      {backups.length === 0 ? (
        <p style={{ color: "#6B7280" }}>No backups created yet.</p>
      ) : (
        <table>
          <thead>
            <tr><th>Backup File</th><th>Size</th><th>Created At</th><th>Actions</th></tr>
          </thead>
          <tbody>
            {backups.map((b) => (
              <tr key={b.name}>
                <td><code className="mono-id">{b.name}</code></td>
                <td className="tabular-num">{(b.sizeBytes / 1024).toFixed(1)} KB</td>
                <td style={{ fontFamily: "var(--font-mono)", fontSize: 12 }}>{new Date(b.createdAt).toLocaleString()}</td>
                <td>
                  <div style={{ display: "flex", gap: 8 }}>
                    <a href={`/api/admin/backups/download/${encodeURIComponent(b.name)}`} style={{ display: "inline-flex", alignItems: "center", gap: 4, padding: "5px 10px", borderRadius: 8, border: "1px solid #D1D5DB", textDecoration: "none", color: "#1F2937", fontSize: 12 }}>
                      <Download size={13} /> Download
                    </a>
                    {(b.name.endsWith(".json.gz") || b.name.endsWith(".json")) && (
                      <button onClick={() => restoreBackup(b.name)} style={{ fontSize: 12, background: "#E67E22", color: "#fff", border: "none" }}>
                        Restore
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}