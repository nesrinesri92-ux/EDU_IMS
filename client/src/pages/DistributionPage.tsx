import { useEffect, useState, type FormEvent } from "react";
import { Check, Layers, Plus, Users, Wallet, Building2 } from "lucide-react";
import { apiFetch } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { useModal } from "../context/ModalContext";
import StatusBadge from "../components/StatusBadge";
import AppModal from "../components/AppModal";
import ShimmerLoader from "../components/ShimmerLoader";
import StatutoryVoucherPrint from "../components/StatutoryVoucherPrint";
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
  notes: string | null;
  approvedBy?: string | null;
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

type SubTab = "headcounts" | "planner" | "efy";
type TargetPreset = "ACADEMIC" | "LAB" | "ADMIN" | "STUDENT" | "ALL_STAFF" | "SAVED_RULE";

export default function DistributionPage() {
  const { user } = useAuth();
  const toast = useToast();
  const modal = useModal();

  const [subTab, setSubTab] = useState<SubTab>("headcounts");
  const [loading, setLoading] = useState(true);
  const [hierarchy, setHierarchy] = useState<HierarchyResponse | null>(null);
  const [units, setUnits] = useState<OrgUnitExt[]>([]);
  const [items, setItems] = useState<ItemRecord[]>([]);
  const [rules, setRules] = useState<DistributionRuleRow[]>([]);
  const [batches, setBatches] = useState<BatchRow[]>([]);
  const [efyBudgets, setEfyBudgets] = useState<EfyBudgetRow[]>([]);
  const [assetThreshold, setAssetThreshold] = useState(1000);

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
  const [preview, setPreview] = useState<PreviewOutput | null>(null);

  const [inspectBatch, setInspectBatch] = useState<BatchRow | null>(null);
  const [headcountTarget, setHeadcountTarget] = useState<HeadcountTarget | null>(null);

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
      toast.error(error instanceof Error ? error.message : "Failed to load distribution center");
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

  const openFallbackRegister = () => {
    if (user?.role === "COLLEGE_APPROVER" && user.college) {
      setHeadcountTarget({
        unitLevel: "COLLEGE",
        collegeId: user.college.id,
        code: user.college.code,
        name: user.college.name,
        facilityProfile: "CENTRAL_ADMIN",
      });
    } else if (user?.role === "DEPT_HEAD" && user.department) {
      setHeadcountTarget({
        unitLevel: "DEPARTMENT",
        collegeId: user.college?.id ?? null,
        departmentId: user.department.id,
        code: user.department.code,
        name: user.department.name,
        facilityProfile: "CLASSROOM_ADMIN",
      });
    } else {
      setHeadcountTarget({
        unitLevel: "UNIVERSITY",
        code: "EDU-UNIV",
        name: "Ethiopian Defence University",
        facilityProfile: "CENTRAL_ADMIN",
      });
    }
  };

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
      toast.success("Hamilton distribution preview ready.");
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
          totalQuantity: Number(totalQuantity),
          fiscalYearEFY: "2019 EFY",
          semester: 1,
          notes: notes || undefined,
          ...buildRulePayload(),
        }),
      });
      toast.success("Distribution batch created (Model 20) & units notified!");
      setPreview(null);
      setNotes("");
      await loadAll();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to create batch");
    }
  };

  const approveBatch = async (id: string) => {
    try {
      await apiFetch(`/api/distribution/batches/${id}/approve`, { method: "POST" });
      toast.success("Model 21 approved!");
      await loadAll();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Approval failed");
    }
  };

  const issueBatch = async (id: string) => {
    try {
      const res = await apiFetch<{ pinsAssigned: string[] }>(`/api/distribution/batches/${id}/issue`, { method: "POST" });
      toast.success(
        res.pinsAssigned.length > 0
          ? `Model 22 issued with ${res.pinsAssigned.length} Asset PIN(s)!`
          : "Model 22 distributed!"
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

  const hasAnyHeadcountView = Boolean(
    hierarchy && (hierarchy.university || hierarchy.colleges.length > 0 || hierarchy.myDepartment)
  );

  const canCreateBatch = ["ADMIN", "UNIVERSITY_APPROVER", "COLLEGE_APPROVER"].includes(user?.role ?? "");
  const canApproveM21 = ["ADMIN", "UNIVERSITY_APPROVER", "COLLEGE_APPROVER"].includes(user?.role ?? "");
  const canIssueM22 = ["COLLEGE_APPROVER", "ADMIN"].includes(user?.role ?? "");
  const canAllocEfy = ["FINANCE", "UNIVERSITY_APPROVER", "COLLEGE_APPROVER"].includes(user?.role ?? "");

  return (
    <div style={{ display: "grid", gap: 20 }}>
      <div
        style={{
          background: "linear-gradient(120deg, #0D1B2A 0%, #1A73E8 100%)",
          color: "#fff",
          borderRadius: 14,
          padding: "20px 24px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 14,
        }}
      >
        <div>
          <div style={{ fontSize: 11, color: "#F1C40F", fontWeight: 700, letterSpacing: "0.06em" }}>
            APPROVAL DISTRIBUTION & HEADCOUNT CENTER
          </div>
          <h2 style={{ margin: "4px 0 2px", color: "#fff", fontSize: 22 }}>
            EDU Multi-Level Distribution & EFY Governance
          </h2>
          <div style={{ fontSize: 13, color: "#E5E7EB" }}>
            Active Fiscal Year: <strong>2019 EFY</strong> • Colleges & Departments manage their own counts
          </div>
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button
            onClick={() => setSubTab("headcounts")}
            style={{ background: subTab === "headcounts" ? "#F1C40F" : "rgba(255,255,255,0.14)", color: subTab === "headcounts" ? "#0D1B2A" : "#fff", border: "none", display: "inline-flex", alignItems: "center", gap: 6, fontWeight: 600 }}
          >
            <Users size={15} /> Staff & Students
          </button>
          <button
            onClick={() => setSubTab("planner")}
            style={{ background: subTab === "planner" ? "#F1C40F" : "rgba(255,255,255,0.14)", color: subTab === "planner" ? "#0D1B2A" : "#fff", border: "none", display: "inline-flex", alignItems: "center", gap: 6, fontWeight: 600 }}
          >
            <Layers size={15} /> Distribution Planner
          </button>
          <button
            onClick={() => setSubTab("efy")}
            style={{ background: subTab === "efy" ? "#F1C40F" : "rgba(255,255,255,0.14)", color: subTab === "efy" ? "#0D1B2A" : "#fff", border: "none", display: "inline-flex", alignItems: "center", gap: 6, fontWeight: 600 }}
          >
            <Wallet size={15} /> EFY Budgets
          </button>
        </div>
      </div>

      {subTab === "headcounts" && (
        <div style={{ display: "grid", gap: 18 }}>
          {!hasAnyHeadcountView && (
            <div style={{ background: "#F9FAFB", border: "2px dashed #CBD5E1", borderRadius: 12, padding: 28, textAlign: "center" }}>
              <Building2 size={36} color="#1A73E8" style={{ marginBottom: 8 }} />
              <h3 style={{ margin: "0 0 6px" }}>No Headcount Record Yet for Your Unit</h3>
              <p style={{ color: "#4F5B67", fontSize: 14, maxWidth: 500, margin: "0 auto 16px" }}>
                Click below to register your own staff & student numbers so pooled distributions calculate accurately.
              </p>
              <button onClick={openFallbackRegister} style={{ background: "#1A73E8", color: "#fff", border: "none", fontWeight: 600 }}>
                + Register My Unit's Staff & Students
              </button>
            </div>
          )}

          {hierarchy?.university && (
            <section style={{ background: "#F9FAFB", border: "1px solid #D1D5DB", borderTop: "4px solid #0D1B2A", borderRadius: 12, padding: 18 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 14 }}>
                <h3 style={{ margin: 0 }}>Ethiopian Defence University — Total Roll-Up</h3>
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
                    Edit Central University Staff
                  </button>
                )}
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12 }}>
                <RollupCard title="Central University (Own)" accent="#0D1B2A" counts={hierarchy.university.own} />
                <RollupCard title="From Colleges (Own)" accent="#1A73E8" counts={hierarchy.university.fromCollegesOwn} />
                <RollupCard title="From All Departments" accent="#1ABC9C" counts={hierarchy.university.fromDepartments} />
                <RollupCard title="WHOLE UNIVERSITY TOTAL" accent="#1E8449" counts={hierarchy.university.grandTotal} highlight />
              </div>
            </section>
          )}

          {hierarchy?.colleges.map((col) => (
            <section key={col.orgUnitExtensionId} style={{ background: "#FFFFFF", border: "1px solid #E5E7EB", borderTop: "4px solid #1A73E8", borderRadius: 12, padding: 18 }}>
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
                    Edit Own College Staff
                  </button>
                )}
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 10, marginBottom: 14 }}>
                <RollupCard title={`${col.code} Own Staff`} accent="#1A73E8" counts={col.own} />
                <RollupCard title="From Departments (Roll-Up)" accent="#E67E22" counts={col.fromDepartments} />
                <RollupCard title={`${col.code} Grand Total`} accent="#1E8449" counts={col.grandTotal} highlight />
              </div>

              {col.departments.length > 0 && (
                <table>
                  <thead>
                    <tr>
                      <th>Code</th><th>Department</th><th>Profile</th><th>Academic</th><th>Lab Asst</th><th>Admin</th><th>Total Staff</th><th>Students</th>
                    </tr>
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
                        <td className="tabular-num" style={{ fontWeight: 700 }}>{d.own.totalStaff}</td>
                        <td className="tabular-num" style={{ fontWeight: 700, color: "#1A73E8" }}>{d.own.totalStudents}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          ))}

          {hierarchy?.myDepartment && (
            <section style={{ background: "#FFFFFF", border: "1px solid #E5E7EB", borderTop: "4px solid #1E8449", borderRadius: 12, padding: 18 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 14 }}>
                <h3 style={{ margin: 0 }}>{hierarchy.myDepartment.code} — {hierarchy.myDepartment.name}</h3>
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
                    Edit My Dept Staff & Students
                  </button>
                )}
              </div>
              <RollupCard title={`${hierarchy.myDepartment.code} Own Staff & Students`} accent="#1E8449" counts={hierarchy.myDepartment.own} highlight />
            </section>
          )}
        </div>
      )}

      {subTab === "planner" && (
        <div style={{ display: "grid", gap: 20 }}>
          {canCreateBatch && (
            <form onSubmit={createBatch} style={{ background: "#F9FAFB", border: "1px solid #E5E7EB", borderRadius: 12, padding: 18, display: "grid", gap: 12 }}>
              <div style={{ fontWeight: 700, color: "#0D1B2A" }}>
                Create Pooled Distribution (University → Colleges OR College → Departments)
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(185px, 1fr))", gap: 10 }}>
                <label style={{ display: "grid", gap: 4, fontSize: 12, fontWeight: 600 }}>
                  Distribution Level
                  <select value={targetLevel} onChange={(e) => { setTargetLevel(e.target.value as "COLLEGE" | "DEPARTMENT"); setSelectedCodes([]); setPreview(null); }}>
                    <option value="COLLEGE">University → Colleges</option>
                    <option value="DEPARTMENT">College → Departments</option>
                  </select>
                </label>

                {targetLevel === "DEPARTMENT" && (
                  <label style={{ display: "grid", gap: 4, fontSize: 12, fontWeight: 600 }}>
                    Parent College
                    <select value={parentCollegeId} onChange={(e) => { setParentCollegeId(e.target.value); setSelectedCodes([]); setPreview(null); }}>
                      {colleges.map((c) => <option key={c.id} value={c.collegeId || ""}>{c.code} — {c.name}</option>)}
                    </select>
                  </label>
                )}

                <label style={{ display: "grid", gap: 4, fontSize: 12, fontWeight: 600 }}>
                  Item / Uniform / Instrument
                  <select value={itemId} onChange={(e) => setItemId(e.target.value)}>
                    {items.map((i) => <option key={i.id} value={i.id}>{i.name} (Stock: {i.currentStock})</option>)}
                  </select>
                </label>

                <label style={{ display: "grid", gap: 4, fontSize: 12, fontWeight: 600 }}>
                  Total Quantity (Q)
                  <input type="number" min={1} value={totalQuantity} onChange={(e) => setTotalQuantity(e.target.value)} required />
                </label>

                <label style={{ display: "grid", gap: 4, fontSize: 12, fontWeight: 600 }}>
                  Target Beneficiary
                  <select value={preset} onChange={(e) => setPreset(e.target.value as TargetPreset)}>
                    <option value="ACADEMIC">Academic / Teaching Staff</option>
                    <option value="LAB">Lab Assistants (Strict)</option>
                    <option value="ADMIN">Admin / Office Staff</option>
                    <option value="STUDENT">Students (UG + PG)</option>
                    <option value="ALL_STAFF">All Employees</option>
                    <option value="SAVED_RULE">Saved Statutory Rule</option>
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

              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {selectableUnits.map((u) => {
                  const checked = selectedCodes.includes(u.code);
                  return (
                    <label key={u.id} style={{ fontSize: 12, padding: "4px 9px", borderRadius: 6, border: `1px solid ${checked ? "#1A73E8" : "#D1D5DB"}`, background: checked ? "#DBEAFE" : "#fff", cursor: "pointer" }}>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => setSelectedCodes((prev) => e.target.checked ? [...prev, u.code] : prev.filter((c) => c !== u.code))}
                        style={{ marginRight: 5 }}
                      />
                      {u.code}
                    </label>
                  );
                })}
              </div>

              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                <input placeholder="Size / color / specification notes..." value={notes} onChange={(e) => setNotes(e.target.value)} style={{ flex: 1, minWidth: 220 }} />
                <button type="button" onClick={runPreview}>Preview Hamilton Split</button>
                <button type="submit" style={{ background: "#1A73E8", color: "#fff", border: "none" }}>Create Distribution (Model 20)</button>
              </div>

              {preview && (
                <div style={{ background: "#fff", border: "1px solid #D1D5DB", borderRadius: 10, padding: 14 }}>
                  <table>
                    <thead><tr><th>Code</th><th>Unit</th><th>Weight</th><th>Exact</th><th>Rem</th><th>Allocated</th></tr></thead>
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

          <table>
            <thead><tr><th>Batch #</th><th>Level</th><th>Item & Qty</th><th>Model</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              {batches.map((b) => (
                <tr key={b.id}>
                  <td><code className="mono-id">{b.batchNumber}</code></td>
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
                          Issue (Model 22)
                        </button>
                      )}
                      <button onClick={() => setInspectBatch(b)}>Official Voucher</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {subTab === "efy" && (
        <div style={{ display: "grid", gap: 16 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: "#F9FAFB", padding: 14, borderRadius: 10, border: "1px solid #E5E7EB" }}>
            <div style={{ fontSize: 13 }}>Fixed Asset PIN Threshold: <strong className="tabular-num">{assetThreshold.toLocaleString()} ETB</strong></div>
            {(user?.role === "ADMIN" || user?.role === "FINANCE") && <button onClick={editPinThreshold}>Edit PIN Threshold</button>}
          </div>
          <table>
            <thead><tr><th>Unit</th><th>Level</th><th>Approved</th><th>Pre-Enc.</th><th>Encumbered</th><th>Actual</th><th>Available</th>{canAllocEfy && <th>Action</th>}</tr></thead>
            <tbody>
              {efyBudgets.map((b) => (
                <tr key={b.id}>
                  <td style={{ fontWeight: 600 }}>{b.department ? `${b.department.code} — ${b.department.name}` : b.college ? `${b.college.code} — ${b.college.name}` : "EDU University Central"}</td>
                  <td><code>{b.unitLevel}</code></td>
                  <td className="tabular-num">{b.approvedBudget.toLocaleString()}</td>
                  <td className="tabular-num">{b.preEncumbered.toLocaleString()}</td>
                  <td className="tabular-num">{b.encumbered.toLocaleString()}</td>
                  <td className="tabular-num">{b.actualExpenditure.toLocaleString()}</td>
                  <td className="tabular-num" style={{ fontWeight: 700, color: b.availableAppropriation < 10000 ? "#E74C3C" : "#1E8449" }}>{b.availableAppropriation.toLocaleString()} ETB</td>
                  {canAllocEfy && <td><button onClick={() => allocateEfyBudget(b)} style={{ fontSize: 12 }}><Plus size={12} /> Allocate</button></td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Official Printable PDF Statutory Voucher Popup */}
      {inspectBatch && (
        <AppModal
          title={`${inspectBatch.batchNumber} — Official Statutory Voucher`}
          subtitle={`${inspectBatch.item.name} (${inspectBatch.totalQuantity} ${inspectBatch.item.unit})`}
          accent="#0D1B2A"
          onClose={() => setInspectBatch(null)}
        >
          <StatutoryVoucherPrint
            model={inspectBatch.voucherModel.replace("_", " ") as "MODEL 19" | "MODEL 20" | "MODEL 21" | "MODEL 22"}
            voucherNumber={inspectBatch.batchNumber}
            date={inspectBatch.createdAt}
            unitLabel={inspectBatch.college?.code || inspectBatch.reqLevel}
            purpose={inspectBatch.notes || undefined}
            requestedBy={inspectBatch.createdBy.fullName}
            approvedBy={inspectBatch.approvedBy || undefined}
            lines={inspectBatch.allocations.map((a) => ({
              code: a.unitCode,
              name: `${inspectBatch.item.name} — ${a.unitName}`,
              unit: inspectBatch.item.unit,
              quantity: a.allocatedQty,
              unitCost: inspectBatch.unitCost,
              voucherRef: a.voucherRef,
            }))}
          />
        </AppModal>
      )}

      {headcountTarget && (
        <HeadcountModal target={headcountTarget} onClose={() => setHeadcountTarget(null)} onSaved={loadAll} />
      )}
    </div>
  );
}

function RollupCard({ title, counts, accent, highlight }: { title: string; counts: HeadcountNumbers; accent: string; highlight?: boolean }) {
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
      <div style={{ fontSize: 11, color: "#6B7280" }}>UG {counts.studentCount} • PG {counts.postgradCount}</div>
    </div>
  );
}