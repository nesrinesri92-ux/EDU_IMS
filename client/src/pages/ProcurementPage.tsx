import { useEffect, useState, type FormEvent } from "react";
import { Truck, Plus, CheckCircle2, MessageSquare, Send } from "lucide-react";
import { apiFetch } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import type { ItemRecord } from "../types";

interface Supplier {
  id: string;
  name: string;
  contactPerson: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  cityRegion: string | null;
  isExternal?: boolean;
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
  [x: string]: any;
  id: string;
  poNumber: string;
  status: string;
  totalCost: number;
  notes: string | null;
  createdAt: string;
  supplier: {
    id: string;
    name: string;
    phone: string | null;
    address?: string | null;
    cityRegion?: string | null;
    isExternal?: boolean;
  };
  createdBy: { fullName: string };
  lines: PoLine[];
  receipts: Array<{ id: string; receiptNumber: string; receivedAt: string; receivedBy: { fullName: string } }>;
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

interface DraftPoLine {
  itemId: string;
  requestLineId?: string;
  label: string;
  quantityOrdered: number;
  unitCost: number;
}

export default function ProcurementPage() {
  const { user } = useAuth();
  const toast = useToast();
  const canProcure = user?.role === "ADMIN" || user?.role === "PROCUREMENT";
  const canReceive = user?.role === "ADMIN" || user?.role === "STORE_KEEPER";

  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [shortages, setShortages] = useState<ShortageLine[]>([]);
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [items, setItems] = useState<ItemRecord[]>([]);

  // New Supplier form
  const [supName, setSupName] = useState("");
  const [supContact, setSupContact] = useState("");
  const [supPhone, setSupPhone] = useState("");
  const [supCityRegion, setSupCityRegion] = useState("");
  const [supAddress, setSupAddress] = useState("");
  const [supIsExternal, setSupIsExternal] = useState(true);

  // New PO Builder
  const [poSupplierId, setPoSupplierId] = useState("");
  const [poNotes, setPoNotes] = useState("");
  const [draftLines, setDraftLines] = useState<DraftPoLine[]>([]);
  const [manualItemId, setManualItemId] = useState("");
  const [manualQty, setManualQty] = useState("5");
  const [manualCost, setManualCost] = useState("0");

  // Goods Receiving Drawer
  const [receivingPo, setReceivingPo] = useState<PurchaseOrder | null>(null);
  const [recvNotes, setRecvNotes] = useState("");
  const [recvGoodByLine, setRecvGoodByLine] = useState<Record<string, number>>({});
  const [recvDmgByLine, setRecvDmgByLine] = useState<Record<string, number>>({});
  const [recvAssetsByLine, setRecvAssetsByLine] = useState<
    Record<string, Array<{ assetTag: string; serialNumber: string }>>
  >({});

  // Collapsible Order Messages per Purchase Order
  const [openMessagePoId, setOpenMessagePoId] = useState<string | null>(null);
  const [messagesByPo, setMessagesByPo] = useState<Record<string, OrderMessageEntry[]>>({});
  const [draftMessageByPo, setDraftMessageByPo] = useState<Record<string, string>>({});
  const [loadingMessagesPoId, setLoadingMessagesPoId] = useState<string | null>(null);

  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const loadAll = async () => {
    const [sRes, shRes, oRes, iRes] = await Promise.all([
      apiFetch<{ suppliers: Supplier[] }>("/api/suppliers"),
      apiFetch<{ shortages: ShortageLine[] }>("/api/procurement/shortages"),
      apiFetch<{ orders: PurchaseOrder[] }>("/api/procurement/orders"),
      apiFetch<{ items: ItemRecord[] }>("/api/items"),
    ]);
    setSuppliers(sRes.suppliers);
    setShortages(shRes.shortages);
    setOrders(oRes.orders);
    setItems(iRes.items);

    if (!poSupplierId && sRes.suppliers[0]) setPoSupplierId(sRes.suppliers[0].id);
    if (!manualItemId && iRes.items[0]) {
      setManualItemId(iRes.items[0].id);
      setManualCost(String(iRes.items[0].estimatedUnitCost));
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const addSupplier = async (e: FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    try {
      await apiFetch("/api/suppliers", {
        method: "POST",
        body: JSON.stringify({
          name: supName,
          contactPerson: supContact,
          phone: supPhone,
          cityRegion: supCityRegion || undefined,
          address: supAddress || undefined,
          isExternal: supIsExternal,
        }),
      });
      setSupName("");
      setSupContact("");
      setSupPhone("");
      setSupCityRegion("");
      setSupAddress("");
      setSupIsExternal(true);
      setMsg("Supplier added.");
      await loadAll();
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Failed to add supplier");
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
    setMsg(null);
    setErr(null);
    try {
      await apiFetch("/api/procurement/orders", {
        method: "POST",
        body: JSON.stringify({
          supplierId: poSupplierId,
          notes: poNotes || undefined,
          submitImmediately: true,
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
      setMsg("Purchase Order created and sent to supplier.");
      await loadAll();
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Failed to create PO");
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
        assetsMap[l.id] = Array.from({ length: rem }, () => ({
          assetTag: "",
          serialNumber: "",
        }));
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
    setMsg(null);
    setErr(null);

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

      setReceivingPo(null);
      setMsg("Goods received into Central Store! Linked requests marked READY_FOR_ISSUE.");
      await loadAll();
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Receiving failed");
    }
  };

  const markPoOrdered = async (poId: string) => {
    setMsg(null);
    setErr(null);
    try {
      await apiFetch(`/api/procurement/orders/${poId}/mark-ordered`, { method: "POST" });
      setMsg("Purchase order placed with supplier.");
      await loadAll();
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Failed to place order with supplier");
    }
  };

  const cancelPo = async (poId: string) => {
    if (!window.confirm("Cancel this Purchase Order and return items to shortage queue?")) return;
    setErr(null);
    try {
      await apiFetch(`/api/procurement/orders/${poId}/cancel`, { method: "POST" });
      setMsg("Purchase order cancelled.");
      await loadAll();
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Cancel failed");
    }
  };

  // Toggle and load order messages thread for a Purchase Order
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

  // Post a new message to the Purchase Order thread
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
  
const verifySupplierPayment = async (po: PurchaseOrder, paidConfirmed: boolean) => {
  const note = paidConfirmed
    ? window.prompt(`Confirm payment received by ${po.supplier.name} and instruct delivery:`, "Payment confirmed; deliver goods.")
    : window.prompt(`Report payment not received for ${po.poNumber} to Finance:`, "Supplier has not received funds yet.");
  if (note === null) return;
  try {
    await apiFetch(`/api/procurement/orders/${po.id}/verify-payment`, {
      method: "POST",
      body: JSON.stringify({ paidConfirmed, note }),
    });
    toast.success(paidConfirmed ? "Payment confirmed & delivery requested!" : "Finance alerted that transfer was not received.");
    await loadAll();
  } catch (error) {
    toast.error(error instanceof Error ? error.message : "Action failed");
  }
};
   items
  return (
    <div>
      <h2 style={{ marginTop: 0 }}>Procurement, Suppliers & Goods Receiving</h2>
      {msg && <p style={{ color: "#15803d", background: "#dcfce7", padding: 10, borderRadius: 8 }}>{msg}</p>}
      {err && <p style={{ color: "#991b1b", background: "#fee2e2", padding: 10, borderRadius: 8 }}>{err}</p>}

      {/* 1. Shortage Queue */}
      <section style={{ marginBottom: 26 }}>
        <h3>1. Approved Shortages Waiting for Procurement ({shortages.length})</h3>
        {shortages.length === 0 ? (
          <p style={{ color: "#64748b", fontSize: 14 }}>No un-ordered request shortages right now.</p>
        ) : (
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
            <thead>
              <tr style={{ textAlign: "left", borderBottom: "2px solid #cbd5e1" }}>
                <th style={{ padding: 8 }}>Request #</th>
                <th style={{ padding: 8 }}>College / Dept</th>
                <th style={{ padding: 8 }}>Item</th>
                <th style={{ padding: 8 }}>Qty Needed</th>
                {canProcure && <th style={{ padding: 8 }}>Action</th>}
              </tr>
            </thead>
            <tbody>
              {shortages.map((s) => (
                <tr key={s.id} style={{ borderBottom: "1px solid #e2e8f0" }}>
                  <td style={{ padding: 8, fontWeight: 700 }}>{s.request.requestNumber}</td>
                  <td style={{ padding: 8 }}>{s.request.college.code} / {s.request.department.name}</td>
                  <td style={{ padding: 8 }}>{s.item.name} ({s.item.type})</td>
                  <td style={{ padding: 8, fontWeight: 700, color: "#b91c1c" }}>{s.shortageRemaining} {s.item.unit}</td>
                  {canProcure && (
                    <td style={{ padding: 8 }}>
                      <button onClick={() => addShortageToPo(s)} style={{ padding: "4px 10px", cursor: "pointer" }}>
                        + Add to PO
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {/* 2. Create PO Builder (Procurement / Admin) */}
      {canProcure && (
        <section style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 10, padding: 16, marginBottom: 26 }}>
          <h3 style={{ marginTop: 0 }}>2. Create Purchase Order</h3>

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
            <select
              value={manualItemId}
              onChange={(e) => {
                setManualItemId(e.target.value);
                const found = items.find((i) => i.id === e.target.value);
                if (found) setManualCost(String(found.estimatedUnitCost));
              }}
              style={{ padding: 7 }}
            >
              {items.map((i) => <option key={i.id} value={i.id}>{i.name} (Stock: {i.currentStock})</option>)}
            </select>
            <input type="number" min={1} value={manualQty} onChange={(e) => setManualQty(e.target.value)} style={{ width: 80, padding: 7 }} placeholder="Qty" />
            <input type="number" min={0} step="0.01" value={manualCost} onChange={(e) => setManualCost(e.target.value)} style={{ width: 110, padding: 7 }} placeholder="Unit Cost" />
            <button type="button" onClick={addManualLineToPo} style={{ padding: "7px 12px", cursor: "pointer" }}>
              + Add General Restock Line
            </button>
          </div>
po.paymentVerifiedAt
          {draftLines.length > 0 && (
            <form onSubmit={createPo} style={{ display: "grid", gap: 10 }}>
              <ul style={{ margin: 0, paddingLeft: 20, fontSize: 13 }}>
                {draftLines.map((dl, idx) => (
                  <li key={idx}>
                    <strong>{dl.label}</strong> — Qty: {dl.quantityOrdered} @ {dl.unitCost.toLocaleString()} ETB{" "}
                    <button type="button" onClick={() => setDraftLines((p) => p.filter((_, i) => i !== idx))} style={{ marginLeft: 8, fontSize: 11 }}>
                      Remove
                    </button>
                  </li>
                ))}
              </ul>

              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <select value={poSupplierId} onChange={(e) => setPoSupplierId(e.target.value)} required style={{ padding: 8 }}>
                  {suppliers.map((sup) => (
                    <option key={sup.id} value={sup.id}>
                      {sup.name}{sup.cityRegion ? ` (${sup.cityRegion})` : ""}
                    </option>
                  ))}
                </select>
                <input placeholder="PO Notes (optional)" value={poNotes} onChange={(e) => setPoNotes(e.target.value)} style={{ flex: 1, padding: 8 }} />
                <button type="submit" style={{ padding: "8px 16px", background: "#1d4ed8", color: "#fff", border: "none", borderRadius: 6, cursor: "pointer" }}>
                  Issue Purchase Order
                </button>
              </div>
            </form>
          )}
        </section>
      )}

      {/* 3. Purchase Orders List */}
      <section style={{ marginBottom: 26 }}>
        <h3>3. Purchase Orders & Supplier Deliveries</h3>
        <div style={{ display: "grid", gap: 10 }}>
          {orders.map((po) => {
            const matchedSupplier = suppliers.find((s) => s.id === po.supplier.id);
            const supCityRegion = po.supplier.cityRegion ?? matchedSupplier?.cityRegion;
            const supAddress = po.supplier.address ?? matchedSupplier?.address;
            const supExternal = po.supplier.isExternal ?? matchedSupplier?.isExternal ?? true;
            const isMessagesOpen = openMessagePoId === po.id;
            const poMessages = messagesByPo[po.id] ?? [];

            return (
              <div key={po.id} style={{ border: "1px solid #cbd5e1", borderRadius: 8, background: "#fff", padding: 12 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 10 }}>
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <strong>{po.poNumber}</strong>
                      <code>{po.status}</code>
                      {po.status === "FUNDS_TRANSFERRED" && (
                        <span
                          style={{
                            background: "#dcfce7",
                            color: "#15803d",
                            fontSize: 12,
                            fontWeight: 600,
                            padding: "2px 8px",
                            borderRadius: 999,
                          }}
                        >
                          ✓ Finance Paid
                        </span>
                      )}
                      <span>• {po.totalCost.toLocaleString()} ETB</span>
                    </div>
                    <div style={{ fontSize: 13, marginTop: 4 }}>
                      <strong>{po.supplier.name}</strong>{" "}
                      <span style={{ fontSize: 11, color: supExternal ? "#1d4ed8" : "#475569" }}>
                        [{supExternal ? "External Supplier" : "Internal"}]
                      </span>
                      {(supCityRegion || supAddress) && (
                        <span style={{ color: "#475569" }}>
                          {" "}
                          — {[supCityRegion, supAddress].filter(Boolean).join(", ")}
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: 13, marginTop: 6 }}>
                      {po.lines.map((l) => (
                        <div key={l.id}>
                          {l.item.name}: {l.quantityReceived}/{l.quantityOrdered} {l.item.unit}
                          {l.requestLine && <span style={{ color: "#64748b" }}> ({l.requestLine.request.requestNumber})</span>}
                        </div>
                      ))}
                    </div>
                    {po.paymentVerifiedAt && (
                      <div style={{ fontSize: 12, color: "#15803d" }}>
                        ✓ Payment verified with supplier — Delivery ordered
                      </div>
                    )}
                    {po.paymentIssueNote && (
                      <div style={{ fontSize: 12, color: "#b91c1c" }}>
                        ⚠ {po.paymentIssueNote}
                      </div>
                    )}
                  </div>

                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    {canProcure && po.status === "FUNDS_TRANSFERRED" && (
                      <button
                        type="button"
                        onClick={() => markPoOrdered(po.id)}
                        style={{
                          padding: "5px 10px",
                          background: "#15803d",
                          color: "#fff",
                          border: "none",
                          borderRadius: 6,
                          cursor: "pointer",
                          fontWeight: 600,
                        }}
                      >
                        Place Order with Supplier
                      </button>
                    )}
                    {canProcure && po.status === "ORDERED" && !po.paymentVerifiedAt && (
  <>
    <button onClick={() => verifySupplierPayment(po, true)} style={{ background: "#15803d", color: "#fff", border: "none" }}>
      Paid → Order Delivery
    </button>
    <button onClick={() => verifySupplierPayment(po, false)} style={{ background: "#b91c1c", color: "#fff", border: "none" }}>
      Not Paid → Alert Finance
    </button>
  </>
)}
                    {canProcure && po.status === "ORDERED" && !po.paymentVerifiedAt && (
  <>
    <button onClick={() => verifySupplierPayment(po, true)} style={{ background: "#15803d", color: "#fff", border: "none" }}>
      Paid → Order Delivery
    </button>
    <button onClick={() => verifySupplierPayment(po, false)} style={{ background: "#b91c1c", color: "#fff", border: "none" }}>
      Not Paid → Alert Finance
    </button>
  </>
)}
                    <button
                      type="button"
                      onClick={() => toggleOrderMessages(po.id)}
                      style={{ padding: "5px 10px", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 4 }}
                    >
                      <MessageSquare size={14} /> Messages {isMessagesOpen ? "▲" : "▼"}
                    </button>
                    {canReceive && ["ORDERED", "PARTIALLY_RECEIVED"].includes(po.status) && (
                      <button onClick={() => openReceiveModal(po)} style={{ padding: "5px 10px", background: "#0f766e", color: "#fff", border: "none", borderRadius: 6, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 4 }}>
                        <Truck size={14} /> Receive Goods
                      </button>
                    )}
                    {canProcure && ["DRAFT", "ORDERED"].includes(po.status) && (
                      <button onClick={() => cancelPo(po.id)} style={{ padding: "5px 10px", cursor: "pointer" }}>
                        Cancel
                      </button>
                    )}
                  </div>
                </div>

                {/* Collapsible Order Messages Panel */}
                {isMessagesOpen && (
                  <div style={{ marginTop: 12, paddingTop: 12, borderTop: "1px solid #e2e8f0", background: "#f8fafc", borderRadius: 6, padding: 10 }}>
                    <div style={{ fontSize: 12, fontWeight: 600, color: "#334155", marginBottom: 8 }}>
                      Order Communication ({po.poNumber})
                    </div>
                    {loadingMessagesPoId === po.id ? (
                      <div style={{ fontSize: 12, color: "#64748b" }}>Loading messages...</div>
                    ) : poMessages.length === 0 ? (
                      <div style={{ fontSize: 12, color: "#64748b", marginBottom: 8 }}>No messages yet. Start the conversation below.</div>
                    ) : (
                      <div style={{ display: "grid", gap: 6, maxHeight: 200, overflowY: "auto", marginBottom: 8 }}>
                        {poMessages.map((m) => (
                          <div key={m.id} style={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: 6, padding: "6px 10px", fontSize: 12 }}>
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
                        placeholder="Write a message to supplier or university approvers..."
                        value={draftMessageByPo[po.id] ?? ""}
                        onChange={(e) => setDraftMessageByPo((prev) => ({ ...prev, [po.id]: e.target.value }))}
                        maxLength={500}
                        style={{ flex: 1, padding: 6, fontSize: 12 }}
                      />
                      <button
                        type="submit"
                        style={{ padding: "6px 12px", background: "#1d4ed8", color: "#fff", border: "none", borderRadius: 6, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 4, fontSize: 12 }}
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
      </section>

      {/* Goods Receiving Drawer */}
      {receivingPo && (
        <form onSubmit={submitGoodsReceipt} style={{ border: "2px solid #0f766e", borderRadius: 10, padding: 18, background: "#f0fdfa", marginBottom: 26 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
            <h3 style={{ margin: 0 }}>Receive Delivery for {receivingPo.poNumber}</h3>
            <button type="button" onClick={() => setReceivingPo(null)} style={{ padding: "4px 10px", cursor: "pointer" }}>Close</button>
          </div>

          <div style={{ display: "grid", gap: 14 }}>
            {receivingPo.lines.map((l) => {
              const rem = l.quantityOrdered - l.quantityReceived;
              if (rem <= 0) return null;
              return (
                <div key={l.id} style={{ background: "#fff", padding: 12, borderRadius: 8, border: "1px solid #cbd5e1" }}>
                  <div style={{ fontWeight: 600, marginBottom: 8 }}>
                    {l.item.name} ({l.item.type}) — Remaining Ordered: {rem} {l.item.unit}
                  </div>
                  <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
                    <label style={{ fontSize: 13 }}>
                      Good Received:{" "}
                      <input
                        type="number"
                        min={0}
                        max={rem}
                        value={recvGoodByLine[l.id] ?? 0}
                        onChange={(e) => updateGoodQty(l, Number(e.target.value))}
                        style={{ width: 70, padding: 5 }}
                      />
                    </label>
                    <label style={{ fontSize: 13 }}>
                      Damaged / Rejected:{" "}
                      <input
                        type="number"
                        min={0}
                        max={rem}
                        value={recvDmgByLine[l.id] ?? 0}
                        onChange={(e) => setRecvDmgByLine((p) => ({ ...p, [l.id]: Number(e.target.value) }))}
                        style={{ width: 70, padding: 5 }}
                      />
                    </label>
                  </div>

                  {l.item.type === "ASSET" && (recvGoodByLine[l.id] ?? 0) > 0 && (
                    
                    <div style={{ marginTop: 10, display: "grid", gap: 6 }}>
                      <div style={{ fontSize: 12, color: "#0f766e", fontWeight: 600 }}>
                        Enter Asset Tag & Serial Number for each received unit:
                      </div>
                      {(recvAssetsByLine[l.id] ?? []).map((a, idx) => (
                        <div key={idx} style={{ display: "flex", gap: 8 }}>
                          <input
                            placeholder={`Asset Tag #${idx + 1} (e.g. UNI-LAP-0010)`}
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
                            style={{ padding: 6 }}
                          />
                          <input
                            placeholder={`Serial Number #${idx + 1}`}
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
                            style={{ padding: 6 }}
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
            <input placeholder="Delivery note / invoice # (optional)" value={recvNotes} onChange={(e) => setRecvNotes(e.target.value)} style={{ flex: 1, padding: 8 }} />
            <button type="submit" style={{ padding: "8px 16px", background: "#0f766e", color: "#fff", border: "none", borderRadius: 6, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 6 }}>
              <CheckCircle2 size={16} /> Confirm Goods Receipt
            </button>
          </div>
        </form>
      )}

      {/* 4. Suppliers Directory */}
      <section>
        <h3>4. Suppliers Directory</h3>
        {canProcure && (
          <form onSubmit={addSupplier} style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 12 }}>
            <input placeholder="Supplier Name" value={supName} onChange={(e) => setSupName(e.target.value)} required style={{ padding: 7 }} />
            <input placeholder="Contact Person" value={supContact} onChange={(e) => setSupContact(e.target.value)} style={{ padding: 7 }} />
            <input placeholder="Phone" value={supPhone} onChange={(e) => setSupPhone(e.target.value)} style={{ padding: 7 }} />
            <input placeholder="City / Region" value={supCityRegion} onChange={(e) => setSupCityRegion(e.target.value)} style={{ padding: 7 }} />
            <input placeholder="Address" value={supAddress} onChange={(e) => setSupAddress(e.target.value)} style={{ padding: 7 }} />
            <label style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 13 }}>
              <input type="checkbox" checked={supIsExternal} onChange={(e) => setSupIsExternal(e.target.checked)} />
              External Supplier
            </label>
            <button type="submit" style={{ padding: "7px 12px", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 4 }}>
              <Plus size={14} /> Add Supplier
            </button>
          </form>
        )}
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead>
            <tr style={{ textAlign: "left", borderBottom: "2px solid #cbd5e1" }}>
              <th style={{ padding: 8 }}>Supplier</th>
              <th style={{ padding: 8 }}>Type</th>
              <th style={{ padding: 8 }}>City / Region & Address</th>
              <th style={{ padding: 8 }}>Contact</th>
              <th style={{ padding: 8 }}>Phone</th>
              <th style={{ padding: 8 }}>POs</th>
            </tr>
          </thead>
          <tbody>
            {suppliers.map((s) => (
              <tr key={s.id} style={{ borderBottom: "1px solid #e2e8f0" }}>
                <td style={{ padding: 8, fontWeight: 600 }}>{s.name}</td>
                <td style={{ padding: 8 }}>
                  <code>{s.isExternal === false ? "INTERNAL" : "EXTERNAL"}</code>
                </td>
                <td style={{ padding: 8 }}>
                  {[s.cityRegion, s.address].filter(Boolean).join(" — ") || "-"}
                </td>
                <td style={{ padding: 8 }}>{s.contactPerson ?? "-"}</td>
                <td style={{ padding: 8 }}>{s.phone ?? "-"}</td>
                <td style={{ padding: 8 }}>{s._count?.purchaseOrders ?? 0}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
