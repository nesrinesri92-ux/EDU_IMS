import { useEffect, useState, type FormEvent } from "react";
import { Truck, CheckCircle2, MessageSquare, Send, XCircle, PackageCheck } from "lucide-react";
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
  financeTransferRef?: string | null;
  financeTransferredAt?: string | null;
  supplierAcknowledgedAt: string | null;
  supplierExpectedDelivery: string | null;
  supplierDispatchNote: string | null;
  supplierDispatchedAt?: string | null;
  deliveryDriverName?: string | null;
  deliveryDriverPhone?: string | null;
  deliveryVehiclePlate?: string | null;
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

  // Order Messages state per Purchase Order
  const [messagesByPo, setMessagesByPo] = useState<Record<string, OrderMessageEntry[]>>({});
  const [draftMessageByPo, setDraftMessageByPo] = useState<Record<string, string>>({});
  const [loadingMessagesPoId, setLoadingMessagesPoId] = useState<string | null>(null);

  const load = async () => {
    try {
      const res = await apiFetch<{ orders: SupplierPo[] }>("/api/suppliers/portal/orders");
      setOrders(res.orders);
      for (const po of res.orders) {
        apiFetch<{ messages: OrderMessageEntry[] }>(`/api/suppliers/orders/${po.id}/messages`)
          .then((mRes) => {
            setMessagesByPo((prev) => ({ ...prev, [po.id]: mRes.messages }));
          })
          .catch(() => {});
      }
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

  // Reject a Purchase Order with a mandatory reason
  const rejectOrder = async (po: SupplierPo) => {
    const reason = window.prompt(`Reason for rejecting ${po.poNumber} (required):`);
    if (!reason || reason.trim().length < 3) {
      if (reason !== null) {
        setErr("Please enter a rejection reason of at least 3 characters.");
      }
      return;
    }

    setErr(null);
    setMsg(null);
    try {
      await apiFetch(`/api/suppliers/portal/orders/${po.id}/reject`, {
        method: "POST",
        body: JSON.stringify({ reason: reason.trim() }),
      });
      setMsg(`Rejected purchase order ${po.poNumber}.`);
      await load();
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Failed to reject order");
    }
  };

  // Dispatch / Deliver goods with driver & vehicle details
  const dispatchOrder = async (po: SupplierPo) => {
    const driverName = window.prompt("Driver Name:", po.deliveryDriverName ?? "");
    if (!driverName) return;
    const driverPhone = window.prompt("Driver Phone:", po.deliveryDriverPhone ?? "");
    if (!driverPhone) return;
    const vehiclePlate = window.prompt("Vehicle Plate:", po.deliveryVehiclePlate ?? "");
    if (!vehiclePlate) return;
    const note = window.prompt("Dispatch Note (optional):", po.supplierDispatchNote ?? "") ?? "";

    setErr(null);
    setMsg(null);
    try {
      await apiFetch(`/api/suppliers/portal/orders/${po.id}/dispatch`, {
        method: "POST",
        body: JSON.stringify({
          driverName: driverName.trim(),
          driverPhone: driverPhone.trim(),
          vehiclePlate: vehiclePlate.trim(),
          note: note.trim() || undefined,
        }),
      });
      setMsg(`Dispatched delivery for ${po.poNumber}.`);
      await load();
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Failed to dispatch order");
    }
  };

  const refreshOrderMessages = async (poId: string) => {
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
            const poMessages = messagesByPo[po.id] ?? [];

            return (
              <div key={po.id} style={{ border: "1px solid #e2e8f0", borderRadius: 10, padding: 16, background: "#f8fafc" }}>
                {/* Finance Demo Transaction Receipt at top of PO card */}
                {(po.financeTransferRef || po.financeTransferredAt) && (
                  <div
                    style={{
                      background: "#ecfdf5",
                      border: "1px solid #a7f3d0",
                      color: "#065f46",
                      borderRadius: 8,
                      padding: "8px 12px",
                      fontSize: 12,
                      marginBottom: 10,
                      display: "flex",
                      justifyContent: "space-between",
                      flexWrap: "wrap",
                      gap: 8,
                    }}
                  >
                    <span>
                      <strong>Finance Transfer Receipt:</strong>{" "}
                      <code>{po.financeTransferRef ?? "CONFIRMED"}</code>
                    </span>
                    <span>
                      {po.financeTransferredAt
                        ? `Transferred: ${new Date(po.financeTransferredAt).toLocaleString()}`
                        : ""}
                    </span>
                  </div>
                )}

                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                    <strong style={{ fontSize: 16 }}>{po.poNumber}</strong>
                    <StatusBadge status={po.status} />
                    {po.supplierAcknowledgedAt && (
                      <span style={{ fontSize: 12, color: "#15803d", display: "inline-flex", alignItems: "center", gap: 4 }}>
                        <CheckCircle2 size={14} /> Confirmed (ETA: {po.supplierExpectedDelivery ? new Date(po.supplierExpectedDelivery).toLocaleDateString() : "-"})
                      </span>
                    )}
                    {po.supplierDispatchedAt && (
                      <span style={{ fontSize: 12, color: "#1d4ed8", display: "inline-flex", alignItems: "center", gap: 4 }}>
                        <PackageCheck size={14} /> Dispatched ({new Date(po.supplierDispatchedAt).toLocaleDateString()})
                      </span>
                    )}
                  </div>
                  <div style={{ fontWeight: 700 }}>{po.totalCost.toLocaleString()} ETB</div>
                </div>

                {(locationText || po.supplier?.isExternal !== undefined) && (
                  <div style={{ fontSize: 12, color: "#475569", marginTop: 6 }}>
                    {po.supplier?.isExternal !== false && <strong>External Supplier</strong>}
                    {po.supplier?.isExternal !== false && locationText && " • "}
                    {locationText && <span>Location: {locationText}</span>}
                  </div>
                )}

                {(po.deliveryDriverName || po.deliveryVehiclePlate) && (
                  <div style={{ fontSize: 12, color: "#334155", marginTop: 6 }}>
                    Driver: <strong>{po.deliveryDriverName ?? "-"}</strong> ({po.deliveryDriverPhone ?? "-"}) • Plate: <code>{po.deliveryVehiclePlate ?? "-"}</code>
                  </div>
                )}

                {po.supplierDispatchNote && (
                  <div style={{ fontSize: 12, color: "#475569", marginTop: 6 }}>
                    Dispatch / Status Note: "{po.supplierDispatchNote}"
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
                  <div style={{ marginTop: 12, display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <button
                      type="button"
                      onClick={() => acknowledge(po)}
                      style={{ background: "#1d4ed8", color: "#fff", border: "none" }}
                    >
                      {po.supplierAcknowledgedAt ? "Update Delivery ETA" : "Acknowledge & Set Delivery Date"}
                    </button>
                    <button
                      type="button"
                      onClick={() => dispatchOrder(po)}
                      style={{ background: "#0f766e", color: "#fff", border: "none", display: "inline-flex", alignItems: "center", gap: 4 }}
                    >
                      <Truck size={14} /> Dispatch / Deliver Goods
                    </button>
                    <button
                      type="button"
                      onClick={() => rejectOrder(po)}
                      style={{ background: "#b91c1c", color: "#fff", border: "none", display: "inline-flex", alignItems: "center", gap: 4 }}
                    >
                      <XCircle size={14} /> Reject Order
                    </button>
                  </div>
                )}

                {/* Order Messages chat box directly inside each PO card */}
                <div style={{ marginTop: 14, background: "#fff", border: "1px solid #cbd5e1", borderRadius: 8, padding: 12 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                    <div style={{ fontSize: 12, fontWeight: 600, color: "#334155", display: "inline-flex", alignItems: "center", gap: 5 }}>
                      <MessageSquare size={14} /> Order Messages ({po.poNumber})
                    </div>
                    <button
                      type="button"
                      onClick={() => refreshOrderMessages(po.id)}
                      style={{ fontSize: 11, padding: "2px 8px" }}
                    >
                      Refresh
                    </button>
                  </div>

                  {loadingMessagesPoId === po.id ? (
                    <div style={{ fontSize: 12, color: "#64748b" }}>Loading messages...</div>
                  ) : poMessages.length === 0 ? (
                    <div style={{ fontSize: 12, color: "#64748b", marginBottom: 8 }}>
                      No messages yet. Message University or College staff below.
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
                      placeholder="Message University / College staff..."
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
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}