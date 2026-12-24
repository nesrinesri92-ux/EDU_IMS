import { useEffect, useState } from "react";
import { CheckCircle2, ClipboardList } from "lucide-react";
import { apiFetch } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import StatusBadge from "../components/StatusBadge";
import {useModal}from "../context/ModalContext";
interface CollegeBudgetRow {
  id: string;
  code: string;
  name: string;
  allocatedBudget: number;
  spentBudget: number;
}

interface PendingPoRow {
  id: string;
  poNumber: string;
  status: string;
  totalCost: number;
  financeTransferRef: string | null;
  supplier: { id: string; name: string; cityRegion: string | null };
  lines: Array<{
    id: string;
    quantityOrdered: number;
    item: { name: string; unit: string };
    requestLine: { request: { requestNumber: string; collegeId: string } } | null;
  }>;
}

interface BudgetTxn {
  id: string;
  transactionNumber: string;
  type: string;
  amount: number;
  description: string;
  createdAt: string;
  college: { code: string; name: string } | null;
  supplier: { name: string } | null;
  purchaseOrder: { poNumber: string } | null;
}

export default function FinancePage() {
  const { user } = useAuth();
  const toast = useToast();
  const canTransfer = user?.role === "FINANCE";

  const [colleges, setColleges] = useState<CollegeBudgetRow[]>([]);
  const [orders, setOrders] = useState<PendingPoRow[]>([]);
  const [transactions, setTransactions] = useState<BudgetTxn[]>([]);
 const modal = useModal();
  const loadAll = async () => {
    try {
      const [cRes, oRes, tRes] = await Promise.all([
        apiFetch<{ colleges: CollegeBudgetRow[] }>("/api/org/colleges"),
        apiFetch<{ orders: PendingPoRow[] }>("/api/procurement/orders"),
        apiFetch<{ transactions: BudgetTxn[] }>("/api/org/budget-transactions"),
      ]);
      setColleges(cRes.colleges);
      setOrders(oRes.orders);
      setTransactions(tRes.transactions);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to load finance data");
    }
  };

  useEffect(() => {
    loadAll();
  }, []);
const allocateBudget = async (col: CollegeBudgetRow) => {
  const res = await modal.prompt({
    title: `Allocate Budget — ${col.code}`,
    message: `Add funds to ${col.name}.`,
    tone: "success",
    confirmLabel: "Allocate Funds",
    fields: [
      { name: "amount", label: "Amount (ETB)", type: "number", defaultValue: "100000", required: true },
      { name: "description", label: "Allocation Note", defaultValue: `Budget allocation for ${col.code}`, required: true },
    ],
  });
  if (!res) return;
  try {
    await apiFetch(`/api/org/colleges/${col.id}/budget`, {
      method: "POST",
      body: JSON.stringify({ amount: Number(res.amount), description: res.description }),
    });
    toast.success(`Allocated ${Number(res.amount).toLocaleString()} ETB to ${col.code}.`);
    await loadAll();
  } catch (error) {
    toast.error(error instanceof Error ? error.message : "Budget allocation failed");
  }
};

const demoTransferFunds = async (po: PendingPoRow) => {
  const linkedCollegeId =
    po.lines.find((l) => l.requestLine?.request.collegeId)?.requestLine?.request.collegeId ??
    colleges[0]?.id ??
    null;
  const res = await modal.prompt({
    title: `Transfer Funds (Demo) — ${po.poNumber}`,
    message: `Transfer ${po.totalCost.toLocaleString()} ETB to Procurement for ${po.supplier.name}.`,
    tone: "primary",
    confirmLabel: "Confirm Transfer to Procurement",
    fields: [
      { name: "note", label: "Transfer Reference Note", defaultValue: "Approved and transferred via University Finance", required: true },
    ],
  });
  if (!res) return;

  try {
    const out = await apiFetch<{ transferRef: string }>(
      `/api/procurement/orders/${po.id}/finance-transfer`,
      {
        method: "POST",
        body: JSON.stringify({ collegeId: linkedCollegeId, note: res.note }),
      }
    );
    toast.success(`Funds transferred (Ref: ${out.transferRef})!`);
    await loadAll();
  } catch (error) {
    toast.error(error instanceof Error ? error.message : "Transfer failed");
  }
};

  const pendingFinancePos = orders.filter((o) => o.status === "PENDING_FINANCE" || o.status === "DRAFT");

  return (
    <div>
      <h2 style={{ marginTop: 0, display: "flex", alignItems: "center", gap: 8 }}>
        <ClipboardList size={20} color="#15803d" /> Finance, College Budgets & Supplier Transfers
      </h2>

      {/* 1. 3-College Budget Cards */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 14, marginBottom: 24 }}>
        {colleges.map((c) => {
          const remaining = Number(c.allocatedBudget) - Number(c.spentBudget);
          const pctUsed = Number(c.allocatedBudget) > 0
            ? Math.min(100, Math.round((Number(c.spentBudget) / Number(c.allocatedBudget)) * 100))
            : 0;
          return (
            <div key={c.id} style={{ border: "1px solid #e2e8f0", borderTop: "4px solid #16a34a", borderRadius: 10, padding: 16, background: "#f8fafc" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <strong>{c.code}</strong>
                {canTransfer && (
                  <button onClick={() => allocateBudget(c)} style={{ fontSize: 12, padding: "4px 8px" }}>
                    + Allocate Budget
                  </button>
                )}
              </div>
              <div style={{ fontSize: 13, color: "#475569", marginTop: 2 }}>{c.name}</div>
              <div style={{ fontSize: 22, fontWeight: 800, color: remaining < 10000 ? "#b91c1c" : "#0f172a", marginTop: 10 }}>
                {remaining.toLocaleString()} ETB <span style={{ fontSize: 12, fontWeight: 500, color: "#64748b" }}>remaining</span>
              </div>
              <div style={{ fontSize: 12, color: "#64748b", marginTop: 4 }}>
                Spent: {Number(c.spentBudget).toLocaleString()} / {Number(c.allocatedBudget).toLocaleString()} ETB ({pctUsed}%)
              </div>
              <div style={{ height: 6, background: "#e2e8f0", borderRadius: 999, marginTop: 6, overflow: "hidden" }}>
                <div style={{ width: `${pctUsed}%`, height: "100%", background: pctUsed > 85 ? "#dc2626" : "#16a34a" }} />
              </div>
            </div>
          );
        })}
      </div>

      {/* 2. Pending Finance Transfers */}
      <section style={{ marginBottom: 26 }}>
        <h3>Purchase Orders Awaiting Finance Transfer ({pendingFinancePos.length})</h3>
        {pendingFinancePos.length === 0 ? (
          <p style={{ color: "#64748b", fontSize: 14 }}>All submitted Purchase Orders have been funded.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>PO #</th>
                <th>Supplier</th>
                <th>Items</th>
                <th>Amount</th>
                <th>Status</th>
                {canTransfer && <th>Demo Action</th>}
              </tr>
            </thead>
            <tbody>
              {pendingFinancePos.map((po) => (
                <tr key={po.id}>
                  <td style={{ fontWeight: 700 }}>{po.poNumber}</td>
                  <td>{po.supplier.name}</td>
                  <td>{po.lines.map((l) => `${l.item.name} × ${l.quantityOrdered}`).join(", ")}</td>
                  <td style={{ fontWeight: 700 }}>{po.totalCost.toLocaleString()} ETB</td>
                  <td><StatusBadge status={po.status} /></td>
                  {canTransfer && (
                    <td>
                      <button
                        onClick={() => demoTransferFunds(po)}
                        style={{ background: "#15803d", color: "#fff", border: "none", display: "inline-flex", alignItems: "center", gap: 6 }}
                      >
                        <CheckCircle2 size={14} /> Transfer Funds (Demo)
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {/* 3. Budget & Supplier Transaction Ledger */}
      <section>
        <h3>College & Supplier Transaction Ledger</h3>
        <table>
          <thead>
            <tr>
              <th>Txn #</th>
              <th>Type</th>
              <th>College</th>
              <th>Supplier / PO</th>
              <th>Amount</th>
              <th>Description</th>
              <th>Date</th>
            </tr>
          </thead>
          <tbody>
            {transactions.map((t) => (
              <tr key={t.id}>
                <td><code>{t.transactionNumber}</code></td>
                <td><code>{t.type}</code></td>
                <td>{t.college?.code ?? "University"}</td>
                <td>{t.supplier ? `${t.supplier.name}${t.purchaseOrder ? ` (${t.purchaseOrder.poNumber})` : ""}` : "-"}</td>
                <td style={{ fontWeight: 700, color: t.type === "ALLOCATION" || t.type === "REFUND" ? "#15803d" : "#b91c1c" }}>
                  {t.type === "ALLOCATION" || t.type === "REFUND" ? "+" : "-"}{t.amount.toLocaleString()} ETB
                </td>
                <td>{t.description}</td>
                <td>{new Date(t.createdAt).toLocaleDateString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}