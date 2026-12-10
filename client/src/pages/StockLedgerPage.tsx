import { useEffect, useState, type FormEvent } from "react";
import { apiFetch } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import type { AssetCondition, AssetRecord, ItemRecord } from "../types";

type MovementType = "IN" | "OUT" | "RETURN" | "ADJUST" | "DAMAGE";

interface MovementEntry {
  id: string;
  type: MovementType;
  quantityDelta: number;
  balanceAfter: number;
  reason: string;
  createdAt: string;
  item: { id: string; sku: string; name: string; unit: string; type: string };
  asset: { assetTag: string; serialNumber: string } | null;
  performedBy: { username: string; fullName: string };
  request: { requestNumber: string } | null;
  goodsReceipt: { receiptNumber: string } | null;
}

interface DirectoryUser {
  id: string;
  username: string;
  fullName: string;
  role: string;
  college: { code: string } | null;
  department: { name: string } | null;
}

export default function StockLedgerPage() {
  const { user } = useAuth();
  const canMove = user?.role === "ADMIN" || user?.role === "STORE_KEEPER";

  const [items, setItems] = useState<ItemRecord[]>([]);
  const [movements, setMovements] = useState<MovementEntry[]>([]);
  const [directory, setDirectory] = useState<DirectoryUser[]>([]);
  const [assets, setAssets] = useState<AssetRecord[]>([]);

  const [selectedItemId, setSelectedItemId] = useState("");
  const [moveType, setMoveType] = useState<MovementType>("IN");
  const [quantity, setQuantity] = useState("1");
  const [reason, setReason] = useState("");

  // Asset movement fields
  const [assetAction, setAssetAction] = useState<"ISSUE" | "RETURN">("ISSUE");
  const [selectedAssetId, setSelectedAssetId] = useState("");
  const [holderId, setHolderId] = useState("");
  const [returnCondition, setReturnCondition] = useState<AssetCondition>("GOOD");

  const [filterType, setFilterType] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const selectedItem = items.find((i) => i.id === selectedItemId);

  const loadAll = async () => {
    const params = new URLSearchParams();
    if (filterType) params.set("type", filterType);

    const [iRes, mRes, dRes] = await Promise.all([
      apiFetch<{ items: ItemRecord[] }>("/api/items"),
      apiFetch<{ movements: MovementEntry[] }>(`/api/stock/movements?${params.toString()}`),
      apiFetch<{ users: DirectoryUser[] }>("/api/org/directory"),
    ]);
    setItems(iRes.items);
    setMovements(mRes.movements);
    setDirectory(dRes.users);

    if (!selectedItemId && iRes.items[0]) {
      setSelectedItemId(iRes.items[0].id);
    }
    if (!holderId && dRes.users[0]) {
      setHolderId(dRes.users[0].id);
    }
  };

  useEffect(() => {
    loadAll();
  }, [filterType]);

  useEffect(() => {
    if (selectedItem?.type === "ASSET") {
      apiFetch<{ assets: AssetRecord[] }>(`/api/assets?itemId=${selectedItem.id}`).then((r) => {
        setAssets(r.assets);
        setSelectedAssetId(r.assets[0]?.id ?? "");
      });
    } else {
      setAssets([]);
      setSelectedAssetId("");
    }
  }, [selectedItemId, items]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);

    try {
      if (!selectedItem) return;

      if (selectedItem.type === "CONSUMABLE") {
        await apiFetch("/api/stock/consumable", {
          method: "POST",
          body: JSON.stringify({
            itemId: selectedItem.id,
            type: moveType,
            quantity: Number(quantity),
            reason,
          }),
        });
        setMsg(`Recorded ${moveType} movement for ${selectedItem.name}.`);
      } else if (assetAction === "ISSUE") {
        await apiFetch("/api/stock/asset/issue", {
          method: "POST",
          body: JSON.stringify({
            assetId: selectedAssetId,
            holderId,
            reason,
          }),
        });
        setMsg("Serialized asset issued.");
      } else {
        await apiFetch("/api/stock/asset/return", {
          method: "POST",
          body: JSON.stringify({
            assetId: selectedAssetId,
            condition: returnCondition,
            reason,
          }),
        });
        setMsg("Serialized asset returned.");
      }

      setReason("");
      await loadAll();
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Failed to record movement");
    }
  };

  const filteredAssets = assets.filter((a) =>
    assetAction === "ISSUE" ? a.status === "AVAILABLE" : a.status === "ISSUED"
  );

  return (
    <div>
      <h2 style={{ marginTop: 0 }}>Double-Entry Stock Ledger</h2>
      {msg && <p style={{ color: "#15803d", background: "#dcfce7", padding: 10, borderRadius: 8 }}>{msg}</p>}
      {err && <p style={{ color: "#991b1b", background: "#fee2e2", padding: 10, borderRadius: 8 }}>{err}</p>}

      {canMove && (
        <form onSubmit={handleSubmit} style={{ background: "#f8fafc", padding: 16, borderRadius: 10, border: "1px solid #e2e8f0", marginBottom: 22, display: "grid", gap: 10 }}>
          <div style={{ fontWeight: 600 }}>Record Stock Movement</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10 }}>
            <select value={selectedItemId} onChange={(e) => setSelectedItemId(e.target.value)} style={{ padding: 8 }}>
              {items.map((item) => (
                <option key={item.id} value={item.id}>
                  [{item.type}] {item.name} (Stock: {item.currentStock})
                </option>
              ))}
            </select>

            {selectedItem?.type === "CONSUMABLE" ? (
              <>
                <select value={moveType} onChange={(e) => setMoveType(e.target.value as MovementType)} style={{ padding: 8 }}>
                  <option value="IN">IN (Add Stock)</option>
                  <option value="OUT">OUT (Issue)</option>
                  <option value="RETURN">RETURN (To Store)</option>
                  <option value="DAMAGE">DAMAGE / EXPIRED</option>
                  <option value="ADJUST">ADJUST (Set Physical Count)</option>
                </select>
                <input
                  type="number"
                  min={moveType === "ADJUST" ? 0 : 1}
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  placeholder={moveType === "ADJUST" ? "Verified physical count" : "Quantity"}
                  required
                  style={{ padding: 8 }}
                />
              </>
            ) : (
              <>
                <select value={assetAction} onChange={(e) => setAssetAction(e.target.value as "ISSUE" | "RETURN")} style={{ padding: 8 }}>
                  <option value="ISSUE">Issue Asset to Staff</option>
                  <option value="RETURN">Return Asset to Store</option>
                </select>

                <select value={selectedAssetId} onChange={(e) => setSelectedAssetId(e.target.value)} required style={{ padding: 8 }}>
                  <option value="">-- Select Serial Unit --</option>
                  {filteredAssets.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.assetTag} ({a.serialNumber})
                    </option>
                  ))}
                </select>

                {assetAction === "ISSUE" ? (
                  <select value={holderId} onChange={(e) => setHolderId(e.target.value)} style={{ padding: 8 }}>
                    {directory.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.fullName} ({u.role})
                      </option>
                    ))}
                  </select>
                ) : (
                  <select value={returnCondition} onChange={(e) => setReturnCondition(e.target.value as AssetCondition)} style={{ padding: 8 }}>
                    <option value="GOOD">Condition: GOOD</option>
                    <option value="FAIR">Condition: FAIR</option>
                    <option value="POOR">Condition: POOR</option>
                    <option value="DAMAGED">Condition: DAMAGED (Maintenance)</option>
                    <option value="LOST">Condition: LOST</option>
                  </select>
                )}
              </>
            )}

            <input
              placeholder="Reason (e.g. Lab session, Physical audit)"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              required
              style={{ padding: 8 }}
            />
          </div>

          <div>
            <button type="submit" style={{ padding: "8px 16px", background: "#1d4ed8", color: "#fff", border: "none", borderRadius: 6, cursor: "pointer" }}>
              Post Ledger Entry
            </button>
          </div>
        </form>
      )}

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
        <h3 style={{ margin: 0 }}>Movement History</h3>
        <select value={filterType} onChange={(e) => setFilterType(e.target.value)} style={{ padding: 6 }}>
          <option value="">All Movement Types</option>
          <option value="IN">IN</option>
          <option value="OUT">OUT</option>
          <option value="RETURN">RETURN</option>
          <option value="ADJUST">ADJUST</option>
          <option value="DAMAGE">DAMAGE</option>
        </select>
      </div>

      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
        <thead>
          <tr style={{ textAlign: "left", borderBottom: "2px solid #cbd5e1" }}>
            <th style={{ padding: 8 }}>Date</th>
            <th style={{ padding: 8 }}>Item</th>
            <th style={{ padding: 8 }}>Type</th>
            <th style={{ padding: 8 }}>Delta</th>
            <th style={{ padding: 8 }}>Balance</th>
            <th style={{ padding: 8 }}>Reason / Reference</th>
            <th style={{ padding: 8 }}>By</th>
          </tr>
        </thead>
        <tbody>
          {movements.map((m) => (
            <tr key={m.id} style={{ borderBottom: "1px solid #e2e8f0" }}>
              <td style={{ padding: 8 }}>{new Date(m.createdAt).toLocaleString()}</td>
              <td style={{ padding: 8 }}>
                <strong>{m.item.name}</strong>
                {m.asset && <div style={{ fontSize: 12, color: "#475569" }}>Tag: {m.asset.assetTag}</div>}
              </td>
              <td style={{ padding: 8 }}><code>{m.type}</code></td>
              <td style={{ padding: 8, fontWeight: 700, color: m.quantityDelta >= 0 ? "#15803d" : "#b91c1c" }}>
                {m.quantityDelta > 0 ? `+${m.quantityDelta}` : m.quantityDelta}
              </td>
              <td style={{ padding: 8, fontWeight: 600 }}>{m.balanceAfter} {m.item.unit}</td>
              <td style={{ padding: 8 }}>{m.reason}</td>
              <td style={{ padding: 8 }}>{m.performedBy.username}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}