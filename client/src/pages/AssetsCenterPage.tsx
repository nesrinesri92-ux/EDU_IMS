import { useEffect, useState } from "react";
import { Printer, Search, Wrench, RotateCcw } from "lucide-react";
import { apiFetch } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import Code39Barcode from "../components/Code39Barcode";
import type { AssetCondition, AssetStatus } from "../types";
import {useModal} from "../context/ModalContext";
import {useToast} from "../context/ToastContext";
interface FullAssetRow {
  id: string;
  assetTag: string;
  serialNumber: string;
  condition: AssetCondition;
  status: AssetStatus;
  notes: string | null;
  item: { id: string; sku: string; name: string };
  currentHolder: { id: string; username: string; fullName: string } | null;
}

export default function AssetsCenterPage() {
  const { user } = useAuth();
  const canManage = user?.role === "ADMIN" || user?.role === "STORE_KEEPER";
  const modal = useModal();
  const  toast= useToast();
  const [assets, setAssets] = useState<FullAssetRow[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [search, setSearch] = useState("");
  const [printMode, setPrintMode] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const loadAssets = async () => {
    const query = statusFilter ? `?status=${statusFilter}` : "";
    const res = await apiFetch<{ assets: FullAssetRow[] }>(`/api/assets${query}`);
    setAssets(res.assets);
  };

  useEffect(() => {
    loadAssets();
  }, [statusFilter]);

  const filtered = assets.filter((a) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      a.assetTag.toLowerCase().includes(q) ||
      a.serialNumber.toLowerCase().includes(q) ||
      a.item.name.toLowerCase().includes(q) ||
      (a.currentHolder?.fullName.toLowerCase().includes(q) ?? false)
    );
  });

  const handleReturn = async (asset: FullAssetRow) => {
  const res = await modal.prompt({
    title: `Return Asset — ${asset.assetTag}`,
    message: `Currently held by ${asset.currentHolder?.fullName}. Enter return condition (GOOD, FAIR, POOR, DAMAGED, LOST).`,
    tone: "primary",
    confirmLabel: "Return to Store",
    fields: [
      { name: "condition", label: "Condition", defaultValue: "GOOD", required: true },
      { name: "reason", label: "Return Note", defaultValue: "Returned via Asset Custody Center", required: true },
    ],
  });
  if (!res) return;
  try {
    await apiFetch("/api/stock/asset/return", {
      method: "POST",
      body: JSON.stringify({
        assetId: asset.id,
        condition: res.condition.trim().toUpperCase(),
        reason: res.reason,
      }),
    });
    toast.success(`Asset ${asset.assetTag} returned.`);
    await loadAssets();
  } catch (error) {
    toast.error(error instanceof Error ? error.message : "Return failed");
  }
};

  const handleStatusChange = async (
    asset: FullAssetRow,
    status: "AVAILABLE" | "MAINTENANCE" | "RETIRED"
  ) => {
    setErr(null);
    setMsg(null);
    try {
      await apiFetch(`/api/assets/${asset.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      setMsg(`Updated ${asset.assetTag} -> ${status}`);
      await loadAssets();
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Status update failed");
    }
  };

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 16 }}>
        <div>
          <h2 style={{ margin: 0 }}>Asset Custody, Maintenance & Barcode Labels</h2>
          <div style={{ fontSize: 13, color: "#64748b", marginTop: 4 }}>
            Track who holds every serialized laptop or lab instrument, manage repairs, and print scannable Code-39 tags.
          </div>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button onClick={() => setPrintMode((p) => !p)} style={{ padding: "8px 12px", cursor: "pointer" }}>
            {printMode ? "Back to Table View" : "Barcode Sticker Sheet"}
          </button>
          {printMode && (
            <button onClick={() => window.print()} style={{ padding: "8px 14px", background: "#0f172a", color: "#fff", border: "none", borderRadius: 6, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 6 }}>
              <Printer size={15} /> Print Stickers
            </button>
          )}
        </div>
      </div>

      {msg && <p style={{ color: "#15803d", background: "#dcfce7", padding: 10, borderRadius: 8 }}>{msg}</p>}
      {err && <p style={{ color: "#991b1b", background: "#fee2e2", padding: 10, borderRadius: 8 }}>{err}</p>}

      {/* Search & Status Filter */}
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 18 }}>
        <div style={{ display: "flex", alignItems: "center", border: "1px solid #cbd5e1", borderRadius: 6, padding: "4px 10px", minWidth: 260 }}>
          <Search size={15} color="#64748b" />
          <input
            placeholder="Scan barcode or search Tag / Serial / Holder..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ border: "none", outline: "none", marginLeft: 8, padding: 4, width: "100%" }}
          />
        </div>

        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} style={{ padding: 8 }}>
          <option value="">All Statuses</option>
          <option value="ISSUED">ISSUED (With Staff)</option>
          <option value="AVAILABLE">AVAILABLE (In Store)</option>
          <option value="MAINTENANCE">MAINTENANCE (Under Repair)</option>
          <option value="RETIRED">RETIRED</option>
        </select>
      </div>

      {printMode ? (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))", gap: 12 }}>
          {filtered.map((a) => (
            <div key={a.id} style={{ border: "1px dashed #94a3b8", borderRadius: 8, padding: 10, textAlign: "center", background: "#fff" }}>
              <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 4 }}>{a.item.name}</div>
              <Code39Barcode value={a.assetTag} />
              <div style={{ fontSize: 11, color: "#475569", marginTop: 2 }}>S/N: {a.serialNumber}</div>
            </div>
          ))}
        </div>
      ) : (
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead>
            <tr style={{ textAlign: "left", borderBottom: "2px solid #cbd5e1" }}>
              <th style={{ padding: 8 }}>Asset Tag & Barcode</th>
              <th style={{ padding: 8 }}>Equipment</th>
              <th style={{ padding: 8 }}>Serial #</th>
              <th style={{ padding: 8 }}>Condition</th>
              <th style={{ padding: 8 }}>Status</th>
              <th style={{ padding: 8 }}>Current Holder</th>
              {canManage && <th style={{ padding: 8 }}>Actions</th>}
            </tr>
          </thead>
          <tbody>
            {filtered.map((a) => (
              <tr key={a.id} style={{ borderBottom: "1px solid #e2e8f0", background: a.status === "MAINTENANCE" ? "#fff7ed" : "transparent" }}>
                <td style={{ padding: 8 }}>
                  <strong>{a.assetTag}</strong>
                  <div style={{ maxWidth: 150, marginTop: 4 }}>
                    <Code39Barcode value={a.assetTag} height={24} />
                  </div>
                </td>
                <td style={{ padding: 8 }}>{a.item.name}</td>
                <td style={{ padding: 8 }}><code>{a.serialNumber}</code></td>
                <td style={{ padding: 8 }}>{a.condition}</td>
                <td style={{ padding: 8 }}>
                  <span style={{ fontWeight: 700, color: a.status === "AVAILABLE" ? "#15803d" : a.status === "ISSUED" ? "#1d4ed8" : "#c2410c" }}>
                    {a.status}
                  </span>
                </td>
                <td style={{ padding: 8 }}>{a.currentHolder ? a.currentHolder.fullName : "Central Store"}</td>
                {canManage && (
                  <td style={{ padding: 8 }}>
                    {a.status === "ISSUED" && (
                      <button onClick={() => handleReturn(a)} style={{ padding: "5px 9px", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 4 }}>
                        <RotateCcw size={13} /> Return
                      </button>
                    )}
                    {a.status === "AVAILABLE" && (
                      <button onClick={() => handleStatusChange(a, "MAINTENANCE")} style={{ padding: "5px 9px", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 4 }}>
                        <Wrench size={13} /> Maintenance
                      </button>
                    )}
                    {a.status === "MAINTENANCE" && (
                      <div style={{ display: "flex", gap: 6 }}>
                        <button onClick={() => handleStatusChange(a, "AVAILABLE")} style={{ padding: "5px 9px", cursor: "pointer" }}>
                          Mark Fixed
                        </button>
                        <button onClick={() => handleStatusChange(a, "RETIRED")} style={{ padding: "5px 9px", cursor: "pointer" }}>
                          Retire
                        </button>
                      </div>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}