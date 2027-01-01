import { useEffect, useState, type FormEvent } from "react";
import { Plus } from "lucide-react";
import { apiFetch } from "../lib/api";
import { useToast } from "../context/ToastContext";
import AppModal from "./AppModal";

interface VariantRow {
  id: string;
  variantSku: string;
  size: string;
  color: string;
  currentStock: number;
  reorderLevel: number;
}

export default function VariantMatrixModal({
  itemId,
  itemSku,
  itemName,
  canManage,
  onClose,
  onUpdated,
}: {
  itemId: string;
  itemSku: string;
  itemName: string;
  canManage: boolean;
  onClose: () => void;
  onUpdated: () => void;
}) {
  const toast = useToast();
  const [variants, setVariants] = useState<VariantRow[]>([]);
  const [size, setSize] = useState("M");
  const [color, setColor] = useState("Navy");
  const [stock, setStock] = useState("0");
  const [reorder, setReorder] = useState("2");

  const load = async () => {
    try {
      const res = await apiFetch<{ variants: VariantRow[] }>(`/api/variants/${itemId}`);
      setVariants(res.variants);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to load variants");
    }
  };

  useEffect(() => {
    load();
  }, [itemId]);

  const addVariant = async (e: FormEvent) => {
    e.preventDefault();
    const variantSku = `${itemSku}-${size || "STD"}-${color || "DEF"}`
      .toUpperCase()
      .replace(/[^A-Z0-9-]/g, "");
    try {
      await apiFetch(`/api/variants/${itemId}`, {
        method: "POST",
        body: JSON.stringify({
          variantSku,
          size: size.trim(),
          color: color.trim(),
          currentStock: Number(stock),
          reorderLevel: Number(reorder),
        }),
      });
      toast.success(`Added variant ${variantSku}!`);
      setStock("0");
      await load();
      onUpdated();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to add variant");
    }
  };

  const adjustVariantStock = async (v: VariantRow, delta: number) => {
    const next = Math.max(0, v.currentStock + delta);
    try {
      await apiFetch(`/api/variants/${itemId}/${v.id}`, {
        method: "PATCH",
        body: JSON.stringify({ currentStock: next }),
      });
      await load();
      onUpdated();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to adjust stock");
    }
  };

  return (
    <AppModal
      title={`Size & Color Variants — ${itemName}`}
      subtitle={`Base SKU: ${itemSku} • Parent stock automatically sums all variants`}
      accent="#9B59B6"
      onClose={onClose}
    >
      {canManage && (
        <form onSubmit={addVariant} style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 14, background: "#F9FAFB", padding: 12, borderRadius: 8, border: "1px solid #E5E7EB" }}>
          <input placeholder="Size (M, XL, EU42)" value={size} onChange={(e) => setSize(e.target.value)} style={{ width: 130 }} />
          <input placeholder="Color (Navy, White)" value={color} onChange={(e) => setColor(e.target.value)} style={{ width: 130 }} />
          <input type="number" min={0} placeholder="Stock" value={stock} onChange={(e) => setStock(e.target.value)} style={{ width: 80 }} />
          <input type="number" min={0} placeholder="Min" value={reorder} onChange={(e) => setReorder(e.target.value)} style={{ width: 70 }} />
          <button type="submit" style={{ background: "#9B59B6", color: "#fff", border: "none", display: "inline-flex", alignItems: "center", gap: 4 }}>
            <Plus size={14} /> Add Variant
          </button>
        </form>
      )}

      {variants.length === 0 ? (
        <p style={{ color: "#6B7280", fontSize: 13 }}>No size/color variants defined yet.</p>
      ) : (
        <table>
          <thead>
            <tr><th>Variant SKU</th><th>Size</th><th>Color</th><th>Stock</th><th>Min</th>{canManage && <th>Quick Adjust</th>}</tr>
          </thead>
          <tbody>
            {variants.map((v) => (
              <tr key={v.id}>
                <td><code className="mono-id">{v.variantSku}</code></td>
                <td><strong>{v.size || "-"}</strong></td>
                <td>{v.color || "-"}</td>
                <td className="tabular-num" style={{ fontWeight: 700, color: v.currentStock <= v.reorderLevel ? "#E74C3C" : "#1E8449" }}>
                  {v.currentStock}
                </td>
                <td className="tabular-num">{v.reorderLevel}</td>
                {canManage && (
                  <td>
                    <div style={{ display: "flex", gap: 6 }}>
                      <button type="button" onClick={() => adjustVariantStock(v, -1)}>-1</button>
                      <button type="button" onClick={() => adjustVariantStock(v, 1)}>+1</button>
                      <button type="button" onClick={() => adjustVariantStock(v, 5)}>+5</button>
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </AppModal>
  );
}