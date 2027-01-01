import { useState, type FormEvent } from "react";
import { Users } from "lucide-react";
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

  const liveTotalStaff =
    (Number(academicStaffCount) || 0) +
    (Number(labAssistantCount) || 0) +
    (Number(adminStaffCount) || 0) +
    (Number(otherEmployeeCount) || 0);

  const liveTotalStudents =
    (Number(studentCount) || 0) + (Number(postgradCount) || 0);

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
          academicStaffCount: Number(academicStaffCount) || 0,
          labAssistantCount: Number(labAssistantCount) || 0,
          adminStaffCount: Number(adminStaffCount) || 0,
          studentCount: Number(studentCount) || 0,
          postgradCount: Number(postgradCount) || 0,
          otherEmployeeCount: Number(otherEmployeeCount) || 0,
        }),
      });
      toast.success(`Saved ${target.code} counts (${liveTotalStaff} staff, ${liveTotalStudents} students).`);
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
      title={`Register Staff & Student Counts — ${target.code}`}
      subtitle={`${target.name} • ${fiscalYearEFY}`}
      accent="#1A73E8"
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} style={{ display: "grid", gap: 14 }}>
        {/* Live Calculated Totals Strip */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10 }}>
          <div style={{ background: "#EFF6FF", border: "1px solid #BFDBFE", borderRadius: 10, padding: "10px 12px", textAlign: "center" }}>
            <div style={{ fontSize: 11, color: "#1E40AF", fontWeight: 700 }}>TOTAL STAFF</div>
            <div className="tabular-num" style={{ fontSize: 22, fontWeight: 800, color: "#0D1B2A" }}>{liveTotalStaff}</div>
          </div>
          <div style={{ background: "#DCFCE7", border: "1px solid #86EFAC", borderRadius: 10, padding: "10px 12px", textAlign: "center" }}>
            <div style={{ fontSize: 11, color: "#14532D", fontWeight: 700 }}>TOTAL STUDENTS</div>
            <div className="tabular-num" style={{ fontSize: 22, fontWeight: 800, color: "#0D1B2A" }}>{liveTotalStudents}</div>
          </div>
          <div style={{ background: "#F9FAFB", border: "1px solid #D1D5DB", borderRadius: 10, padding: "10px 12px", textAlign: "center" }}>
            <div style={{ fontSize: 11, color: "#4F5B67", fontWeight: 700 }}>GRAND TOTAL</div>
            <div className="tabular-num" style={{ fontSize: 22, fontWeight: 800, color: "#1A73E8" }}>{liveTotalStaff + liveTotalStudents}</div>
          </div>
        </div>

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

        <div style={{ background: "#F9FAFB", border: "1px solid #E5E7EB", borderRadius: 10, padding: 14, display: "grid", gap: 10 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: "#374151", display: "flex", alignItems: "center", gap: 6 }}>
            <Users size={14} /> Employees & Staff (Own Level Only)
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(135px, 1fr))", gap: 10 }}>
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
              Other Employees
              <input type="number" min={0} value={otherEmployeeCount} onChange={(e) => setOtherEmployeeCount(e.target.value)} required />
            </label>
          </div>
        </div>

        <div style={{ background: "#F0FDF4", border: "1px solid #BBF7D0", borderRadius: 10, padding: 14, display: "grid", gap: 10 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: "#14532D" }}>Students</div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <label style={{ display: "grid", gap: 4, fontSize: 12, fontWeight: 600 }}>
              Undergraduate Students
              <input type="number" min={0} value={studentCount} onChange={(e) => setStudentCount(e.target.value)} required />
            </label>
            <label style={{ display: "grid", gap: 4, fontSize: 12, fontWeight: 600 }}>
              Postgraduate Students
              <input type="number" min={0} value={postgradCount} onChange={(e) => setPostgradCount(e.target.value)} required />
            </label>
          </div>
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
          <button type="button" onClick={onClose}>Cancel</button>
          <button type="submit" disabled={saving} style={{ background: "#1A73E8", color: "#fff", border: "none", fontWeight: 600 }}>
            {saving ? "Saving..." : "Save Headcount Ledger"}
          </button>
        </div>
      </form>
    </AppModal>
  );
}