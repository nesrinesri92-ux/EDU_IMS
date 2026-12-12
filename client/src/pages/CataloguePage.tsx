import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { TriangleAlert, Plus, Cpu, Search, Package } from "lucide-react";
import { apiFetch, uploadImageFile } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import StatusBadge from "../components/StatusBadge";
import type {
  AssetCondition,
  CategoryRecord,
  ItemRecord,
  ItemType,
} from "../types";

export default function CataloguePage() {
  
  const { user } = useAuth();
  const toast = useToast();
  const canManage = user?.role === "ADMIN" || user?.role === "STORE_KEEPER";

  const [items, setItems] = useState<ItemRecord[]>([]);
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [search, setSearch] = useState("");
  const [filterType, setFilterType] = useState("");
  const [filterCat, setFilterCat] = useState("");
  const [lowStockOnly, setLowStockOnly] = useState(false);

  const [selectedAssetItem, setSelectedAssetItem] = useState<ItemRecord | null>(null);
  const [editingItem, setEditingItem] = useState<ItemRecord | null>(null);
  const [editName, setEditName] = useState("");
  const [editLocation, setEditLocation] = useState("");
  const [editReorder, setEditReorder] = useState("5");
  const [editCost, setEditCost] = useState("0");
  const [editImageUrl, setEditImageUrl] = useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);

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
  const [newImageUrl, setNewImageUrl] = useState<string | null>(null);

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

  const handleImagePick = async (
    e: ChangeEvent<HTMLInputElement>,
    target: "create" | "edit"
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImage(true);
    try {
      const url = await uploadImageFile("items", file);
      if (target === "create") setNewImageUrl(url);
      else setEditImageUrl(url);
      toast.success("Item image uploaded.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Image upload failed");
    } finally {
      setUploadingImage(false);
      e.target.value = "";
    }
  };

  const createCategory = async () => {
    const catName = window.prompt("New Category Name:");
    if (!catName) return;
    try {
      await apiFetch("/api/categories", {
        method: "POST",
        body: JSON.stringify({ name: catName }),
      });
      toast.success(`Category "${catName}" added.`);
      await loadData();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to add category");
    }
  };

  const createItem = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch("/api/items", {
        method: "POST",
        body: JSON.stringify({
          sku,
          name,
          imageUrl: newImageUrl,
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
      setNewImageUrl(null);
      toast.success("Item added to catalogue.");
      await loadData();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to create item");
    }
  };

  const openEditItem = (item: ItemRecord) => {
    setEditingItem(item);
    setEditName(item.name);
    setEditLocation(item.storageLocation);
    setEditReorder(String(item.reorderLevel));
    setEditCost(String(item.estimatedUnitCost));
    setEditImageUrl(item.imageUrl);
  };

  const saveEditItem = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;
    try {
      await apiFetch(`/api/items/${editingItem.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          name: editName,
          storageLocation: editLocation,
          reorderLevel: Number(editReorder),
          estimatedUnitCost: Number(editCost),
          imageUrl: editImageUrl,
        }),
      });
      toast.success(`Updated ${editName}.`);
      setEditingItem(null);
      await loadData();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Update failed");
    }
  };

  const registerAsset = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedAssetItem) return;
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
      toast.success("Serialized asset unit registered (+1 available stock).");
      await loadAssetDetails(selectedAssetItem.id);
      await loadData();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to register asset");
    }
  };

  const changeAssetStatus = async (assetId: string, status: "AVAILABLE" | "MAINTENANCE" | "RETIRED") => {
    if (!selectedAssetItem) return;
    try {
      await apiFetch(`/api/assets/${assetId}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      toast.success("Asset status updated.");
      await loadAssetDetails(selectedAssetItem.id);
      await loadData();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to update asset");
    }
  };

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <h2 style={{ margin: 0 }}>Item Catalogue & Serialized Assets</h2>
        {canManage && (
          <button onClick={createCategory}>+ New Category</button>
        )}
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginBottom: 18, alignItems: "center" }}>
        <div style={{ display: "flex", alignItems: "center", border: "1px solid #cbd5e1", borderRadius: 8, padding: "2px 10px", background: "#fff" }}>
          <Search size={15} color="#64748b" />
          <input
            placeholder="Search name, SKU, shelf..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ border: "none", boxShadow: "none" }}
          />
        </div>

        <select value={filterType} onChange={(e) => setFilterType(e.target.value)}>
          <option value="">All Types</option>
          <option value="CONSUMABLE">Consumables</option>
          <option value="ASSET">Assets</option>
        </select>

        <select value={filterCat} onChange={(e) => setFilterCat(e.target.value)}>
          <option value="">All Categories</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>

        <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 14, cursor: "pointer" }}>
          <input type="checkbox" checked={lowStockOnly} onChange={(e) => setLowStockOnly(e.target.checked)} />
          Low Stock Only
        </label>
      </div>

      {canManage && (
        <form onSubmit={createItem} style={{ background: "#f8fafc", padding: 16, borderRadius: 10, border: "1px solid #e2e8f0", marginBottom: 20, display: "grid", gap: 10 }}>
          <div style={{ fontWeight: 600, fontSize: 14 }}>Add Catalogue Item</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 8 }}>
            <input placeholder="SKU (e.g. CON-010)" value={sku} onChange={(e) => setSku(e.target.value)} required />
            <input placeholder="Item Name" value={name} onChange={(e) => setName(e.target.value)} required />
            <select value={type} onChange={(e) => setType(e.target.value as ItemType)}>
              <option value="CONSUMABLE">CONSUMABLE</option>
              <option value="ASSET">ASSET</option>
            </select>
            <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <input placeholder="Unit (pcs/ream)" value={unit} onChange={(e) => setUnit(e.target.value)} required />
            <input placeholder="Shelf / Location" value={storageLocation} onChange={(e) => setStorageLocation(e.target.value)} required />
            <input type="number" min={0} placeholder="Min Reorder" value={reorderLevel} onChange={(e) => setReorderLevel(e.target.value)} title="Reorder Alert Level" />
            <input type="number" min={0} step="0.01" placeholder="Est. Unit Cost" value={estimatedUnitCost} onChange={(e) => setEstimatedUnitCost(e.target.value)} title="Estimated Unit Cost" />
            {type === "CONSUMABLE" && (
              <input type="number" min={0} placeholder="Opening Stock" value={openingStock} onChange={(e) => setOpeningStock(e.target.value)} title="Opening Stock" />
            )}
          </div>

          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span style={{ fontSize: 13, color: "#475569" }}>Optional Image:</span>
              <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => handleImagePick(e, "create")} disabled={uploadingImage} />
              {newImageUrl && (
                <>
                  <img src={newImageUrl} alt="Preview" style={{ width: 38, height: 38, objectFit: "cover", borderRadius: 6, border: "1px solid #cbd5e1" }} />
                  <button type="button" onClick={() => setNewImageUrl(null)}>Remove</button>
                </>
              )}
            </div>
            <button type="submit" disabled={uploadingImage} style={{ background: "#1d4ed8", color: "#fff", border: "none", display: "inline-flex", alignItems: "center", gap: 5 }}>
              <Plus size={15} /> Add Item
            </button>
          </div>
        </form>
      )}

      {/* Edit Item Panel */}
      {editingItem && (
        <form onSubmit={saveEditItem} style={{ border: "2px solid #2563eb", borderRadius: 10, padding: 16, background: "#eff6ff", marginBottom: 20, display: "grid", gap: 10 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <strong>Edit Item: {editingItem.sku}</strong>
            <button type="button" onClick={() => setEditingItem(null)}>Cancel</button>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 8 }}>
            <input value={editName} onChange={(e) => setEditName(e.target.value)} required placeholder="Name" />
            <input value={editLocation} onChange={(e) => setEditLocation(e.target.value)} required placeholder="Location" />
            <input type="number" min={0} value={editReorder} onChange={(e) => setEditReorder(e.target.value)} placeholder="Reorder Level" />
            <input type="number" min={0} step="0.01" value={editCost} onChange={(e) => setEditCost(e.target.value)} placeholder="Unit Cost" />
          </div>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              {editImageUrl ? (
                <img src={editImageUrl} alt={editName} style={{ width: 46, height: 46, objectFit: "cover", borderRadius: 6, border: "1px solid #cbd5e1" }} />
              ) : (
                <span style={{ fontSize: 12, color: "#64748b" }}>No image set</span>
              )}
              <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => handleImagePick(e, "edit")} disabled={uploadingImage} />
              {editImageUrl && (
                <button type="button" onClick={() => setEditImageUrl(null)}>Remove Image</button>
              )}
            </div>
            <button type="submit" disabled={uploadingImage} style={{ background: "#1d4ed8", color: "#fff", border: "none" }}>
              Save Changes
            </button>
          </div>
        </form>
      )}

      <table>
        <thead>
          <tr>
            <th>Image</th>
            <th>SKU</th>
            <th>Item</th>
            <th>Type</th>
            <th>Category</th>
            <th>Location</th>
            <th>Est. Cost</th>
            <th>Available Stock</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.id}>
              <td>
                {item.imageUrl ? (
                  <img
                    src={item.imageUrl}
                    alt={item.name}
                    style={{ width: 40, height: 40, objectFit: "cover", borderRadius: 6, border: "1px solid #e2e8f0" }}
                  />
                ) : (
                  <div style={{ width: 40, height: 40, borderRadius: 6, background: "#f1f5f9", display: "grid", placeItems: "center", color: "#94a3b8" }}>
                    <Package size={18} />
                  </div>
                )}
              </td>
              <td><code>{item.sku}</code></td>
              <td style={{ fontWeight: 600 }}>{item.name}</td>
              <td><code>{item.type}</code></td>
              <td>{item.category.name}</td>
              <td>{item.storageLocation}</td>
              <td>{item.estimatedUnitCost.toLocaleString()} ETB</td>
              <td>
                <span style={{ fontWeight: 700, color: item.isLowStock ? "#b91c1c" : "#15803d", display: "inline-flex", alignItems: "center", gap: 4 }}>
                  {item.isLowStock && <TriangleAlert size={14} />}
                  {item.currentStock} {item.unit}
                </span>
                <span style={{ fontSize: 12, color: "#64748b", marginLeft: 6 }}>(min {item.reorderLevel})</span>
              </td>
              <td style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {canManage && (
                  <button onClick={() => openEditItem(item)}>Edit</button>
                )}
                <button onClick={() => loadAssetDetails(item.id)} style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                  <Cpu size={14} /> {item.type === "ASSET" ? `Serials (${item._count?.assets ?? 0})` : "Details"}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* Item & Serialized Asset Detail Panel */}
      {selectedAssetItem && (
        <div style={{ marginTop: 24, border: "2px solid #cbd5e1", borderRadius: 10, padding: 18, background: "#f8fafc" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 14, marginBottom: 14 }}>
            <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
              {selectedAssetItem.imageUrl ? (
                <img
                  src={selectedAssetItem.imageUrl}
                  alt={selectedAssetItem.name}
                  style={{ width: 96, height: 96, objectFit: "cover", borderRadius: 10, border: "1px solid #cbd5e1", background: "#fff" }}
                />
              ) : (
                <div style={{ width: 96, height: 96, borderRadius: 10, background: "#e2e8f0", display: "grid", placeItems: "center", color: "#64748b" }}>
                  <Package size={32} />
                </div>
              )}
              <div>
                <h3 style={{ margin: 0 }}>{selectedAssetItem.name} ({selectedAssetItem.sku})</h3>
                <div style={{ fontSize: 13, color: "#475569", marginTop: 4 }}>
                  Category: {selectedAssetItem.category.name} • Shelf: {selectedAssetItem.storageLocation}
                </div>
              </div>
            </div>
            <button onClick={() => setSelectedAssetItem(null)}>Close</button>
          </div>

          {selectedAssetItem.type === "ASSET" && (
            <>
              {canManage && (
                <form onSubmit={registerAsset} style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 14 }}>
                  <input placeholder="Asset Tag (e.g. UNI-LAP-0003)" value={assetTag} onChange={(e) => setAssetTag(e.target.value)} required />
                  <input placeholder="Serial Number" value={serialNumber} onChange={(e) => setSerialNumber(e.target.value)} required />
                  <select value={condition} onChange={(e) => setCondition(e.target.value as AssetCondition)}>
                    <option value="NEW">NEW</option>
                    <option value="GOOD">GOOD</option>
                    <option value="FAIR">FAIR</option>
                  </select>
                  <button type="submit" style={{ background: "#0f766e", color: "#fff", border: "none" }}>
                    + Register Unit
                  </button>
                </form>
              )}

              <table>
                <thead>
                  <tr>
                    <th>Asset Tag</th>
                    <th>Serial #</th>
                    <th>Condition</th>
                    <th>Status</th>
                    <th>Current Holder</th>
                    {canManage && <th>Change Status</th>}
                  </tr>
                </thead>
                <tbody>
                  {selectedAssetItem.assets?.map((a) => (
                    <tr key={a.id}>
                      <td style={{ fontWeight: 600 }}>{a.assetTag}</td>
                      <td><code>{a.serialNumber}</code></td>
                      <td>{a.condition}</td>
                      <td><StatusBadge status={a.status} /></td>
                      <td>{a.currentHolder ? a.currentHolder.fullName : "In Central Store"}</td>
                      {canManage && (
                        <td>
                          {a.status === "ISSUED" ? (
                            <span style={{ color: "#64748b" }}>Currently Issued</span>
                          ) : (
                            <select
                              value={a.status}
                              onChange={(e) => changeAssetStatus(a.id, e.target.value as "AVAILABLE" | "MAINTENANCE" | "RETIRED")}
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
            </>
          )}
        </div>
      )}
    </div>
  );
}