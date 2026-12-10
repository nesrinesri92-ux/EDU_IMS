import { useEffect, useState, type FormEvent } from "react";
import { TriangleAlert, Plus, Cpu, Search } from "lucide-react";
import { apiFetch } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import type {
  AssetCondition,
  CategoryRecord,
  ItemRecord,
  ItemType,
} from "../types";

export default function CataloguePage() {
  const { user } = useAuth();
  const canManage = user?.role === "ADMIN" || user?.role === "STORE_KEEPER";

  const [items, setItems] = useState<ItemRecord[]>([]);
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [search, setSearch] = useState("");
  const [filterType, setFilterType] = useState("");
  const [filterCat, setFilterCat] = useState("");
  const [lowStockOnly, setLowStockOnly] = useState(false);

  const [selectedAssetItem, setSelectedAssetItem] = useState<ItemRecord | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  // New Item form
  const [sku, setSku] = useState("");
  const [name, setName] = useState("");
  const [type, setType] = useState<ItemType>("CONSUMABLE");
  const [unit, setUnit] = useState("pcs");
  const [storageLocation, setStorageLocation] = useState("Central Store");
  const [reorderLevel, setReorderLevel] = useState("5");
  const [estimatedUnitCost, setEstimatedUnitCost] = useState("0");
  const [openingStock, setOpeningStock] = useState("0");
  const [categoryId, setCategoryId] = useState("");

  // New Asset unit form
  const [assetTag, setAssetTag] = useState("");
  const [serialNumber, setSerialNumber] = useState("");
  const [condition, setCondition] = useState<AssetCondition>("NEW");

  const loadData = async () => {
    const params = new URLSearchParams();
    if (search) params.set("search", search);
    if (filterType) params.set("type", filterType);
    if (filterCat) params.set("categoryId", filterCat);
    if (lowStockOnly) params.set("lowStockOnly", "true");

    const [iRes, cRes] = await Promise.all([
      apiFetch<{ items: ItemRecord[] }>(`/api/items?${params.toString()}`),
      apiFetch<{ categories: CategoryRecord[] }>("/api/categories"),
    ]);
    setItems(iRes.items);
    setCategories(cRes.categories);
    if (!categoryId && cRes.categories[0]) {
      setCategoryId(cRes.categories[0].id);
    }
  };

  useEffect(() => {
    loadData();
  }, [search, filterType, filterCat, lowStockOnly]);

  const loadAssetDetails = async (itemId: string) => {
    const res = await apiFetch<{ item: ItemRecord }>(`/api/items/${itemId}`);
    setSelectedAssetItem(res.item);
  };

  const createCategory = async () => {
    const catName = window.prompt("New Category Name:");
    if (!catName) return;
    setErr(null);
    try {
      await apiFetch("/api/categories", {
        method: "POST",
        body: JSON.stringify({ name: catName }),
      });
      setMsg(`Category "${catName}" added.`);
      await loadData();
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Failed to add category");
    }
  };

  const createItem = async (e: FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    try {
      await apiFetch("/api/items", {
        method: "POST",
        body: JSON.stringify({
          sku,
          name,
          type,
          unit,
          storageLocation,
          reorderLevel: Number(reorderLevel),
          estimatedUnitCost: Number(estimatedUnitCost),
          openingStock: type === "CONSUMABLE" ? Number(openingStock) : 0,
          categoryId,
        }),
      });
      setSku("");
      setName("");
      setOpeningStock("0");
      setMsg("Item added to catalogue.");
      await loadData();
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Failed to create item");
    }
  };

  const registerAsset = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedAssetItem) return;
    setMsg(null);
    setErr(null);
    try {
      await apiFetch("/api/assets", {
        method: "POST",
        body: JSON.stringify({
          itemId: selectedAssetItem.id,
          assetTag,
          serialNumber,
          condition,
        }),
      });
      setAssetTag("");
      setSerialNumber("");
      setMsg("Serialized asset unit registered (+1 available stock).");
      await loadAssetDetails(selectedAssetItem.id);
      await loadData();
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Failed to register asset");
    }
  };

  const changeAssetStatus = async (assetId: string, status: "AVAILABLE" | "MAINTENANCE" | "RETIRED") => {
    if (!selectedAssetItem) return;
    setErr(null);
    try {
      await apiFetch(`/api/assets/${assetId}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      await loadAssetDetails(selectedAssetItem.id);
      await loadData();
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Failed to update asset");
    }
  };

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <h2 style={{ margin: 0 }}>Item Catalogue & Serialized Assets</h2>
        {canManage && (
          <button onClick={createCategory} style={{ padding: "8px 12px", cursor: "pointer" }}>
            + New Category
          </button>
        )}
      </div>

      {msg && <p style={{ color: "#15803d", background: "#dcfce7", padding: 10, borderRadius: 8 }}>{msg}</p>}
      {err && <p style={{ color: "#991b1b", background: "#fee2e2", padding: 10, borderRadius: 8 }}>{err}</p>}

      {/* Filters */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginBottom: 18, alignItems: "center" }}>
        <div style={{ display: "flex", alignItems: "center", border: "1px solid #cbd5e1", borderRadius: 6, padding: "4px 8px" }}>
          <Search size={15} color="#64748b" />
          <input
            placeholder="Search name, SKU, shelf..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ border: "none", outline: "none", marginLeft: 6, padding: 4 }}
          />
        </div>

        <select value={filterType} onChange={(e) => setFilterType(e.target.value)} style={{ padding: 8 }}>
          <option value="">All Types</option>
          <option value="CONSUMABLE">Consumables</option>
          <option value="ASSET">Assets</option>
        </select>

        <select value={filterCat} onChange={(e) => setFilterCat(e.target.value)} style={{ padding: 8 }}>
          <option value="">All Categories</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>

        <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 14, cursor: "pointer" }}>
          <input type="checkbox" checked={lowStockOnly} onChange={(e) => setLowStockOnly(e.target.checked)} />
          Low Stock Only
        </label>
      </div>

      {/* Add Item Form (Admin & Store Keeper only) */}
      {canManage && (
        <form onSubmit={createItem} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 8, background: "#f8fafc", padding: 14, borderRadius: 10, border: "1px solid #e2e8f0", marginBottom: 20 }}>
          <input placeholder="SKU (e.g. CON-010)" value={sku} onChange={(e) => setSku(e.target.value)} required style={{ padding: 7 }} />
          <input placeholder="Item Name" value={name} onChange={(e) => setName(e.target.value)} required style={{ padding: 7 }} />
          <select value={type} onChange={(e) => setType(e.target.value as ItemType)} style={{ padding: 7 }}>
            <option value="CONSUMABLE">CONSUMABLE</option>
            <option value="ASSET">ASSET</option>
          </select>
          <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} style={{ padding: 7 }}>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <input placeholder="Unit (pcs/ream)" value={unit} onChange={(e) => setUnit(e.target.value)} required style={{ padding: 7 }} />
          <input placeholder="Shelf / Location" value={storageLocation} onChange={(e) => setStorageLocation(e.target.value)} required style={{ padding: 7 }} />
          <input type="number" min={0} placeholder="Min Reorder" value={reorderLevel} onChange={(e) => setReorderLevel(e.target.value)} title="Reorder Alert Level" style={{ padding: 7 }} />
          <input type="number" min={0} step="0.01" placeholder="Est. Unit Cost" value={estimatedUnitCost} onChange={(e) => setEstimatedUnitCost(e.target.value)} title="Estimated Unit Cost" style={{ padding: 7 }} />
          {type === "CONSUMABLE" && (
            <input type="number" min={0} placeholder="Opening Stock" value={openingStock} onChange={(e) => setOpeningStock(e.target.value)} title="Opening Stock" style={{ padding: 7 }} />
          )}
          <button type="submit" style={{ padding: "8px 12px", background: "#1d4ed8", color: "#fff", border: "none", borderRadius: 6, cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 4 }}>
            <Plus size={15} /> Add Item
          </button>
        </form>
      )}

      {/* Catalogue Table */}
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
        <thead>
          <tr style={{ textAlign: "left", borderBottom: "2px solid #cbd5e1" }}>
            <th style={{ padding: 8 }}>SKU</th>
            <th style={{ padding: 8 }}>Item</th>
            <th style={{ padding: 8 }}>Type</th>
            <th style={{ padding: 8 }}>Category</th>
            <th style={{ padding: 8 }}>Location</th>
            <th style={{ padding: 8 }}>Est. Cost</th>
            <th style={{ padding: 8 }}>Available Stock</th>
            <th style={{ padding: 8 }}>Units</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.id} style={{ borderBottom: "1px solid #e2e8f0" }}>
              <td style={{ padding: 8 }}><code>{item.sku}</code></td>
              <td style={{ padding: 8, fontWeight: 600 }}>{item.name}</td>
              <td style={{ padding: 8 }}>
                <span style={{ fontSize: 12, padding: "2px 7px", borderRadius: 6, background: item.type === "ASSET" ? "#e0e7ff" : "#f1f5f9", color: item.type === "ASSET" ? "#3730a3" : "#334155" }}>
                  {item.type}
                </span>
              </td>
              <td style={{ padding: 8 }}>{item.category.name}</td>
              <td style={{ padding: 8 }}>{item.storageLocation}</td>
              <td style={{ padding: 8 }}>{item.estimatedUnitCost.toLocaleString()} ETB</td>
              <td style={{ padding: 8 }}>
                <span style={{ fontWeight: 700, color: item.isLowStock ? "#b91c1c" : "#15803d", display: "inline-flex", alignItems: "center", gap: 4 }}>
                  {item.isLowStock && <TriangleAlert size={14} />}
                  {item.currentStock} {item.unit}
                </span>
                <span style={{ fontSize: 12, color: "#64748b", marginLeft: 6 }}>(min {item.reorderLevel})</span>
              </td>
              <td style={{ padding: 8 }}>
                {item.type === "ASSET" ? (
                  <button onClick={() => loadAssetDetails(item.id)} style={{ padding: "4px 10px", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 4 }}>
                    <Cpu size={14} /> Serials ({item._count?.assets ?? 0})
                  </button>
                ) : (
                  <span style={{ color: "#94a3b8", fontSize: 12 }}>Bulk</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* Serialized Asset Panel */}
      {selectedAssetItem && (
        <div style={{ marginTop: 24, border: "2px solid #cbd5e1", borderRadius: 10, padding: 18, background: "#f8fafc" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
            <h3 style={{ margin: 0 }}>Serialized Units: {selectedAssetItem.name} ({selectedAssetItem.sku})</h3>
            <button onClick={() => setSelectedAssetItem(null)} style={{ padding: "4px 10px", cursor: "pointer" }}>Close</button>
          </div>

          {canManage && (
            <form onSubmit={registerAsset} style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 14 }}>
              <input placeholder="Asset Tag (e.g. UNI-LAP-0003)" value={assetTag} onChange={(e) => setAssetTag(e.target.value)} required style={{ padding: 7 }} />
              <input placeholder="Serial Number" value={serialNumber} onChange={(e) => setSerialNumber(e.target.value)} required style={{ padding: 7 }} />
              <select value={condition} onChange={(e) => setCondition(e.target.value as AssetCondition)} style={{ padding: 7 }}>
                <option value="NEW">NEW</option>
                <option value="GOOD">GOOD</option>
                <option value="FAIR">FAIR</option>
              </select>
              <button type="submit" style={{ padding: "7px 14px", background: "#0f766e", color: "#fff", border: "none", borderRadius: 6, cursor: "pointer" }}>
                + Register Unit
              </button>
            </form>
          )}

          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, background: "#fff" }}>
            <thead>
              <tr style={{ textAlign: "left", borderBottom: "2px solid #e2e8f0" }}>
                <th style={{ padding: 8 }}>Asset Tag</th>
                <th style={{ padding: 8 }}>Serial #</th>
                <th style={{ padding: 8 }}>Condition</th>
                <th style={{ padding: 8 }}>Status</th>
                <th style={{ padding: 8 }}>Current Holder</th>
                {canManage && <th style={{ padding: 8 }}>Change Status</th>}
              </tr>
            </thead>
            <tbody>
              {selectedAssetItem.assets?.map((a) => (
                <tr key={a.id} style={{ borderBottom: "1px solid #e2e8f0" }}>
                  <td style={{ padding: 8, fontWeight: 600 }}>{a.assetTag}</td>
                  <td style={{ padding: 8 }}><code>{a.serialNumber}</code></td>
                  <td style={{ padding: 8 }}>{a.condition}</td>
                  <td style={{ padding: 8 }}><strong>{a.status}</strong></td>
                  <td style={{ padding: 8 }}>{a.currentHolder ? a.currentHolder.fullName : "In Central Store"}</td>
                  {canManage && (
                    <td style={{ padding: 8 }}>
                      {a.status === "ISSUED" ? (
                        <span style={{ color: "#64748b" }}>Currently Issued</span>
                      ) : (
                        <select
                          value={a.status}
                          onChange={(e) => changeAssetStatus(a.id, e.target.value as "AVAILABLE" | "MAINTENANCE" | "RETIRED")}
                          style={{ padding: 4 }}
                        >
                          <option value="AVAILABLE">AVAILABLE</option>
                          <option value="MAINTENANCE">MAINTENANCE</option>
                          <option value="RETIRED">RETIRED</option>
                        </select>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}