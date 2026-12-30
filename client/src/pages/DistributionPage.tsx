import { useEffect, useState, type FormEvent } from "react";
import { Check, Layers, Plus, Printer, Users, Wallet } from "lucide-react";
import { apiFetch } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { useModal } from "../context/ModalContext";
import StatusBadge from "../components/StatusBadge";
import AppModal from "../components/AppModal";
import ShimmerLoader from "../components/ShimmerLoader";
import HeadcountModal, { type HeadcountTarget } from "../components/HeadcountModal";
import type { ItemRecord } from "../types";

interface HeadcountNumbers {
  academicStaffCount: number;
  labAssistantCount: number;
  adminStaffCount: number;
  studentCount: number;
  postgradCount: number;
  otherEmployeeCount: number;
  totalStaff: number;
  totalStudents: number;
}

interface DepartmentRollupView {
  orgUnitExtensionId: string;
  code: string;
  name: string;
  facilityProfile: string;
  collegeId: string | null;
  departmentId: string | null;
  own: HeadcountNumbers;
  verifiedBy: string | null;
}

interface CollegeRollupView {
  orgUnitExtensionId: string;
  code: string;
  name: string;
  collegeId: string | null;
  own: HeadcountNumbers;
  fromDepartments: HeadcountNumbers;
  grandTotal: HeadcountNumbers;
  departments: DepartmentRollupView[];
}

interface HierarchyResponse {
  fiscalYearEFY: string;
  semester: number;
  scope: "UNIVERSITY" | "COLLEGE" | "DEPARTMENT";
  university: {
    unitId: string | null;
    own: HeadcountNumbers;
    fromCollegesOwn: HeadcountNumbers;
    fromDepartments: HeadcountNumbers;
    grandTotal: HeadcountNumbers;
  } | null;
  colleges: CollegeRollupView[];
  myDepartment: DepartmentRollupView | null;
}

interface OrgUnitExt {
  id: string;
  unitLevel: "UNIVERSITY" | "COLLEGE" | "DEPARTMENT";
  code: string;
  name: string;
  facilityProfile: string;
  collegeId: string | null;
  departmentId: string | null;
}

interface DistributionRuleRow {
  id: string;
  name: string;
}

interface PreviewOutput {
  totalQuantity: number;
  floorApplied: number;
  totalEligibleWeight: number;
  eligibleUnitCount: number;
  excludedUnitCodes: string[];
  allocations: Array<{
    unitCode: string;
    unitName: string;
    eligibleWeight: number;
    exactQuota: number;
    remainder: number;
    allocatedQty: number;
  }>;
}

interface BatchRow {
  id: string;
  batchNumber: string;
  reqLevel: string;
  voucherModel: string;
  fiscalYearEFY: string;
  status: string;
  totalQuantity: number;
  unitCost: number;
  targetGroupLabel?: string | null;
  sizeBreakdown?: string | null;
  colorSpec?: string | null;
  createdAt: string;
  item: { id: string; sku: string; name: string; unit: string; currentStock: number };
  college: { code: string; name: string } | null;
  department: { code: string; name: string } | null;
  createdBy: { fullName: string; role: string };
  allocations: Array<{
    id: string;
    unitCode: string;
    unitName: string;
    eligibleWeight: number;
    exactQuota: number;
    remainder: number;
    allocatedQty: number;
    issuedQty: number;
    voucherRef: string | null;
  }>;
}

interface EfyBudgetRow {
  id: string;
  unitKey: string;
  unitLevel: "UNIVERSITY" | "COLLEGE" | "DEPARTMENT";
  fiscalYearEFY: string;
  approvedBudget: number;
  preEncumbered: number;
  encumbered: number;
  actualExpenditure: number;
  availableAppropriation: number;
  college: { id: string; code: string; name: string } | null;
  department: { id: string; code: string; name: string; collegeId: string } | null;
}

type SubTab = "planner" | "headcounts" | "efy";
type TargetPreset = "ACADEMIC" | "LAB" | "ADMIN" | "STUDENT" | "ALL_STAFF" | "SAVED_RULE";

