import { useEffect, useState, type FormEvent } from "react";
import { Truck, CheckCircle2, X, Send, Bell } from "lucide-react";
import { apiFetch } from "../lib/api";
import { useToast } from "../context/ToastContext";
import { useModal } from "../context/ModalContext";
import StatusBadge from "../components/StatusBadge";
import PoStepper from "../components/PoStepper";
import AppModal from "../components/AppModal";
import ShimmerLoader from "../components/ShimmerLoader";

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
  createdAt: string;
  financeTransferRef: string | null;
  supplierPaidAt?: string | null;
  paymentVerifiedAt: string | null;
  supplierPaymentRequestedAt: string | null;
  paymentIssueNote: string | null;
  supplierAcknowledgedAt: string | null;
  supplierExpectedDelivery: string | null;
  supplierDispatchedAt: string | null;
  deliveryVehicleType: string | null;
  deliveryVehiclePlate: string | null;
  deliveryDriverName: string | null;
  deliveryDriverPhone: string | null;
  deliveryExtraInfo: string | null;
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
  const modal = useModal();

  const [loading, setLoading] = useState(true);
  const [sortOrder, setSortOrder] = useState<"desc" | "asc">("desc");
  const [orders, setOrders] = useState<SupplierPo[]>([]);
  const [openMsgPo, setOpenMsgPo] = useState<SupplierPo | null>(null);
  const [messages, setMessages] = useState<OrderMessage[]>([]);
  const [newMsg, setNewMsg] = useState("");

  const [dispatchPo, setDispatchPo] = useState<SupplierPo | null>(null);
  const [vehicleType, setVehicleType] = useState("Isuzu Truck");
  const [vehiclePlate, setVehiclePlate] = useState("");
  const [driverName, setDriverName] = useState("");
  const [driverPhone, setDriverPhone] = useState("");
  const [extraInfo, setExtraInfo] = useState("");

  const load = async () => {
    try {
      const res = await apiFetch<{ orders: SupplierPo[] }>("/api/suppliers/portal/orders");
      setOrders(res.orders);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to load orders");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const openMessages = async (po: SupplierPo) => {
    setOpenMsgPo(po);
    try {
      const res = await apiFetch<{ messages: OrderMessage[] }>(`/api/suppliers/orders/${po.id}/messages`);
      setMessages(res.messages);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to load messages");
    }
  };

  const sendMessage = async (e: FormEvent) => {
    e.preventDefault();
    if (!openMsgPo || !newMsg.trim()) return;
    try {
      await apiFetch(`/api/suppliers/orders/${openMsgPo.id}/messages`, {
        method: "POST",
        body: JSON.stringify({ message: newMsg }),
      });
      setNewMsg("");
      const res = await apiFetch<{ messages: OrderMessage[] }>(`/api/suppliers/orders/${openMsgPo.id}/messages`);
      setMessages(res.messages);
      toast.success("Message sent to Procurement.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to send message");
    }
  };

  const confirmAvailable = async (po: SupplierPo) => {
    const res = await modal.prompt({
      title: `Confirm Stock Availability — ${po.poNumber}`,
      message: "Confirm items are available to deliver (payment is settled after Storekeeper receives goods).",
      tone: "success",
      confirmLabel: "Available — Accept Order",
      fields: [
        {
          name: "note",
          label: "Availability Note",
          type: "textarea",
          defaultValue: "Item is available in our stock — preparing delivery.",
          required: true,
        },
      ],
    });
    if (!res) return;
    try {
      await apiFetch(`/api/suppliers/portal/orders/${po.id}/confirm-available`, {
        method: "POST",
        body: JSON.stringify({ note: res.note }),
      });
      toast.success(`Accepted ${po.poNumber}! Ready to dispatch.`);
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
      title: `Request Payment — ${po.poNumber}`,
      message: "Notify University Procurement and Finance that goods were delivered and payment is requested.",
      tone: "warning",
      confirmLabel: "Send Payment Request",
      fields: [
        {
          name: "note",
          label: "Message",
          type: "textarea",
          defaultValue: "Goods delivered to Central Store — requesting payment.",
          required: true,
        },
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
        {
          name: "reason",
          label: "Reason (e.g. Not Available)",
          type: "textarea",
          defaultValue: "Requested item is not available in our stock.",
          required: true,
          minLength: 3,
        },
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

  const submitDispatch = async (e: FormEvent) => {
    e.preventDefault();
    if (!dispatchPo) return;
    try {
      await apiFetch(`/api/suppliers/portal/orders/${dispatchPo.id}/dispatch`, {
        method: "POST",
        body: JSON.stringify({
          vehicleType,
          vehiclePlate,
          driverName,
          driverPhone,
          extraInfo: extraInfo || undefined,
        }),
      });
      toast.success("Delivery car & driver details sent to University!");
      setDispatchPo(null);
      setVehiclePlate("");
      setDriverName("");
      setDriverPhone("");
      setExtraInfo("");
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Dispatch failed");
    }
  };

  if (loading) return <ShimmerLoader rows={4} />;

  const sortedOrders = [...orders].sort((a, b) =>
    sortOrder === "desc"
      ? new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      : new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 16 }}>
        <h2 style={{ margin: 0, display: "flex", alignItems: "center", gap: 8 }}>
          <Truck size={20} color="#1A73E8" /> Supplier Portal — Orders, Deliveries & Payments
        </h2>
        <select value={sortOrder} onChange={(e) => setSortOrder(e.target.value as "desc" | "asc")}>
          <option value="desc">Newest First (Date & Time ↓)</option>
          <option value="asc">Oldest First (Date & Time ↑)</option>
        </select>
      </div>

      {sortedOrders.length === 0 ? (
        <p style={{ color: "#6B7280" }}>No Purchase Orders issued to your company yet.</p>
      ) : (
        <div style={{ display: "grid", gap: 16 }}>
          {sortedOrders.map((po, idx) => (
            <div
              key={po.id}
              className="hover-card"
              style={{
                border: "1px solid #E5E7EB",
                borderRadius: 12,
                padding: 18,
                background: "#FFFFFF",
                boxShadow: "0 2px 8px rgba(13, 27, 42, 0.05)",
                animation: "rowSlideIn 180ms ease-out both",
                animationDelay: `${idx * 25}ms`,
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                  <code className="mono-id" style={{ fontSize: 14, fontWeight: 700 }}>{po.poNumber}</code>
                  <span style={{ fontSize: 12, color: "#6B7280", fontFamily: "var(--font-mono)" }}>
                    {new Date(po.createdAt).toLocaleString()}
                  </span>
                  <StatusBadge status={po.status} />
                  {po.supplierPaidAt ? (
                    <span style={{ fontSize: 12, background: "#DCFCE7", color: "#14532D", border: "1px solid #2ECC71", padding: "3px 10px", borderRadius: 999, fontWeight: 600 }}>
                      ✓ Paid by Procurement ({po.financeTransferRef})
                    </span>
                  ) : (
                    <span style={{ fontSize: 12, background: "#FEF9C3", color: "#713F12", border: "1px solid #F1C40F", padding: "3px 10px", borderRadius: 999, fontWeight: 600 }}>
                      Pay on Delivery (After Store Receipt)
                    </span>
                  )}
                </div>
                <div className="tabular-num" style={{ fontWeight: 700, fontSize: 16, color: "#0D1B2A" }}>
                  {po.totalCost.toLocaleString()} ETB
                </div>
              </div>

              <PoStepper
                status={po.status}
                hasReceipt={po.status === "RECEIVED" || po.status === "PARTIALLY_RECEIVED"}
                supplierPaid={Boolean(po.supplierPaidAt)}
              />

              {po.supplierPaymentRequestedAt && !po.supplierPaidAt && (
                <div style={{ fontSize: 13, color: "#713F12", background: "#FEF9C3", borderLeft: "4px solid #F1C40F", padding: "8px 12px", borderRadius: 8, marginTop: 8 }}>
                  <strong>Payment Request Sent:</strong> {po.paymentIssueNote}
                </div>
              )}

              {po.deliveryDriverName && (
                <div style={{ fontSize: 13, color: "#115E59", background: "#CCFBF1", borderLeft: "4px solid #1ABC9C", padding: "8px 12px", borderRadius: 8, marginTop: 8 }}>
                  <strong>Dispatched:</strong> {po.deliveryVehicleType} (Plate <code>{po.deliveryVehiclePlate}</code>) • Driver: {po.deliveryDriverName} ({po.deliveryDriverPhone})
                  {po.deliveryExtraInfo && <div>Extra Info: {po.deliveryExtraInfo}</div>}
                </div>
              )}

              {po.supplierRejectionReason && (
                <div style={{ fontSize: 13, color: "#7F1D1D", background: "#FEE2E2", borderLeft: "4px solid #E74C3C", padding: "8px 12px", borderRadius: 8, marginTop: 8 }}>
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
                      <td><code className="mono-id">{l.item.sku}</code></td>
                      <td style={{ fontWeight: 600 }}>{l.item.name}</td>
                      <td>{l.quantityOrdered} {l.item.unit}</td>
                      <td>{l.quantityReceived} {l.item.unit}</td>
                      <td className="tabular-num">{l.unitCost.toLocaleString()} ETB</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 14 }}>
                {po.status === "PENDING_SUPPLIER_CHECK" && (
                  <>
                    <button onClick={() => confirmAvailable(po)} style={{ background: "#1E8449", color: "#fff", border: "none", display: "inline-flex", alignItems: "center", gap: 5 }}>
                      <CheckCircle2 size={14} /> ✓ Available — Accept Order
                    </button>
                    <button onClick={() => rejectOrder(po)} style={{ background: "#E74C3C", color: "#fff", border: "none", display: "inline-flex", alignItems: "center", gap: 5 }}>
                      <X size={14} /> Reject (Not Available)
                    </button>
                  </>
                )}

                {["ORDERED", "DELIVERY_REQUESTED", "PARTIALLY_RECEIVED"].includes(po.status) && (
                  <>
                    <button onClick={() => acknowledge(po)} style={{ background: "#1A73E8", color: "#fff", border: "none", display: "inline-flex", alignItems: "center", gap: 5 }}>
                      <CheckCircle2 size={14} /> {po.supplierAcknowledgedAt ? "Update ETA" : "Set ETA"}
                    </button>
                    <button onClick={() => setDispatchPo(po)} style={{ background: "#1ABC9C", color: "#fff", border: "none", display: "inline-flex", alignItems: "center", gap: 5 }}>
                      <Truck size={14} /> Deliver (Car & Info)
                    </button>
                    {po.status === "ORDERED" && !po.supplierDispatchedAt && (
                      <button onClick={() => rejectOrder(po)} style={{ background: "#E74C3C", color: "#fff", border: "none", display: "inline-flex", alignItems: "center", gap: 5 }}>
                        <X size={14} /> Reject (Not Available)
                      </button>
                    )}
                  </>
                )}

                {(po.status === "RECEIVED" || po.status === "PARTIALLY_RECEIVED") && !po.supplierPaidAt && (
                  <button onClick={() => requestPayment(po)} style={{ background: "#E67E22", color: "#fff", border: "none", display: "inline-flex", alignItems: "center", gap: 5 }}>
                    <Bell size={14} /> Not Paid / Request Payment
                  </button>
                )}

                <button onClick={() => openMessages(po)}>Order Messages ({po._count?.messages ?? 0})</button>
                <button onClick={() => window.print()}>Print Order Slip</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Deliver Goods Popup Modal */}
      {dispatchPo && (
        <AppModal
          title={`Dispatch Delivery — ${dispatchPo.poNumber}`}
          subtitle="Provide delivery vehicle, driver & waybill details for Central Store"
          accent="#1ABC9C"
          onClose={() => setDispatchPo(null)}
        >
          <form onSubmit={submitDispatch} style={{ display: "grid", gap: 12 }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10 }}>
              <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
                Car / Vehicle Type
                <input placeholder="e.g. Isuzu Truck" value={vehicleType} onChange={(e) => setVehicleType(e.target.value)} required autoFocus />
              </label>
              <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
                Vehicle Plate #
                <input placeholder="e.g. AA-03-45821" value={vehiclePlate} onChange={(e) => setVehiclePlate(e.target.value)} required />
              </label>
              <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
                Driver Full Name
                <input placeholder="Driver Name" value={driverName} onChange={(e) => setDriverName(e.target.value)} required />
              </label>
              <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
                Driver Phone
                <input placeholder="+251-91-..." value={driverPhone} onChange={(e) => setDriverPhone(e.target.value)} required />
              </label>
            </div>
            <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
              Extra Delivery Info (Waybill #, Gate, ETA)
              <textarea rows={2} placeholder="Waybill # or gate instructions..." value={extraInfo} onChange={(e) => setExtraInfo(e.target.value)} />
            </label>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <button type="button" onClick={() => setDispatchPo(null)}>Cancel</button>
              <button type="submit" style={{ background: "#1ABC9C", color: "#fff", border: "none", fontWeight: 600 }}>
                Confirm Delivery Dispatch
              </button>
            </div>
          </form>
        </AppModal>
      )}

      {/* Order Messages Popup Modal */}
      {openMsgPo && (
        <AppModal
          title={`Order Messages — ${openMsgPo.poNumber}`}
          subtitle="Direct communication with University Procurement & Finance"
          accent="#1A73E8"
          onClose={() => setOpenMsgPo(null)}
        >
          <PoStepper
            status={openMsgPo.status}
            hasReceipt={openMsgPo.status === "RECEIVED" || openMsgPo.status === "PARTIALLY_RECEIVED"}
            supplierPaid={Boolean(openMsgPo.supplierPaidAt)}
          />
          <div style={{ display: "grid", gap: 6, maxHeight: 260, overflowY: "auto", margin: "12px 0" }}>
            {messages.length === 0 ? (
              <div style={{ fontSize: 13, color: "#6B7280" }}>No messages yet.</div>
            ) : (
              messages.map((m) => (
                <div key={m.id} style={{ fontSize: 13, padding: "8px 10px", borderRadius: 8, background: m.sender.role === "SUPPLIER" ? "#EFF6FF" : "#F9FAFB", border: "1px solid #E5E7EB" }}>
                  <strong>{m.sender.fullName}</strong> <code>{m.sender.role}</code>: {m.message}
                </div>
              ))
            )}
          </div>
          <form onSubmit={sendMessage} style={{ display: "flex", gap: 8 }}>
            <input placeholder="Write message to Procurement..." value={newMsg} onChange={(e) => setNewMsg(e.target.value)} style={{ flex: 1 }} />
            <button type="submit" style={{ background: "#1A73E8", color: "#fff", border: "none", display: "inline-flex", alignItems: "center", gap: 5 }}>
              <Send size={14} /> Send
            </button>
          </form>
        </AppModal>
      )}
    </div>
  );
}