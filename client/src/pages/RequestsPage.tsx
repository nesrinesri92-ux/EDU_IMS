import { useEffect, useState, type FormEvent } from "react";
import { Check, X, RotateCcw, Send, PackageCheck, Clock, Search, TriangleAlert, Plus } from "lucide-react";
import { apiFetch } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { useModal } from "../context/ModalContext";
import StatusBadge from "../components/StatusBadge";
import RequestStepper from "../components/RequestStepper";
import VerticalTimeline from "../components/VerticalTimeline";
import AppModal from "../components/AppModal";
import ShimmerLoader from "../components/ShimmerLoader";
import type { AssetRecord, ItemRecord } from "../types";

interface RequestLineItem {
  id: string;
  itemId: string;
  quantityRequested: number;
  quantityIssued: number;
  quantityProcured: number;
  estimatedUnitCost: number;
  requestedSize?: string | null;
  requestedColor?: string | null;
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
  requestLevel?: "UNIVERSITY" | "COLLEGE" | "DEPARTMENT";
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
  college: { code: string; name: string } | null;
  department: { code: string; name: string } | null;
  lines: RequestLineItem[];
  approvalSteps: ApprovalStepEntry[];
}

interface DraftLine {
  itemId: string;
  quantityRequested: number;
  requestedSize?: string;
  requestedColor?: string;
}

function formatUnit(r: RequestRecord): string {
  if (!r.college) return "Central University";
  return `${r.college.code} / ${r.department?.name ?? "College Office"}`;
}

