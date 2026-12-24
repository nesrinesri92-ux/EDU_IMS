import { Fragment, useEffect, useState, type FormEvent } from "react";
import { Check, X, RotateCcw, Send, PackageCheck, Clock, Search, TriangleAlert } from "lucide-react";
import { apiFetch } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import StatusBadge from "../components/StatusBadge";
import RequestStepper from "../components/RequestStepper";
import VerticalTimeline from "../components/VerticalTimeline";
import type { AssetRecord, ItemRecord } from "../types";
import { useModal } from "../context/ModalContext";
interface RequestLineItem {
  id: string;
  itemId: string;
  quantityRequested: number;
  quantityIssued: number;
  quantityProcured: number;
  estimatedUnitCost: number;
  item: {
    id: string;
    sku: string;
    name: string;
    type: "CONSUMABLE" | "ASSET";
    unit: string;
    currentStock: number;
  };
}

interface ApprovalStepEntry {
  id: string;
  level: string;
  decision: string;
  comment: string | null;
  createdAt: string;
  actor: { username: string; fullName: string; role: string } | null;
}

interface RequestRecord {
  id: string;
  requestNumber: string;
  purpose: string;
  necessityJustification?: string | null;
  priority: "LOW" | "NORMAL" | "URGENT";
  neededByDate: string | null;
  status: string;
  totalEstimatedCost: number;
  rejectionReason: string | null;
  submittedAt: string;
  requesterId: string;
  requester: { id: string; username: string; fullName: string };
  college: { code: string; name: string };
  department: { code: string; name: string };
  lines: RequestLineItem[];
  approvalSteps: ApprovalStepEntry[];
}

