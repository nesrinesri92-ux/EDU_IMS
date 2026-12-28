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

interface OrgUnitExt {
  id: string;
  unitLevel: "UNIVERSITY" | "COLLEGE" | "DEPARTMENT";
  code: string;
  name: string;
  facilityProfile: string;
  collegeId: string | null;
  departmentId: string | null;
  headcounts: Array<{
    academicStaffCount: number;
    labAssistantCount: number;
    adminStaffCount: number;
    studentCount: number;
    postgradCount: number;
    otherEmployeeCount: number;
  }>;
}

interface DistributionRuleRow {
  id: string;
  name: string;
  eligibleProfiles: string[];
  weightAcademic: number;
  weightLabAssistant: number;
  weightAdmin: number;
  weightStudent: number;
  strictExcludeZeroRole: boolean;
  minFloorPerUnit: number;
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
  notes: string | null;
  collegeId: string | null;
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

type SubTab = "planner" | "efy" | "headcounts";
type TargetPreset = "ACADEMIC" | "LAB" | "ADMIN" | "STUDENT" | "ALL_STAFF" | "SAVED_RULE";

export default function DistributionPage() {
  const { user } = useAuth();
  const toast = useToast();
  const modal = useModal();

  const [subTab, setSubTab] = useState<SubTab>("planner");
  const [loading, setLoading] = useState(true);
  const [units, setUnits] = useState<OrgUnitExt[]>([]);
  const [items, setItems] = useState<ItemRecord[]>([]);
  const [rules, setRules] = useState<DistributionRuleRow[]>([]);
  const [batches, setBatches] = useState<BatchRow[]>([]);
  const [efyBudgets, setEfyBudgets] = useState<EfyBudgetRow[]>([]);
  const [assetThreshold, setAssetThreshold] = useState(1000);

  // Planner form state
  const [targetLevel, setTargetLevel] = useState<"COLLEGE" | "DEPARTMENT">(
    user?.role === "COLLEGE_APPROVER" ? "DEPARTMENT" : "COLLEGE"
  );
  const [parentCollegeId, setParentCollegeId] = useState<string>(user?.college?.id ?? "");
  const [selectedCodes, setSelectedCodes] = useState<string[]>([]);
  const [itemId, setItemId] = useState("");
  const [totalQuantity, setTotalQuantity] = useState("30");
  const [preset, setPreset] = useState<TargetPreset>("ACADEMIC");
  const [ruleId, setRuleId] = useState("");
  const [minFloor, setMinFloor] = useState("1");
  const [notes, setNotes] = useState("");
  const [parentReqId, setParentReqId] = useState<string | null>(null);
  const [preview, setPreview] = useState<PreviewOutput | null>(null);

  const [inspectBatch, setInspectBatch] = useState<BatchRow | null>(null);
  const [headcountTarget, setHeadcountTarget] = useState<HeadcountTarget | null>(null);

  const loadAll = async () => {
    try {
      const [tRes, iRes, rRes, bRes, eRes] = await Promise.all([
        apiFetch<{ units: OrgUnitExt[] }>("/api/distribution/taxonomy?efy=2019%20EFY"),
        apiFetch<{ items: ItemRecord[] }>("/api/items"),
        apiFetch<{ rules: DistributionRuleRow[] }>("/api/distribution/rules"),
        apiFetch<{ batches: BatchRow[] }>("/api/distribution/batches"),
        apiFetch<{ allocations: EfyBudgetRow[]; fixedAssetThresholdEtb: number }>("/api/efy-budgets?efy=2019%20EFY"),
      ]);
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

  const buildRulePayload = () => {
    if (preset === "SAVED_RULE" && ruleId) {
      return { ruleId };
    }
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
      const res = await apiFetch<PreviewOutput>("/api/distribution/preview", {
        method: "POST",
        body: JSON.stringify({
          totalQuantity: Number(totalQuantity),
          targetLevel,
          parentCollegeId: targetLevel === "DEPARTMENT" ? parentCollegeId || null : null,
          targetCodes: selectedCodes,
          fiscalYearEFY: "2019 EFY",
          semester: 1,
          ...buildRulePayload(),
        }),
      });
      setPreview(res);
      toast.success("Hamilton distribution preview calculated.");
    } catch (error) {
      setPreview(null);
      toast.error(error instanceof Error ? error.message : "Preview failed");
    }
  };

  const createBatch = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch("/api/distribution/batches", {
        method: "POST",
        body: JSON.stringify({
          itemId,
          reqLevel: targetLevel === "COLLEGE" ? "UNIVERSITY" : "COLLEGE",
          targetLevel,
          parentCollegeId: targetLevel === "DEPARTMENT" ? parentCollegeId || null : null,
          targetCodes: selectedCodes,
          parentReqId,
          totalQuantity: Number(totalQuantity),
          fiscalYearEFY: "2019 EFY",
          semester: 1,
          notes: notes || undefined,
          ...buildRulePayload(),
        }),
      });
      toast.success("Distribution batch created (Model 20) & EFY budget pre-encumbered!");
      setPreview(null);
      setParentReqId(null);
      setNotes("");
      await loadAll();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to create batch");
    }
  };

