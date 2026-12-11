import { useEffect, useState, type FormEvent } from "react";
import { Truck, CheckCircle2, MessageSquare, Send } from "lucide-react";
import { apiFetch } from "../lib/api";
import StatusBadge from "../components/StatusBadge";

interface SupplierInfo {
  id: string;
  name: string;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  cityRegion?: string | null;
  isExternal?: boolean;
}

interface OrderMessageEntry {
  id: string;
  message: string;
  createdAt: string;
  sender: {
    id: string;
    fullName: string;
    role: string;
    avatarUrl?: string | null;
  };
}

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
  supplier?: SupplierInfo | null;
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

  // Collapsible Order Messages state per Purchase Order
  const [openMessagePoId, setOpenMessagePoId] = useState<string | null>(null);
  const [messagesByPo, setMessagesByPo] = useState<Record<string, OrderMessageEntry[]>>({});
  const [draftMessageByPo, setDraftMessageByPo] = useState<Record<string, string>>({});
  const [loadingMessagesPoId, setLoadingMessagesPoId] = useState<string | null>(null);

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

  // Toggle and load Order Messages for a Purchase Order
  const toggleOrderMessages = async (poId: string) => {
    if (openMessagePoId === poId) {
      setOpenMessagePoId(null);
      return;
    }
    setOpenMessagePoId(poId);
    setLoadingMessagesPoId(poId);
    try {
      const res = await apiFetch<{ messages: OrderMessageEntry[] }>(
        `/api/suppliers/orders/${poId}/messages`
      );
      setMessagesByPo((prev) => ({ ...prev, [poId]: res.messages }));
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Failed to load order messages");
    } finally {
      setLoadingMessagesPoId(null);
    }
  };

  // Post a message to the Purchase Order thread
  const sendOrderMessage = async (e: FormEvent, poId: string) => {
    e.preventDefault();
    const text = (draftMessageByPo[poId] ?? "").trim();
    if (!text) return;
    setErr(null);
    try {
      const res = await apiFetch<{ message: OrderMessageEntry }>(
        `/api/suppliers/orders/${poId}/messages`,
        {
          method: "POST",
          body: JSON.stringify({ message: text }),
        }
      );
      setMessagesByPo((prev) => ({
        ...prev,
        [poId]: [...(prev[poId] ?? []), res.message],
      }));
      setDraftMessageByPo((prev) => ({ ...prev, [poId]: "" }));
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Failed to send message");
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
          {orders.map((po) => {
            const locationText = [po.supplier?.cityRegion, po.supplier?.address].filter(Boolean).join(" — ");
            const isMessagesOpen = openMessagePoId === po.id;
            const poMessages = messagesByPo[po.id] ?? [];

            return (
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

                {/* Display external supplier cityRegion and address when available */}
                {(locationText || po.supplier?.isExternal !== undefined) && (
                  <div style={{ fontSize: 12, color: "#475569", marginTop: 6 }}>
                    {po.supplier?.isExternal !== false && <strong>External Supplier</strong>}
                    {po.supplier?.isExternal !== false && locationText && " • "}
                    {locationText && <span>Location: {locationText}</span>}
                  </div>
                )}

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

                <div style={{ marginTop: 12, display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {["ORDERED", "PARTIALLY_RECEIVED"].includes(po.status) && (
                    <button
                      onClick={() => acknowledge(po)}
                      style={{ background: "#1d4ed8", color: "#fff", border: "none" }}
                    >
                      {po.supplierAcknowledgedAt ? "Update Delivery ETA" : "Acknowledge & Set Delivery Date"}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => toggleOrderMessages(po.id)}
                    style={{ display: "inline-flex", alignItems: "center", gap: 5 }}
                  >
                    <MessageSquare size={14} /> Order Messages {isMessagesOpen ? "▲" : "▼"}
                  </button>
                </div>

                {/* Collapsible Order Messages Panel */}
                {isMessagesOpen && (
                  <div style={{ marginTop: 12, background: "#fff", border: "1px solid #cbd5e1", borderRadius: 8, padding: 12 }}>
                    <div style={{ fontSize: 12, fontWeight: 600, color: "#334155", marginBottom: 8 }}>
                      Order Messages ({po.poNumber})
                    </div>

                    {loadingMessagesPoId === po.id ? (
                      <div style={{ fontSize: 12, color: "#64748b" }}>Loading messages...</div>
                    ) : poMessages.length === 0 ? (
                      <div style={{ fontSize: 12, color: "#64748b", marginBottom: 8 }}>
                        No messages yet. Send a message to University or College staff.
                      </div>
                    ) : (
                      <div style={{ display: "grid", gap: 6, maxHeight: 200, overflowY: "auto", marginBottom: 8 }}>
                        {poMessages.map((m) => (
                          <div key={m.id} style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 6, padding: "6px 10px", fontSize: 12 }}>
                            <div style={{ display: "flex", justifyContent: "space-between", color: "#475569", marginBottom: 2 }}>
                              <span>
                                <strong>{m.sender.fullName}</strong> <code>({m.sender.role})</code>
                              </span>
                              <span>{new Date(m.createdAt).toLocaleString()}</span>
                            </div>
                            <div>{m.message}</div>
                          </div>
                        ))}
                      </div>
                    )}

                    <form onSubmit={(e) => sendOrderMessage(e, po.id)} style={{ display: "flex", gap: 6 }}>
                      <input
                        placeholder="Reply to University / College staff..."
                        value={draftMessageByPo[po.id] ?? ""}
                        onChange={(e) => setDraftMessageByPo((prev) => ({ ...prev, [po.id]: e.target.value }))}
                        maxLength={500}
                        style={{ flex: 1, padding: 6, fontSize: 12 }}
                      />
                      <button
                        type="submit"
                        style={{ background: "#1d4ed8", color: "#fff", border: "none", display: "inline-flex", alignItems: "center", gap: 4, fontSize: 12 }}
                      >
                        <Send size={13} /> Send
                      </button>
                    </form>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}