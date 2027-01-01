import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { TriangleAlert, Plus, Cpu, Search, Package } from "lucide-react";
import { apiFetch, uploadImageFile } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { useModal } from "../context/ModalContext";
import StatusBadge from "../components/StatusBadge";
import AppModal from "../components/AppModal";
import ShimmerLoader from "../components/ShimmerLoader";
import VariantMatrixModal from "../components/VariantMatrixModal";
import type { AssetCondition, CategoryRecord, ItemRecord, ItemType } from "../types";

export default function CataloguePage() {
  const { user } = useAuth();
  const toast = useToast();
  const modal = useModal();
  const canManage = user?.role === "STORE_KEEPER";

  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<ItemRecord[]>([]);
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [search, setSearch] = useState("");
  const [filterType, setFilterType] = useState("");
  const [filterCat, setFilterCat] = useState("");
  const [lowStockOnly, setLowStockOnly] = useState(false);

  const [selectedAssetItem, setSelectedAssetItem] = useState<ItemRecord | null>(null);
  const [variantItem, setVariantItem] = useState<ItemRecord | null>(null);
  const [editingItem, setEditingItem] = useState<ItemRecord | null>(null);
  const [editName, setEditName] = useState("");
  const [editLocation, setEditLocation] = useState("");
  const [editReorder, setEditReorder] = useState("5");
  const [editCost, setEditCost] = useState("0");
  const [editImageUrl, setEditImageUrl] = useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);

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

  const [assetTag, setAssetTag] = useState("");
  const [serialNumber, setSerialNumber] = useState("");
  const [condition, setCondition] = useState<AssetCondition>("NEW");

  const loadData = async () => {
    try {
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
      if (!categoryId && cRes.categories[0]) setCategoryId(cRes.categories[0].id);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to load catalogue");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [search, filterType, filterCat, lowStockOnly]);

  const openDetails = async (itemId: string) => {
    try {
      const res = await apiFetch<{ item: ItemRecord }>(`/api/items/${itemId}`);
      setSelectedAssetItem(res.item);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to load item details");
    }
  };

  const openEdit = (item: ItemRecord) => {
    setEditingItem(item);
    setEditName(item.name);
    setEditLocation(item.storageLocation);
    setEditReorder(String(item.reorderLevel));
    setEditCost(String(item.estimatedUnitCost));
    setEditImageUrl(item.imageUrl);
  };

  const handleImagePick = async (e: ChangeEvent<HTMLInputElement>, target: "create" | "edit") => {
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
    const res = await modal.prompt({
      title: "New Item Category",
      confirmLabel: "Create Category",
      fields: [{ name: "name", label: "Category Name", required: true, minLength: 2 }],
    });
    if (!res) return;
    try {
      await apiFetch("/api/categories", { method: "POST", body: JSON.stringify({ name: res.name }) });
      toast.success(`Category "${res.name}" added.`);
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
        body: JSON.stringify({ itemId: selectedAssetItem.id, assetTag, serialNumber, condition }),
      });
      setAssetTag("");
      setSerialNumber("");
      toast.success("Serialized asset unit registered (+1 stock).");
      await openDetails(selectedAssetItem.id);
      await loadData();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to register asset");
    }
  };

  const changeAssetStatus = async (assetId: string, status: "AVAILABLE" | "MAINTENANCE" | "RETIRED") => {
    if (!selectedAssetItem) return;
    try {
      await apiFetch(`/api/assets/${assetId}`, { method: "PATCH", body: JSON.stringify({ status }) });
      toast.success("Asset status updated.");
      await openDetails(selectedAssetItem.id);
      await loadData();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to update asset");
    }
  };

  if (loading) return <ShimmerLoader rows={4} />;

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <h2 style={{ margin: 0 }}>Item Catalogue, Variants & Serialized Assets</h2>
        {canManage && <button onClick={createCategory}>+ New Category</button>}
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginBottom: 18, alignItems: "center" }}>
        <div style={{ display: "flex", alignItems: "center", border: "1px solid #D1D5DB", borderRadius: 8, padding: "2px 10px", background: "#fff" }}>
          <Search size={15} color="#6B7280" />
          <input placeholder="Search name, SKU, shelf..." value={search} onChange={(e) => setSearch(e.target.value)} style={{ border: "none", boxShadow: "none" }} />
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
        <form onSubmit={createItem} style={{ background: "#F9FAFB", padding: 16, borderRadius: 10, border: "1px solid #E5E7EB", marginBottom: 20, display: "grid", gap: 10 }}>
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
            <input type="number" min={0} placeholder="Min Reorder" value={reorderLevel} onChange={(e) => setReorderLevel(e.target.value)} />
            <input type="number" min={0} step="0.01" placeholder="Est. Unit Cost" value={estimatedUnitCost} onChange={(e) => setEstimatedUnitCost(e.target.value)} />
            {type === "CONSUMABLE" && (
              <input type="number" min={0} placeholder="Opening Stock" value={openingStock} onChange={(e) => setOpeningStock(e.target.value)} />
            )}
          </div>

          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span style={{ fontSize: 13, color: "#4F5B67" }}>Optional Image:</span>
              <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => handleImagePick(e, "create")} disabled={uploadingImage} />
              {newImageUrl && (
                <>
                  <img src={newImageUrl} alt="Preview" style={{ width: 38, height: 38, objectFit: "cover", borderRadius: 6, border: "1px solid #D1D5DB" }} />
                  <button type="button" onClick={() => setNewImageUrl(null)}>Remove</button>
                </>
              )}
            </div>
            <button type="submit" disabled={uploadingImage} style={{ background: "#1A73E8", color: "#fff", border: "none", display: "inline-flex", alignItems: "center", gap: 5 }}>
              <Plus size={15} /> Add Item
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
                  <img src={item.imageUrl} alt={item.name} style={{ width: 40, height: 40, objectFit: "cover", borderRadius: 6, border: "1px solid #E5E7EB" }} />
                ) : (
                  <div style={{ width: 40, height: 40, borderRadius: 6, background: "#F9FAFB", display: "grid", placeItems: "center", color: "#6B7280" }}>
                    <Package size={18} />
                  </div>
                )}
              </td>
              <td><code className="mono-id">{item.sku}</code></td>
              <td style={{ fontWeight: 600 }}>{item.name}</td>
              <td><code>{item.type}</code></td>
              <td>{item.category.name}</td>
              <td>{item.storageLocation}</td>
              <td className="tabular-num" style={{ whiteSpace: "nowrap" }}>{item.estimatedUnitCost.toLocaleString()} ETB</td>
              <td style={{ whiteSpace: "nowrap" }}>
                <span style={{ fontWeight: 700, color: item.isLowStock ? "#E74C3C" : "#1E8449", display: "inline-flex", alignItems: "center", gap: 4 }}>
                  {item.isLowStock && <TriangleAlert size={14} />}
                  {item.currentStock} {item.unit}
                </span>
                <span style={{ fontSize: 12, color: "#6B7280", marginLeft: 6 }}>(min {item.reorderLevel})</span>
              </td>
              <td>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {canManage && <button onClick={() => openEdit(item)}>Edit</button>}
                  <button
                    onClick={() => setVariantItem(item)}
                    style={{ background: "#F3E8FF", color: "#581C87", borderColor: "#D8B4FE" }}
                  >
                    Sizes
                  </button>
                  <button onClick={() => openDetails(item.id)} style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                    <Cpu size={14} /> {item.type === "ASSET" ? `Serials (${item._count?.assets ?? 0})` : "Details"}
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {variantItem && (
        <VariantMatrixModal
          itemId={variantItem.id}
          itemSku={variantItem.sku}
          itemName={variantItem.name}
          canManage={canManage}
          onClose={() => setVariantItem(null)}
          onUpdated={loadData}
        />
      )}

      {editingItem && (
        <AppModal
          title={`Edit Item — ${editingItem.sku}`}
          subtitle={editingItem.name}
          accent="#1A73E8"
          onClose={() => setEditingItem(null)}
        >
          <form onSubmit={saveEditItem} style={{ display: "grid", gap: 12 }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10 }}>
              <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
                Name
                <input value={editName} onChange={(e) => setEditName(e.target.value)} required />
              </label>
              <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
                Location
                <input value={editLocation} onChange={(e) => setEditLocation(e.target.value)} required />
              </label>
              <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
                Reorder Level
                <input type="number" min={0} value={editReorder} onChange={(e) => setEditReorder(e.target.value)} />
              </label>
              <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
                Unit Cost (ETB)
                <input type="number" min={0} step="0.01" value={editCost} onChange={(e) => setEditCost(e.target.value)} />
              </label>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
              {editImageUrl ? (
                <img src={editImageUrl} alt={editName} style={{ width: 56, height: 56, objectFit: "cover", borderRadius: 8, border: "1px solid #D1D5DB" }} />
              ) : (
                <span style={{ fontSize: 12, color: "#6B7280" }}>No image set</span>
              )}
              <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => handleImagePick(e, "edit")} disabled={uploadingImage} />
              {editImageUrl && <button type="button" onClick={() => setEditImageUrl(null)}>Remove Image</button>}
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <button type="button" onClick={() => setEditingItem(null)}>Cancel</button>
              <button type="submit" disabled={uploadingImage} style={{ background: "#1A73E8", color: "#fff", border: "none" }}>
                Save Changes
              </button>
            </div>
          </form>
        </AppModal>
      )}

      {selectedAssetItem && (
        <AppModal
          title={`${selectedAssetItem.name} (${selectedAssetItem.sku})`}
          subtitle={`${selectedAssetItem.category.name} • ${selectedAssetItem.storageLocation}`}
          accent="#1E8449"
          onClose={() => setSelectedAssetItem(null)}
        >
          <div style={{ display: "flex", gap: 14, alignItems: "center", marginBottom: 16 }}>
            {selectedAssetItem.imageUrl ? (
              <img src={selectedAssetItem.imageUrl} alt={selectedAssetItem.name} style={{ width: 88, height: 88, objectFit: "cover", borderRadius: 10, border: "1px solid #D1D5DB" }} />
            ) : (
              <div style={{ width: 88, height: 88, borderRadius: 10, background: "#E5E7EB", display: "grid", placeItems: "center", color: "#6B7280" }}>
                <Package size={32} />
              </div>
            )}
            <div style={{ fontSize: 14 }}>
              <div><strong>Type:</strong> {selectedAssetItem.type}</div>
              <div><strong>Available Stock:</strong> {selectedAssetItem.currentStock} {selectedAssetItem.unit}</div>
              <div><strong>Est. Unit Cost:</strong> {selectedAssetItem.estimatedUnitCost.toLocaleString()} ETB</div>
            </div>
          </div>

          {selectedAssetItem.type === "ASSET" && (
            <>
              {canManage && (
                <form onSubmit={registerAsset} style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 14 }}>
                  <input placeholder="Asset Tag (UNI-LAP-0003)" value={assetTag} onChange={(e) => setAssetTag(e.target.value)} required />
                  <input placeholder="Serial Number" value={serialNumber} onChange={(e) => setSerialNumber(e.target.value)} required />
                  <select value={condition} onChange={(e) => setCondition(e.target.value as AssetCondition)}>
                    <option value="NEW">NEW</option>
                    <option value="GOOD">GOOD</option>
                    <option value="FAIR">FAIR</option>
                  </select>
                  <button type="submit" style={{ background: "#1E8449", color: "#fff", border: "none" }}>+ Register Unit</button>
                </form>
              )}

              <table>
                <thead>
                  <tr><th>Asset Tag</th><th>Serial #</th><th>Condition</th><th>Status</th><th>Holder</th>{canManage && <th>Change Status</th>}</tr>
                </thead>
                <tbody>
                  {selectedAssetItem.assets?.map((a) => (
                    <tr key={a.id}>
                      <td><code className="mono-id">{a.assetTag}</code></td>
                      <td><code>{a.serialNumber}</code></td>
                      <td>{a.condition}</td>
                      <td><StatusBadge status={a.status} /></td>
                      <td>{a.currentHolder ? a.currentHolder.fullName : "Central Store"}</td>
                      {canManage && (
                        <td>
                          {a.status === "ISSUED" ? (
                            <span style={{ color: "#6B7280" }}>Issued</span>
                          ) : (
                            <select value={a.status} onChange={(e) => changeAssetStatus(a.id, e.target.value as "AVAILABLE" | "MAINTENANCE" | "RETIRED")}>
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
        </AppModal>
      )}
    </div>
  );
}