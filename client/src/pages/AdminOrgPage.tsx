import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { Building2 } from "lucide-react";
import { apiFetch, uploadImageFile } from "../lib/api";
import { useToast } from "../context/ToastContext";
import type { CollegeWithDepts } from "../types";

interface BudgetTransactionRow {
  id: string;
  type: string;
  amount: number | string;
  description?: string | null;
  createdAt: string;
  college?: { code?: string; name?: string } | null;
  supplier?: { name?: string } | null;
  purchaseOrder?: { poNumber?: string } | null;
  request?: { requestNumber?: string } | null;
  createdBy?: { fullName?: string } | null;
}

export default function AdminOrgPage({ onBrandingChanged }: { onBrandingChanged?: () => void }) {
  const toast = useToast();
  const [colleges, setColleges] = useState<CollegeWithDepts[]>([]);
  const [transactions, setTransactions] = useState<BudgetTransactionRow[]>([]);
  const [universityName, setUniversityName] = useState("University Inventory System");
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const load = async () => {
    const [cRes, bRes, tRes] = await Promise.all([
      apiFetch<{ colleges: CollegeWithDepts[] }>("/api/org/colleges"),
      apiFetch<{ universityName: string; logoUrl: string | null }>("/api/auth/branding"),
      apiFetch<{ transactions: BudgetTransactionRow[] }>("/api/org/budget-transactions"),
    ]);
    setColleges(cRes.colleges);
    setUniversityName(bRes.universityName);
    setLogoUrl(bRes.logoUrl);
    setTransactions(tRes.transactions ?? []);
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
      await apiFetch("/api/org/branding", {
        method: "PATCH",
        body: JSON.stringify({ universityName, logoUrl }),
      });
      toast.success("University branding saved.");
      onBrandingChanged?.();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to save branding");
    }
  };

  const renameCollege = async (c: CollegeWithDepts) => {
    const name = window.prompt("New College Name:", c.name);
    if (!name || name === c.name) return;
    try {
      await apiFetch(`/api/org/colleges/${c.id}`, { method: "PATCH", body: JSON.stringify({ name }) });
      toast.success("College updated.");
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Update failed");
    }
  };

  // Allocate additional budget to a college
  const allocateBudget = async (c: CollegeWithDepts) => {
    const amountStr = window.prompt(`Amount (ETB) to allocate to ${c.code} — ${c.name}:`);
    if (!amountStr) return;
    const amount = Number(amountStr);
    if (Number.isNaN(amount) || amount <= 0) {
      toast.error("Enter a valid positive amount.");
      return;
    }
    const description = window.prompt("Allocation note / reference (optional):") ?? undefined;
    try {
      await apiFetch(`/api/org/colleges/${c.id}/budget`, {
        method: "POST",
        body: JSON.stringify({ amount, description: description || undefined }),
      });
      toast.success(`Allocated ${amount.toLocaleString()} ETB to ${c.code}.`);
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to allocate budget");
    }
  };

  const addDepartment = async (collegeId: string) => {
    const code = window.prompt("Department Code (e.g., BIO):");
    if (!code) return;
    const name = window.prompt("Department Name (e.g., Biology):");
    if (!name) return;
    try {
      await apiFetch("/api/org/departments", { method: "POST", body: JSON.stringify({ collegeId, code, name }) });
      toast.success("Department added.");
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to add department");
    }
  };

  return (
    <div>
      <h2 style={{ marginTop: 0 }}>University Branding, Colleges & Departments</h2>

      <form onSubmit={saveBranding} style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 10, padding: 16, marginBottom: 22, display: "grid", gap: 12 }}>
        <div style={{ fontWeight: 600 }}>University Logo & Display Name</div>
        <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
          {logoUrl ? (
            <img src={logoUrl} alt="University Logo" style={{ width: 56, height: 56, objectFit: "contain", borderRadius: 8, background: "#fff", border: "1px solid #cbd5e1", padding: 4 }} />
          ) : (
            <div style={{ width: 56, height: 56, borderRadius: 8, background: "#e2e8f0", display: "grid", placeItems: "center", color: "#475569" }}>
              <Building2 size={24} />
            </div>
          )}
          <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleLogoUpload} disabled={uploading} />
          {logoUrl && (
            <button type="button" onClick={() => setLogoUrl(null)}>Remove Logo</button>
          )}
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <input value={universityName} onChange={(e) => setUniversityName(e.target.value)} required style={{ flex: 1, minWidth: 240 }} />
          <button type="submit" disabled={uploading} style={{ background: "#1d4ed8", color: "#fff", border: "none" }}>
            Save Branding
          </button>
        </div>
      </form>
 
      <div style={{ display: "grid", gap: 16 }}>
        {colleges.map((c) => {
          // Compute college budget figures and remaining balance
          const allocatedBudget = Number(c.allocatedBudget ?? 0);
          const spentBudget = Number(c.spentBudget ?? 0);
          const remainingBudget = allocatedBudget - spentBudget;

          return (
            <div key={c.id} style={{ border: "1px solid #e2e8f0", borderRadius: 10, padding: 16 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                <h3 style={{ margin: 0 }}>{c.code} — {c.name}</h3>
                <div style={{ display: "flex", gap: 8 }}>
                  <button onClick={() => allocateBudget(c)} style={{ background: "#15803d", color: "#fff", border: "none" }}>
                    + Allocate Budget
                  </button>
                  <button onClick={() => renameCollege(c)}>Rename College</button>
                  <button onClick={() => addDepartment(c.id)}>+ Add Department</button>
                </div>
              </div>

              <div style={{ display: "flex", gap: 18, flexWrap: "wrap", marginTop: 10, fontSize: 13, color: "#334155" }}>
                <span>Allocated: <strong>{allocatedBudget.toLocaleString()} ETB</strong></span>
                <span>Spent: <strong>{spentBudget.toLocaleString()} ETB</strong></span>
                <span>
                  Remaining:{" "}
                  <strong style={{ color: remainingBudget < 0 ? "#b91c1c" : "#15803d" }}>
                    {remainingBudget.toLocaleString()} ETB
                  </strong>
                </span>
              </div>

              <ul style={{ marginTop: 12, marginBottom: 0 }}>
                {c.departments.map((d) => (
                  <li key={d.id}><strong>{d.code}</strong> — {d.name}</li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>

      {/* Budget & Supplier Transactions Table */}
      <div style={{ marginTop: 28 }}>
        <h3 style={{ marginBottom: 10 }}>Budget & Supplier Transactions</h3>
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Type</th>
              <th>College / Supplier</th>
              <th>Reference</th>
              <th>Description</th>
              <th>Amount</th>
            </tr>
          </thead>
          <tbody>
            {transactions.map((t) => (
              <tr key={t.id}>
                <td>{new Date(t.createdAt).toLocaleDateString()}</td>
                <td><code>{t.type}</code></td>
                <td>{t.college?.code ? `${t.college.code} — ${t.college.name ?? ""}` : t.supplier?.name ?? "-"}</td>
                <td>{t.purchaseOrder?.poNumber || t.request?.requestNumber || "-"}</td>
                <td>{t.description || "-"}</td>
                <td>{Number(t.amount).toLocaleString()} ETB</td>
              </tr>
            ))}
            {transactions.length === 0 && (
              <tr>
                <td colSpan={6} style={{ color: "#64748b" }}>No budget or supplier transactions recorded yet.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}