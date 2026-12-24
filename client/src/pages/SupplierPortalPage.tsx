import { useEffect, useState, type FormEvent } from "react";
import { Truck, CheckCircle2, X, Send, Bell } from "lucide-react";
import { apiFetch } from "../lib/api";
import { useToast } from "../context/ToastContext";
import StatusBadge from "../components/StatusBadge";
import { useModal } from "../context/ModalContext";

interface OrderMessage {
  id: string;
  message: string;
  createdAt: string;
  sender: { fullName: string; role: string };
}

interface SupplierPo {
  id: string;
  poNumber: string;
  status: string;
  totalCost: number;
  financeTransferRef: string | null;
  supplierAcknowledgedAt: string | null;
  supplierDispatchedAt: string | null;
  deliveryDriverName: string | null;
  deliveryDriverPhone: string | null;
  deliveryVehiclePlate: string | null;
  supplierDispatchNote: string | null;
  supplierRejectionReason: string | null;
  lines: Array<{
    id: string;
    quantityOrdered: number;
    quantityReceived: number;
    unitCost: number;
    item: { sku: string; name: string; unit: string };
  }>;
  _count?: { messages: number };
}

export default function SupplierPortalPage() {
  const toast = useToast();
  const [orders, setOrders] = useState<SupplierPo[]>([]);
  const [openMsgPoId, setOpenMsgPoId] = useState<string | null>(null);
  const [messages, setMessages] = useState<OrderMessage[]>([]);
  const [newMsg, setNewMsg] = useState("");
 const modal = useModal();

  const [dispatchingPoId, setDispatchingPoId] = useState<string | null>(null);
  const [carType, setCarType] = useState("");
  const [vehiclePlate, setVehiclePlate] = useState("");
  const [driverName, setDriverName] = useState("");
  const [driverPhone, setDriverPhone] = useState("");
  const [deliveryInfo, setDeliveryInfo] = useState("");

  const load = async () => {
    try {
      const res = await apiFetch<{ orders: SupplierPo[] }>("/api/suppliers/portal/orders");
      setOrders(res.orders);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to load orders");
    }
  };

  useEffect(() => {
    load();
  }, []);

  const openMessages = async (poId: string) => {
    if (openMsgPoId === poId) {
      setOpenMsgPoId(null);
      return;
    }
    setOpenMsgPoId(poId);
    const res = await apiFetch<{ messages: OrderMessage[] }>(`/api/suppliers/orders/${poId}/messages`);
    setMessages(res.messages);
  };

  const sendMessage = async (e: FormEvent, poId: string) => {
    e.preventDefault();
    if (!newMsg.trim()) return;
    try {
      await apiFetch(`/api/suppliers/orders/${poId}/messages`, {
        method: "POST",
        body: JSON.stringify({ message: newMsg }),
      });
      setNewMsg("");
      const res = await apiFetch<{ messages: OrderMessage[] }>(`/api/suppliers/orders/${poId}/messages`);
      setMessages(res.messages);
      toast.success("Message sent to Procurement / Finance.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to send message");
    }
  };
  const confirmAvailableAndSetEta = async (po: SupplierPo) => {
    const defaultDate = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
    const expectedDeliveryDate = window.prompt("Expected Delivery Date (YYYY-MM-DD):", defaultDate);
    if (!expectedDeliveryDate) return;
    const note = window.prompt("Availability / Confirmation Note:", "In stock and preparing delivery.");
    if (note === null) return;

    try {
      if (po.status === "PENDING_SUPPLIER_CHECK") {
        await apiFetch(`/api/suppliers/portal/orders/${po.id}/availability`, {
          method: "POST",
          body: JSON.stringify({ available: true, note }),
        });
      } else {
        await apiFetch(`/api/suppliers/portal/orders/${po.id}/acknowledge`, {
          method: "POST",
          body: JSON.stringify({ expectedDeliveryDate, dispatchNote: note }),
        });
      }
      toast.success(`Confirmed ${po.poNumber}!`);
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed");
    }
  };

  const rejectNotAvailable = async (po: SupplierPo) => {
    const reason = window.prompt(`Tell Procurement why ${po.poNumber} is not available:`);
    if (!reason) return;
    try {
      if (po.status === "PENDING_SUPPLIER_CHECK") {
        await apiFetch(`/api/suppliers/portal/orders/${po.id}/availability`, {
          method: "POST",
          body: JSON.stringify({ available: false, note: reason }),
        });
      } else {
        await apiFetch(`/api/suppliers/portal/orders/${po.id}/reject`, {
          method: "POST",
          body: JSON.stringify({ reason }),
        });
      }
      toast.error(`Rejected ${po.poNumber} and notified Procurement.`);
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed");
    }
  };

  const submitDispatch = async (e: FormEvent, poId: string) => {
    e.preventDefault();
    try {
      await apiFetch(`/api/suppliers/portal/orders/${poId}/dispatch`, {
        method: "POST",
        body: JSON.stringify({
          vehiclePlate: `${carType.trim()} (${vehiclePlate.trim()})`,
          driverName,
          driverPhone,
          note: deliveryInfo,
        }),
      });
      toast.success("Delivery dispatched! Car & driver info sent to Storekeeper & Procurement.");
      setDispatchingPoId(null);
      setCarType("");
      setVehiclePlate("");
      setDriverName("");
      setDriverPhone("");
      setDeliveryInfo("");
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Dispatch failed");
    }
  };
 const confirmAvailable = async (po: SupplierPo) => {
  const res = await modal.prompt({
    title: `Confirm Stock Availability — ${po.poNumber}`,
    message: "Confirm items are available in your stock and request Finance payment.",
    tone: "success",
    confirmLabel: "Available — Ask Payment",
    fields: [
      { name: "note", label: "Availability Note", type: "textarea", defaultValue: "Item is available in our stock — please ask Finance to transfer payment.", required: true },
    ],
  });
  if (!res) return;
  try {
    await apiFetch(`/api/suppliers/portal/orders/${po.id}/confirm-available`, {
      method: "POST",
      body: JSON.stringify({ note: res.note }),
    });
    toast.success(`Confirmed availability for ${po.poNumber}!`);
    await load();
  } catch (error) {
    toast.error(error instanceof Error ? error.message : "Failed");
  }
};

const acknowledge = async (po: SupplierPo) => {
  const defaultDate = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
  const res = await modal.prompt({
    title: `Set Delivery ETA — ${po.poNumber}`,
    tone: "primary",
    confirmLabel: "Save ETA",
    fields: [
      { name: "expectedDeliveryDate", label: "Expected Delivery Date", type: "date", defaultValue: defaultDate, required: true },
      { name: "dispatchNote", label: "Confirmation Note", defaultValue: "Order confirmed, preparing delivery.", required: true },
    ],
  });
  if (!res) return;
  try {
    await apiFetch(`/api/suppliers/portal/orders/${po.id}/acknowledge`, {
      method: "POST",
      body: JSON.stringify(res),
    });
    toast.success(`Updated ETA for ${po.poNumber}.`);
    await load();
  } catch (error) {
    toast.error(error instanceof Error ? error.message : "Failed");
  }
};

const requestPayment = async (po: SupplierPo) => {
  const res = await modal.prompt({
    title: `Report Payment Not Received — ${po.poNumber}`,
    message: "Send an urgent payment request to University Procurement and Finance.",
    tone: "warning",
    confirmLabel: "Send Payment Request",
    fields: [
      { name: "note", label: "Message", type: "textarea", defaultValue: "Payment has not reached our account yet — please send transfer.", required: true },
    ],
  });
  if (!res) return;
  try {
    await apiFetch(`/api/suppliers/portal/orders/${po.id}/request-payment`, {
      method: "POST",
      body: JSON.stringify({ note: res.note }),
    });
    toast.success("Payment request sent to Procurement & Finance!");
    await load();
  } catch (error) {
    toast.error(error instanceof Error ? error.message : "Failed");
  }
};

const rejectOrder = async (po: SupplierPo) => {
  const res = await modal.prompt({
    title: `Reject Order — ${po.poNumber}`,
    message: "Tell Procurement why this order cannot be fulfilled.",
    tone: "danger",
    confirmLabel: "Reject Order",
    fields: [
      { name: "reason", label: "Reason (e.g. Not Available)", type: "textarea", defaultValue: "Requested item is not available in our stock.", required: true, minLength: 3 },
    ],
  });
  if (!res) return;
  try {
    await apiFetch(`/api/suppliers/portal/orders/${po.id}/reject`, {
      method: "POST",
      body: JSON.stringify({ reason: res.reason }),
    });
    toast.success(`Order ${po.poNumber} rejected. Procurement notified.`);
    await load();
  } catch (error) {
    toast.error(error instanceof Error ? error.message : "Reject failed");
  }
};

 

  return (
    <div>
      <h2 style={{ marginTop: 0, display: "flex", alignItems: "center", gap: 8 }}>
        <Truck size={20} color="#1d4ed8" /> Supplier Portal — Orders, Payment Alerts & Car Delivery Info
      </h2>

      {orders.length === 0 ? (
        <p style={{ color: "#64748b" }}>No orders in your box yet.</p>
      ) : (
        <div style={{ display: "grid", gap: 16 }}>
          {orders.map((po) => (
            <div key={po.id} style={{ border: "1px solid #e2e8f0", borderRadius: 10, padding: 16, background: "#f8fafc" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                  <strong style={{ fontSize: 16 }}>{po.poNumber}</strong>
                  <StatusBadge status={po.status} />
                  {po.financeTransferRef ? (
                    <span style={{ fontSize: 12, background: "#dcfce7", color: "#166534", padding: "3px 9px", borderRadius: 999, fontWeight: 600 }}>
                      ✓ Paid via Procurement (Ref: {po.financeTransferRef})
                    </span>
                  ) : (
                    <span style={{ fontSize: 12, background: "#fef3c7", color: "#92400e", padding: "3px 9px", borderRadius: 999, fontWeight: 600 }}>
                      Payment Not Sent Yet
                    </span>
                  )}
                </div>
                <div style={{ fontWeight: 700 }}>{po.totalCost.toLocaleString()} ETB</div>
              </div>

              {po.deliveryDriverName && (
                <div style={{ fontSize: 13, color: "#0f766e", marginTop: 8, background: "#f0fdfa", padding: 8, borderRadius: 6 }}>
                  <strong>Delivery Truck & Info:</strong> <code>{po.deliveryVehiclePlate}</code> • Driver: {po.deliveryDriverName} ({po.deliveryDriverPhone})
                  {po.supplierDispatchNote && ` — ${po.supplierDispatchNote}`}
                </div>
              )}

              {po.supplierRejectionReason && (
                <div style={{ fontSize: 13, color: "#991b1b", marginTop: 8 }}>
                  <strong>Rejection Reason:</strong> {po.supplierRejectionReason}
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

              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 12 }}>
                {po.status === "PENDING_SUPPLIER_CHECK" && (
                  <button onClick={() => confirmAvailableAndSetEta(po)} style={{ background: "#1d4ed8", color: "#fff", border: "none", display: "inline-flex", alignItems: "center", gap: 5 }}>
                    <CheckCircle2 size={14} /> Confirm Available & Set ETA
                  </button>
                )}
                {["ORDERED", "DELIVERY_REQUESTED", "PARTIALLY_RECEIVED"].includes(po.status) && (
                  <button onClick={() => acknowledge(po)} style={{ background: "#1d4ed8", color: "#fff", border: "none", display: "inline-flex", alignItems: "center", gap: 5 }}>
                    <CheckCircle2 size={14} /> Set Delivery ETA
                  </button>
                )}
                     {po.status === "PENDING_SUPPLIER_CHECK" && (
                  <>
                    <button onClick={() => confirmAvailable(po)} style={{ background: "#15803d", color: "#fff", border: "none", display: "inline-flex", alignItems: "center", gap: 5 }}>
                      <CheckCircle2 size={14} /> Available — Ask Payment
                    </button>
                    <button onClick={() => rejectOrder(po)} style={{ background: "#b91c1c", color: "#fff", border: "none", display: "inline-flex", alignItems: "center", gap: 5 }}>
                      <X size={14} /> Reject (Not Available)
                    </button>
                  </>
                )}
                {["ORDERED", "DELIVERY_REQUESTED", "PARTIALLY_RECEIVED"].includes(po.status) && (
                  <>
                    <button
                      onClick={() => setDispatchingPoId(dispatchingPoId === po.id ? null : po.id)}
                      style={{ background: "#0f766e", color: "#fff", border: "none", display: "inline-flex", alignItems: "center", gap: 5 }}
                    >
                      <Truck size={14} /> Deliver (Car & Info)
                    </button>
                    <button
                      onClick={() => requestPayment(po)}
                      style={{ background: "#d97706", color: "#fff", border: "none", display: "inline-flex", alignItems: "center", gap: 5 }}
                    >
                      <Bell size={14} /> Not Paid / Request Payment
                    </button>
                  </>
                )}

                {["PENDING_SUPPLIER_CHECK", "ORDERED"].includes(po.status) && !po.supplierDispatchedAt && (
                  <button
                    onClick={() => rejectNotAvailable(po)}
                    style={{ background: "#b91c1c", color: "#fff", border: "none", display: "inline-flex", alignItems: "center", gap: 5 }}
                  >
                    <X size={14} /> Reject (Not Available)
                  </button>
                )}

                <button onClick={() => openMessages(po.id)}>
                  Order Messages ({po._count?.messages ?? 0})
                </button>
              </div>

              {dispatchingPoId === po.id && (
                <form onSubmit={(e) => submitDispatch(e, po.id)} style={{ marginTop: 12, background: "#fff", border: "2px solid #0f766e", borderRadius: 8, padding: 12, display: "grid", gap: 8 }}>
                  <strong>Delivery Transport & Extra Info for {po.poNumber}</strong>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 8 }}>
                    <input placeholder="Car / Vehicle Type (e.g. Isuzu NPR Truck)" value={carType} onChange={(e) => setCarType(e.target.value)} required />
                    <input placeholder="Vehicle Plate # (e.g. AA-03-45821)" value={vehiclePlate} onChange={(e) => setVehiclePlate(e.target.value)} required />
                    <input placeholder="Driver Full Name" value={driverName} onChange={(e) => setDriverName(e.target.value)} required />
                    <input placeholder="Driver Phone" value={driverPhone} onChange={(e) => setDriverPhone(e.target.value)} required />
                  </div>
                  <div style={{ display: "flex", gap: 8 }}>
                    <input placeholder="Extra Delivery Info (e.g. Waybill #WB-442 — Arriving at Main Gate B)" value={deliveryInfo} onChange={(e) => setDeliveryInfo(e.target.value)} style={{ flex: 1 }} />
                    <button type="submit" style={{ background: "#0f766e", color: "#fff", border: "none" }}>
                      Confirm Delivery Dispatch
                    </button>
                  </div>
                </form>
              )}

              {openMsgPoId === po.id && (
                <div style={{ marginTop: 12, background: "#fff", border: "1px solid #cbd5e1", borderRadius: 8, padding: 12 }}>
                  <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 8 }}>Messages with University Procurement / Finance</div>
                  <div style={{ display: "grid", gap: 6, maxHeight: 200, overflowY: "auto", marginBottom: 10 }}>
                    {messages.length === 0 ? (
                      <div style={{ fontSize: 12, color: "#64748b" }}>No messages yet.</div>
                    ) : (
                      messages.map((m) => (
                        <div key={m.id} style={{ fontSize: 13, padding: "6px 10px", borderRadius: 6, background: m.sender.role === "SUPPLIER" ? "#eff6ff" : "#f1f5f9" }}>
                          <strong>{m.sender.fullName}</strong> <code>{m.sender.role}</code>: {m.message}
                        </div>
                      ))
                    )}
                  </div>
                  <form onSubmit={(e) => sendMessage(e, po.id)} style={{ display: "flex", gap: 8 }}>
                    <input placeholder="Reply to University..." value={newMsg} onChange={(e) => setNewMsg(e.target.value)} style={{ flex: 1 }} />
                    <button type="submit" style={{ background: "#1d4ed8", color: "#fff", border: "none", display: "inline-flex", alignItems: "center", gap: 5 }}>
                      <Send size={14} /> Send
                    </button>
                  </form>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}