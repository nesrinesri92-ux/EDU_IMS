import { useEffect, useState } from "react";
import { Truck, CheckCircle2 } from "lucide-react";
import { apiFetch } from "../lib/api";
import StatusBadge from "../components/StatusBadge";

interface SupplierPo {
  id: string;
  poNumber: string;
  status: string;
  totalCost: number;
  expectedDate: string | null;
  supplierAcknowledgedAt: string | null;
  supplierExpectedDelivery: string | null;
  supplierDispatchNote: string | null;
  createdAt: string;
  lines: Array<{
    id: string;
    quantityOrdered: number;
    quantityReceived: number;
    unitCost: number;
    item: { sku: string; name: string; unit: string; type: string };
  }>;
  receipts: Array<{
    id: string;
    receiptNumber: string;
    receivedAt: string;
    notes: string | null;
    receivedBy: { fullName: string };
  }>;
}

export default function SupplierPortalPage() {
  const [orders, setOrders] = useState<SupplierPo[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = async () => {
    try {
      const res = await apiFetch<{ orders: SupplierPo[] }>("/api/suppliers/portal/orders");
      setOrders(res.orders);
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Failed to load orders");
    }
  };

  useEffect(() => {
    load();
  }, []);

  const acknowledge = async (po: SupplierPo) => {
    const defaultDate = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
    const expectedDeliveryDate = window.prompt("Expected Delivery Date (YYYY-MM-DD):", defaultDate);
    if (!expectedDeliveryDate) return;
    const dispatchNote = window.prompt("Dispatch / Confirmation Note:", "Order confirmed, preparing shipment.");
    if (!dispatchNote) return;

    setErr(null);
    setMsg(null);
    try {
      await apiFetch(`/api/suppliers/portal/orders/${po.id}/acknowledge`, {
        method: "POST",
        body: JSON.stringify({ expectedDeliveryDate, dispatchNote }),
      });
      setMsg(`Confirmed delivery schedule for ${po.poNumber}.`);
      await load();
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Confirmation failed");
    }
  };

  return (
    <div>
      <h2 style={{ marginTop: 0, display: "flex", alignItems: "center", gap: 8 }}>
        <Truck size={20} color="#1d4ed8" /> Supplier Purchase Orders & Deliveries
      </h2>
      <p style={{ color: "#64748b", fontSize: 14 }}>
        Only Purchase Orders issued directly to your company appear here.
      </p>

      {msg && <p style={{ color: "#15803d", background: "#dcfce7", padding: 10, borderRadius: 8 }}>{msg}</p>}
      {err && <p style={{ color: "#991b1b", background: "#fee2e2", padding: 10, borderRadius: 8 }}>{err}</p>}

      {orders.length === 0 ? (
        <p style={{ color: "#64748b" }}>No active Purchase Orders assigned to your supplier profile yet.</p>
      ) : (
        <div style={{ display: "grid", gap: 14 }}>
          {orders.map((po) => (
            <div key={po.id} style={{ border: "1px solid #e2e8f0", borderRadius: 10, padding: 16, background: "#f8fafc" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <strong style={{ fontSize: 16 }}>{po.poNumber}</strong>
                  <StatusBadge status={po.status} />
                  {po.supplierAcknowledgedAt && (
                    <span style={{ fontSize: 12, color: "#15803d", display: "inline-flex", alignItems: "center", gap: 4 }}>
                      <CheckCircle2 size={14} /> Confirmed (ETA: {po.supplierExpectedDelivery ? new Date(po.supplierExpectedDelivery).toLocaleDateString() : "-"})
                    </span>
                  )}
                </div>
                <div style={{ fontWeight: 700 }}>{po.totalCost.toLocaleString()} ETB</div>
              </div>

              {po.supplierDispatchNote && (
                <div style={{ fontSize: 12, color: "#475569", marginTop: 6 }}>
                  Your Dispatch Note: "{po.supplierDispatchNote}"
                </div>
              )}

              <table style={{ marginTop: 12 }}>
                <thead>
                  <tr>
                    <th>SKU</th>
                    <th>Item</th>
                    <th>Ordered</th>
                    <th>Received by Store</th>
                    <th>Unit Price</th>
                  </tr>
                </thead>
                <tbody>
                  {po.lines.map((l) => (
                    <tr key={l.id}>
                      <td><code>{l.item.sku}</code></td>
                      <td>{l.item.name}</td>
                      <td>{l.quantityOrdered} {l.item.unit}</td>
                      <td>{l.quantityReceived} {l.item.unit}</td>
                      <td>{l.unitCost.toLocaleString()} ETB</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {["ORDERED", "PARTIALLY_RECEIVED"].includes(po.status) && (
                <div style={{ marginTop: 12 }}>
                  <button
                    onClick={() => acknowledge(po)}
                    style={{ background: "#1d4ed8", color: "#fff", border: "none" }}
                  >
                    {po.supplierAcknowledgedAt ? "Update Delivery ETA" : "Acknowledge & Set Delivery Date"}
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}