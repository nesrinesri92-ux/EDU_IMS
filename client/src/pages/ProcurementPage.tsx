import { useEffect, useState, type FormEvent } from "react";
import { Truck, Plus, CheckCircle2, Send } from "lucide-react";
import { apiFetch } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { useModal } from "../context/ModalContext";
import StatusBadge from "../components/StatusBadge";
import PoStepper from "../components/PoStepper";
import AppModal from "../components/AppModal";
import ShimmerLoader from "../components/ShimmerLoader";
import type { ItemRecord } from "../types";

interface Supplier {
  id: string;
  name: string;
  contactPerson: string | null;
  phone: string | null;
  email: string | null;
  cityRegion: string | null;
  isExternal: boolean;
  isActive: boolean;
  _count?: { purchaseOrders: number };
}

interface ShortageLine {
  id: string;
  itemId: string;
  shortageRemaining: number;
  estimatedUnitCost: number;
  item: { id: string; sku: string; name: string; type: "CONSUMABLE" | "ASSET"; unit: string };
  request: {
    id: string;
    requestNumber: string;
    status: string;
    submittedAt?: string;
    college: { code: string };
    department: { name: string };
  };
}

interface PoLine {
  id: string;
  itemId: string;
  quantityOrdered: number;
  quantityReceived: number;
  unitCost: number;
  item: { id: string; sku: string; name: string; type: "CONSUMABLE" | "ASSET"; unit: string };
  requestLine: { request: { requestNumber: string } } | null;
}

interface PurchaseOrder {
  id: string;
  poNumber: string;
  status: string;
  totalCost: number;
  notes: string | null;
  financeTransferRef: string | null;
  financeTransferredAt?: string | null;
  adminPaymentRequestedAt?: string | null;
  adminPaymentApprovedAt?: string | null;
  supplierPaidAt?: string | null;
  procurementVerifiedReceiptAt?: string | null;
  deliveryVehicleType?: string | null;
  deliveryVehiclePlate: string | null;
  deliveryDriverName: string | null;
  deliveryDriverPhone: string | null;
  deliveryExtraInfo?: string | null;
  supplierRejectionReason: string | null;
  createdAt: string;
  supplier: { id: string; name: string; phone: string | null; cityRegion: string | null };
  createdBy: { fullName: string };
  lines: PoLine[];
  receipts: Array<{ id: string; receiptNumber: string; receivedAt: string; receivedBy: { fullName: string } }>;
  _count?: { messages: number };
}

interface DraftPoLine {
  itemId: string;
  requestLineId?: string;
  label: string;
  quantityOrdered: number;
  unitCost: number;
}

interface OrderMessage {
  id: string;
  message: string;
  createdAt: string;
  sender: { fullName: string; role: string };
}