  const approveBatch = async (id: string) => {
    try {
      await apiFetch(`/api/distribution/batches/${id}/approve`, { method: "POST" });
      toast.success("Model 21 approved! Pre-encumbrance converted to Encumbrance.");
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
          ? `Model 22 issued! Assigned ${res.pinsAssigned.length} Asset PIN(s).`
          : "Model 22 distributed & stock decremented!"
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
      confirmLabel: "Allocate EFY Funds",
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
      toast.success("EFY Budget allocated.");
      await loadAll();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Allocation failed");
    }
  };

  const editPinThreshold = async () => {
    const res = await modal.prompt({
      title: "Fixed Asset PIN Threshold (ETB)",
      message: "Issued items at or above this unit cost automatically receive a Property Identification Number (PIN).",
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

  if (loading) return <ShimmerLoader rows={5} />;

  const colleges = units.filter((u) => u.unitLevel === "COLLEGE");
  const departments = units.filter(
    (u) => u.unitLevel === "DEPARTMENT" && (!parentCollegeId || u.collegeId === parentCollegeId)
  );
  const selectableUnits = targetLevel === "COLLEGE" ? colleges : departments;

  const canCreateBatch = ["ADMIN", "UNIVERSITY_APPROVER", "PROCUREMENT", "COLLEGE_APPROVER", "DEPT_HEAD"].includes(user?.role ?? "");
  const canApproveM21 = ["ADMIN", "UNIVERSITY_APPROVER", "COLLEGE_APPROVER"].includes(user?.role ?? "");
  const canIssueM22 = ["STORE_KEEPER", "COLLEGE_APPROVER"].includes(user?.role ?? "");
  const canAllocEfy = ["FINANCE", "UNIVERSITY_APPROVER", "COLLEGE_APPROVER"].includes(user?.role ?? "");

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 18 }}>
        <h2 style={{ margin: 0 }}>EDU Distribution, EFY Budgets & Statutory Vouchers</h2>
        <div style={{ display: "flex", gap: 8 }}>
          <button
            onClick={() => setSubTab("planner")}
            style={{ background: subTab === "planner" ? "#1A73E8" : "#fff", color: subTab === "planner" ? "#fff" : "#1F2937", borderColor: subTab === "planner" ? "#1A73E8" : "#D1D5DB", display: "inline-flex", alignItems: "center", gap: 6 }}
          >
            <Layers size={15} /> Hamilton Planner
          </button>
          <button
            onClick={() => setSubTab("efy")}
            style={{ background: subTab === "efy" ? "#1A73E8" : "#fff", color: subTab === "efy" ? "#fff" : "#1F2937", borderColor: subTab === "efy" ? "#1A73E8" : "#D1D5DB", display: "inline-flex", alignItems: "center", gap: 6 }}
          >
            <Wallet size={15} /> 3-Tier EFY Budgets
          </button>
          <button
            onClick={() => setSubTab("headcounts")}
            style={{ background: subTab === "headcounts" ? "#1A73E8" : "#fff", color: subTab === "headcounts" ? "#fff" : "#1F2937", borderColor: subTab === "headcounts" ? "#1A73E8" : "#D1D5DB", display: "inline-flex", alignItems: "center", gap: 6 }}
          >
            <Users size={15} /> 24-Dept Headcounts
          </button>
        </div>
      </div>

      {/* ==================== TAB 1: HAMILTON DISTRIBUTION PLANNER ==================== */}
      {subTab === "planner" && (
        <div style={{ display: "grid", gap: 20 }}>
          {canCreateBatch && (
            <form onSubmit={createBatch} style={{ background: "#F9FAFB", border: "1px solid #E5E7EB", borderRadius: 12, padding: 18, display: "grid", gap: 12 }}>
              <div style={{ fontWeight: 700, color: "#0D1B2A" }}>
                Pooled Hamilton Distribution (Model 20 Requisition / Distribution)
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(185px, 1fr))", gap: 10 }}>
                <label style={{ display: "grid", gap: 4, fontSize: 12, fontWeight: 600 }}>
                  Distribution Level
                  <select
                    value={targetLevel}
                    onChange={(e) => {
                      setTargetLevel(e.target.value as "COLLEGE" | "DEPARTMENT");
                      setSelectedCodes([]);
                      setPreview(null);
                    }}
                  >
                    <option value="COLLEGE">University → Colleges (3)</option>
                    <option value="DEPARTMENT">College → Departments (24)</option>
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
                  Item / Instrument
                  <select value={itemId} onChange={(e) => setItemId(e.target.value)}>
                    {items.map((i) => (
                      <option key={i.id} value={i.id}>{i.name} (Stock: {i.currentStock})</option>
                    ))}
                  </select>
                </label>

                <label style={{ display: "grid", gap: 4, fontSize: 12, fontWeight: 600 }}>
                  Total Quantity (Q)
                  <input type="number" min={1} value={totalQuantity} onChange={(e) => setTotalQuantity(e.target.value)} required />
                </label>

                <label style={{ display: "grid", gap: 4, fontSize: 12, fontWeight: 600 }}>
                  Target Beneficiary (Who is it for?)
                  <select value={preset} onChange={(e) => setPreset(e.target.value as TargetPreset)}>
                    <option value="ACADEMIC">Academic / Teaching Staff</option>
                    <option value="LAB">Lab Assistants (Strict Non-Zero)</option>
                    <option value="ADMIN">Admin / Office Staff</option>
                    <option value="STUDENT">Students (Undergrad + PG)</option>
                    <option value="ALL_STAFF">All Staff (Academic + Lab + Admin)</option>
                    <option value="SAVED_RULE">Saved Statutory Rule</option>
                  </select>
                </label>

                {preset === "SAVED_RULE" ? (
                  <label style={{ display: "grid", gap: 4, fontSize: 12, fontWeight: 600 }}>
                    Select Saved Rule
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

              {/* Optional Checkboxes: All Units OR Respective Selected Units */}
              <div>
                <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>
                  Target Units ({selectedCodes.length === 0 ? "All Eligible" : `${selectedCodes.length} Selected`}):
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {selectableUnits.map((u) => {
                    const checked = selectedCodes.includes(u.code);
                    return (
                      <label
                        key={u.id}
                        style={{
                          fontSize: 12,
                          padding: "4px 9px",
                          borderRadius: 6,
                          border: `1px solid ${checked ? "#1A73E8" : "#D1D5DB"}`,
                          background: checked ? "#DBEAFE" : "#fff",
                          cursor: "pointer",
                        }}
                      >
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
              </div>

              <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
                <input placeholder="Batch remarks / Model 20 justification..." value={notes} onChange={(e) => setNotes(e.target.value)} style={{ flex: 1, minWidth: 220 }} />
                <button type="button" onClick={runPreview}>Preview Hamilton Split</button>
                <button type="submit" style={{ background: "#1A73E8", color: "#fff", border: "none" }}>
                  Lock & Create Batch (Model 20)
                </button>
              </div>

              {preview && (
                <div style={{ background: "#fff", border: "1px solid #D1D5DB", borderRadius: 10, padding: 14 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", marginBottom: 8, fontSize: 13 }}>
                    <strong>Hamilton Audit Preview ({preview.eligibleUnitCount} eligible, floor {preview.floorApplied})</strong>
                    {preview.excludedUnitCodes.length > 0 && (
                      <span style={{ color: "#E67E22" }}>Excluded (0 weight / profile): {preview.excludedUnitCodes.join(", ")}</span>
                    )}
                  </div>
                  <table>
                    <thead>
                      <tr>
                        <th>Code</th>
                        <th>Unit Name</th>
                        <th>Weight (wᵢ)</th>
                        <th>Exact Quota (qᵢ)</th>
                        <th>Remainder</th>
                        <th>Allocated Qty</th>
                      </tr>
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

          {/* Existing Batches */}
          <section>
            <h3>Distribution Batches & Statutory Vouchers (Model 20 → 21 → 22)</h3>
            <table>
              <thead>
                <tr>
                  <th>Batch #</th>
                  <th>Level & Target</th>
                  <th>Item & Total Qty</th>
                  <th>Model</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {batches.map((b) => (
                  <tr key={b.id}>
                    <td>
                      <code className="mono-id">{b.batchNumber}</code>
                      <div style={{ fontSize: 11, color: "#6B7280", fontFamily: "var(--font-mono)" }}>{new Date(b.createdAt).toLocaleString()}</div>
                    </td>
                    <td>{b.reqLevel} {b.college ? `(${b.college.code})` : ""}</td>
                    <td><strong>{b.item.name}</strong> × {b.totalQuantity} {b.item.unit}</td>
                    <td><code>{b.voucherModel}</code></td>
                    <td><StatusBadge status={b.status} /></td>
                    <td>
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        {canApproveM21 && b.status === "SUBMITTED" && (
                          <button onClick={() => approveBatch(b.id)} style={{ background: "#1A73E8", color: "#fff", border: "none" }}>
                            <Check size={13} /> Approve (Model 21)
                          </button>
                        )}
                        {canIssueM22 && b.status === "MODEL_21_APPROVED" && (
                          <button onClick={() => issueBatch(b.id)} style={{ background: "#1E8449", color: "#fff", border: "none" }}>
                            Issue Voucher (Model 22)
                          </button>
                        )}
                        <button onClick={() => setInspectBatch(b)}>Inspect Allocations</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>
      )}

      {/* ==================== TAB 2: 3-TIER EFY BUDGETS ==================== */}
      {subTab === "efy" && (
        <div style={{ display: "grid", gap: 16 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: "#F9FAFB", padding: 14, borderRadius: 10, border: "1px solid #E5E7EB" }}>
            <div style={{ fontSize: 13 }}>
              Fixed Asset PIN Threshold (Proclamation 1333/2024):{" "}
              <strong className="tabular-num">{assetThreshold.toLocaleString()} ETB</strong>
            </div>
            {(user?.role === "ADMIN" || user?.role === "FINANCE") && (
              <button onClick={editPinThreshold}>Edit PIN Threshold</button>
            )}
          </div>

          <table>
            <thead>
              <tr>
                <th>Unit</th>
                <th>Level</th>
                <th>Approved</th>
                <th>Pre-Encumbered</th>
                <th>Encumbered</th>
                <th>Actual Exp.</th>
                <th>Available Appropriation</th>
                {canAllocEfy && <th>Allocate</th>}
              </tr>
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
                    <td>
                      <button onClick={() => allocateEfyBudget(b)} style={{ fontSize: 12 }}>
                        <Plus size={12} /> Allocate
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* ==================== TAB 3: 24-DEPT HEADCOUNT REGISTRY ==================== */}
      {subTab === "headcounts" && (
        <table>
          <thead>
            <tr>
              <th>Code</th>
              <th>Unit Name</th>
              <th>Level</th>
              <th>Profile</th>
              <th>Academic</th>
              <th>Lab Asst</th>
              <th>Admin</th>
              <th>Students</th>
              <th>Edit</th>
            </tr>
          </thead>
          <tbody>
            {units.map((u) => {
              const hc = u.headcounts[0];
              return (
                <tr key={u.id}>
                  <td><code className="mono-id">{u.code}</code></td>
                  <td style={{ fontWeight: 600 }}>{u.name}</td>
                  <td><code>{u.unitLevel}</code></td>
                  <td><code>{u.facilityProfile}</code></td>
                  <td className="tabular-num">{hc?.academicStaffCount ?? 0}</td>
                  <td className="tabular-num">{hc?.labAssistantCount ?? 0}</td>
                  <td className="tabular-num">{hc?.adminStaffCount ?? 0}</td>
                  <td className="tabular-num">{hc?.studentCount ?? 0}</td>
                  <td>
                    <button
                      onClick={() =>
                        setHeadcountTarget({
                          orgUnitExtensionId: u.id,
                          collegeId: u.collegeId,
                          departmentId: u.departmentId,
                          unitLevel: u.unitLevel,
                          code: u.code,
                          name: u.name,
                          facilityProfile: u.facilityProfile,
                          initialCounts: hc,
                        })
                      }
                      style={{ fontSize: 12 }}
                    >
                      Edit Counts
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}

      {/* Inspect Batch & Printable Statutory Voucher Modal */}
      {inspectBatch && (
        <AppModal
          title={`${inspectBatch.batchNumber} — ${inspectBatch.voucherModel}`}
          subtitle={`${inspectBatch.item.name} (${inspectBatch.totalQuantity} ${inspectBatch.item.unit})`}
          accent="#1A73E8"
          onClose={() => setInspectBatch(null)}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
            <StatusBadge status={inspectBatch.status} />
            <button onClick={() => window.print()} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <Printer size={14} /> Print Voucher
            </button>
          </div>
          <table>
            <thead>
              <tr>
                <th>Unit</th>
                <th>Weight</th>
                <th>Exact Quota</th>
                <th>Remainder</th>
                <th>Allocated</th>
                <th>Issued</th>
                <th>Voucher Ref</th>
              </tr>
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