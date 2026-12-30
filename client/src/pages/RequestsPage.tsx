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
  requestLevel?: string;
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

function formatUnit(r: { college: { code: string; name: string } | null; department: { code: string; name: string } | null }) {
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
  const [propSpecs, setPropSpecs] = useState("");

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
        setPickColor(iRes.items[0].color ?? "");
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

  const filteredItems = items.filter((i) => {
    const q = itemSearch.trim().toLowerCase();
    if (!q) return true;
    return i.name.toLowerCase().includes(q) || i.sku.toLowerCase().includes(q);
  });

  useEffect(() => {
    if (filteredItems.length > 0 && !filteredItems.some((i) => i.id === pickItemId)) {
      setPickItemId(filteredItems[0].id);
      setPickSize("");
      setPickColor(filteredItems[0].color ?? "");
    }
  }, [itemSearch]);

  const selectedPickerItem = items.find((i) => i.id === pickItemId) ?? null;
  const sizeChips = selectedPickerItem?.sizeOptions
    ? selectedPickerItem.sizeOptions.split(",").map((s) => s.trim()).filter(Boolean)
    : [];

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
      const exists = prev.find((l) => l.itemId === pickItemId);
      if (exists) {
        return prev.map((l) =>
          l.itemId === pickItemId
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
          requestedSize: pickSize.trim() || undefined,
          requestedColor: pickColor.trim() || undefined,
        },
      ];
    });
    setPickSize("");
  };

  const draftTotal = draftLines.reduce((sum, dl) => {
    const it = items.find((i) => i.id === dl.itemId);
    return sum + (it ? it.estimatedUnitCost * dl.quantityRequested : 0);
  }, 0);

  const openNewRequestPopup = () => {
    setEditingRequestId(null);
    setPurpose("");
    setNecessityJustification("");
    setPriority("NORMAL");
    setNeededByDate("");
    setDraftLines([]);
    setPickSize("");
    setPickColor(selectedPickerItem?.color ?? "");
    setShowRequestModal(true);
  };

  const handleProposeItem = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{ item: ItemRecord }>("/api/requests/propose-item", {
        method: "POST",
        body: JSON.stringify({
          name: propName,
          categoryName: propCat,
          unit: propUnit,
          estimatedUnitCost: Number(propCost) || 0,
          isApparel: propIsApparel,
          sizeOptions: propIsApparel ? propSizes : undefined,
          color: propColor || undefined,
          brandOrMaterial: propMaterial || undefined,
          specifications: propSpecs || undefined,
        }),
      });
      toast.success(`Added "${res.item.name}" to catalogue and selected it!`);
      setShowProposeModal(false);
      setPropName("");
      setPropColor("");
      setPropMaterial("");
      setPropSpecs("");
      const iRes = await apiFetch<{ items: ItemRecord[] }>("/api/items");
      setItems(iRes.items);
      setPickItemId(res.item.id);
      setPickColor(res.item.color ?? "");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to propose item");
    }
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
          user?.role === "UNIVERSITY_APPROVER"
            ? "University request sent to Central Store!"
            : user?.role === "COLLEGE_APPROVER"
            ? "College request submitted to University!"
            : user?.role === "DEPT_HEAD"
            ? "Department request submitted to College!"
            : "Request submitted to Department Head!"
        );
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
        message: action === "REJECT" ? "Provide a clear rejection reason." : "Explain what changes are needed.",
        tone: action === "REJECT" ? "danger" : "warning",
        confirmLabel: action === "REJECT" ? "Reject Request" : "Return to Requester",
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

  const handlePaymentDriver = async (reqId: string) => {
    const res = await modal.prompt({
      title: "Payment & Driver Dispatch",
      tone: "success",
      confirmLabel: "Dispatch to Requester",
      fields: [
        { name: "paymentReference", label: "Payment Ref", defaultValue: "PAY-INTERNAL-001", required: true },
        { name: "driverName", label: "Driver Name", defaultValue: "Central Store Courier", required: true },
        { name: "driverPlate", label: "Vehicle Plate", defaultValue: "UNI-VAN-01", required: true },
      ],
    });
    if (!res) return;
    try {
      await apiFetch(`/api/requests/${reqId}/payment-driver`, { method: "POST", body: JSON.stringify(res) });
      toast.success("Dispatched to requester.");
      flashRow(reqId);
      await loadAll();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Dispatch failed");
    }
  };

  const askAdminPurchase = async (reqId: string) => {
    try {
      await apiFetch(`/api/requests/${reqId}/ask-admin-purchase`, { method: "POST", body: JSON.stringify({}) });
      toast.success("Sent to Admin for purchase approval.");
      flashRow(reqId);
      await loadAll();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to ask Admin approval");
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
              if (hasShortage) {
                setShortageModalReq(r);
              } else if (needsSerialPick) {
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
              } else {
                handleStoreFulfill(r.id);
              }
            }}
            style={{ whiteSpace: "nowrap", background: hasShortage ? "#E67E22" : "#1E8449", color: "#fff", border: "none", display: "inline-flex", alignItems: "center", gap: 5 }}
          >
            <PackageCheck size={14} />
            {hasShortage ? "Insufficient Stock — Move" : needsSerialPick ? "Pick Serials & Issue" : "✓ In Store — Issue Now"}
          </button>
        )}

        {isStore && r.status === "PAYMENT_AND_DRIVER" && (
          <button onClick={() => handlePaymentDriver(r.id)} style={{ whiteSpace: "nowrap", background: "#1ABC9C", color: "#fff", border: "none" }}>
            Dispatch Driver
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
          Inspect & Timeline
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
  const adminPendingCount = requests.filter((r) => r.status === "PENDING_ADMIN_PURCHASE").length;

  return (
    <div>
      {user?.role === "ADMIN" && adminPendingCount > 0 && (
        <div style={{ background: "#FEF9C3", border: "1px solid #F1C40F", borderLeft: "5px solid #E67E22", padding: "11px 14px", borderRadius: 10, marginBottom: 16, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <strong style={{ color: "#713F12" }}>New Purchase Request: {adminPendingCount} request(s) awaiting Admin approval.</strong>
          <button onClick={() => setOnlyMyAction(true)} style={{ fontSize: 12 }}>Filter Pending</button>
        </div>
      )}

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 16 }}>
        <div>
          <h2 style={{ margin: 0 }}>Requests & Multi-Level Approvals</h2>
          <div style={{ fontSize: 13, color: "#6B7280", marginTop: 4 }}>
            Small-request skip limit: <strong className="tabular-num">{smallMaxCost.toLocaleString()} ETB</strong>
            {user?.role === "ADMIN" && (
              <button onClick={updateSkipThreshold} style={{ marginLeft: 10, fontSize: 12, padding: "2px 8px" }}>
                Edit Limit
              </button>
            )}
          </div>
        </div>

        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <div style={{ display: "flex", alignItems: "center", border: "1px solid #D1D5DB", borderRadius: 8, padding: "2px 8px", background: "#fff" }}>
            <Search size={14} color="#6B7280" />
            <input placeholder="Filter requests..." value={searchFilter} onChange={(e) => setSearchFilter(e.target.value)} style={{ border: "none", boxShadow: "none", width: 150 }} />
          </div>
          {searchFilter && <button onClick={() => setSearchFilter("")} style={{ fontSize: 12 }}>Clear</button>}

          <select value={sortOrder} onChange={(e) => setSortOrder(e.target.value as "desc" | "asc")} title="Sort by Date & Time">
            <option value="desc">Newest First (Date & Time ↓)</option>
            <option value="asc">Oldest First (Date & Time ↑)</option>
          </select>

          <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, cursor: "pointer", background: "#EFF6FF", padding: "6px 10px", borderRadius: 8 }}>
            <input type="checkbox" checked={onlyMyAction} onChange={(e) => setOnlyMyAction(e.target.checked)} />
            My Queue ({actionCount})
          </label>

          {canCreate && (
            <button
              onClick={openNewRequestPopup}
              style={{ background: "#1A73E8", color: "#fff", border: "none", display: "inline-flex", alignItems: "center", gap: 6 }}
            >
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
            <th>Requested Items, Sizes & Purpose</th>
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
                <div style={{ display: "grid", gap: 3 }}>
                  {r.lines.map((l) => (
                    <div key={l.id} style={{ fontWeight: 600, fontSize: 13 }}>
                      {l.item.name} × {l.quantityRequested} {l.item.unit}
                      {(l.requestedSize || l.requestedColor) && (
                        <span style={{ fontSize: 11, fontWeight: 600, color: "#1E40AF", background: "#DBEAFE", padding: "1px 6px", borderRadius: 4, marginLeft: 6 }}>
                          {l.requestedSize ? `Size: ${l.requestedSize}` : ""}
                          {l.requestedSize && l.requestedColor ? " • " : ""}
                          {l.requestedColor ?? ""}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
                <div style={{ fontSize: 12, color: "#4F5B67", marginTop: 3 }}>{r.purpose}</div>
              </td>
              <td className="tabular-num" style={{ whiteSpace: "nowrap" }}>{r.totalEstimatedCost.toLocaleString()} ETB</td>
              <td><StatusBadge status={r.status} /></td>
              <td>{renderQuickButtons(r)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* Create / Edit Request Popup Modal */}
      {showRequestModal && (
        <AppModal
          title={editingRequestId ? "Edit & Resubmit Request" : "Submit New Material Request"}
          subtitle="Request uniforms, gowns, shoes, equipment, or propose a new unlisted item"
          accent="#1A73E8"
          onClose={() => setShowRequestModal(false)}
        >
          <form onSubmit={submitRequestForm} style={{ display: "grid", gap: 12 }}>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <input placeholder="Search item..." value={itemSearch} onChange={(e) => setItemSearch(e.target.value)} style={{ width: 150 }} />
              <select
                value={pickItemId}
                onChange={(e) => {
                  const id = e.target.value;
                  setPickItemId(id);
                  const found = items.find((i) => i.id === id);
                  setPickSize("");
                  setPickColor(found?.color ?? "");
                }}
                style={{ minWidth: 220, flex: 1 }}
              >
                {filteredItems.length === 0 && <option value="">-- No matching item --</option>}
                {filteredItems.map((i) => (
                  <option key={i.id} value={i.id}>
                    [{i.isApparel ? "APPAREL/SHOE" : i.type}] {i.name} — Stock: {i.currentStock} ({i.estimatedUnitCost} ETB)
                  </option>
                ))}
              </select>
              <button type="button" onClick={() => setShowProposeModal(true)} style={{ fontSize: 12, whiteSpace: "nowrap" }}>
                + Propose New Item
              </button>
            </div>

            {/* Live Full Item Specs & Dynamic Apparel Size / Color Selector */}
            {selectedPickerItem && (
              <div style={{ background: "#F9FAFB", border: "1px solid #BFDBFE", borderLeft: "4px solid #1A73E8", borderRadius: 10, padding: 12, display: "grid", gap: 8 }}>
                <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 6, fontSize: 13 }}>
                  <span>
                    <strong>{selectedPickerItem.name}</strong> •{" "}
                    <code className="mono-id">{selectedPickerItem.sku}</code>
                  </span>
                  <strong className="tabular-num" style={{ color: "#1A73E8" }}>
                    {selectedPickerItem.estimatedUnitCost.toLocaleString()} ETB / {selectedPickerItem.unit}
                  </strong>
                </div>

                {(selectedPickerItem.brandOrMaterial || selectedPickerItem.specifications) && (
                  <div style={{ fontSize: 12, color: "#4F5B67" }}>
                    {selectedPickerItem.brandOrMaterial && <strong>{selectedPickerItem.brandOrMaterial}: </strong>}
                    {selectedPickerItem.specifications}
                  </div>
                )}

                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>
                    Qty:{" "}
                    <input type="number" min={1} value={pickQty} onChange={(e) => setPickQty(e.target.value)} style={{ width: 70, marginLeft: 4 }} />
                  </label>

                  {(selectedPickerItem.isApparel || selectedPickerItem.sizeOptions) && (
                    <input
                      placeholder="Size (e.g. L or 42 or M:2, L:3)"
                      value={pickSize}
                      onChange={(e) => setPickSize(e.target.value)}
                      style={{ flex: 1, minWidth: 160 }}
                    />
                  )}

                  {(selectedPickerItem.isApparel || selectedPickerItem.color) && (
                    <input
                      placeholder={`Color (${selectedPickerItem.color || "Any"})`}
                      value={pickColor}
                      onChange={(e) => setPickColor(e.target.value)}
                      style={{ width: 140 }}
                    />
                  )}

                  <button type="button" onClick={addDraftLine} style={{ background: "#0D1B2A", color: "#fff", border: "none" }}>
                    + Add Line
                  </button>
                </div>

                {sizeChips.length > 0 && (
                  <div style={{ display: "flex", gap: 5, flexWrap: "wrap", alignItems: "center" }}>
                    <span style={{ fontSize: 11, color: "#6B7280" }}>Quick Size:</span>
                    {sizeChips.map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => setPickSize(sz)}
                        style={{
                          padding: "2px 8px",
                          fontSize: 11,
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
              </div>
            )}

            {draftLines.length > 0 && (
              <div style={{ background: "#F0FDF4", border: "1px solid #BBF7D0", borderRadius: 8, padding: 10 }}>
                <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13 }}>
                  {draftLines.map((dl) => {
                    const it = items.find((i) => i.id === dl.itemId);
                    return (
                      <li key={dl.itemId} style={{ marginBottom: 4 }}>
                        <strong>{it?.name}</strong> × {dl.quantityRequested} {it?.unit}
                        {(dl.requestedSize || dl.requestedColor) && (
                          <span style={{ fontSize: 11, color: "#1E40AF", marginLeft: 6 }}>
                            [{dl.requestedSize ? `Size: ${dl.requestedSize}` : ""}
                            {dl.requestedSize && dl.requestedColor ? " • " : ""}
                            {dl.requestedColor ?? ""}]
                          </span>
                        )}
                        <span className="tabular-num" style={{ color: "#4F5B67", marginLeft: 8 }}>
                          = {((it?.estimatedUnitCost ?? 0) * dl.quantityRequested).toLocaleString()} ETB
                        </span>
                        <button type="button" onClick={() => setDraftLines((prev) => prev.filter((x) => x.itemId !== dl.itemId))} style={{ marginLeft: 8, fontSize: 11, padding: "2px 8px" }}>
                          Remove
                        </button>
                      </li>
                    );
                  })}
                </ul>
                <div style={{ textAlign: "right", fontSize: 13, fontWeight: 700, color: "#14532D", marginTop: 6 }}>
                  Estimated Total: <span className="tabular-num">{draftTotal.toLocaleString()} ETB</span>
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
                Needed By Date (optional)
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

      {/* Propose New Unlisted Item Popup Modal */}
      {showProposeModal && (
        <AppModal
          title="Propose New Unlisted Item"
          subtitle="Request a uniform, shoe, gown, or material not yet in the catalogue"
          wide={false}
          accent="#1E8449"
          onClose={() => setShowProposeModal(false)}
        >
          <form onSubmit={handleProposeItem} style={{ display: "grid", gap: 10 }}>
            <input placeholder="Item Name (e.g. Graduation Gown Gold)" value={propName} onChange={(e) => setPropName(e.target.value)} required autoFocus />
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              <input placeholder="Category" value={propCat} onChange={(e) => setPropCat(e.target.value)} required />
              <input placeholder="Unit (piece/pair/set)" value={propUnit} onChange={(e) => setPropUnit(e.target.value)} required />
            </div>
            <input type="number" min={0} step="0.01" placeholder="Estimated Unit Cost (ETB)" value={propCost} onChange={(e) => setPropCost(e.target.value)} />
            <label style={{ fontSize: 13, display: "inline-flex", alignItems: "center", gap: 6 }}>
              <input type="checkbox" checked={propIsApparel} onChange={(e) => setPropIsApparel(e.target.checked)} />
              Clothing / Shoes / Uniform / Gown (has Size & Color)
            </label>
            {propIsApparel && (
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                <input placeholder="Sizes (e.g. S, M, L, XL)" value={propSizes} onChange={(e) => setPropSizes(e.target.value)} />
                <input placeholder="Color" value={propColor} onChange={(e) => setPropColor(e.target.value)} />
              </div>
            )}
            <input placeholder="Brand / Material (optional)" value={propMaterial} onChange={(e) => setPropMaterial(e.target.value)} />
            <textarea rows={2} placeholder="Full specifications (optional)" value={propSpecs} onChange={(e) => setPropSpecs(e.target.value)} />
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <button type="button" onClick={() => setShowProposeModal(false)}>Cancel</button>
              <button type="submit" style={{ background: "#1E8449", color: "#fff", border: "none" }}>
                Add & Select Item
              </button>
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
          {selectedReq.rejectionReason && (
            <p style={{ color: "#991b1b", background: "#fee2e2", padding: 8, borderRadius: 6 }}>
              Rejection Reason: {selectedReq.rejectionReason}
            </p>
          )}

          <table style={{ marginBottom: 14 }}>
            <thead>
              <tr>
                <th>Item & Size/Color</th>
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
                    <td>
                      <div>{l.item.name}</div>
                      {(l.requestedSize || l.requestedColor) && (
                        <div style={{ fontSize: 11, color: "#1E40AF" }}>
                          {l.requestedSize ? `Size: ${l.requestedSize}` : ""}
                          {l.requestedSize && l.requestedColor ? " • " : ""}
                          {l.requestedColor ?? ""}
                        </div>
                      )}
                    </td>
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

      {/* Insufficient Stock Modal */}
      {shortageModalReq && (
        <AppModal
          title={`Insufficient Stock — ${shortageModalReq.requestNumber}`}
          subtitle="Central Store does not have enough stock to fulfill all requested items."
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