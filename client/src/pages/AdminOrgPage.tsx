import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { Building2 } from "lucide-react";
import { apiFetch, uploadImageFile } from "../lib/api";
import { useToast } from "../context/ToastContext";
import { useModal } from "../context/ModalContext";
import ShimmerLoader from "../components/ShimmerLoader";
import type { CollegeWithDepts } from "../types";
import HeadcountModal, { type HeadcountTarget } from "../components/HeadcountModal";

export default function AdminOrgPage({ onBrandingChanged }: { onBrandingChanged?: () => void }) {
  const toast = useToast();
  const modal = useModal();
  const [loading, setLoading] = useState(true);
  const [colleges, setColleges] = useState<CollegeWithDepts[]>([]);
  const [universityName, setUniversityName] = useState("Ethiopian Defence University");
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
const [onboardTarget, setOnboardTarget] = useState<HeadcountTarget | null>(null);
  const load = async () => {
    try {
      const [cRes, bRes] = await Promise.all([
        apiFetch<{ colleges: CollegeWithDepts[] }>("/api/org/colleges"),
        apiFetch<{ universityName: string; logoUrl: string | null }>("/api/auth/branding"),
      ]);
      setColleges(cRes.colleges);
      setUniversityName(bRes.universityName);
      setLogoUrl(bRes.logoUrl);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to load organization");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleLogoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadImageFile("branding", file);
      setLogoUrl(url);
      toast.success("Logo uploaded! Click Save Branding to apply.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Logo upload failed");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const saveBranding = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch("/api/org/branding", { method: "PATCH", body: JSON.stringify({ universityName, logoUrl }) });
      toast.success("University branding saved.");
      onBrandingChanged?.();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to save branding");
    }
  };

  const renameCollege = async (c: CollegeWithDepts) => {
    const res = await modal.prompt({
      title: `Rename College (${c.code})`,
      confirmLabel: "Save Name",
      fields: [{ name: "name", label: "College Name", defaultValue: c.name, required: true, minLength: 2 }],
    });
    if (!res || res.name === c.name) return;
    try {
      await apiFetch(`/api/org/colleges/${c.id}`, { method: "PATCH", body: JSON.stringify({ name: res.name }) });
      toast.success("College updated.");
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Update failed");
    }
  };

  const addDepartment = async (c: CollegeWithDepts) => {
    const res = await modal.prompt({
      title: `Add Department to ${c.code}`,
      tone: "success",
      confirmLabel: "Add Department",
      fields: [
        { name: "code", label: "Department Code", required: true, minLength: 2 },
        { name: "name", label: "Department Name", required: true, minLength: 2 },
      ],
    });
    if (!res) return;
    try {
      const resDept = await apiFetch<{ department: { id: number; code: string; name: string } }>("/api/org/departments", {
        method: "POST",
        body: JSON.stringify({ collegeId: c.id, code: res.code, name: res.name }),
      });
      toast.success(`Department "${res.name}" added.`);
      setOnboardTarget({
        unitLevel: "DEPARTMENT",
        collegeId: c.id,
        departmentId: String(resDept.department.id),
        code: resDept.department.code,
        name: resDept.department.name,
      });
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to add department");
    }
  };

  if (loading) return <ShimmerLoader rows={3} />;

  return (
    <div>
      <h2 style={{ marginTop: 0 }}>University Branding, Colleges & Departments</h2>

      <form onSubmit={saveBranding} style={{ background: "#F9FAFB", border: "1px solid #E5E7EB", borderRadius: 10, padding: 16, marginBottom: 22, display: "grid", gap: 12 }}>
        <div style={{ fontWeight: 600 }}>University Logo & Display Name</div>
        <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
          {logoUrl ? (
            <img src={logoUrl} alt="University Logo" style={{ width: 56, height: 56, objectFit: "contain", borderRadius: 8, background: "#fff", border: "1px solid #D1D5DB", padding: 4 }} />
          ) : (
            <div style={{ width: 56, height: 56, borderRadius: 8, background: "#E5E7EB", display: "grid", placeItems: "center", color: "#4F5B67" }}>
              <Building2 size={24} />
            </div>
          )}
          <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleLogoUpload} disabled={uploading} />
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <input value={universityName} onChange={(e) => setUniversityName(e.target.value)} required style={{ flex: 1, minWidth: 240 }} />
          <button type="submit" disabled={uploading} style={{ background: "#1A73E8", color: "#fff", border: "none" }}>
            Save Branding
          </button>
        </div>
      </form>
  
      <div style={{ display: "grid", gap: 16 }}>
        {colleges.map((c) => (
          <div key={c.id} className="hover-card" style={{ border: "1px solid #E5E7EB", borderRadius: 10, padding: 16, background: "#fff" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
              <h3 style={{ margin: 0 }}>{c.code} — {c.name}</h3>
              <div style={{ display: "flex", gap: 8 }}>
                <button onClick={() => renameCollege(c)}>Rename College</button>
                <button onClick={() => addDepartment(c)} style={{ background: "#1E8449", color: "#fff", border: "none" }}>+ Add Department</button>
              </div>
            </div>
            <ul style={{ marginTop: 12, marginBottom: 0 }}>
              {c.departments.map((d) => (
                <li key={d.id}><code className="mono-id">{d.code}</code> — {d.name}</li>
                
              ))}
            </ul>
            {onboardTarget && <HeadcountModal target={onboardTarget} onClose={() => setOnboardTarget(null)} onSaved={load} />}
          </div>
        ))}
      </div>
    </div>
  );
}