export default function RequestsPage({ externalSearch = "" }: { externalSearch?: string }) {
  const { user } = useAuth();
  const toast = useToast();
  const [requests, setRequests] = useState<RequestRecord[]>([]);
  const [items, setItems] = useState<ItemRecord[]>([]);
  const [availableAssets, setAvailableAssets] = useState<AssetRecord[]>([]);
  const [smallMaxCost, setSmallMaxCost] = useState(5000);
  const [selectedReq, setSelectedReq] = useState<RequestRecord | null>(null);
  const [selectedAssetsByLine, setSelectedAssetsByLine] = useState<Record<string, string[]>>({});
  const [onlyMyAction, setOnlyMyAction] = useState(false);
  const [viewMode, setViewMode] = useState<"cards" | "table">("cards");
  const [searchFilter, setSearchFilter] = useState(externalSearch);
const modal = useModal();
  // Storekeeper "Insufficient Stock" modal state
  const [shortageModalReq, setShortageModalReq] = useState<RequestRecord | null>(null);

  // Request Builder state
  const [editingRequestId, setEditingRequestId] = useState<string | null>(null);
  const [itemSearch, setItemSearch] = useState("");
  const [purpose, setPurpose] = useState("");
  const [necessityJustification, setNecessityJustification] = useState("");
  const [remindWhenAvailable, setRemindWhenAvailable] = useState(true);
  const [priority, setPriority] = useState<"LOW" | "NORMAL" | "URGENT">("NORMAL");
  const [neededByDate, setNeededByDate] = useState("");
  const [draftLines, setDraftLines] = useState<Array<{ itemId: string; quantityRequested: number }>>([]);
  const [pickItemId, setPickItemId] = useState("");
  const [pickQty, setPickQty] = useState("1");

  const canCreate = user?.role === "STAFF" || user?.role === "DEPT_HEAD";
  const isStore = user?.role === "STORE_KEEPER";

  useEffect(() => {
    setSearchFilter(externalSearch);
  }, [externalSearch]);

  const loadAll = async () => {
    try {
      const iRes = await apiFetch<{ items: ItemRecord[] }>("/api/items");
      setItems(iRes.items);
      if (iRes.items.length > 0 && !pickItemId) {
        setPickItemId(iRes.items[0].id);
      }

      const [rRes, sRes, aRes] = await Promise.all([
        apiFetch<{ requests: RequestRecord[] }>("/api/requests"),
        apiFetch<{ smallRequestMaxCost: number }>("/api/requests/settings"),
        apiFetch<{ assets: AssetRecord[] }>("/api/assets?status=AVAILABLE"),
      ]);

      setRequests(rRes.requests);
      setSmallMaxCost(sRes.smallRequestMaxCost);
      setAvailableAssets(aRes.assets);

      if (selectedReq) {
        setSelectedReq(rRes.requests.find((r) => r.id === selectedReq.id) ?? null);
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to load requests");
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const filteredItems = items.filter((i) => {
    const q = itemSearch.trim().toLowerCase();
    if (!q) return true;
    return i.name.toLowerCase().includes(q) || i.sku.toLowerCase().includes(q);
  });

  useEffect(() => {
    if (filteredItems.length > 0 && !filteredItems.some((i) => i.id === pickItemId)) {
      setPickItemId(filteredItems[0].id);
    }
  }, [itemSearch]);
  
  const needsMyAction = (r: RequestRecord): boolean => {
    if (!user) return false;
    if (r.status === "PENDING_DEPT_HEAD" && user.role === "DEPT_HEAD") return true;
    if (r.status === "PENDING_COLLEGE" && user.role === "COLLEGE_APPROVER") return true;
    if (r.status === "PENDING_UNIVERSITY" && user.role === "UNIVERSITY_APPROVER") return true;
    if (["APPROVED_FOR_STORE", "PARTIALLY_ISSUED", "READY_FOR_ISSUE", "PAYMENT_AND_DRIVER"].includes(r.status) && isStore) {
      return true;
    }
    if (["AWAITING_PROCUREMENT", "PARTIALLY_ISSUED", "ADMIN_APPROVED_FOR_PO"].includes(r.status) && user.role === "PROCUREMENT") {
      return true;
    }
    if (r.status === "PENDING_ADMIN_PURCHASE" && user.role === "ADMIN") return true;
    if (r.status === "CHANGES_REQUESTED" && r.requesterId === user.id) return true;
    if (r.status === "ISSUED_PENDING_CONFIRMATION" && r.requesterId === user.id) return true;
    return false;
  };

  const addDraftLine = () => {
    if (!pickItemId) return;
    const qty = Number(pickQty);
    if (qty < 1) return;
    setDraftLines((prev) => {
      const exists = prev.find((l) => l.itemId === pickItemId);
      if (exists) {
        return prev.map((l) => (l.itemId === pickItemId ? { ...l, quantityRequested: l.quantityRequested + qty } : l));
      }
      return [...prev, { itemId: pickItemId, quantityRequested: qty }];
    });
  };

  const submitRequestForm = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        source: "REQUEST_FORM",
        purpose,
        necessityJustification,
        remindWhenAvailable,
        priority,
        neededByDate: neededByDate || undefined,
        lines: draftLines,
      };
      if (editingRequestId) {
        await apiFetch(`/api/requests/${editingRequestId}/resubmit`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
        toast.success("Request updated and resubmitted.");
      } else {
        await apiFetch("/api/requests", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        toast.success(
          user?.role === "DEPT_HEAD"
            ? "Request submitted directly to College Approver."
            : "Request submitted to Department Head."
        );
      }
      setEditingRequestId(null);
      setPurpose("");
      setNecessityJustification("");
      setPriority("NORMAL");
      setNeededByDate("");
      setDraftLines([]);
      await loadAll();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to submit request");
    }
  };
const handleDecision = async (reqId: string, action: "APPROVE" | "RETURN" | "REJECT") => {
  let comment = "";
  if (action === "REJECT" || action === "RETURN") {
    const res = await modal.prompt({
      title: action === "REJECT" ? "Reject Request" : "Return Request for Changes",
      message:
        action === "REJECT"
          ? "Please provide a clear reason for rejecting this request."
          : "Explain what the requester should update before resubmitting.",
      tone: action === "REJECT" ? "danger" : "warning",
      confirmLabel: action === "REJECT" ? "Reject Request" : "Return to Staff",
      fields: [
        {
          name: "comment",
          label: action === "REJECT" ? "Rejection Reason" : "Required Changes",
          type: "textarea",
          placeholder: "Enter details (min 3 characters)...",
          required: true,
          minLength: 3,
        },
      ],
    });
    if (!res) return;
    comment = res.comment;
  }

  try {
    await apiFetch(`/api/requests/${reqId}/act`, {
      method: "POST",
      body: JSON.stringify({ action, comment: comment || undefined }),
    });
    toast.success(`Request ${action.toLowerCase()} recorded.`);
    await loadAll();
  } catch (error) {
    toast.error(error instanceof Error ? error.message : "Action failed");
  }
};
  
const handlePaymentDriver = async (reqId: string) => {
  const res = await modal.prompt({
    title: "Payment & Driver Dispatch",
    message: "Enter handover payment reference and delivery driver details.",
    tone: "success",
    confirmLabel: "Dispatch to Requester",
    fields: [
      { name: "paymentReference", label: "Payment / Handover Ref", defaultValue: "PAY-INTERNAL-001", required: true },
      { name: "driverName", label: "Driver / Messenger Name", defaultValue: "Central Store Courier", required: true },
      { name: "driverPlate", label: "Vehicle Plate / ID", defaultValue: "UNI-VAN-01", required: true },
    ],
  });
  if (!res) return;

  try {
    await apiFetch(`/api/requests/${reqId}/payment-driver`, {
      method: "POST",
      body: JSON.stringify(res),
    });
    toast.success("Dispatched to requester for confirmation.");
    await loadAll();
  } catch (error) {
    toast.error(error instanceof Error ? error.message : "Dispatch failed");
  }
};

const adminPurchaseDecision = async (reqId: string, approve: boolean) => {
  let comment: string | undefined;
  if (!approve) {
    const res = await modal.prompt({
      title: "Reject Purchase Request",
      tone: "danger",
      confirmLabel: "Reject Purchase",
      fields: [
        { name: "comment", label: "Rejection Reason", type: "textarea", required: true, minLength: 3 },
      ],
    });
    if (!res) return;
    comment = res.comment;
  }
  try {
    await apiFetch(`/api/requests/${reqId}/admin-purchase-decision`, {
      method: "POST",
      body: JSON.stringify({ approve, comment }),
    });
    toast.success(approve ? "Approved for Procurement PO!" : "Purchase rejected.");
    await loadAll();
  } catch (error) {
    toast.error(error instanceof Error ? error.message : "Failed");
  }
};

const handleCancel = async (reqId: string) => {
  const ok = await modal.confirm({
    title: "Cancel Request?",
    message: "Are you sure you want to cancel this request? This cannot be undone.",
    confirmLabel: "Yes, Cancel Request",
    tone: "danger",
  });
  if (!ok) return;
  try {
    await apiFetch(`/api/requests/${reqId}/cancel`, { method: "POST" });
    toast.success("Request cancelled.");
    await loadAll();
  } catch (error) {
    toast.error(error instanceof Error ? error.message : "Cancel failed");
  }
};

const updateSkipThreshold = async () => {
  const res = await modal.prompt({
    title: "Configure Small-Request Auto-Skip Limit",
    message: "Consumable requests at or below this ETB amount skip College & University approval.",
    confirmLabel: "Save Limit",
    fields: [
      { name: "limit", label: "Max Cost (ETB)", type: "number", defaultValue: String(smallMaxCost), required: true },
    ],
  });
  if (!res) return;
  try {
    await apiFetch("/api/requests/settings", {
      method: "PATCH",
      body: JSON.stringify({ smallRequestMaxCost: Number(res.limit) }),
    });
    toast.success("Skip threshold updated.");
    await loadAll();
  } catch (error) {
    toast.error(error instanceof Error ? error.message : "Update failed");
  }
};
  

  const handleStoreFulfill = async (reqId: string) => {
    try {
      await apiFetch(`/api/requests/${reqId}/store-process`, {
        method: "POST",
        body: JSON.stringify({ selectedAssetIdsByLine: selectedAssetsByLine }),
      });
      setSelectedAssetsByLine({});
      setShortageModalReq(null);
      toast.success("Store stock check & issue processed.");
      await loadAll();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Fulfillment failed");
    }
  };

  const askAdminPurchase = async (reqId: string) => {
    try {
      await apiFetch(`/api/requests/${reqId}/ask-admin-purchase`, { method: "POST", body: JSON.stringify({}) });
      toast.success("Sent to Admin for purchase approval.");
      await loadAll();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to ask Admin approval");
    }
  };

   

  const handleConfirmReceipt = async (reqId: string) => {
    try {
      await apiFetch(`/api/requests/${reqId}/confirm-receipt`, { method: "POST" });
      toast.success("Receipt confirmed! Request is now COMPLETED.");
      await loadAll();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Confirmation failed");
    }
  };

 

  

  const renderQuickButtons = (r: RequestRecord) => {
    const canApproveNow =
      (r.status === "PENDING_DEPT_HEAD" && user?.role === "DEPT_HEAD") ||
      (r.status === "PENDING_COLLEGE" && user?.role === "COLLEGE_APPROVER") ||
      (r.status === "PENDING_UNIVERSITY" && user?.role === "UNIVERSITY_APPROVER");

    const hasShortage = r.lines.some((l) => l.item.currentStock < l.quantityRequested - l.quantityIssued);
    const needsSerialPick = r.lines.some(
      (l) => l.item.type === "ASSET" && l.quantityRequested - l.quantityIssued > 0
    );

    return (
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
        {canApproveNow && (
          <>
            <button onClick={() => handleDecision(r.id, "APPROVE")} style={{ whiteSpace: "nowrap", background: "#15803d", color: "#fff", border: "none", display: "inline-flex", alignItems: "center", gap: 4 }}>
              <Check size={13} /> Approve
            </button>
            <button onClick={() => handleDecision(r.id, "RETURN")} style={{ whiteSpace: "nowrap", background: "#d97706", color: "#fff", border: "none", display: "inline-flex", alignItems: "center", gap: 4 }}>
              <RotateCcw size={13} /> Return
            </button>
            <button onClick={() => handleDecision(r.id, "REJECT")} style={{ whiteSpace: "nowrap", background: "#b91c1c", color: "#fff", border: "none", display: "inline-flex", alignItems: "center", gap: 4 }}>
              <X size={13} /> Reject
            </button>
          </>
        )}

        {isStore && ["APPROVED_FOR_STORE", "PARTIALLY_ISSUED", "READY_FOR_ISSUE"].includes(r.status) && (
          <button
            onClick={() => {
              if (hasShortage) setShortageModalReq(r);
              else if (needsSerialPick) setSelectedReq(r);
              else handleStoreFulfill(r.id);
            }}
            style={{ whiteSpace: "nowrap", background: hasShortage ? "#ea580c" : "#1d4ed8", color: "#fff", border: "none", display: "inline-flex", alignItems: "center", gap: 4 }}
          >
            <PackageCheck size={13} /> {hasShortage ? "Stock Check / Shortage" : needsSerialPick ? "Pick Serials & Issue" : "Issue Stock"}
          </button>
        )}

        {isStore && r.status === "PAYMENT_AND_DRIVER" && (
          <button
            onClick={() => handlePaymentDriver(r.id)}
            style={{ whiteSpace: "nowrap", background: "#15803d", color: "#fff", border: "none", display: "inline-flex", alignItems: "center", gap: 4 }}
          >
            <Send size={13} /> Payment & Dispatch
          </button>
        )}

        {user?.role === "PROCUREMENT" && ["AWAITING_PROCUREMENT", "PARTIALLY_ISSUED"].includes(r.status) && (
          <button onClick={() => askAdminPurchase(r.id)} style={{ whiteSpace: "nowrap", background: "#d97706", color: "#fff", border: "none" }}>
            Ask Admin Approval
          </button>
        )}

        {user?.role === "ADMIN" && r.status === "PENDING_ADMIN_PURCHASE" && (
          <>
            <button onClick={() => adminPurchaseDecision(r.id, true)} style={{ whiteSpace: "nowrap", background: "#15803d", color: "#fff", border: "none" }}>
              ✓ Approve Purchase
            </button>
            <button onClick={() => adminPurchaseDecision(r.id, false)} style={{ whiteSpace: "nowrap", background: "#b91c1c", color: "#fff", border: "none" }}>
              ✕ Reject Purchase
            </button>
          </>
        )}

        {r.status === "CHANGES_REQUESTED" && r.requesterId === user?.id && (
          <button
            onClick={() => {
              setEditingRequestId(r.id);
              setPurpose(r.purpose);
              setNecessityJustification(r.necessityJustification ?? r.purpose);
              setPriority(r.priority);
              setNeededByDate(r.neededByDate ? r.neededByDate.slice(0, 10) : "");
              setDraftLines(r.lines.map((l) => ({ itemId: l.itemId, quantityRequested: l.quantityRequested })));
            }}
            style={{ whiteSpace: "nowrap", background: "#1d4ed8", color: "#fff", border: "none" }}
          >
            Edit & Resubmit
          </button>
        )}

        {r.status === "ISSUED_PENDING_CONFIRMATION" && r.requesterId === user?.id && (
          <button onClick={() => handleConfirmReceipt(r.id)} style={{ whiteSpace: "nowrap", background: "#15803d", color: "#fff", border: "none" }}>
            ✓ Confirm Receipt
          </button>
        )}

        {["PENDING_DEPT_HEAD", "PENDING_COLLEGE", "PENDING_UNIVERSITY", "CHANGES_REQUESTED"].includes(r.status) &&
          r.requesterId === user?.id && (
            <button onClick={() => handleCancel(r.id)} style={{ whiteSpace: "nowrap" }}>Cancel</button>
          )}

        <button
          onClick={() => setSelectedReq(selectedReq?.id === r.id ? null : r)}
          style={{
            whiteSpace: "nowrap",
            background: selectedReq?.id === r.id ? "#0f172a" : "#fff",
            color: selectedReq?.id === r.id ? "#fff" : "#1e293b",
            borderColor: selectedReq?.id === r.id ? "#0f172a" : "#cbd5e1",
          }}
        >
          {selectedReq?.id === r.id ? "Hide ▲" : "Inspect Timeline ▾"}
        </button>
      </div>
    );
  };

  const renderInlineDetail = (req: RequestRecord) => (
    <div className="expand-panel" style={{ padding: 18, borderTop: "2px solid #2563eb", background: "#f8fafc", borderRadius: "0 0 10px 10px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <h3 style={{ margin: 0 }}>{req.requestNumber}</h3>
          <StatusBadge status={req.status} />
          <StatusBadge status={req.priority} />
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          {["PARTIALLY_ISSUED", "ISSUED_PENDING_CONFIRMATION", "COMPLETED"].includes(req.status) && (
            <button onClick={() => window.print()}>Print Issue Voucher</button>
          )}
          <button onClick={() => setSelectedReq(null)}>Hide ▲</button>
        </div>
      </div>

      <RequestStepper status={req.status} />
      <p style={{ color: "#475569", marginTop: 6, marginBottom: 4 }}>{req.purpose}</p>
      {req.necessityJustification && (
        <p style={{ color: "#334155", fontSize: 13, marginTop: 0 }}>
          <strong>Necessity Justification:</strong> {req.necessityJustification}
        </p>
      )}
      {req.rejectionReason && (
        <p style={{ color: "#991b1b", background: "#fee2e2", padding: 8, borderRadius: 6 }}>
          Rejection Reason: {req.rejectionReason}
        </p>
      )}

      <table style={{ marginBottom: 14 }}>
        <thead>
          <tr>
            <th>Item</th>
            <th>Requested</th>
            <th>Issued</th>
            <th>Store Stock</th>
            {isStore && ["APPROVED_FOR_STORE", "PARTIALLY_ISSUED", "READY_FOR_ISSUE"].includes(req.status) && (
              <th>Assign Serials (Assets)</th>
            )}
          </tr>
        </thead>
        <tbody>
          {req.lines.map((l) => {
            const remaining = l.quantityRequested - l.quantityIssued;
            const matchingAssets = availableAssets.filter((a) => a.itemId === l.itemId);
            return (
              <tr key={l.id}>
                <td>{l.item.name} ({l.item.type})</td>
                <td>{l.quantityRequested} {l.item.unit}</td>
                <td>{l.quantityIssued} {l.item.unit}</td>
                <td>{l.item.currentStock} {l.item.unit}</td>
                {isStore && ["APPROVED_FOR_STORE", "PARTIALLY_ISSUED", "READY_FOR_ISSUE"].includes(req.status) && (
                  <td>
                    {l.item.type === "ASSET" && remaining > 0 ? (
                      <div style={{ display: "grid", gap: 4 }}>
                        {matchingAssets.map((a) => {
                          const checked = (selectedAssetsByLine[l.id] ?? []).includes(a.id);
                          return (
                            <label key={a.id} style={{ fontSize: 12 }}>
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) => {
                                  setSelectedAssetsByLine((prev) => {
                                    const cur = prev[l.id] ?? [];
                                    const next = e.target.checked
                                      ? [...cur, a.id]
                                      : cur.filter((id) => id !== a.id);
                                    return { ...prev, [l.id]: next };
                                  });
                                }}
                              />{" "}
                              {a.assetTag} ({a.serialNumber})
                            </label>
                          );
                        })}
                        {matchingAssets.length === 0 && <span style={{ color: "#b91c1c" }}>0 available (needs procurement)</span>}
                      </div>
                    ) : (
                      <span style={{ color: "#64748b" }}>Auto-checked from stock</span>
                    )}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>

      {isStore && ["APPROVED_FOR_STORE", "PARTIALLY_ISSUED", "READY_FOR_ISSUE"].includes(req.status) && (
        <div style={{ marginBottom: 14 }}>
          <button onClick={() => handleStoreFulfill(req.id)} style={{ background: "#1d4ed8", color: "#fff", border: "none", display: "inline-flex", alignItems: "center", gap: 6 }}>
            <PackageCheck size={15} /> Check Stock & Issue Selected
          </button>
        </div>
      )}

      <h4 style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 8 }}>
        <Clock size={15} /> Full Vertical Timeline
      </h4>
      <VerticalTimeline steps={req.approvalSteps} />
    </div>
  );

  const visibleRequests = requests
    .filter((r) => (onlyMyAction ? needsMyAction(r) : true))
    .filter((r) => {
      const q = searchFilter.trim().toLowerCase();
      if (!q) return true;
      return (
        r.requestNumber.toLowerCase().includes(q) ||
        r.purpose.toLowerCase().includes(q) ||
        r.requester.fullName.toLowerCase().includes(q) ||
        r.lines.some((l) => l.item.name.toLowerCase().includes(q))
      );
    });
{searchFilter && (
  <button type="button" onClick={() => setSearchFilter("")} style={{ fontSize: 12 }}>
    Clear Filter
  </button>
)}
  const actionCount = requests.filter(needsMyAction).length;
  const adminPendingCount = requests.filter((r) => r.status === "PENDING_ADMIN_PURCHASE").length;

  return (
    <div>
      {user?.role === "ADMIN" && adminPendingCount > 0 && (
        <div style={{ background: "#fffbeb", border: "1px solid #fcd34d", borderLeft: "4px solid #d97706", padding: "10px 14px", borderRadius: 8, marginBottom: 14, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <strong style={{ color: "#92400e" }}>New Purchase Request: {adminPendingCount} request(s) awaiting Admin purchase approval.</strong>
          <button onClick={() => setOnlyMyAction(true)} style={{ fontSize: 12 }}>Filter Pending</button>
        </div>
      )}

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 14 }}>
        <div>
          <h2 style={{ margin: 0 }}>Requests & Multi-Level Approvals</h2>
          <div style={{ fontSize: 13, color: "#64748b", marginTop: 4 }}>
            Small-request skip limit: <strong>{smallMaxCost.toLocaleString()} ETB</strong>
            {user?.role === "ADMIN" && (
              <button onClick={updateSkipThreshold} style={{ marginLeft: 10, fontSize: 12, padding: "2px 8px" }}>
                Edit Limit
              </button>
            )}
          </div>
        </div>

        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <div style={{ display: "flex", alignItems: "center", border: "1px solid #cbd5e1", borderRadius: 8, padding: "2px 8px", background: "#fff" }}>
            <Search size={14} color="#64748b" />
            <input
              placeholder="Filter requests..."
              value={searchFilter}
              onChange={(e) => setSearchFilter(e.target.value)}
              style={{ border: "none", boxShadow: "none", width: 150 }}
            />
          </div>

          <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, cursor: "pointer", background: "#eff6ff", padding: "6px 10px", borderRadius: 8 }}>
            <input type="checkbox" checked={onlyMyAction} onChange={(e) => setOnlyMyAction(e.target.checked)} />
            My Queue ({actionCount})
          </label>

          <button onClick={() => setViewMode(viewMode === "cards" ? "table" : "cards")}>
            {viewMode === "cards" ? "Table View" : "Card View"}
          </button>
        </div>
      </div>

      {/* New / Edit Request Form with Searchable Product Picker */}
      {(canCreate || editingRequestId) && (
        <form onSubmit={submitRequestForm} style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 10, padding: 16, marginBottom: 22 }}>
          <div style={{ fontWeight: 600, marginBottom: 10 }}>
            {editingRequestId ? "Edit & Resubmit Returned Request" : "New Material Request"}
          </div>

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
            <input
              placeholder="Search product..."
              value={itemSearch}
              onChange={(e) => setItemSearch(e.target.value)}
              style={{ width: 160 }}
            />
            <select value={pickItemId} onChange={(e) => setPickItemId(e.target.value)} style={{ minWidth: 230, flex: 1 }}>
              {filteredItems.length === 0 && <option value="">-- No matching item --</option>}
              {filteredItems.map((i) => (
                <option key={i.id} value={i.id}>
                  [{i.type}] {i.name} — Stock: {i.currentStock} ({i.estimatedUnitCost} ETB)
                </option>
              ))}
            </select>
            <input type="number" min={1} value={pickQty} onChange={(e) => setPickQty(e.target.value)} style={{ width: 75 }} />
            <button type="button" onClick={addDraftLine}>+ Add Item</button>
            <select value={priority} onChange={(e) => setPriority(e.target.value as "LOW" | "NORMAL" | "URGENT")}>
              <option value="LOW">Low</option>
              <option value="NORMAL">Normal</option>
              <option value="URGENT">URGENT</option>
            </select>
            <input type="date" value={neededByDate} onChange={(e) => setNeededByDate(e.target.value)} />
          </div>

          {draftLines.length > 0 && (
            <ul style={{ margin: "8px 0 12px", paddingLeft: 20, fontSize: 13 }}>
              {draftLines.map((dl) => {
                const it = items.find((i) => i.id === dl.itemId);
                return (
                  <li key={dl.itemId}>
                    <strong>{it?.name}</strong> × {dl.quantityRequested} {it?.unit}{" "}
                    <button type="button" onClick={() => setDraftLines((prev) => prev.filter((x) => x.itemId !== dl.itemId))} style={{ marginLeft: 8, fontSize: 11, padding: "2px 8px" }}>
                      Remove
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 8, marginBottom: 10 }}>
            <textarea rows={2} placeholder="Purpose (min 5 chars)" value={purpose} onChange={(e) => setPurpose(e.target.value)} required minLength={5} />
            <textarea rows={2} placeholder="Necessity Justification (min 5 chars)" value={necessityJustification} onChange={(e) => setNecessityJustification(e.target.value)} required minLength={5} />
          </div>

          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
            <label style={{ fontSize: 13, display: "inline-flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
              <input type="checkbox" checked={remindWhenAvailable} onChange={(e) => setRemindWhenAvailable(e.target.checked)} />
              Remind me when available if out of stock
            </label>
            <button type="submit" disabled={draftLines.length === 0} style={{ background: "#1d4ed8", color: "#fff", border: "none", display: "inline-flex", alignItems: "center", gap: 6 }}>
              <Send size={15} /> {editingRequestId ? "Resubmit" : "Submit Request"}
            </button>
          </div>
        </form>
      )}

      {/* CARD VIEW OR TABLE VIEW */}
      {viewMode === "cards" ? (
        <div style={{ display: "grid", gap: 12 }}>
          {visibleRequests.map((r) => {
            const isOpen = selectedReq?.id === r.id;
            return (
              <div
                key={r.id}
                style={{
                  background: "#fff",
                  border: `1px solid ${isOpen ? "#2563eb" : "#e2e8f0"}`,
                  borderRadius: 12,
                  boxShadow: "0 2px 6px rgba(15, 23, 42, 0.05)",
                  overflow: "hidden",
                }}
              >
                <div style={{ padding: 16 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 10 }}>
                    <div>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                        <strong style={{ fontSize: 15 }}>{r.requestNumber}</strong>
                        <StatusBadge status={r.priority} />
                        <span style={{ fontSize: 12, color: "#64748b" }}>
                          {r.college.code} / {r.department.name} • {r.requester.fullName}
                        </span>
                      </div>
                      <div style={{ fontSize: 14, fontWeight: 600, marginTop: 6 }}>
                        {r.lines.map((l) => `${l.item.name} × ${l.quantityRequested} ${l.item.unit}`).join(", ")}
                        <span style={{ color: "#475569", fontWeight: 500, marginLeft: 8 }}>
                          ({r.totalEstimatedCost.toLocaleString()} ETB)
                        </span>
                      </div>
                      <div style={{ fontSize: 13, color: "#475569", marginTop: 4 }}>{r.purpose}</div>
                    </div>

                    <StatusBadge status={r.status} />
                  </div>

                  <div style={{ marginTop: 12, paddingTop: 10, borderTop: "1px solid #f1f5f9" }}>
                    {renderQuickButtons(r)}
                  </div>
                </div>

                {isOpen && selectedReq && renderInlineDetail(selectedReq)}
              </div>
            );
          })}
        </div>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Request #</th>
              <th>Priority</th>
              <th>Requester / Dept</th>
              <th>Purpose</th>
              <th>Est. Cost</th>
              <th>Status</th>
              <th>Actions & Inspect</th>
            </tr>
          </thead>
          <tbody>
            {visibleRequests.map((r) => {
              const isOpen = selectedReq?.id === r.id;
              return (
                <Fragment key={r.id}>
                  <tr style={{ background: isOpen ? "#eff6ff" : needsMyAction(r) ? "#fefce8" : undefined }}>
                    <td style={{ fontWeight: 700, whiteSpace: "nowrap" }}>{r.requestNumber}</td>
                    <td><StatusBadge status={r.priority} /></td>
                    <td>
                      {r.requester.fullName}
                      <div style={{ fontSize: 12, color: "#64748b" }}>{r.college.code} / {r.department.name}</div>
                    </td>
                    <td>{r.purpose}</td>
                    <td style={{ whiteSpace: "nowrap" }}>{r.totalEstimatedCost.toLocaleString()} ETB</td>
                    <td><StatusBadge status={r.status} /></td>
                    <td>{renderQuickButtons(r)}</td>
                  </tr>
                  {isOpen && selectedReq && (
                    <tr>
                      <td colSpan={7} style={{ padding: 0 }}>{renderInlineDetail(selectedReq)}</td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      )}

      {/* Storekeeper "Insufficient Stock" Modal */}
      {shortageModalReq && (
        <div
          onClick={() => setShortageModalReq(null)}
          style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.5)", display: "grid", placeItems: "center", zIndex: 100, padding: 16 }}
        >
          <div onClick={(e) => e.stopPropagation()} style={{ background: "#fff", borderRadius: 12, maxWidth: 480, width: "100%", padding: 22, boxShadow: "0 20px 40px rgba(0,0,0,0.2)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, color: "#c2410c", marginBottom: 8 }}>
              <TriangleAlert size={20} />
              <h3 style={{ margin: 0 }}>Insufficient Stock — {shortageModalReq.requestNumber}</h3>
            </div>
            <p style={{ fontSize: 13, color: "#475569" }}>
              Central Store does not have enough stock to fulfill all requested items:
            </p>
            <ul style={{ fontSize: 13, paddingLeft: 18 }}>
              {shortageModalReq.lines.map((l) => (
                <li key={l.id}>
                  <strong>{l.item.name}</strong>: Requested <strong>{l.quantityRequested}</strong>, In Store <strong>{l.item.currentStock}</strong>
                </li>
              ))}
            </ul>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 16 }}>
              <button onClick={() => setShortageModalReq(null)}>Cancel</button>
              <button
                onClick={() => handleStoreFulfill(shortageModalReq.id)}
                style={{ background: "#ea580c", color: "#fff", border: "none" }}
              >
                Move to Procurement
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}