export default function DistributionPage() {
  const { user } = useAuth();
  const toast = useToast();
  const modal = useModal();

  const [subTab, setSubTab] = useState<SubTab>(
    user?.role === "DEPT_HEAD" ? "headcounts" : "planner"
  );
  const [loading, setLoading] = useState(true);
  const [hierarchy, setHierarchy] = useState<HierarchyResponse | null>(null);
  const [units, setUnits] = useState<OrgUnitExt[]>([]);
  const [items, setItems] = useState<ItemRecord[]>([]);
  const [rules, setRules] = useState<DistributionRuleRow[]>([]);
  const [batches, setBatches] = useState<BatchRow[]>([]);
  const [efyBudgets, setEfyBudgets] = useState<EfyBudgetRow[]>([]);
  const [assetThreshold, setAssetThreshold] = useState(1000);
  const [sortOrder, setSortOrder] = useState<"desc" | "asc">("desc");

  // Planner form state
  const [targetLevel, setTargetLevel] = useState<"UNIVERSITY_STAFF" | "COLLEGE" | "DEPARTMENT">(
    user?.role === "COLLEGE_APPROVER" ? "DEPARTMENT" : "COLLEGE"
  );
  const [parentCollegeId, setParentCollegeId] = useState<string>(user?.college?.id ?? "");
  const [selectedCodes, setSelectedCodes] = useState<string[]>([]);
  const [itemId, setItemId] = useState("");
  const [totalQuantity, setTotalQuantity] = useState("30");
  const [preset, setPreset] = useState<TargetPreset>("ACADEMIC");
  const [ruleId, setRuleId] = useState("");
  const [minFloor, setMinFloor] = useState("1");
  const [sizeBreakdown, setSizeBreakdown] = useState("");
  const [colorSpec, setColorSpec] = useState("");
  const [notes, setNotes] = useState("");
  const [preview, setPreview] = useState<PreviewOutput | null>(null);

  const [inspectBatch, setInspectBatch] = useState<BatchRow | null>(null);
  const [headcountTarget, setHeadcountTarget] = useState<HeadcountTarget | null>(null);

  const selectedItem = items.find((i) => i.id === itemId);

  const loadAll = async () => {
    try {
      const [hRes, tRes, iRes, rRes, bRes, eRes] = await Promise.all([
        apiFetch<HierarchyResponse>("/api/distribution/hierarchy?efy=2019%20EFY"),
        apiFetch<{ units: OrgUnitExt[] }>("/api/distribution/taxonomy?efy=2019%20EFY"),
        apiFetch<{ items: ItemRecord[] }>("/api/items"),
        apiFetch<{ rules: DistributionRuleRow[] }>("/api/distribution/rules"),
        apiFetch<{ batches: BatchRow[] }>("/api/distribution/batches"),
        apiFetch<{ allocations: EfyBudgetRow[]; fixedAssetThresholdEtb: number }>("/api/efy-budgets?efy=2019%20EFY"),
      ]);
      setHierarchy(hRes);
      setUnits(tRes.units);
      setItems(iRes.items);
      setRules(rRes.rules);
      setBatches(bRes.batches);
      setEfyBudgets(eRes.allocations);
      setAssetThreshold(eRes.fixedAssetThresholdEtb);
      if (!itemId && iRes.items[0]) setItemId(iRes.items[0].id);
      if (!ruleId && rRes.rules[0]) setRuleId(rRes.rules[0].id);
      const firstCol = tRes.units.find((u) => u.unitLevel === "COLLEGE");
      if (!parentCollegeId && firstCol?.collegeId) setParentCollegeId(firstCol.collegeId);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to load distribution module");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const canEditUniversityOwn = user?.role === "UNIVERSITY_APPROVER" || user?.role === "ADMIN";
  const canEditCollegeOwn = (collegeId: string | null) =>
    user?.role === "COLLEGE_APPROVER" && Boolean(collegeId) && user.college?.id === collegeId;
  const canEditDeptOwn = (departmentId: string | null) =>
    user?.role === "DEPT_HEAD" && Boolean(departmentId) && user.department?.id === departmentId;

  const buildRulePayload = () => {
    if (preset === "SAVED_RULE" && ruleId) return { ruleId };
    const weights =
      preset === "ACADEMIC"
        ? { weightAcademic: 1, weightLabAssistant: 0, weightAdmin: 0, weightStudent: 0 }
        : preset === "LAB"
        ? { weightAcademic: 0, weightLabAssistant: 1, weightAdmin: 0, weightStudent: 0 }
        : preset === "ADMIN"
        ? { weightAcademic: 0, weightLabAssistant: 0, weightAdmin: 1, weightStudent: 0 }
        : preset === "STUDENT"
        ? { weightAcademic: 0, weightLabAssistant: 0, weightAdmin: 0, weightStudent: 1 }
        : { weightAcademic: 1, weightLabAssistant: 1, weightAdmin: 1, weightStudent: 0 };

    return {
      customRule: {
        eligibleProfiles: [],
        ...weights,
        strictExcludeZeroRole: true,
        minFloorPerUnit: Number(minFloor),
      },
    };
  };

  const runPreview = async () => {
    try {
      const apiLevel = targetLevel === "UNIVERSITY_STAFF" ? "COLLEGE" : targetLevel;
      const res = await apiFetch<PreviewOutput>("/api/distribution/preview", {
        method: "POST",
        body: JSON.stringify({
          totalQuantity: Number(totalQuantity),
          targetLevel: apiLevel,
          parentCollegeId: targetLevel === "DEPARTMENT" ? parentCollegeId || null : null,
          targetCodes: targetLevel === "UNIVERSITY_STAFF" ? [] : selectedCodes,
          fiscalYearEFY: "2019 EFY",
          semester: 1,
          ...buildRulePayload(),
        }),
      });
      setPreview(res);
      toast.success("Hamilton split preview calculated.");
    } catch (error) {
      setPreview(null);
      toast.error(error instanceof Error ? error.message : "Preview failed");
    }
  };

  const createBatch = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const apiLevel = targetLevel === "UNIVERSITY_STAFF" ? "COLLEGE" : targetLevel;
      await apiFetch("/api/distribution/batches", {
        method: "POST",
        body: JSON.stringify({
          itemId,
          reqLevel: targetLevel === "DEPARTMENT" ? "COLLEGE" : "UNIVERSITY",
          targetLevel: apiLevel,
          parentCollegeId: targetLevel === "DEPARTMENT" ? parentCollegeId || null : null,
          targetCodes: targetLevel === "UNIVERSITY_STAFF" ? [] : selectedCodes,
          totalQuantity: Number(totalQuantity),
          fiscalYearEFY: "2019 EFY",
          semester: 1,
          targetGroupLabel:
            targetLevel === "UNIVERSITY_STAFF" ? "Central University Employees" : preset,
          sizeBreakdown: sizeBreakdown || undefined,
          colorSpec: colorSpec || undefined,
          notes: notes || undefined,
          ...buildRulePayload(),
        }),
      });
      toast.success("Distribution batch created (Model 20) & receivers notified!");
      setPreview(null);
      setSizeBreakdown("");
      setColorSpec("");
      setNotes("");
      await loadAll();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to create batch");
    }
  };

  const approveBatch = async (id: string) => {
    try {
      await apiFetch(`/api/distribution/batches/${id}/approve`, { method: "POST" });
      toast.success("Model 21 approved! Receivers notified.");
      await loadAll();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Approval failed");
    }
  };

  const issueBatch = async (id: string) => {
    try {
      const res = await apiFetch<{ pinsAssigned: string[] }>(`/api/distribution/batches/${id}/issue`, {
        method: "POST",
      });
      toast.success(
        res.pinsAssigned.length > 0
          ? `Model 22 issued with ${res.pinsAssigned.length} Asset PIN(s)!`
          : "Model 22 distributed & stock updated!"
      );
      await loadAll();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Issue failed");
    }
  };

  const allocateEfyBudget = async (row: EfyBudgetRow) => {
    const res = await modal.prompt({
      title: `Allocate 2019 EFY Budget — ${row.college?.code || row.department?.code || "UNIV"}`,
      tone: "success",
      confirmLabel: "Allocate Funds",
      fields: [
        { name: "amount", label: "Amount (ETB)", type: "number", defaultValue: "100000", required: true },
        { name: "notes", label: "Appropriation Note", defaultValue: "EFY Appropriation Allocation", required: true },
      ],
    });
    if (!res) return;
    try {
      await apiFetch("/api/efy-budgets/allocate", {
        method: "POST",
        body: JSON.stringify({
          fiscalYearEFY: "2019 EFY",
          unitLevel: row.unitLevel,
          collegeId: row.college?.id ?? row.department?.collegeId ?? null,
          departmentId: row.department?.id ?? null,
          amount: Number(res.amount),
          notes: res.notes,
        }),
      });
      toast.success("EFY budget allocated.");
      await loadAll();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Allocation failed");
    }
  };

  const editPinThreshold = async () => {
    const res = await modal.prompt({
      title: "Fixed Asset PIN Threshold (ETB)",
      fields: [{ name: "val", label: "Threshold (ETB)", type: "number", defaultValue: String(assetThreshold), required: true }],
    });
    if (!res) return;
    try {
      await apiFetch("/api/efy-budgets/settings/threshold", {
        method: "PATCH",
        body: JSON.stringify({ fixedAssetThresholdEtb: Number(res.val) }),
      });
      toast.success("Threshold updated.");
      await loadAll();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Update failed");
    }
  };

  if (loading || !hierarchy) return <ShimmerLoader rows={5} />;

  const colleges = units.filter((u) => u.unitLevel === "COLLEGE");
  const departments = units.filter(
    (u) => u.unitLevel === "DEPARTMENT" && (!parentCollegeId || u.collegeId === parentCollegeId)
  );
  const selectableUnits = targetLevel === "COLLEGE" ? colleges : departments;

  const canCreateBatch = ["ADMIN", "UNIVERSITY_APPROVER", "COLLEGE_APPROVER"].includes(user?.role ?? "");
  const canApproveM21 = ["ADMIN", "UNIVERSITY_APPROVER", "COLLEGE_APPROVER"].includes(user?.role ?? "");
  const canIssueM22 = ["COLLEGE_APPROVER", "ADMIN"].includes(user?.role ?? "");
  const canAllocEfy = ["UNIVERSITY_APPROVER", "COLLEGE_APPROVER"].includes(user?.role ?? "");

  const sortedBatches = [...batches].sort((a, b) =>
    sortOrder === "desc"
      ? new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      : new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );

  return (
    <div>
      {/* Single Clean Header + 3 Non-Repetitive Sub-Tabs */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 18 }}>
        <div>
          <h2 style={{ margin: 0 }}>Distribution & EFY Governance</h2>
          <div style={{ fontSize: 13, color: "#6B7280", marginTop: 2 }}>
            Approval users only • Active Year: <strong>2019 EFY</strong>
          </div>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button
            onClick={() => setSubTab("planner")}
            style={{ background: subTab === "planner" ? "#1A73E8" : "#fff", color: subTab === "planner" ? "#fff" : "#1F2937", borderColor: subTab === "planner" ? "#1A73E8" : "#D1D5DB", display: "inline-flex", alignItems: "center", gap: 6 }}
          >
            <Layers size={15} /> Planner & Batches
          </button>
          <button
            onClick={() => setSubTab("headcounts")}
            style={{ background: subTab === "headcounts" ? "#1A73E8" : "#fff", color: subTab === "headcounts" ? "#fff" : "#1F2937", borderColor: subTab === "headcounts" ? "#1A73E8" : "#D1D5DB", display: "inline-flex", alignItems: "center", gap: 6 }}
          >
            <Users size={15} /> Staff & Student Counts
          </button>
          <button
            onClick={() => setSubTab("efy")}
            style={{ background: subTab === "efy" ? "#1A73E8" : "#fff", color: subTab === "efy" ? "#fff" : "#1F2937", borderColor: subTab === "efy" ? "#1A73E8" : "#D1D5DB", display: "inline-flex", alignItems: "center", gap: 6 }}
          >
            <Wallet size={15} /> EFY Budgets
          </button>
        </div>
      </div>

      {/* ==================== TAB 1: PLANNER & BATCHES ==================== */}
      {subTab === "planner" && (
        <div style={{ display: "grid", gap: 20 }}>
          {canCreateBatch && (
            <form onSubmit={createBatch} style={{ background: "#F9FAFB", border: "1px solid #E5E7EB", borderRadius: 14, padding: 20, display: "grid", gap: 14 }}>
              <strong style={{ fontSize: 15, color: "#0D1B2A" }}>Create Pooled Distribution (Model 20)</strong>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(185px, 1fr))", gap: 12 }}>
                <label style={{ display: "grid", gap: 4, fontSize: 12, fontWeight: 600 }}>
                  Distribute To
                  <select
                    value={targetLevel}
                    onChange={(e) => {
                      setTargetLevel(e.target.value as "UNIVERSITY_STAFF" | "COLLEGE" | "DEPARTMENT");
                      setSelectedCodes([]);
                      setPreview(null);
                    }}
                  >
                    {user?.role !== "COLLEGE_APPROVER" && (
                      <>
                        <option value="UNIVERSITY_STAFF">Central University Employees</option>
                        <option value="COLLEGE">University → Colleges (3)</option>
                      </>
                    )}
                    <option value="DEPARTMENT">College → Departments</option>
                  </select>
                </label>

                {targetLevel === "DEPARTMENT" && (
                  <label style={{ display: "grid", gap: 4, fontSize: 12, fontWeight: 600 }}>
                    Parent College
                    <select
                      value={parentCollegeId}
                      onChange={(e) => {
                        setParentCollegeId(e.target.value);
                        setSelectedCodes([]);
                        setPreview(null);
                      }}
                    >
                      {colleges.map((c) => (
                        <option key={c.id} value={c.collegeId || ""}>{c.code} — {c.name}</option>
                      ))}
                    </select>
                  </label>
                )}

                <label style={{ display: "grid", gap: 4, fontSize: 12, fontWeight: 600 }}>
                  Item
                  <select
                    value={itemId}
                    onChange={(e) => {
                      setItemId(e.target.value);
                      const found = items.find((x) => x.id === e.target.value);
                      setColorSpec(found?.color ?? "");
                    }}
                  >
                    {items.map((i) => (
                      <option key={i.id} value={i.id}>{i.name} (Stock: {i.currentStock})</option>
                    ))}
                  </select>
                </label>

                <label style={{ display: "grid", gap: 4, fontSize: 12, fontWeight: 600 }}>
                  Total Quantity
                  <input type="number" min={1} value={totalQuantity} onChange={(e) => setTotalQuantity(e.target.value)} required />
                </label>

                <label style={{ display: "grid", gap: 4, fontSize: 12, fontWeight: 600 }}>
                  Target Group
                  <select value={preset} onChange={(e) => setPreset(e.target.value as TargetPreset)}>
                    <option value="ACADEMIC">Academic Staff</option>
                    <option value="LAB">Lab Assistants (Strict)</option>
                    <option value="ADMIN">Admin Staff</option>
                    <option value="STUDENT">Students (UG + PG)</option>
                    <option value="ALL_STAFF">All Staff</option>
                    <option value="SAVED_RULE">Saved Rule</option>
                  </select>
                </label>

                {preset === "SAVED_RULE" ? (
                  <label style={{ display: "grid", gap: 4, fontSize: 12, fontWeight: 600 }}>
                    Saved Rule
                    <select value={ruleId} onChange={(e) => setRuleId(e.target.value)}>
                      {rules.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                    </select>
                  </label>
                ) : (
                  <label style={{ display: "grid", gap: 4, fontSize: 12, fontWeight: 600 }}>
                    Min Floor Per Unit
                    <input type="number" min={0} value={minFloor} onChange={(e) => setMinFloor(e.target.value)} />
                  </label>
                )}
              </div>

              {selectedItem && (
                <div style={{ background: "#fff", border: "1px solid #BFDBFE", borderLeft: "4px solid #1A73E8", borderRadius: 10, padding: 12, display: "grid", gap: 8 }}>
                  <div style={{ fontSize: 13 }}>
                    <strong>{selectedItem.name}</strong> • <code className="mono-id">{selectedItem.sku}</code>
                    {selectedItem.brandOrMaterial && ` • ${selectedItem.brandOrMaterial}`}
                  </div>
                  {selectedItem.specifications && (
                    <div style={{ fontSize: 12, color: "#4F5B67" }}>{selectedItem.specifications}</div>
                  )}
                  {(selectedItem.isApparel || selectedItem.sizeOptions || selectedItem.color) && (
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 8 }}>
                      <input
                        placeholder={`Sizes (${selectedItem.sizeOptions || "M: 10, L: 15"})`}
                        value={sizeBreakdown}
                        onChange={(e) => setSizeBreakdown(e.target.value)}
                      />
                      <input
                        placeholder={`Color (${selectedItem.color || "Navy Blue"})`}
                        value={colorSpec}
                        onChange={(e) => setColorSpec(e.target.value)}
                      />
                    </div>
                  )}
                </div>
              )}

              {targetLevel !== "UNIVERSITY_STAFF" && selectableUnits.length > 0 && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
                  <span style={{ fontSize: 12, fontWeight: 600, marginRight: 4 }}>
                    Units ({selectedCodes.length === 0 ? "All" : selectedCodes.length}):
                  </span>
                  {selectableUnits.map((u) => {
                    const checked = selectedCodes.includes(u.code);
                    return (
                      <label key={u.id} style={{ fontSize: 12, padding: "4px 9px", borderRadius: 6, border: `1px solid ${checked ? "#1A73E8" : "#D1D5DB"}`, background: checked ? "#DBEAFE" : "#fff", cursor: "pointer" }}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setSelectedCodes((prev) =>
                              e.target.checked ? [...prev, u.code] : prev.filter((c) => c !== u.code)
                            )
                          }
                          style={{ marginRight: 5 }}
                        />
                        {u.code}
                      </label>
                    );
                  })}
                </div>
              )}

              <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
                <input placeholder="Notes / justification..." value={notes} onChange={(e) => setNotes(e.target.value)} style={{ flex: 1, minWidth: 220 }} />
                <button type="button" onClick={runPreview}>Preview Split</button>
                <button type="submit" style={{ background: "#1A73E8", color: "#fff", border: "none", fontWeight: 600 }}>
                  Create Batch (Model 20)
                </button>
              </div>

              {preview && (
                <div style={{ background: "#fff", border: "1px solid #D1D5DB", borderRadius: 10, padding: 14 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8, fontSize: 13 }}>
                    <strong>Preview ({preview.eligibleUnitCount} eligible)</strong>
                    {preview.excludedUnitCodes.length > 0 && (
                      <span style={{ color: "#E67E22" }}>Excluded: {preview.excludedUnitCodes.join(", ")}</span>
                    )}
                  </div>
                  <table>
                    <thead>
                      <tr><th>Code</th><th>Unit</th><th>Weight</th><th>Exact</th><th>Remainder</th><th>Allocated</th></tr>
                    </thead>
                    <tbody>
                      {preview.allocations.map((a) => (
                        <tr key={a.unitCode}>
                          <td><code className="mono-id">{a.unitCode}</code></td>
                          <td>{a.unitName}</td>
                          <td className="tabular-num">{a.eligibleWeight}</td>
                          <td className="tabular-num">{a.exactQuota}</td>
                          <td className="tabular-num">{a.remainder}</td>
                          <td className="tabular-num" style={{ fontWeight: 700, color: "#1A73E8" }}>{a.allocatedQty}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </form>
          )}

          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h3 style={{ margin: 0 }}>Distribution Batches ({sortedBatches.length})</h3>
            <select value={sortOrder} onChange={(e) => setSortOrder(e.target.value as "desc" | "asc")}>
              <option value="desc">Newest First ↓</option>
              <option value="asc">Oldest First ↑</option>
            </select>
          </div>

          <table>
            <thead>
              <tr><th>Batch # & Date</th><th>Target</th><th>Item & Specs</th><th>Model</th><th>Status</th><th>Actions</th></tr>
            </thead>
            <tbody>
              {sortedBatches.map((b) => (
                <tr key={b.id}>
                  <td>
                    <code className="mono-id">{b.batchNumber}</code>
                    <div style={{ fontSize: 11, color: "#6B7280", fontFamily: "var(--font-mono)" }}>{new Date(b.createdAt).toLocaleString()}</div>
                  </td>
                  <td>{b.targetGroupLabel || b.reqLevel}</td>
                  <td>
                    <strong>{b.item.name}</strong> × {b.totalQuantity} {b.item.unit}
                    {(b.sizeBreakdown || b.colorSpec) && (
                      <div style={{ fontSize: 11, color: "#1E40AF" }}>
                        {b.sizeBreakdown ? `Size: ${b.sizeBreakdown}` : ""} {b.colorSpec ? `• ${b.colorSpec}` : ""}
                      </div>
                    )}
                  </td>
                  <td><code>{b.voucherModel}</code></td>
                  <td><StatusBadge status={b.status} /></td>
                  <td>
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      {canApproveM21 && b.status === "SUBMITTED" && (
                        <button onClick={() => approveBatch(b.id)} style={{ background: "#1A73E8", color: "#fff", border: "none" }}>
                          <Check size={13} /> Approve
                        </button>
                      )}
                      {canIssueM22 && b.status === "MODEL_21_APPROVED" && (
                        <button onClick={() => issueBatch(b.id)} style={{ background: "#1E8449", color: "#fff", border: "none" }}>
                          Issue M22
                        </button>
                      )}
                      <button onClick={() => setInspectBatch(b)}>Inspect</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* ==================== TAB 2: OWN STAFF & STUDENT COUNTS (College & Dept Can Enter Own!) ==================== */}
      {subTab === "headcounts" && (
        <div style={{ display: "grid", gap: 18 }}>
          {hierarchy.university && (
            <section style={{ background: "#F9FAFB", border: "1px solid #D1D5DB", borderTop: "4px solid #0D1B2A", borderRadius: 12, padding: 18 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 14 }}>
                <h3 style={{ margin: 0 }}>Ethiopian Defence University — Live Staff & Student Roll-Up</h3>
                {canEditUniversityOwn && (
                  <button
                    onClick={() =>
                      setHeadcountTarget({
                        orgUnitExtensionId: hierarchy.university?.unitId ?? undefined,
                        unitLevel: "UNIVERSITY",
                        code: "EDU-UNIV",
                        name: "Ethiopian Defence University (Central Staff)",
                        facilityProfile: "CENTRAL_ADMIN",
                        initialCounts: hierarchy.university!.own,
                      })
                    }
                    style={{ background: "#1A73E8", color: "#fff", border: "none" }}
                  >
                    Edit Central Staff
                  </button>
                )}
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12 }}>
                <RollupCard title="Central University (Own)" accent="#0D1B2A" counts={hierarchy.university.own} />
                <RollupCard title="From Colleges (Own)" accent="#1A73E8" counts={hierarchy.university.fromCollegesOwn} />
                <RollupCard title="From Departments" accent="#1ABC9C" counts={hierarchy.university.fromDepartments} />
                <RollupCard title="GRAND TOTAL" accent="#1E8449" counts={hierarchy.university.grandTotal} highlight />
              </div>
            </section>
          )}

          {/* Fallback button if College Approver has no seeded extension row yet */}
          {user?.role === "COLLEGE_APPROVER" && hierarchy.colleges.length === 0 && user.college && (
            <section style={{ background: "#FFFBEB", border: "1px solid #FCD34D", borderRadius: 12, padding: 18 }}>
              <p style={{ margin: "0 0 10px" }}>No headcount record found for <strong>{user.college.name}</strong> yet.</p>
              <button
                onClick={() =>
                  setHeadcountTarget({
                    collegeId: user.college!.id,
                    unitLevel: "COLLEGE",
                    code: user.college!.code,
                    name: user.college!.name,
                    facilityProfile: "CENTRAL_ADMIN",
                  })
                }
                style={{ background: "#1A73E8", color: "#fff", border: "none" }}
              >
                + Enter My College Staff & Student Counts
              </button>
            </section>
          )}

          {hierarchy.colleges.map((col) => (
            <section key={col.orgUnitExtensionId} style={{ background: "#fff", border: "1px solid #E5E7EB", borderTop: "4px solid #1A73E8", borderRadius: 12, padding: 18 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
                <h3 style={{ margin: 0 }}>{col.code} — {col.name}</h3>
                {canEditCollegeOwn(col.collegeId) && (
                  <button
                    onClick={() =>
                      setHeadcountTarget({
                        orgUnitExtensionId: col.orgUnitExtensionId,
                        collegeId: col.collegeId,
                        unitLevel: "COLLEGE",
                        code: col.code,
                        name: `${col.name} (Own College Staff)`,
                        facilityProfile: "CENTRAL_ADMIN",
                        initialCounts: col.own,
                      })
                    }
                    style={{ background: "#1A73E8", color: "#fff", border: "none" }}
                  >
                    Enter / Edit Own College Counts
                  </button>
                )}
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 10, marginBottom: 14 }}>
                <RollupCard title={`${col.code} Own Staff`} accent="#1A73E8" counts={col.own} />
                <RollupCard title="From Departments" accent="#E67E22" counts={col.fromDepartments} />
                <RollupCard title={`${col.code} Grand Total`} accent="#1E8449" counts={col.grandTotal} highlight />
              </div>
              <table>
                <thead>
                  <tr><th>Code</th><th>Department</th><th>Profile</th><th>Academic</th><th>Lab Asst</th><th>Admin</th><th>Other</th><th>Total Staff</th><th>Students</th></tr>
                </thead>
                <tbody>
                  {col.departments.map((d) => (
                    <tr key={d.orgUnitExtensionId}>
                      <td><code className="mono-id">{d.code}</code></td>
                      <td style={{ fontWeight: 600 }}>{d.name}</td>
                      <td><code>{d.facilityProfile}</code></td>
                      <td className="tabular-num">{d.own.academicStaffCount}</td>
                      <td className="tabular-num">{d.own.labAssistantCount}</td>
                      <td className="tabular-num">{d.own.adminStaffCount}</td>
                      <td className="tabular-num">{d.own.otherEmployeeCount}</td>
                      <td className="tabular-num" style={{ fontWeight: 700 }}>{d.own.totalStaff}</td>
                      <td className="tabular-num" style={{ fontWeight: 700, color: "#1A73E8" }}>{d.own.totalStudents}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          ))}

          {/* Fallback button if Dept Head has no seeded extension row yet */}
          {user?.role === "DEPT_HEAD" && !hierarchy.myDepartment && user.department && (
            <section style={{ background: "#FFFBEB", border: "1px solid #FCD34D", borderRadius: 12, padding: 18 }}>
              <p style={{ margin: "0 0 10px" }}>No headcount record found for <strong>{user.department.name}</strong> yet.</p>
              <button
                onClick={() =>
                  setHeadcountTarget({
                    collegeId: user.college?.id ?? null,
                    departmentId: user.department!.id,
                    unitLevel: "DEPARTMENT",
                    code: user.department!.code,
                    name: user.department!.name,
                    facilityProfile: "CLASSROOM_ADMIN",
                  })
                }
                style={{ background: "#1E8449", color: "#fff", border: "none" }}
              >
                + Enter My Dept Staff & Student Counts
              </button>
            </section>
          )}

          {hierarchy.myDepartment && (
            <section style={{ background: "#fff", border: "1px solid #E5E7EB", borderTop: "4px solid #1E8449", borderRadius: 12, padding: 18 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 14 }}>
                <h3 style={{ margin: 0 }}>My Department: {hierarchy.myDepartment.code} — {hierarchy.myDepartment.name}</h3>
                {canEditDeptOwn(hierarchy.myDepartment.departmentId) && (
                  <button
                    onClick={() =>
                      setHeadcountTarget({
                        orgUnitExtensionId: hierarchy.myDepartment!.orgUnitExtensionId,
                        collegeId: hierarchy.myDepartment!.collegeId,
                        departmentId: hierarchy.myDepartment!.departmentId,
                        unitLevel: "DEPARTMENT",
                        code: hierarchy.myDepartment!.code,
                        name: hierarchy.myDepartment!.name,
                        facilityProfile: hierarchy.myDepartment!.facilityProfile,
                        initialCounts: hierarchy.myDepartment!.own,
                      })
                    }
                    style={{ background: "#1E8449", color: "#fff", border: "none" }}
                  >
                    Enter / Edit My Dept Counts
                  </button>
                )}
              </div>
              <RollupCard title={`${hierarchy.myDepartment.code} Own Counts`} accent="#1E8449" counts={hierarchy.myDepartment.own} highlight />
            </section>
          )}
        </div>
      )}

      {/* ==================== TAB 3: 3-TIER EFY BUDGETS ==================== */}
      {subTab === "efy" && (
        <div style={{ display: "grid", gap: 16 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: "#F9FAFB", padding: 14, borderRadius: 10, border: "1px solid #E5E7EB" }}>
            <div style={{ fontSize: 13 }}>
              Fixed Asset PIN Threshold: <strong className="tabular-num">{assetThreshold.toLocaleString()} ETB</strong>
            </div>
            {user?.role === "ADMIN" && <button onClick={editPinThreshold}>Edit PIN Threshold</button>}
          </div>
          <table>
            <thead>
              <tr><th>Unit</th><th>Level</th><th>Approved</th><th>Pre-Enc.</th><th>Encumbered</th><th>Actual</th><th>Available</th>{canAllocEfy && <th>Action</th>}</tr>
            </thead>
            <tbody>
              {efyBudgets.map((b) => (
                <tr key={b.id}>
                  <td style={{ fontWeight: 600 }}>{b.department ? `${b.department.code} — ${b.department.name}` : b.college ? `${b.college.code} — ${b.college.name}` : "EDU University Central"}</td>
                  <td><code>{b.unitLevel}</code></td>
                  <td className="tabular-num">{b.approvedBudget.toLocaleString()}</td>
                  <td className="tabular-num">{b.preEncumbered.toLocaleString()}</td>
                  <td className="tabular-num">{b.encumbered.toLocaleString()}</td>
                  <td className="tabular-num">{b.actualExpenditure.toLocaleString()}</td>
                  <td className="tabular-num" style={{ fontWeight: 700, color: b.availableAppropriation < 10000 ? "#E74C3C" : "#1E8449" }}>
                    {b.availableAppropriation.toLocaleString()} ETB
                  </td>
                  {canAllocEfy && (
                    <td><button onClick={() => allocateEfyBudget(b)} style={{ fontSize: 12 }}><Plus size={12} /> Allocate</button></td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {inspectBatch && (
        <AppModal
          title={`${inspectBatch.batchNumber} — ${inspectBatch.voucherModel}`}
          subtitle={`${inspectBatch.item.name} (${inspectBatch.totalQuantity} ${inspectBatch.item.unit})`}
          accent="#1A73E8"
          onClose={() => setInspectBatch(null)}
        >
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 12 }}>
            <StatusBadge status={inspectBatch.status} />
            <button onClick={() => window.print()} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <Printer size={14} /> Print Voucher
            </button>
          </div>
          <table>
            <thead>
              <tr><th>Unit</th><th>Weight</th><th>Exact</th><th>Rem</th><th>Allocated</th><th>Issued</th><th>Voucher</th></tr>
            </thead>
            <tbody>
              {inspectBatch.allocations.map((a) => (
                <tr key={a.id}>
                  <td><strong>{a.unitCode}</strong> — {a.unitName}</td>
                  <td className="tabular-num">{a.eligibleWeight}</td>
                  <td className="tabular-num">{a.exactQuota}</td>
                  <td className="tabular-num">{a.remainder}</td>
                  <td className="tabular-num" style={{ fontWeight: 700 }}>{a.allocatedQty}</td>
                  <td className="tabular-num">{a.issuedQty}</td>
                  <td><code>{a.voucherRef ?? "-"}</code></td>
                </tr>
              ))}
            </tbody>
          </table>
        </AppModal>
      )}

      {headcountTarget && (
        <HeadcountModal
          target={headcountTarget}
          onClose={() => setHeadcountTarget(null)}
          onSaved={loadAll}
        />
      )}
    </div>
  );
}

function RollupCard({
  title,
  counts,
  accent,
  highlight,
}: {
  title: string;
  counts: HeadcountNumbers;
  accent: string;
  highlight?: boolean;
}) {
  return (
    <div style={{ background: highlight ? "#F0FDF4" : "#FFFFFF", border: `1px solid ${highlight ? "#2ECC71" : "#E5E7EB"}`, borderTop: `3px solid ${accent}`, borderRadius: 10, padding: 14 }}>
      <div style={{ fontSize: 12, fontWeight: 700, color: accent, marginBottom: 8 }}>{title}</div>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
        <span>Total Staff:</span>
        <strong className="tabular-num">{counts.totalStaff}</strong>
      </div>
      <div style={{ fontSize: 11, color: "#6B7280", marginBottom: 6 }}>
        Acad {counts.academicStaffCount} • Lab {counts.labAssistantCount} • Adm {counts.adminStaffCount} • Oth {counts.otherEmployeeCount}
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
        <span>Total Students:</span>
        <strong className="tabular-num" style={{ color: "#1A73E8" }}>{counts.totalStudents}</strong>
      </div>
      <div style={{ fontSize: 11, color: "#6B7280" }}>
        UG {counts.studentCount} • PG {counts.postgradCount}
      </div>
    </div>
  );
}