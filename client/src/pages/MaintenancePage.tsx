import { useEffect, useState, type FormEvent } from "react";
import { Wrench, Plus } from "lucide-react";
import { apiFetch } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { useModal } from "../context/ModalContext";
import StatusBadge from "../components/StatusBadge";
import AppModal from "../components/AppModal";
import ShimmerLoader from "../components/ShimmerLoader";
import type { AssetRecord, ItemRecord } from "../types";

interface MaintenanceRow {
  id: string;
  recordNumber: string;
  category: "SERVICE_CARE" | "GARAGE_MAINTENANCE" | "REPAIR" | "INSPECTION";
  status: "RECEIVED" | "IN_REPAIR" | "FIXED" | "RETURNED" | "CANCELLED";
  vehicleOrUnitLabel: string | null;
  odometerOrHours: string | null;
  issueDescription: string;
  actionTaken: string | null;
  cost: number;
  performedByName: string | null;
  responsiblePersonName?: string | null;
  intakeDate?: string;
  returnedToName?: string | null;
  serviceDate: string;
  nextServiceDate: string | null;
  item: { id: string; sku: string; name: string } | null;
  asset: { id: string; assetTag: string; serialNumber: string; status: string } | null;
  loggedBy: { fullName: string };
}

export default function MaintenancePage() {
  const { user } = useAuth();
  const toast = useToast();
  const modal = useModal();
  const canEdit = ["STORE_KEEPER", "PROCUREMENT"].includes(user?.role ?? "");

  const [loading, setLoading] = useState(true);
  const [records, setRecords] = useState<MaintenanceRow[]>([]);
  const [items, setItems] = useState<ItemRecord[]>([]);
  const [assets, setAssets] = useState<AssetRecord[]>([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [showAddModal, setShowAddModal] = useState(false);

  const [category, setCategory] = useState<MaintenanceRow["category"]>("SERVICE_CARE");
  const [itemId, setItemId] = useState("");
  const [assetId, setAssetId] = useState("");
  const [vehicleOrUnitLabel, setVehicleOrUnitLabel] = useState("");
  const [odometerOrHours, setOdometerOrHours] = useState("");
  const [responsiblePersonName, setResponsiblePersonName] = useState("");
  const [intakeDate, setIntakeDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [issueDescription, setIssueDescription] = useState("");
  const [performedByName, setPerformedByName] = useState("");
  const [cost, setCost] = useState("0");
  const [nextServiceDate, setNextServiceDate] = useState("");
  const [setAssetMaintenance, setSetAssetMaintenance] = useState(false);

  const loadAll = async () => {
    try {
      const q = statusFilter ? `?status=${statusFilter}` : "";
      const [mRes, iRes, aRes] = await Promise.all([
        apiFetch<{ records: MaintenanceRow[] }>(`/api/maintenance${q}`),
        apiFetch<{ items: ItemRecord[] }>("/api/items"),
        apiFetch<{ assets: AssetRecord[] }>("/api/assets"),
      ]);
      setRecords(mRes.records);
      setItems(iRes.items);
      setAssets(aRes.assets);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to load maintenance logs");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [statusFilter]);

  const createEntry = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch("/api/maintenance", {
        method: "POST",
        body: JSON.stringify({
          category,
          itemId: itemId || null,
          assetId: assetId || null,
          vehicleOrUnitLabel: vehicleOrUnitLabel || undefined,
          odometerOrHours: odometerOrHours || undefined,
          responsiblePersonName: responsiblePersonName || undefined,
          intakeDate: intakeDate || undefined,
          issueDescription,
          performedByName: performedByName || undefined,
          cost: Number(cost),
          nextServiceDate: nextServiceDate || undefined,
          setAssetMaintenance,
        }),
      });
      toast.success("Maintenance reception entry logged.");
      setIssueDescription("");
      setVehicleOrUnitLabel("");
      setOdometerOrHours("");
      setResponsiblePersonName("");
      setPerformedByName("");
      setCost("0");
      setNextServiceDate("");
      setShowAddModal(false);
      await loadAll();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to save record");
    }
  };

  const updateStatus = async (row: MaintenanceRow, status: MaintenanceRow["status"]) => {
    let actionTaken: string | undefined;
    let restoreAssetAvailable = false;

    if (status === "FIXED" || status === "RETURNED") {
      const res = await modal.prompt({
        title: `${status === "FIXED" ? "Mark Fixed" : "Return to Responsible Person"} — ${row.recordNumber}`,
        tone: "success",
        confirmLabel: status === "FIXED" ? "Mark Fixed" : "Confirm Return",
        fields: [
          {
            name: "actionTaken",
            label: "Work / Repair Summary",
            type: "textarea",
            defaultValue: row.actionTaken || "Serviced, tested, and verified working",
            required: true,
          },
        ],
      });
      if (!res) return;
      actionTaken = res.actionTaken;

      if (status === "RETURNED" && row.asset?.status === "MAINTENANCE") {
        restoreAssetAvailable = await modal.confirm({
          title: "Restore Asset Status?",
          message: `Mark ${row.asset.assetTag} as AVAILABLE back in Central Store?`,
          confirmLabel: "Restore Available",
          tone: "success",
        });
      }
    }

    try {
      await apiFetch(`/api/maintenance/${row.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status, actionTaken, restoreAssetAvailable }),
      });
      toast.success(`Updated ${row.recordNumber} → ${status}`);
      await loadAll();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Update failed");
    }
  };

  if (loading) return <ShimmerLoader rows={4} />;

  const totalCost = records.reduce((s, r) => s + r.cost, 0);

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 16 }}>
        <h2 style={{ margin: 0, display: "flex", alignItems: "center", gap: 8 }}>
          <Wrench size={20} color="#E67E22" /> Maintenance Reception & Garage Care
        </h2>
        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <span style={{ fontSize: 13, color: "#4F5B67" }}>
            Total Upkeep: <strong className="tabular-num">{totalCost.toLocaleString()} ETB</strong>
          </span>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">All Statuses</option>
            <option value="RECEIVED">RECEIVED</option>
            <option value="IN_REPAIR">IN_REPAIR</option>
            <option value="FIXED">FIXED</option>
            <option value="RETURNED">RETURNED</option>
          </select>
          {canEdit && (
            <button
              onClick={() => setShowAddModal(true)}
              style={{ background: "#E67E22", color: "#fff", border: "none", display: "inline-flex", alignItems: "center", gap: 5 }}
            >
              <Plus size={15} /> Log Maintenance
            </button>
          )}
        </div>
      </div>

      <table>
        <thead>
          <tr>
            <th>Record #</th>
            <th>Category</th>
            <th>Item / Garage Unit</th>
            <th>Responsible Person</th>
            <th>Issue & Repair Summary</th>
            <th>Cost</th>
            <th>Status</th>
            {canEdit && <th>Actions</th>}
          </tr>
        </thead>
        <tbody>
          {records.map((r) => (
            <tr key={r.id}>
              <td><code className="mono-id">{r.recordNumber}</code></td>
              <td><code>{r.category}</code></td>
              <td>
                {r.asset ? `${r.asset.assetTag} (${r.item?.name})` : r.item?.name || r.vehicleOrUnitLabel}
                {r.odometerOrHours && <div style={{ fontSize: 12, color: "#6B7280" }}>{r.odometerOrHours}</div>}
              </td>
              <td>{r.responsiblePersonName || r.loggedBy.fullName}</td>
              <td>
                <div>{r.issueDescription}</div>
                {r.actionTaken && <div style={{ fontSize: 12, color: "#1E8449" }}>Done: {r.actionTaken}</div>}
              </td>
              <td className="tabular-num">{r.cost.toLocaleString()} ETB</td>
              <td><StatusBadge status={r.status} /></td>
              {canEdit && (
                <td>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    {r.status === "RECEIVED" && (
                      <button onClick={() => updateStatus(r, "IN_REPAIR")}>Start Repair</button>
                    )}
                    {(r.status === "RECEIVED" || r.status === "IN_REPAIR") && (
                      <button onClick={() => updateStatus(r, "FIXED")} style={{ background: "#1ABC9C", color: "#fff", border: "none" }}>
                        Mark Fixed
                      </button>
                    )}
                    {r.status === "FIXED" && (
                      <button onClick={() => updateStatus(r, "RETURNED")} style={{ background: "#1E8449", color: "#fff", border: "none" }}>
                        Return
                      </button>
                    )}
                  </div>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>

      {/* Log Maintenance Popup Modal */}
      {showAddModal && (
        <AppModal
          title="Log Maintenance Reception / Garage Entry"
          subtitle="Record material received for repair, responsible person & intake date"
          accent="#E67E22"
          onClose={() => setShowAddModal(false)}
        >
          <form onSubmit={createEntry} style={{ display: "grid", gap: 12 }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: 10 }}>
              <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
                Category
                <select value={category} onChange={(e) => setCategory(e.target.value as MaintenanceRow["category"])}>
                  <option value="SERVICE_CARE">Service Care</option>
                  <option value="GARAGE_MAINTENANCE">Garage / Vehicle Maintenance</option>
                  <option value="REPAIR">Equipment Repair</option>
                  <option value="INSPECTION">Periodic Inspection</option>
                </select>
              </label>

              <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
                Linked Item (optional)
                <select value={itemId} onChange={(e) => setItemId(e.target.value)}>
                  <option value="">-- Select Item --</option>
                  {items.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
                </select>
              </label>

              <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
                Linked Asset Serial (optional)
                <select value={assetId} onChange={(e) => setAssetId(e.target.value)}>
                  <option value="">-- Select Asset --</option>
                  {assets.map((a) => <option key={a.id} value={a.id}>{a.assetTag} ({a.item.name})</option>)}
                </select>
              </label>

              <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
                Garage Vehicle / Unit Label
                <input placeholder="e.g. University Bus #02" value={vehicleOrUnitLabel} onChange={(e) => setVehicleOrUnitLabel(e.target.value)} />
              </label>

              <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
                Responsible Person
                <input placeholder="Who handed it over" value={responsiblePersonName} onChange={(e) => setResponsiblePersonName(e.target.value)} />
              </label>

              <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
                Intake Date
                <input type="date" value={intakeDate} onChange={(e) => setIntakeDate(e.target.value)} />
              </label>

              <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
                Odometer / Runtime Hrs
                <input placeholder="e.g. 84,210 km" value={odometerOrHours} onChange={(e) => setOdometerOrHours(e.target.value)} />
              </label>

              <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
                Technician / Garage
                <input placeholder="Workshop / Garage" value={performedByName} onChange={(e) => setPerformedByName(e.target.value)} />
              </label>

              <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
                Estimated Cost (ETB)
                <input type="number" min={0} step="0.01" value={cost} onChange={(e) => setCost(e.target.value)} />
              </label>

              <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
                Next Service Date
                <input type="date" value={nextServiceDate} onChange={(e) => setNextServiceDate(e.target.value)} />
              </label>
            </div>

            <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
              Issue / Service Work Needed
              <textarea rows={2} placeholder="Describe the fault or service needed..." value={issueDescription} onChange={(e) => setIssueDescription(e.target.value)} required minLength={3} />
            </label>

            {assetId && (
              <label style={{ fontSize: 13, display: "inline-flex", alignItems: "center", gap: 6 }}>
                <input type="checkbox" checked={setAssetMaintenance} onChange={(e) => setSetAssetMaintenance(e.target.checked)} />
                Mark Asset as MAINTENANCE (deduct from available store count)
              </label>
            )}

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <button type="button" onClick={() => setShowAddModal(false)}>Cancel</button>
              <button type="submit" style={{ background: "#E67E22", color: "#fff", border: "none" }}>
                Save Reception Entry
              </button>
            </div>
          </form>
        </AppModal>
      )}
    </div>
  );
}