export default function RequestsPage({ externalSearch = "" }: { externalSearch?: string }) {
  const { user } = useAuth();
  const toast = useToast();
  const modal = useModal();

  const [requests, setRequests] = useState<RequestRecord[]>([]);
  const [items, setItems] = useState<ItemRecord[]>([]);
  const [availableAssets, setAvailableAssets] = useState<AssetRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [smallMaxCost, setSmallMaxCost] = useState(5000);
  const [selectedReq, setSelectedReq] = useState<RequestRecord | null>(null);
  const [selectedAssetsByLine, setSelectedAssetsByLine] = useState<Record<string, string[]>>({});
  const [onlyMyAction, setOnlyMyAction] = useState(false);
  const [sortOrder, setSortOrder] = useState<"desc" | "asc">("desc");
  const [searchFilter, setSearchFilter] = useState(externalSearch);
  const [updatedRowId, setUpdatedRowId] = useState<string | null>(null);
  const [shortageModalReq, setShortageModalReq] = useState<RequestRecord | null>(null);

  // Create / Edit Request Popup
  const [showRequestModal, setShowRequestModal] = useState(false);
  const [editingRequestId, setEditingRequestId] = useState<string | null>(null);
  const [itemSearch, setItemSearch] = useState("");
  const [purpose, setPurpose] = useState("");
  const [necessityJustification, setNecessityJustification] = useState("");
  const [remindWhenAvailable, setRemindWhenAvailable] = useState(true);
  const [priority, setPriority] = useState<"LOW" | "NORMAL" | "URGENT">("NORMAL");
  const [neededByDate, setNeededByDate] = useState("");
  const [draftLines, setDraftLines] = useState<DraftLine[]>([]);
  const [pickItemId, setPickItemId] = useState("");
  const [pickQty, setPickQty] = useState("1");
  const [pickSize, setPickSize] = useState("");
  const [pickColor, setPickColor] = useState("");

  // Propose New Unlisted Item Popup
  const [showProposeModal, setShowProposeModal] = useState(false);
  const [propName, setPropName] = useState("");
  const [propCat, setPropCat] = useState("Uniforms, Gowns & Apparel");
  const [propUnit, setPropUnit] = useState("piece");
  const [propCost, setPropCost] = useState("0");
  const [propIsApparel, setPropIsApparel] = useState(true);
  const [propSizes, setPropSizes] = useState("S, M, L, XL, XXL");
  const [propColor, setPropColor] = useState("");
  const [propMaterial, setPropMaterial] = useState("");

  const canCreate = ["STAFF", "DEPT_HEAD", "COLLEGE_APPROVER", "UNIVERSITY_APPROVER", "ADMIN"].includes(user?.role ?? "");
  const isStore = user?.role === "STORE_KEEPER";

  useEffect(() => {
    setSearchFilter(externalSearch);
  }, [externalSearch]);

  const flashRow = (id: string) => {
    setUpdatedRowId(id);
    window.setTimeout(() => setUpdatedRowId(null), 650);
  };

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
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const selectedPickItem = items.find((i) => i.id === pickItemId);

  useEffect(() => {
    setPickSize("");
    setPickColor(selectedPickItem?.color ?? "");
  }, [pickItemId]);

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
    if (["APPROVED_FOR_STORE", "PARTIALLY_ISSUED", "READY_FOR_ISSUE", "PAYMENT_AND_DRIVER"].includes(r.status) && isStore) return true;
    if (["AWAITING_PROCUREMENT", "PARTIALLY_ISSUED", "ADMIN_APPROVED_FOR_PO"].includes(r.status) && user.role === "PROCUREMENT") return true;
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
      const idx = prev.findIndex((l) => l.itemId === pickItemId);
      if (idx >= 0) {
        return prev.map((l, i) =>
          i === idx
            ? {
                ...l,
                quantityRequested: l.quantityRequested + qty,
                requestedSize: pickSize || l.requestedSize,
                requestedColor: pickColor || l.requestedColor,
              }
            : l
        );
      }
      return [
        ...prev,
        {
          itemId: pickItemId,
          quantityRequested: qty,
          requestedSize: pickSize || undefined,
          requestedColor: pickColor || undefined,
        },
      ];
    });
    setPickQty("1");
  };

  const liveDraftTotal = draftLines.reduce((sum, dl) => {
    const it = items.find((i) => i.id === dl.itemId);
    return sum + (it?.estimatedUnitCost ?? 0) * dl.quantityRequested;
  }, 0);

  const handleProposeItem = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{ item: ItemRecord }>("/api/requests/propose-item", {
        method: "POST",
        body: JSON.stringify({
          name: propName,
          categoryName: propCat,
          unit: propUnit,
          estimatedUnitCost: Number(propCost),
          isApparel: propIsApparel,
          sizeOptions: propIsApparel ? propSizes : undefined,
          color: propColor || undefined,
          brandOrMaterial: propMaterial || undefined,
        }),
      });
      await loadAll();
      setPickItemId(res.item.id);
      setShowProposeModal(false);
      setPropName("");
      setPropColor("");
      setPropMaterial("");
      toast.success(`Added "${res.item.name}" and selected it in your request!`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to propose item");
    }
  };

  const openNewRequestPopup = () => {
    setEditingRequestId(null);
    setPurpose("");
    setNecessityJustification("");
    setPriority("NORMAL");
    setNeededByDate("");
    setDraftLines([]);
    setShowRequestModal(true);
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
        await apiFetch(`/api/requests/${editingRequestId}/resubmit`, { method: "PUT", body: JSON.stringify(payload) });
        toast.success("Request updated and resubmitted.");
      } else {
        await apiFetch("/api/requests", { method: "POST", body: JSON.stringify(payload) });
        toast.success("Request submitted successfully!");
      }
      setShowRequestModal(false);
      setEditingRequestId(null);
      setPurpose("");
      setNecessityJustification("");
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
        tone: action === "REJECT" ? "danger" : "warning",
        confirmLabel: action === "REJECT" ? "Reject Request" : "Return",
        fields: [{ name: "comment", label: "Details", type: "textarea", required: true, minLength: 3 }],
      });
      if (!res) return;
      comment = res.comment;
    }

    try {
      await apiFetch(`/api/requests/${reqId}/act`, { method: "POST", body: JSON.stringify({ action, comment: comment || undefined }) });
      toast.success(`Request ${action.toLowerCase()} recorded.`);
      flashRow(reqId);
      await loadAll();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Action failed");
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
      setSelectedReq(null);
      toast.success("Issued from store! Requester notified.");
      flashRow(reqId);
      await loadAll();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Fulfillment failed");
    }
  };

  const askAdminPurchase = async (reqId: string) => {
    try {
      await apiFetch(`/api/requests/${reqId}/ask-admin-purchase`, { method: "POST", body: JSON.stringify({}) });
      toast.success("Sent to Admin for purchase approval.");
      flashRow(reqId);
      await loadAll();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed");
    }
  };

  const adminPurchaseDecision = async (reqId: string, approve: boolean) => {
    let comment: string | undefined;
    if (!approve) {
      const res = await modal.prompt({
        title: "Reject Purchase Request",
        tone: "danger",
        confirmLabel: "Reject Purchase",
        fields: [{ name: "comment", label: "Rejection Reason", type: "textarea", required: true, minLength: 3 }],
      });
      if (!res) return;
      comment = res.comment;
    }
    try {
      await apiFetch(`/api/requests/${reqId}/admin-purchase-decision`, { method: "POST", body: JSON.stringify({ approve, comment }) });
      toast.success(approve ? "Approved for Procurement PO!" : "Purchase rejected.");
      flashRow(reqId);
      await loadAll();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed");
    }
  };

  const handleConfirmReceipt = async (reqId: string) => {
    try {
      await apiFetch(`/api/requests/${reqId}/confirm-receipt`, { method: "POST" });
      toast.success("Receipt confirmed! Request is now COMPLETED.");
      flashRow(reqId);
      await loadAll();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Confirmation failed");
    }
  };

  const handleCancel = async (reqId: string) => {
    const ok = await modal.confirm({
      title: "Cancel Request?",
      message: "Are you sure you want to cancel this request?",
      confirmLabel: "Yes, Cancel",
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
      title: "Small-Request Auto-Skip Limit",
      confirmLabel: "Save Limit",
      fields: [{ name: "limit", label: "Max Cost (ETB)", type: "number", defaultValue: String(smallMaxCost), required: true }],
    });
    if (!res) return;
    try {
      await apiFetch("/api/requests/settings", { method: "PATCH", body: JSON.stringify({ smallRequestMaxCost: Number(res.limit) }) });
      toast.success("Skip threshold updated.");
      await loadAll();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Update failed");
    }
  };

  const renderQuickButtons = (r: RequestRecord) => {
    const canApproveNow =
      (r.status === "PENDING_DEPT_HEAD" && user?.role === "DEPT_HEAD") ||
      (r.status === "PENDING_COLLEGE" && user?.role === "COLLEGE_APPROVER") ||
      (r.status === "PENDING_UNIVERSITY" && user?.role === "UNIVERSITY_APPROVER");

    const hasShortage = r.lines.some((l) => l.item.currentStock < l.quantityRequested - l.quantityIssued);
    const needsSerialPick = r.lines.some((l) => l.item.type === "ASSET" && l.quantityRequested - l.quantityIssued > 0);

    return (
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
        {canApproveNow && (
          <>
            <button onClick={() => handleDecision(r.id, "APPROVE")} style={{ whiteSpace: "nowrap", background: "#1A73E8", color: "#fff", border: "none", display: "inline-flex", alignItems: "center", gap: 4 }}>
              <Check size={14} /> Approve
            </button>
            <button onClick={() => handleDecision(r.id, "RETURN")} style={{ whiteSpace: "nowrap", background: "#E67E22", color: "#fff", border: "none", display: "inline-flex", alignItems: "center", gap: 4 }}>
              <RotateCcw size={14} /> Return
            </button>
            <button onClick={() => handleDecision(r.id, "REJECT")} style={{ whiteSpace: "nowrap", background: "#E74C3C", color: "#fff", border: "none", display: "inline-flex", alignItems: "center", gap: 4 }}>
              <X size={14} /> Reject
            </button>
          </>
        )}

        {isStore && ["APPROVED_FOR_STORE", "PARTIALLY_ISSUED", "READY_FOR_ISSUE"].includes(r.status) && (
          <button
            onClick={() => {
              if (hasShortage) setShortageModalReq(r);
              else if (needsSerialPick) {
                const preselected: Record<string, string[]> = {};
                for (const l of r.lines) {
                  if (l.item.type === "ASSET") {
                    const rem = l.quantityRequested - l.quantityIssued;
                    preselected[l.id] = availableAssets
                      .filter((a) => a.itemId === l.itemId)
                      .slice(0, rem)
                      .map((a) => a.id);
                  }
                }
                setSelectedAssetsByLine(preselected);
                setSelectedReq(r);
              } else handleStoreFulfill(r.id);
            }}
            style={{ whiteSpace: "nowrap", background: hasShortage ? "#E67E22" : "#1E8449", color: "#fff", border: "none", display: "inline-flex", alignItems: "center", gap: 5 }}
          >
            <PackageCheck size={14} />
            {hasShortage ? "Insufficient Stock" : needsSerialPick ? "Pick Serials & Issue" : "✓ In Store — Issue Now"}
          </button>
        )}

        {user?.role === "PROCUREMENT" && ["AWAITING_PROCUREMENT", "PARTIALLY_ISSUED"].includes(r.status) && (
          <button onClick={() => askAdminPurchase(r.id)} style={{ whiteSpace: "nowrap", background: "#E67E22", color: "#fff", border: "none" }}>
            Ask Admin Approval
          </button>
        )}

        {user?.role === "ADMIN" && r.status === "PENDING_ADMIN_PURCHASE" && (
          <>
            <button onClick={() => adminPurchaseDecision(r.id, true)} style={{ whiteSpace: "nowrap", background: "#1E8449", color: "#fff", border: "none" }}>
              ✓ Approve Purchase
            </button>
            <button onClick={() => adminPurchaseDecision(r.id, false)} style={{ whiteSpace: "nowrap", background: "#E74C3C", color: "#fff", border: "none" }}>
              ✕ Reject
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
              setDraftLines(
                r.lines.map((l) => ({
                  itemId: l.itemId,
                  quantityRequested: l.quantityRequested,
                  requestedSize: l.requestedSize ?? undefined,
                  requestedColor: l.requestedColor ?? undefined,
                }))
              );
              setShowRequestModal(true);
            }}
            style={{ whiteSpace: "nowrap", background: "#1A73E8", color: "#fff", border: "none" }}
          >
            Edit & Resubmit
          </button>
        )}

        {r.status === "ISSUED_PENDING_CONFIRMATION" && r.requesterId === user?.id && (
          <button onClick={() => handleConfirmReceipt(r.id)} style={{ whiteSpace: "nowrap", background: "#1E8449", color: "#fff", border: "none" }}>
            ✓ Confirm Receipt
          </button>
        )}

        {["PENDING_DEPT_HEAD", "PENDING_COLLEGE", "PENDING_UNIVERSITY", "CHANGES_REQUESTED"].includes(r.status) &&
          r.requesterId === user?.id && (
            <button onClick={() => handleCancel(r.id)} style={{ whiteSpace: "nowrap" }}>Cancel</button>
          )}

        <button onClick={() => setSelectedReq(r)} style={{ whiteSpace: "nowrap" }}>
          Inspect
        </button>
      </div>
    );
  };

  if (loading) return <ShimmerLoader rows={5} />;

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
    })
    .sort((a, b) => {
      const tA = new Date(a.submittedAt).getTime();
      const tB = new Date(b.submittedAt).getTime();
      return sortOrder === "desc" ? tB - tA : tA - tB;
    });

  const actionCount = requests.filter(needsMyAction).length;
  const sizeChips = selectedPickItem?.sizeOptions
    ? selectedPickItem.sizeOptions.split(",").map((s) => s.trim()).filter(Boolean)
    : [];

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 16 }}>
        <div>
          <h2 style={{ margin: 0 }}>Requests & Multi-Level Approvals</h2>
          <div style={{ fontSize: 13, color: "#6B7280", marginTop: 4 }}>
            Auto-skip limit: <strong className="tabular-num">{smallMaxCost.toLocaleString()} ETB</strong>
            {user?.role === "ADMIN" && (
              <button onClick={updateSkipThreshold} style={{ marginLeft: 10, fontSize: 12, padding: "2px 8px" }}>
                Edit
              </button>
            )}
          </div>
        </div>

        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <div style={{ display: "flex", alignItems: "center", border: "1px solid #D1D5DB", borderRadius: 8, padding: "2px 8px", background: "#fff" }}>
            <Search size={14} color="#6B7280" />
            <input placeholder="Filter requests..." value={searchFilter} onChange={(e) => setSearchFilter(e.target.value)} style={{ border: "none", boxShadow: "none", width: 145 }} />
          </div>
          <select value={sortOrder} onChange={(e) => setSortOrder(e.target.value as "desc" | "asc")}>
            <option value="desc">Newest First ↓</option>
            <option value="asc">Oldest First ↑</option>
          </select>
          <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, cursor: "pointer", background: "#EFF6FF", padding: "6px 10px", borderRadius: 8 }}>
            <input type="checkbox" checked={onlyMyAction} onChange={(e) => setOnlyMyAction(e.target.checked)} />
            My Queue ({actionCount})
          </label>
          {canCreate && (
            <button onClick={openNewRequestPopup} style={{ background: "#1A73E8", color: "#fff", border: "none", display: "inline-flex", alignItems: "center", gap: 6 }}>
              <Plus size={16} /> New Request
            </button>
          )}
        </div>
      </div>

      {/* ONLY TABLE VIEW */}
      <table>
        <thead>
          <tr>
            <th>Request # & Date</th>
            <th>Priority</th>
            <th>Unit / Requester</th>
            <th>Items (Size / Color) & Purpose</th>
            <th>Est. Cost</th>
            <th>Status</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {visibleRequests.map((r) => (
            <tr key={r.id} className={updatedRowId === r.id ? "row-updated" : undefined}>
              <td>
                <code className="mono-id">{r.requestNumber}</code>
                <div style={{ fontSize: 11, color: "#6B7280", fontFamily: "var(--font-mono)", marginTop: 3 }}>
                  {new Date(r.submittedAt).toLocaleString()}
                </div>
              </td>
              <td><StatusBadge status={r.priority} /></td>
              <td>
                {r.requester.fullName}
                <div style={{ fontSize: 12, color: "#6B7280" }}>{formatUnit(r)}</div>
              </td>
              <td>
                {r.lines.map((l) => (
                  <div key={l.id} style={{ fontWeight: 600, fontSize: 13 }}>
                    {l.item.name} × {l.quantityRequested} {l.item.unit}
                    {(l.requestedSize || l.requestedColor) && (
                      <span style={{ fontSize: 11, color: "#1E40AF", marginLeft: 6, background: "#DBEAFE", padding: "1px 6px", borderRadius: 4 }}>
                        {[l.requestedSize && `Size: ${l.requestedSize}`, l.requestedColor].filter(Boolean).join(" • ")}
                      </span>
                    )}
                  </div>
                ))}
                <div style={{ fontSize: 12, color: "#4F5B67", marginTop: 2 }}>{r.purpose}</div>
              </td>
              <td className="tabular-num" style={{ whiteSpace: "nowrap" }}>{r.totalEstimatedCost.toLocaleString()} ETB</td>
              <td><StatusBadge status={r.status} /></td>
              <td>{renderQuickButtons(r)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* New / Edit Request Popup Modal */}
      {showRequestModal && (
        <AppModal
          title={editingRequestId ? "Edit & Resubmit Request" : "Submit New Material / Uniform Request"}
          subtitle="Includes dynamic Size, Color & Material specs for uniforms, gowns & shoes"
          accent="#1A73E8"
          onClose={() => setShowRequestModal(false)}
        >
          <form onSubmit={submitRequestForm} style={{ display: "grid", gap: 12 }}>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <input placeholder="Search item..." value={itemSearch} onChange={(e) => setItemSearch(e.target.value)} style={{ width: 140 }} />
              <select value={pickItemId} onChange={(e) => setPickItemId(e.target.value)} style={{ minWidth: 210, flex: 1 }}>
                {filteredItems.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.name} — Stock: {i.currentStock} ({i.estimatedUnitCost} ETB)
                  </option>
                ))}
              </select>
              <button type="button" onClick={() => setShowProposeModal(true)} style={{ fontSize: 12 }}>
                + New Unlisted Item
              </button>
            </div>

            {/* Dynamic Apparel / Size / Spec Card */}
            {selectedPickItem && (
              <div style={{ background: "#F9FAFB", border: "1px solid #E5E7EB", borderLeft: "4px solid #1A73E8", borderRadius: 10, padding: 12, display: "grid", gap: 8 }}>
                <div style={{ fontSize: 12, color: "#374151" }}>
                  <strong>{selectedPickItem.name}</strong> • {selectedPickItem.brandOrMaterial || "Standard Spec"}
                  {selectedPickItem.specifications && <div style={{ color: "#6B7280", marginTop: 2 }}>{selectedPickItem.specifications}</div>}
                </div>

                {sizeChips.length > 0 && (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 5, alignItems: "center" }}>
                    <span style={{ fontSize: 12, fontWeight: 600 }}>Size:</span>
                    {sizeChips.map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => setPickSize(sz)}
                        style={{
                          fontSize: 12,
                          padding: "3px 9px",
                          background: pickSize === sz ? "#1A73E8" : "#fff",
                          color: pickSize === sz ? "#fff" : "#1F2937",
                          borderColor: pickSize === sz ? "#1A73E8" : "#D1D5DB",
                        }}
                      >
                        {sz}
                      </button>
                    ))}
                  </div>
                )}

                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                  <input type="number" min={1} value={pickQty} onChange={(e) => setPickQty(e.target.value)} style={{ width: 80 }} placeholder="Qty" />
                  {(selectedPickItem.isApparel || selectedPickItem.sizeOptions) && (
                    <input placeholder="Size (e.g. L or M:2, L:3)" value={pickSize} onChange={(e) => setPickSize(e.target.value)} style={{ width: 150 }} />
                  )}
                  {(selectedPickItem.isApparel || selectedPickItem.color) && (
                    <input placeholder="Color (e.g. Navy Blue)" value={pickColor} onChange={(e) => setPickColor(e.target.value)} style={{ width: 140 }} />
                  )}
                  <button type="button" onClick={addDraftLine} style={{ background: "#1E8449", color: "#fff", border: "none" }}>
                    + Add Line
                  </button>
                </div>
              </div>
            )}

            {draftLines.length > 0 && (
              <div style={{ background: "#EFF6FF", borderRadius: 8, padding: 10 }}>
                <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13 }}>
                  {draftLines.map((dl) => {
                    const it = items.find((i) => i.id === dl.itemId);
                    return (
                      <li key={dl.itemId} style={{ marginBottom: 4 }}>
                        <strong>{it?.name}</strong> × {dl.quantityRequested} {it?.unit}{" "}
                        {(dl.requestedSize || dl.requestedColor) && (
                          <span style={{ color: "#1E40AF" }}>
                            [{[dl.requestedSize && `Size: ${dl.requestedSize}`, dl.requestedColor].filter(Boolean).join(" • ")}]
                          </span>
                        )}{" "}
                        <button type="button" onClick={() => setDraftLines((prev) => prev.filter((x) => x.itemId !== dl.itemId))} style={{ marginLeft: 8, fontSize: 11, padding: "1px 6px" }}>
                          Remove
                        </button>
                      </li>
                    );
                  })}
                </ul>
                <div style={{ textAlign: "right", fontSize: 13, fontWeight: 700, marginTop: 6 }} className="tabular-num">
                  Estimated Total: {liveDraftTotal.toLocaleString()} ETB
                </div>
              </div>
            )}

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              <label style={{ display: "grid", gap: 4, fontSize: 12, fontWeight: 600 }}>
                Priority
                <select value={priority} onChange={(e) => setPriority(e.target.value as "LOW" | "NORMAL" | "URGENT")}>
                  <option value="LOW">Low</option>
                  <option value="NORMAL">Normal</option>
                  <option value="URGENT">URGENT</option>
                </select>
              </label>
              <label style={{ display: "grid", gap: 4, fontSize: 12, fontWeight: 600 }}>
                Needed By Date
                <input type="date" value={neededByDate} onChange={(e) => setNeededByDate(e.target.value)} />
              </label>
            </div>

            <textarea rows={2} placeholder="Purpose (min 5 chars)" value={purpose} onChange={(e) => setPurpose(e.target.value)} required minLength={5} />
            <textarea rows={2} placeholder="Necessity Justification (min 5 chars)" value={necessityJustification} onChange={(e) => setNecessityJustification(e.target.value)} required minLength={5} />

            <label style={{ fontSize: 13, display: "inline-flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
              <input type="checkbox" checked={remindWhenAvailable} onChange={(e) => setRemindWhenAvailable(e.target.checked)} />
              Remind me when available if out of stock
            </label>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <button type="button" onClick={() => setShowRequestModal(false)}>Cancel</button>
              <button type="submit" disabled={draftLines.length === 0} style={{ background: "#1A73E8", color: "#fff", border: "none", display: "inline-flex", alignItems: "center", gap: 6 }}>
                <Send size={15} /> {editingRequestId ? "Resubmit" : "Submit Request"}
              </button>
            </div>
          </form>
        </AppModal>
      )}

      {/* Propose New Unlisted Item Popup */}
      {showProposeModal && (
        <AppModal
          title="Propose New Unlisted Item"
          subtitle="Request a uniform, gown, shoe, or instrument not yet in the catalogue"
          wide={false}
          accent="#1E8449"
          onClose={() => setShowProposeModal(false)}
        >
          <form onSubmit={handleProposeItem} style={{ display: "grid", gap: 10 }}>
            <input placeholder="Item Name (e.g. Lab Safety Goggles)" value={propName} onChange={(e) => setPropName(e.target.value)} required autoFocus />
            <input placeholder="Category" value={propCat} onChange={(e) => setPropCat(e.target.value)} required />
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              <input placeholder="Unit (piece/pair/set)" value={propUnit} onChange={(e) => setPropUnit(e.target.value)} required />
              <input type="number" min={0} placeholder="Est. Unit Cost (ETB)" value={propCost} onChange={(e) => setPropCost(e.target.value)} />
            </div>
            <label style={{ fontSize: 13, display: "inline-flex", alignItems: "center", gap: 6 }}>
              <input type="checkbox" checked={propIsApparel} onChange={(e) => setPropIsApparel(e.target.checked)} />
              Is Apparel / Footwear / Uniform (requires size)
            </label>
            {propIsApparel && (
              <input placeholder="Size Options (e.g. S, M, L, XL or 38-45)" value={propSizes} onChange={(e) => setPropSizes(e.target.value)} />
            )}
            <input placeholder="Color (optional)" value={propColor} onChange={(e) => setPropColor(e.target.value)} />
            <input placeholder="Brand / Material (optional)" value={propMaterial} onChange={(e) => setPropMaterial(e.target.value)} />
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <button type="button" onClick={() => setShowProposeModal(false)}>Cancel</button>
              <button type="submit" style={{ background: "#1E8449", color: "#fff", border: "none" }}>Add & Select Item</button>
            </div>
          </form>
        </AppModal>
      )}

      {/* Inspect & Timeline Popup Modal */}
      {selectedReq && (
        <AppModal
          title={`${selectedReq.requestNumber} — Details & Timeline`}
          subtitle={`${formatUnit(selectedReq)} • ${selectedReq.requester.fullName}`}
          accent="#1A73E8"
          onClose={() => setSelectedReq(null)}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <StatusBadge status={selectedReq.status} />
              <StatusBadge status={selectedReq.priority} />
            </div>
            {["PARTIALLY_ISSUED", "ISSUED_PENDING_CONFIRMATION", "COMPLETED"].includes(selectedReq.status) && (
              <button onClick={() => window.print()}>Print Issue Voucher</button>
            )}
          </div>

          <RequestStepper status={selectedReq.status} />
          <p style={{ color: "#374151", margin: "8px 0 4px" }}>{selectedReq.purpose}</p>
          {selectedReq.necessityJustification && (
            <p style={{ color: "#4F5B67", fontSize: 13, margin: "0 0 12px" }}>
              <strong>Necessity:</strong> {selectedReq.necessityJustification}
            </p>
          )}

          <table style={{ marginBottom: 14 }}>
            <thead>
              <tr>
                <th>Item</th>
                <th>Size / Color</th>
                <th>Requested</th>
                <th>Issued</th>
                <th>Store Stock</th>
                {isStore && ["APPROVED_FOR_STORE", "PARTIALLY_ISSUED", "READY_FOR_ISSUE"].includes(selectedReq.status) && (
                  <th>Assign Serials</th>
                )}
              </tr>
            </thead>
            <tbody>
              {selectedReq.lines.map((l) => {
                const remaining = l.quantityRequested - l.quantityIssued;
                const matchingAssets = availableAssets.filter((a) => a.itemId === l.itemId);
                return (
                  <tr key={l.id}>
                    <td>{l.item.name}</td>
                    <td>{[l.requestedSize, l.requestedColor].filter(Boolean).join(" • ") || "-"}</td>
                    <td>{l.quantityRequested} {l.item.unit}</td>
                    <td>{l.quantityIssued} {l.item.unit}</td>
                    <td>{l.item.currentStock} {l.item.unit}</td>
                    {isStore && ["APPROVED_FOR_STORE", "PARTIALLY_ISSUED", "READY_FOR_ISSUE"].includes(selectedReq.status) && (
                      <td>
                        {l.item.type === "ASSET" && remaining > 0 ? (
                          <div style={{ display: "grid", gap: 4 }}>
                            {matchingAssets.map((a) => (
                              <label key={a.id} style={{ fontSize: 12 }}>
                                <input
                                  type="checkbox"
                                  checked={(selectedAssetsByLine[l.id] ?? []).includes(a.id)}
                                  onChange={(e) => {
                                    setSelectedAssetsByLine((prev) => {
                                      const cur = prev[l.id] ?? [];
                                      const next = e.target.checked ? [...cur, a.id] : cur.filter((id) => id !== a.id);
                                      return { ...prev, [l.id]: next };
                                    });
                                  }}
                                />{" "}
                                {a.assetTag} ({a.serialNumber})
                              </label>
                            ))}
                            {matchingAssets.length === 0 && <span style={{ color: "#E74C3C" }}>0 available</span>}
                          </div>
                        ) : (
                          <span style={{ color: "#6B7280" }}>Auto-checked</span>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>

          {isStore && ["APPROVED_FOR_STORE", "PARTIALLY_ISSUED", "READY_FOR_ISSUE"].includes(selectedReq.status) && (
            <div style={{ marginBottom: 14 }}>
              <button onClick={() => handleStoreFulfill(selectedReq.id)} style={{ background: "#1E8449", color: "#fff", border: "none", display: "inline-flex", alignItems: "center", gap: 6 }}>
                <PackageCheck size={15} /> Issue Selected Stock
              </button>
            </div>
          )}

          <h4 style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 6 }}>
            <Clock size={15} /> Approval & Fulfillment Timeline
          </h4>
          <VerticalTimeline steps={selectedReq.approvalSteps} />
        </AppModal>
      )}

      {shortageModalReq && (
        <AppModal
          title={`Insufficient Stock — ${shortageModalReq.requestNumber}`}
          wide={false}
          accent="#E67E22"
          onClose={() => setShortageModalReq(null)}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8, color: "#E67E22", marginBottom: 10 }}>
            <TriangleAlert size={20} />
            <strong>Shortage Summary</strong>
          </div>
          <ul style={{ fontSize: 13, paddingLeft: 18 }}>
            {shortageModalReq.lines.map((l) => (
              <li key={l.id}>
                <strong>{l.item.name}</strong>: Requested <strong>{l.quantityRequested}</strong>, In Store <strong>{l.item.currentStock}</strong>
              </li>
            ))}
          </ul>
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 16 }}>
            <button onClick={() => setShortageModalReq(null)}>Cancel</button>
            <button onClick={() => handleStoreFulfill(shortageModalReq.id)} style={{ background: "#E67E22", color: "#fff", border: "none" }}>
              Move to Procurement
            </button>
          </div>
        </AppModal>
      )}
    </div>
  );
}