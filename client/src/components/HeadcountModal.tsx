import { useState, type FormEvent } from "react";
import { apiFetch } from "../lib/api";
import { useToast } from "../context/ToastContext";
import AppModal from "./AppModal";

export interface HeadcountTarget {
  orgUnitExtensionId?: string;
  collegeId?: string | null;
  departmentId?: string | null;
  unitLevel: "UNIVERSITY" | "COLLEGE" | "DEPARTMENT";
  code: string;
  name: string;
  facilityProfile?: string;
  initialCounts?: {
    academicStaffCount: number;
    labAssistantCount: number;
    adminStaffCount: number;
    studentCount: number;
    postgradCount: number;
    otherEmployeeCount: number;
  };
}

export default function HeadcountModal({
  target,
  fiscalYearEFY = "2019 EFY",
  onClose,
  onSaved,
}: {
  target: HeadcountTarget;
  fiscalYearEFY?: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [facilityProfile, setFacilityProfile] = useState(
    target.facilityProfile || "CLASSROOM_ADMIN"
  );
  const [academicStaffCount, setAcademicStaffCount] = useState(
    String(target.initialCounts?.academicStaffCount ?? 15)
  );
  const [labAssistantCount, setLabAssistantCount] = useState(
    String(target.initialCounts?.labAssistantCount ?? 0)
  );
  const [adminStaffCount, setAdminStaffCount] = useState(
    String(target.initialCounts?.adminStaffCount ?? 3)
  );
  const [studentCount, setStudentCount] = useState(
    String(target.initialCounts?.studentCount ?? 120)
  );
  const [postgradCount, setPostgradCount] = useState(
    String(target.initialCounts?.postgradCount ?? 0)
  );
  const [otherEmployeeCount, setOtherEmployeeCount] = useState(
    String(target.initialCounts?.otherEmployeeCount ?? 0)
  );
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch("/api/distribution/headcounts", {
        method: "POST",
        body: JSON.stringify({
          orgUnitExtensionId: target.orgUnitExtensionId,
          collegeId: target.collegeId ?? null,
          departmentId: target.departmentId ?? null,
          unitLevel: target.unitLevel,
          code: target.code,
          name: target.name,
          facilityProfile,
          fiscalYearEFY,
          semester: 1,
          academicStaffCount: Number(academicStaffCount),
          labAssistantCount: Number(labAssistantCount),
          adminStaffCount: Number(adminStaffCount),
          studentCount: Number(studentCount),
          postgradCount: Number(postgradCount),
          otherEmployeeCount: Number(otherEmployeeCount),
        }),
      });
      toast.success(`Headcount ledger saved for ${target.code} (${fiscalYearEFY}).`);
      onSaved();
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to save headcount");
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppModal
      title={`Headcount Onboarding — ${target.code}`}
      subtitle={`${target.name} • ${fiscalYearEFY}`}
      accent="#1A73E8"
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} style={{ display: "grid", gap: 12 }}>
        <label style={{ display: "grid", gap: 4, fontSize: 13, fontWeight: 600 }}>
          Facility Profile
          <select value={facilityProfile} onChange={(e) => setFacilityProfile(e.target.value)}>
            <option value="CLASSROOM_ADMIN">CLASSROOM_ADMIN</option>
            <option value="MEDIA_LAB">MEDIA_LAB</option>
            <option value="CLINICAL_LAB">CLINICAL_LAB</option>
            <option value="CLINICAL_PG">CLINICAL_PG</option>
            <option value="CLINICAL_FIELD">CLINICAL_FIELD</option>
            <option value="LAB_INTENSIVE">LAB_INTENSIVE</option>
            <option value="WORKSHOP_LAB">WORKSHOP_LAB</option>
            <option value="LAB_CLASSROOM">LAB_CLASSROOM</option>
            <option value="COMPUTER_LAB">COMPUTER_LAB</option>
            <option value="CENTRAL_ADMIN">CENTRAL_ADMIN</option>
          </select>
        </label>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10 }}>
          <label style={{ display: "grid", gap: 4, fontSize: 12, fontWeight: 600 }}>
            Academic Staff
            <input type="number" min={0} value={academicStaffCount} onChange={(e) => setAcademicStaffCount(e.target.value)} required />
          </label>
          <label style={{ display: "grid", gap: 4, fontSize: 12, fontWeight: 600 }}>
            Lab Assistants
            <input type="number" min={0} value={labAssistantCount} onChange={(e) => setLabAssistantCount(e.target.value)} required />
          </label>
          <label style={{ display: "grid", gap: 4, fontSize: 12, fontWeight: 600 }}>
            Admin Staff
            <input type="number" min={0} value={adminStaffCount} onChange={(e) => setAdminStaffCount(e.target.value)} required />
          </label>
          <label style={{ display: "grid", gap: 4, fontSize: 12, fontWeight: 600 }}>
            Undergrad Students
            <input type="number" min={0} value={studentCount} onChange={(e) => setStudentCount(e.target.value)} required />
          </label>
          <label style={{ display: "grid", gap: 4, fontSize: 12, fontWeight: 600 }}>
            Postgrad Students
            <input type="number" min={0} value={postgradCount} onChange={(e) => setPostgradCount(e.target.value)} required />
          </label>
          <label style={{ display: "grid", gap: 4, fontSize: 12, fontWeight: 600 }}>
            Other Employees
            <input type="number" min={0} value={otherEmployeeCount} onChange={(e) => setOtherEmployeeCount(e.target.value)} required />
          </label>
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 6 }}>
          <button type="button" onClick={onClose}>Skip / Cancel</button>
          <button type="submit" disabled={saving} style={{ background: "#1A73E8", color: "#fff", border: "none", fontWeight: 600 }}>
            {saving ? "Saving..." : "Save Headcount Ledger"}
          </button>
        </div>
      </form>
    </AppModal>
  );
}