export default function ProcurementPage() {
  const { user } = useAuth();
  const toast = useToast();
  const modal = useModal();

  const canProcure = user?.role === "PROCUREMENT";
  const canReceive = user?.role === "STORE_KEEPER";
  const isAdminApprover = user?.role === "ADMIN";
  const isStoreOnly = user?.role === "STORE_KEEPER";

  const [loading, setLoading] = useState(true);
  const [sortOrder, setSortOrder] = useState<"desc" | "asc">("desc");
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [shortages, setShortages] = useState<ShortageLine[]>([]);
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [items, setItems] = useState<ItemRecord[]>([]);
  const [updatedPoId, setUpdatedPoId] = useState<string | null>(null);

  const [showSupplierModal, setShowSupplierModal] = useState(false);
  const [supName, setSupName] = useState("");
  const [supContact, setSupContact] = useState("");
  const [supPhone, setSupPhone] = useState("");
  const [supCity, setSupCity] = useState("");

  const [poSupplierId, setPoSupplierId] = useState("");
  const [poNotes, setPoNotes] = useState("");
  const [draftLines, setDraftLines] = useState<DraftPoLine[]>([]);
  const [manualItemId, setManualItemId] = useState("");
  const [manualQty, setManualQty] = useState("5");
  const [manualCost, setManualCost] = useState("0");

  const [receivingPo, setReceivingPo] = useState<PurchaseOrder | null>(null);
  const [recvNotes, setRecvNotes] = useState("");
  const [recvGoodByLine, setRecvGoodByLine] = useState<Record<string, number>>({});
  const [recvDmgByLine, setRecvDmgByLine] = useState<Record<string, number>>({});
  const [recvAssetsByLine, setRecvAssetsByLine] = useState<
    Record<string, Array<{ assetTag: string; serialNumber: string }>>
  >({});

  const [openMsgPo, setOpenMsgPo] = useState<PurchaseOrder | null>(null);
  const [messages, setMessages] = useState<OrderMessage[]>([]);
  const [newMsg, setNewMsg] = useState("");

  const flashPo = (id: string) => {
    setUpdatedPoId(id);
    window.setTimeout(() => setUpdatedPoId(null), 650);
  };

  const loadAll = async () => {
    try {
      const [oRes, iRes, sRes, shRes] = await Promise.all([
        apiFetch<{ orders: PurchaseOrder[] }>("/api/procurement/orders"),
        apiFetch<{ items: ItemRecord[] }>("/api/items"),
        isStoreOnly ? Promise.resolve({ suppliers: [] }) : apiFetch<{ suppliers: Supplier[] }>("/api/suppliers"),
        isStoreOnly ? Promise.resolve({ shortages: [] }) : apiFetch<{ shortages: ShortageLine[] }>("/api/procurement/shortages"),
      ]);
      setOrders(oRes.orders);
      setItems(iRes.items);
      setSuppliers(sRes.suppliers);
      setShortages(shRes.shortages);

      if (!poSupplierId && sRes.suppliers[0]) setPoSupplierId(sRes.suppliers[0].id);
      if (!manualItemId && iRes.items[0]) {
        setManualItemId(iRes.items[0].id);
        setManualCost(String(iRes.items[0].estimatedUnitCost));
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to load procurement data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const addSupplier = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch("/api/suppliers", {
        method: "POST",
        body: JSON.stringify({
          name: supName,
          contactPerson: supContact,
          phone: supPhone,
          cityRegion: supCity || undefined,
          isExternal: true,
        }),
      });
      setSupName("");
      setSupContact("");
      setSupPhone("");
      setSupCity("");
      setShowSupplierModal(false);
      toast.success("External supplier added.");
      await loadAll();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to add supplier");
    }
  };

  const addShortageToPo = (s: ShortageLine) => {
    if (draftLines.some((d) => d.requestLineId === s.id)) return;
    setDraftLines((prev) => [
      ...prev,
      {
        itemId: s.itemId,
        requestLineId: s.id,
        label: `${s.item.name} (${s.request.requestNumber})`,
        quantityOrdered: s.shortageRemaining,
        unitCost: s.estimatedUnitCost,
      },
    ]);
  };

  const addManualLineToPo = () => {
    const item = items.find((i) => i.id === manualItemId);
    if (!item) return;
    setDraftLines((prev) => [
      ...prev,
      {
        itemId: item.id,
        label: `${item.name} (General Restock)`,
        quantityOrdered: Number(manualQty),
        unitCost: Number(manualCost),
      },
    ]);
  };

  const createPo = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch("/api/procurement/orders", {
        method: "POST",
        body: JSON.stringify({
          supplierId: poSupplierId,
          notes: poNotes || undefined,
          submitForFinance: true,
          lines: draftLines.map((d) => ({
            itemId: d.itemId,
            requestLineId: d.requestLineId,
            quantityOrdered: d.quantityOrdered,
            unitCost: d.unitCost,
          })),
        }),
      });
      setDraftLines([]);
      setPoNotes("");
      toast.success("Purchase Order sent to Supplier to check availability.");
      await loadAll();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to create PO");
    }
  };

  const askFinanceForPayment = async (poId: string) => {
    try {
      await apiFetch(`/api/procurement/orders/${poId}/ask-finance`, { method: "POST" });
      toast.success("Asked Finance for payment (after Storekeeper GRN).");
      flashPo(poId);
      await loadAll();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed");
    }
  };

  const adminApprovePayment = async (poId: string, approve: boolean) => {
    let reason: string | undefined;
    if (!approve) {
      const res = await modal.prompt({
        title: "Reject Finance Transfer Request",
        tone: "danger",
        confirmLabel: "Reject",
        fields: [{ name: "reason", label: "Rejection Reason", type: "textarea", required: true }],
      });
      if (!res) return;
      reason = res.reason;
    }
    try {
      await apiFetch(`/api/procurement/orders/${poId}/admin-approve-payment`, {
        method: "POST",
        body: JSON.stringify({ approve, reason }),
      });
      toast.success(approve ? "Approved Finance to transfer funds!" : "Transfer request rejected.");
      flashPo(poId);
      await loadAll();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed");
    }
  };

  const paySupplier = async (poId: string) => {
    try {
      await apiFetch(`/api/procurement/orders/${poId}/pay-supplier`, { method: "POST" });
      toast.success("Supplier paid after Storekeeper delivery receipt!");
      flashPo(poId);
      await loadAll();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Payment failed");
    }
  };

  const openMessages = async (po: PurchaseOrder) => {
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
      toast.success("Message sent to supplier.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to send message");
    }
  };

  const openReceiveModal = (po: PurchaseOrder) => {
    setReceivingPo(po);
    setRecvNotes("");
    const goods: Record<string, number> = {};
    const dmgs: Record<string, number> = {};
    const assetsMap: Record<string, Array<{ assetTag: string; serialNumber: string }>> = {};

    for (const l of po.lines) {
      const rem = l.quantityOrdered - l.quantityReceived;
      goods[l.id] = rem;
      dmgs[l.id] = 0;
      if (l.item.type === "ASSET" && rem > 0) {
        assetsMap[l.id] = Array.from({ length: rem }, () => ({ assetTag: "", serialNumber: "" }));
      }
    }
    setRecvGoodByLine(goods);
    setRecvDmgByLine(dmgs);
    setRecvAssetsByLine(assetsMap);
  };

  const updateGoodQty = (line: PoLine, qty: number) => {
    const safeQty = Math.max(0, qty);
    setRecvGoodByLine((prev) => ({ ...prev, [line.id]: safeQty }));
    if (line.item.type === "ASSET") {
      setRecvAssetsByLine((prev) => {
        const cur = prev[line.id] ?? [];
        const next = Array.from({ length: safeQty }, (_, idx) => cur[idx] ?? { assetTag: "", serialNumber: "" });
        return { ...prev, [line.id]: next };
      });
    }
  };

  const submitGoodsReceipt = async (e: FormEvent) => {
    e.preventDefault();
    if (!receivingPo) return;
    try {
      const payloadLines = receivingPo.lines.map((l) => ({
        poLineId: l.id,
        quantityGood: recvGoodByLine[l.id] ?? 0,
        quantityDamaged: recvDmgByLine[l.id] ?? 0,
        assets: l.item.type === "ASSET" ? recvAssetsByLine[l.id] : undefined,
      }));

      await apiFetch(`/api/procurement/orders/${receivingPo.id}/receive`, {
        method: "POST",
        body: JSON.stringify({ notes: recvNotes || undefined, lines: payloadLines }),
      });

      flashPo(receivingPo.id);
      setReceivingPo(null);
      toast.success("Goods received into Central Store!");
      await loadAll();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Receiving failed");
    }
  };

  const cancelPo = async (poId: string) => {
    const ok = await modal.confirm({
      title: "Cancel Purchase Order?",
      message: "Cancel this PO and release shortages back to queue?",
      confirmLabel: "Cancel PO",
      tone: "danger",
    });
    if (!ok) return;
    try {
      await apiFetch(`/api/procurement/orders/${poId}/cancel`, { method: "POST" });
      toast.success("Purchase order cancelled.");
      await loadAll();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Cancel failed");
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
        <h2 style={{ margin: 0 }}>
          {isStoreOnly ? "Incoming Physical Deliveries" : isAdminApprover ? "Purchase Approvals" : "Procurement, Suppliers & Goods Receiving"}
        </h2>
        <select value={sortOrder} onChange={(e) => setSortOrder(e.target.value as "desc" | "asc")} title="Sort by Date & Time">
          <option value="desc">Newest First (Date & Time ↓)</option>
          <option value="asc">Oldest First (Date & Time ↑)</option>
        </select>
      </div>

      {!isStoreOnly && !isAdminApprover && (
        <section style={{ marginBottom: 26 }}>
          <h3>1. Shortages & Admin Purchase Gate ({shortages.length})</h3>
          {shortages.length === 0 ? (
            <p style={{ color: "#6B7280", fontSize: 14 }}>No un-ordered request shortages right now.</p>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Request #</th>
                  <th>College / Dept</th>
                  <th>Item</th>
                  <th>Qty Needed</th>
                  <th>Status</th>
                  {canProcure && <th>Action</th>}
                </tr>
              </thead>
              <tbody>
                {shortages.map((s) => (
                  <tr key={s.id}>
                    <td><code className="mono-id">{s.request.requestNumber}</code></td>
                    <td>{s.request.college.code} / {s.request.department.name}</td>
                    <td>{s.item.name} ({s.item.type})</td>
                    <td style={{ fontWeight: 700, color: "#E74C3C" }}>{s.shortageRemaining} {s.item.unit}</td>
                    <td><StatusBadge status={s.request.status} /></td>
                    {canProcure && (
                      <td>
                        {["AWAITING_PROCUREMENT", "PARTIALLY_ISSUED"].includes(s.request.status) && (
                          <button
                            onClick={async () => {
                              try {
                                await apiFetch(`/api/requests/${s.request.id}/ask-admin-purchase`, { method: "POST", body: JSON.stringify({}) });
                                toast.success(`Sent ${s.request.requestNumber} to Admin.`);
                                await loadAll();
                              } catch (err) {
                                toast.error(err instanceof Error ? err.message : "Failed");
                              }
                            }}
                            style={{ whiteSpace: "nowrap", background: "#E67E22", color: "#fff", border: "none" }}
                          >
                            Ask Admin Approval
                          </button>
                        )}
                        {s.request.status === "PENDING_ADMIN_PURCHASE" && (
                          <span style={{ fontSize: 12, color: "#92400E", fontWeight: 600 }}>Waiting Admin Approval</span>
                        )}
                        {s.request.status === "ADMIN_APPROVED_FOR_PO" && (
                          <button onClick={() => addShortageToPo(s)} style={{ whiteSpace: "nowrap", background: "#1E8449", color: "#fff", border: "none" }}>
                            + Add to PO
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}

      {canProcure && (
        <section style={{ background: "#F9FAFB", border: "1px solid #E5E7EB", borderRadius: 10, padding: 16, marginBottom: 26 }}>
          <h3 style={{ marginTop: 0 }}>2. Create Purchase Order (Ask Supplier Availability First)</h3>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
            <select
              value={manualItemId}
              onChange={(e) => {
                setManualItemId(e.target.value);
                const found = items.find((i) => i.id === e.target.value);
                if (found) setManualCost(String(found.estimatedUnitCost));
              }}
            >
              {items.map((i) => <option key={i.id} value={i.id}>{i.name} (Stock: {i.currentStock})</option>)}
            </select>
            <input type="number" min={1} value={manualQty} onChange={(e) => setManualQty(e.target.value)} style={{ width: 80 }} />
            <input type="number" min={0} step="0.01" value={manualCost} onChange={(e) => setManualCost(e.target.value)} style={{ width: 110 }} />
            <button type="button" onClick={addManualLineToPo}>+ Add Restock Line</button>
          </div>

          {draftLines.length > 0 && (
            <form onSubmit={createPo} style={{ display: "grid", gap: 10 }}>
              <ul style={{ margin: 0, paddingLeft: 20, fontSize: 13 }}>
                {draftLines.map((dl, idx) => (
                  <li key={idx}>
                    <strong>{dl.label}</strong> — Qty: {dl.quantityOrdered} @ {dl.unitCost.toLocaleString()} ETB{" "}
                    <button type="button" onClick={() => setDraftLines((p) => p.filter((_, i) => i !== idx))} style={{ marginLeft: 8, fontSize: 11, padding: "2px 8px" }}>
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <select value={poSupplierId} onChange={(e) => setPoSupplierId(e.target.value)} required>
                  {suppliers.map((sup) => <option key={sup.id} value={sup.id}>{sup.name} ({sup.cityRegion || "External"})</option>)}
                </select>
                <input placeholder="PO Notes (optional)" value={poNotes} onChange={(e) => setPoNotes(e.target.value)} style={{ flex: 1 }} />
                <button type="submit" style={{ background: "#1A73E8", color: "#fff", border: "none" }}>
                  Send PO to Supplier Check
                </button>
              </div>
            </form>
          )}
        </section>
      )}

      <section style={{ marginBottom: 26 }}>
        <h3>{isStoreOnly ? "Physical Deliveries to Receive" : "Purchase Orders & 1-by-1 Payment Chain"}</h3>
        <table>
          <thead>
            <tr>
              <th>PO # & Date</th>
              <th>Supplier</th>
              <th>Items & Delivery Info</th>
              {!isStoreOnly && <th>Total Cost</th>}
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {sortedOrders.map((po) => (
              <tr key={po.id} className={updatedPoId === po.id ? "row-updated" : undefined}>
                <td>
                  <code className="mono-id">{po.poNumber}</code>
                  <div style={{ fontSize: 11, color: "#6B7280", fontFamily: "var(--font-mono)", marginTop: 3 }}>
                    {new Date(po.createdAt).toLocaleString()}
                  </div>
                </td>
                <td>
                  <div>{po.supplier.name}</div>
                  {po.supplier.cityRegion && <div style={{ fontSize: 12, color: "#6B7280" }}>{po.supplier.cityRegion}</div>}
                </td>
                <td>
                  {po.lines.map((l) => (
                    <div key={l.id}>
                      {l.item.name}: {l.quantityReceived}/{l.quantityOrdered} {l.item.unit}
                      {l.requestLine && <span style={{ color: "#6B7280" }}> ({l.requestLine.request.requestNumber})</span>}
                    </div>
                  ))}
                  {!isStoreOnly && po.financeTransferRef && (
                    <div style={{ fontSize: 12, color: "#1E8449", marginTop: 4 }}>
                      ✓ Finance Ref: <code>{po.financeTransferRef}</code>
                    </div>
                  )}
                  {po.deliveryDriverName && (
                    <div style={{ fontSize: 12, color: "#0F766E", marginTop: 2 }}>
                      Car: {po.deliveryVehicleType || "Vehicle"} ({po.deliveryVehiclePlate}) • Driver: {po.deliveryDriverName}
                    </div>
                  )}
                  {!isStoreOnly && po.supplierPaidAt && (
                    <div style={{ fontSize: 12, color: "#1E8449", fontWeight: 700, marginTop: 2 }}>
                      ✓ Paid to Supplier
                    </div>
                  )}
                </td>
                {!isStoreOnly && <td className="tabular-num" style={{ whiteSpace: "nowrap" }}>{po.totalCost.toLocaleString()} ETB</td>}
                <td><StatusBadge status={po.status} /></td>
                <td>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    {canReceive && ["SUPPLIER_DELIVERED", "DELIVERY_REQUESTED", "ORDERED", "PARTIALLY_RECEIVED"].includes(po.status) && (
                      <button onClick={() => openReceiveModal(po)} style={{ whiteSpace: "nowrap", background: "#1ABC9C", color: "#fff", border: "none", display: "inline-flex", alignItems: "center", gap: 4 }}>
                        <Truck size={14} /> Receive Goods
                      </button>
                    )}

                    {canProcure && po.receipts.length > 0 && !po.procurementVerifiedReceiptAt && !po.supplierPaidAt && (
                      <button onClick={() => askFinanceForPayment(po.id)} style={{ whiteSpace: "nowrap", background: "#E67E22", color: "#fff", border: "none" }}>
                        Ask Finance for Payment
                      </button>
                    )}

                    {po.receipts.length > 0 && po.procurementVerifiedReceiptAt && !po.adminPaymentRequestedAt && !po.supplierPaidAt && (
                      <span style={{ fontSize: 12, color: "#1E40AF", fontWeight: 600 }}>Waiting Finance → Ask Admin</span>
                    )}

                    {po.receipts.length > 0 && po.adminPaymentRequestedAt && !po.adminPaymentApprovedAt && (
                      isAdminApprover ? (
                        <>
                          <button onClick={() => adminApprovePayment(po.id, true)} style={{ whiteSpace: "nowrap", background: "#1E8449", color: "#fff", border: "none" }}>
                            ✓ Approve Finance Transfer
                          </button>
                          <button onClick={() => adminApprovePayment(po.id, false)} style={{ whiteSpace: "nowrap", background: "#E74C3C", color: "#fff", border: "none" }}>
                            ✕ Reject
                          </button>
                        </>
                      ) : (
                        <span style={{ fontSize: 12, color: "#713F12", fontWeight: 600 }}>Waiting Admin Approval</span>
                      )
                    )}

                    {po.adminPaymentApprovedAt && !po.financeTransferredAt && (
                      <span style={{ fontSize: 12, color: "#115E59", fontWeight: 600 }}>Waiting Finance Transfer</span>
                    )}

                    {canProcure && po.financeTransferredAt && !po.supplierPaidAt && (
                      <button onClick={() => paySupplier(po.id)} style={{ whiteSpace: "nowrap", background: "#1A73E8", color: "#fff", border: "none" }}>
                        ✓ Pay Supplier
                      </button>
                    )}

                    {!isStoreOnly && (
                      <button onClick={() => openMessages(po)} style={{ whiteSpace: "nowrap" }}>
                        Messages ({po._count?.messages ?? 0})
                      </button>
                    )}

                    {canProcure && ["DRAFT", "PENDING_SUPPLIER_CHECK", "ORDERED"].includes(po.status) && po.receipts.length === 0 && (
                      <button onClick={() => cancelPo(po.id)} style={{ whiteSpace: "nowrap" }}>Cancel</button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {!isStoreOnly && !isAdminApprover && (
        <section>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
            <h3 style={{ margin: 0 }}>External Suppliers Directory</h3>
            {canProcure && (
              <button onClick={() => setShowSupplierModal(true)} style={{ background: "#1A73E8", color: "#fff", border: "none", display: "inline-flex", alignItems: "center", gap: 4 }}>
                <Plus size={14} /> Add Supplier
              </button>
            )}
          </div>
          <table>
            <thead>
              <tr><th>Supplier</th><th>External Location</th><th>Contact</th><th>Phone</th><th>POs</th></tr>
            </thead>
            <tbody>
              {suppliers.map((s) => (
                <tr key={s.id}>
                  <td style={{ fontWeight: 600 }}>{s.name}</td>
                  <td>{s.cityRegion ?? "External"}</td>
                  <td>{s.contactPerson ?? "-"}</td>
                  <td>{s.phone ?? "-"}</td>
                  <td>{s._count?.purchaseOrders ?? 0}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {showSupplierModal && (
        <AppModal
          title="Add External Supplier"
          subtitle="Register a vendor outside the university"
          wide={false}
          accent="#1A73E8"
          onClose={() => setShowSupplierModal(false)}
        >
          <form onSubmit={addSupplier} style={{ display: "grid", gap: 10 }}>
            <input placeholder="Supplier Name" value={supName} onChange={(e) => setSupName(e.target.value)} required autoFocus />
            <input placeholder="Contact Person" value={supContact} onChange={(e) => setSupContact(e.target.value)} />
            <input placeholder="Phone" value={supPhone} onChange={(e) => setSupPhone(e.target.value)} />
            <input placeholder="External City / Location" value={supCity} onChange={(e) => setSupCity(e.target.value)} />
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 6 }}>
              <button type="button" onClick={() => setShowSupplierModal(false)}>Cancel</button>
              <button type="submit" style={{ background: "#1A73E8", color: "#fff", border: "none" }}>Save Supplier</button>
            </div>
          </form>
        </AppModal>
      )}

      {openMsgPo && !isStoreOnly && (
        <AppModal
          title={`Order Messages — ${openMsgPo.poNumber}`}
          subtitle={openMsgPo.supplier.name}
          accent="#1A73E8"
          onClose={() => setOpenMsgPo(null)}
        >
          <PoStepper
            status={openMsgPo.status}
            hasReceipt={openMsgPo.receipts.length > 0}
            supplierPaid={Boolean(openMsgPo.supplierPaidAt)}
          />
          <div style={{ display: "grid", gap: 6, maxHeight: 260, overflowY: "auto", margin: "12px 0" }}>
            {messages.length === 0 ? (
              <div style={{ fontSize: 13, color: "#6B7280" }}>No messages yet.</div>
            ) : (
              messages.map((m) => (
                <div key={m.id} style={{ fontSize: 13, padding: "8px 10px", borderRadius: 8, background: m.sender.role === "SUPPLIER" ? "#FEF9C3" : "#F9FAFB", border: "1px solid #E5E7EB" }}>
                  <strong>{m.sender.fullName}</strong> <code>{m.sender.role}</code>: {m.message}
                </div>
              ))
            )}
          </div>
          <form onSubmit={sendMessage} style={{ display: "flex", gap: 8 }}>
            <input placeholder="Write message..." value={newMsg} onChange={(e) => setNewMsg(e.target.value)} style={{ flex: 1 }} />
            <button type="submit" style={{ background: "#1A73E8", color: "#fff", border: "none", display: "inline-flex", alignItems: "center", gap: 5 }}>
              <Send size={14} /> Send
            </button>
          </form>
        </AppModal>
      )}

      {receivingPo && (
        <AppModal
          title={`Receive Delivery — ${receivingPo.poNumber}`}
          subtitle={receivingPo.supplier.name}
          accent="#1ABC9C"
          onClose={() => setReceivingPo(null)}
        >
          <form onSubmit={submitGoodsReceipt} style={{ display: "grid", gap: 14 }}>
            {receivingPo.lines.map((l) => {
              const rem = l.quantityOrdered - l.quantityReceived;
              if (rem <= 0) return null;
              return (
                <div key={l.id} style={{ background: "#F9FAFB", padding: 12, borderRadius: 8, border: "1px solid #E5E7EB" }}>
                  <div style={{ fontWeight: 600, marginBottom: 8 }}>
                    {l.item.name} ({l.item.type}) — Remaining: {rem} {l.item.unit}
                  </div>
                  <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
                    <label style={{ fontSize: 13 }}>
                      Good Received: <input type="number" min={0} max={rem} value={recvGoodByLine[l.id] ?? 0} onChange={(e) => updateGoodQty(l, Number(e.target.value))} style={{ width: 70 }} />
                    </label>
                    <label style={{ fontSize: 13 }}>
                      Damaged: <input type="number" min={0} max={rem} value={recvDmgByLine[l.id] ?? 0} onChange={(e) => setRecvDmgByLine((p) => ({ ...p, [l.id]: Number(e.target.value) }))} style={{ width: 70 }} />
                    </label>
                  </div>

                  {l.item.type === "ASSET" && (recvGoodByLine[l.id] ?? 0) > 0 && (
                    <div style={{ marginTop: 10, display: "grid", gap: 6 }}>
                      {(recvAssetsByLine[l.id] ?? []).map((a, idx) => (
                        <div key={idx} style={{ display: "flex", gap: 8 }}>
                          <input
                            placeholder={`Asset Tag #${idx + 1}`}
                            value={a.assetTag}
                            onChange={(e) => {
                              const val = e.target.value;
                              setRecvAssetsByLine((prev) => {
                                const arr = [...(prev[l.id] ?? [])];
                                arr[idx] = { ...arr[idx], assetTag: val };
                                return { ...prev, [l.id]: arr };
                              });
                            }}
                            required
                          />
                          <input
                            placeholder={`Serial #${idx + 1}`}
                            value={a.serialNumber}
                            onChange={(e) => {
                              const val = e.target.value;
                              setRecvAssetsByLine((prev) => {
                                const arr = [...(prev[l.id] ?? [])];
                                arr[idx] = { ...arr[idx], serialNumber: val };
                                return { ...prev, [l.id]: arr };
                              });
                            }}
                            required
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}

            <div style={{ display: "flex", gap: 8 }}>
              <input placeholder="Delivery note / GRN remarks (optional)" value={recvNotes} onChange={(e) => setRecvNotes(e.target.value)} style={{ flex: 1 }} />
              <button type="submit" style={{ background: "#1E8449", color: "#fff", border: "none", display: "inline-flex", alignItems: "center", gap: 6 }}>
                <CheckCircle2 size={16} /> Confirm Goods Receipt
              </button>
            </div>
          </form>
        </AppModal>
      )}
    </div>
  );
}