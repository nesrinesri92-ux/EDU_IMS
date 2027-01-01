import { useEffect, useState } from "react";
import { Printer, Search, Wrench, RotateCcw } from "lucide-react";
import { apiFetch } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { useModal } from "../context/ModalContext";
import StatusBadge from "../components/StatusBadge";
import ShimmerLoader from "../components/ShimmerLoader";
import { QrAssetSticker, QrScannerModal, QrStickerSheet } from "../components/QrAssetModal";
import type { AssetCondition, AssetStatus } from "../types";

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
  const toast = useToast();
  const modal = useModal();
  const canManage = user?.role === "STORE_KEEPER";

  const [loading, setLoading] = useState(true);
  const [assets, setAssets] = useState<FullAssetRow[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [search, setSearch] = useState("");
  const [printMode, setPrintMode] = useState(false);
  const [showScanner, setShowScanner] = useState(false);

  const loadAssets = async () => {
    try {
      const query = statusFilter ? `?status=${statusFilter}` : "";
      const res = await apiFetch<{ assets: FullAssetRow[] }>(`/api/assets${query}`);
      setAssets(res.assets);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to load assets");
    } finally {
      setLoading(false);
    }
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
        { name: "reason", label: "Return Note", defaultValue: "Returned via QR Asset Center", required: true },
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
    try {
      await apiFetch(`/api/assets/${asset.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      toast.success(`Updated ${asset.assetTag} → ${status}`);
      await loadAssets();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Status update failed");
    }
  };

  if (loading) return <ShimmerLoader rows={4} />;

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 16 }}>
        <div>
          <h2 style={{ margin: 0 }}>Asset Custody, Maintenance & QR Code Labels</h2>
          <div style={{ fontSize: 13, color: "#6B7280", marginTop: 4 }}>
            Scan QR tags with your phone camera on campus Wi-Fi/LAN or print official QR sticker sheets.
          </div>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button
            onClick={() => setShowScanner(true)}
            style={{ background: "#1ABC9C", color: "#fff", border: "none", display: "inline-flex", alignItems: "center", gap: 6 }}
          >
            <Search size={15} /> Scan QR
          </button>
          <button onClick={() => setPrintMode((p) => !p)} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <Printer size={15} /> {printMode ? "Back to Table" : "QR Sticker Sheet"}
          </button>
        </div>
      </div>

      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 18 }}>
        <div style={{ display: "flex", alignItems: "center", border: "1px solid #D1D5DB", borderRadius: 8, padding: "2px 10px", minWidth: 260, background: "#fff" }}>
          <Search size={15} color="#6B7280" />
          <input
            placeholder="Scan QR or search Tag / Serial / Holder..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ border: "none", boxShadow: "none", width: "100%" }}
          />
        </div>
        {search && <button onClick={() => setSearch("")}>Clear</button>}

        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="">All Statuses</option>
          <option value="ISSUED">ISSUED (With Staff)</option>
          <option value="AVAILABLE">AVAILABLE (In Store)</option>
          <option value="MAINTENANCE">MAINTENANCE (Under Repair)</option>
          <option value="RETIRED">RETIRED</option>
        </select>
      </div>

      {printMode ? (
        <QrStickerSheet assets={filtered} />
      ) : (
        <table>
          <thead>
            <tr>
              <th>QR Sticker</th>
              <th>Equipment</th>
              <th>Serial #</th>
              <th>Condition</th>
              <th>Status</th>
              <th>Current Holder</th>
              {canManage && <th>Actions</th>}
            </tr>
          </thead>
          <tbody>
            {filtered.map((a) => (
              <tr key={a.id} style={{ background: a.status === "MAINTENANCE" ? "#FFF7ED" : undefined }}>
                <td style={{ width: 140 }}>
                  <QrAssetSticker
                    assetTag={a.assetTag}
                    serialNumber={a.serialNumber}
                    itemName={a.item.name}
                    size={72}
                  />
                </td>
                <td style={{ fontWeight: 600 }}>{a.item.name}</td>
                <td><code className="mono-id">{a.serialNumber}</code></td>
                <td>{a.condition}</td>
                <td><StatusBadge status={a.status} /></td>
                <td>{a.currentHolder ? a.currentHolder.fullName : "Central Store"}</td>
                {canManage && (
                  <td>
                    {a.status === "ISSUED" && (
                      <button onClick={() => handleReturn(a)} style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                        <RotateCcw size={13} /> Return
                      </button>
                    )}
                    {a.status === "AVAILABLE" && (
                      <button onClick={() => handleStatusChange(a, "MAINTENANCE")} style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                        <Wrench size={13} /> Maintenance
                      </button>
                    )}
                    {a.status === "MAINTENANCE" && (
                      <div style={{ display: "flex", gap: 6 }}>
                        <button onClick={() => handleStatusChange(a, "AVAILABLE")}>Mark Fixed</button>
                        <button onClick={() => handleStatusChange(a, "RETIRED")}>Retire</button>
                      </div>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {showScanner && (
        <QrScannerModal
          onScan={(tag) => {
            setSearch(tag);
            setShowScanner(false);
            toast.success(`Scanned QR tag: ${tag}`);
          }}
          onClose={() => setShowScanner(false)}
        />
      )}
    </div>
  );
}