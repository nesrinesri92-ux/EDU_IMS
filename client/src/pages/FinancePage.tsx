import { useEffect, useState } from "react";
import { CheckCircle2, ClipboardList } from "lucide-react";
import { apiFetch } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { useModal } from "../context/ModalContext";
import StatusBadge from "../components/StatusBadge";
import ShimmerLoader from "../components/ShimmerLoader";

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
  createdAt: string;
  procurementVerifiedReceiptAt?: string | null;
  adminPaymentRequestedAt?: string | null;
  adminPaymentApprovedAt?: string | null;
  financeTransferredAt?: string | null;
  financeTransferRef: string | null;
  supplier: { id: string; name: string; cityRegion: string | null };
  receipts?: Array<{ id: string; receiptNumber: string }>;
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
  const modal = useModal();
  const canTransfer = user?.role === "FINANCE";

  const [loading, setLoading] = useState(true);
  const [colleges, setColleges] = useState<CollegeBudgetRow[]>([]);
  const [orders, setOrders] = useState<PendingPoRow[]>([]);
  const [transactions, setTransactions] = useState<BudgetTxn[]>([]);
  const [sortOrder, setSortOrder] = useState<"desc" | "asc">("desc");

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
    } finally {
      setLoading(false);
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

  const askAdminApproval = async (po: PendingPoRow) => {
    try {
      await apiFetch(`/api/procurement/orders/${po.id}/finance-ask-admin`, { method: "POST" });
      toast.success(`Asked Admin approval to transfer funds for ${po.poNumber}.`);
      await loadAll();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed");
    }
  };

  const demoTransferFunds = async (po: PendingPoRow) => {
    const linkedCollegeId =
      po.lines.find((l) => l.requestLine?.request.collegeId)?.requestLine?.request.collegeId ??
      colleges[0]?.id ??
      null;
    const res = await modal.prompt({
      title: `Transfer Funds to Procurement — ${po.poNumber}`,
      message: `Admin approved & Storekeeper GRN verified. Transfer ${po.totalCost.toLocaleString()} ETB to Procurement for ${po.supplier.name}.`,
      tone: "primary",
      confirmLabel: "Confirm Transfer to Procurement",
      fields: [
        { name: "note", label: "Transfer Reference Note", defaultValue: "Approved by Admin — funds transferred to Procurement", required: true },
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
      toast.success(`Funds transferred to Procurement (Ref: ${out.transferRef})!`);
      await loadAll();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Transfer failed");
    }
  };

  if (loading) return <ShimmerLoader rows={4} />;

  const pendingFinancePos = orders
    .filter(
      (o) =>
        (o.receipts?.length ?? 0) > 0 &&
        Boolean(o.procurementVerifiedReceiptAt) &&
        !o.financeTransferredAt
    )
    .sort((a, b) =>
      sortOrder === "desc"
        ? new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        : new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    );

  const sortedTransactions = [...transactions].sort((a, b) =>
    sortOrder === "desc"
      ? new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      : new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 16 }}>
        <h2 style={{ margin: 0, display: "flex", alignItems: "center", gap: 8 }}>
          <ClipboardList size={20} color="#1E8449" /> Finance, College Budgets & Post-Delivery Transfers
        </h2>
        <select value={sortOrder} onChange={(e) => setSortOrder(e.target.value as "desc" | "asc")}>
          <option value="desc">Newest First (Date & Time ↓)</option>
          <option value="asc">Oldest First (Date & Time ↑)</option>
        </select>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 14, marginBottom: 24 }}>
        {colleges.map((c) => {
          const remaining = Number(c.allocatedBudget) - Number(c.spentBudget);
          const pctUsed =
            Number(c.allocatedBudget) > 0
              ? Math.min(100, Math.round((Number(c.spentBudget) / Number(c.allocatedBudget)) * 100))
              : 0;
          return (
            <div key={c.id} className="hover-card" style={{ border: "1px solid #E5E7EB", borderTop: "4px solid #1E8449", borderRadius: 10, padding: 16, background: "#F9FAFB" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <strong>{c.code}</strong>
                {canTransfer && (
                  <button onClick={() => allocateBudget(c)} style={{ fontSize: 12, padding: "4px 8px" }}>
                    + Allocate Budget
                  </button>
                )}
              </div>
              <div style={{ fontSize: 13, color: "#4F5B67", marginTop: 2 }}>{c.name}</div>
              <div className="tabular-num" style={{ fontSize: 22, fontWeight: 800, color: remaining < 10000 ? "#E74C3C" : "#0D1B2A", marginTop: 10 }}>
                {remaining.toLocaleString()} ETB <span style={{ fontSize: 12, fontWeight: 500, color: "#6B7280" }}>remaining</span>
              </div>
              <div style={{ fontSize: 12, color: "#6B7280", marginTop: 4 }}>
                Spent: {Number(c.spentBudget).toLocaleString()} / {Number(c.allocatedBudget).toLocaleString()} ETB ({pctUsed}%)
              </div>
              <div style={{ height: 6, background: "#E5E7EB", borderRadius: 999, marginTop: 6, overflow: "hidden" }}>
                <div style={{ width: `${pctUsed}%`, height: "100%", background: pctUsed > 85 ? "#E74C3C" : "#1E8449" }} />
              </div>
            </div>
          );
        })}
      </div>

      <section style={{ marginBottom: 26 }}>
        <h3>Orders Requested by Procurement (1-by-1: Ask Admin → Transfer Funds) ({pendingFinancePos.length})</h3>
        {pendingFinancePos.length === 0 ? (
          <p style={{ color: "#6B7280", fontSize: 14 }}>No arrived orders waiting for Finance right now.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>PO # & Date</th>
                <th>Supplier</th>
                <th>Store GRN</th>
                <th>Amount</th>
                <th>Status</th>
                {canTransfer && <th>Action</th>}
              </tr>
            </thead>
            <tbody>
              {pendingFinancePos.map((po) => (
                <tr key={po.id}>
                  <td>
                    <code className="mono-id">{po.poNumber}</code>
                    <div style={{ fontSize: 11, color: "#6B7280", fontFamily: "var(--font-mono)" }}>{new Date(po.createdAt).toLocaleString()}</div>
                  </td>
                  <td>{po.supplier.name}</td>
                  <td><code>{po.receipts?.[0]?.receiptNumber}</code></td>
                  <td className="tabular-num" style={{ fontWeight: 700 }}>{po.totalCost.toLocaleString()} ETB</td>
                  <td><StatusBadge status={po.status} /></td>
                  {canTransfer && (
                    <td>
                      {!po.adminPaymentRequestedAt && (
                        <button onClick={() => askAdminApproval(po)} style={{ background: "#E67E22", color: "#fff", border: "none" }}>
                          Ask Admin Approval
                        </button>
                      )}
                      {po.adminPaymentRequestedAt && !po.adminPaymentApprovedAt && (
                        <span style={{ fontSize: 12, color: "#713F12", fontWeight: 600 }}>Waiting Admin Approval</span>
                      )}
                      {po.adminPaymentApprovedAt && (
                        <button
                          onClick={() => demoTransferFunds(po)}
                          style={{ background: "#1A73E8", color: "#fff", border: "none", display: "inline-flex", alignItems: "center", gap: 6 }}
                        >
                          <CheckCircle2 size={14} /> Transfer Funds to Procurement
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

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
              <th>Date & Time</th>
            </tr>
          </thead>
          <tbody>
            {sortedTransactions.map((t) => (
              <tr key={t.id}>
                <td><code className="mono-id">{t.transactionNumber}</code></td>
                <td><code>{t.type}</code></td>
                <td>{t.college?.code ?? "University"}</td>
                <td>{t.supplier ? `${t.supplier.name}${t.purchaseOrder ? ` (${t.purchaseOrder.poNumber})` : ""}` : "-"}</td>
                <td className="tabular-num" style={{ fontWeight: 700, color: t.type === "ALLOCATION" || t.type === "REFUND" ? "#1E8449" : "#E74C3C" }}>
                  {t.type === "ALLOCATION" || t.type === "REFUND" ? "+" : "-"}{t.amount.toLocaleString()} ETB
                </td>
                <td>{t.description}</td>
                <td style={{ fontFamily: "var(--font-mono)", fontSize: 12 }}>{new Date(t.createdAt).toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}