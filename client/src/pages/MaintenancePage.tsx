import { useEffect, useState, type FormEvent } from "react";
import { Wrench } from "lucide-react";
import { apiFetch } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import StatusBadge from "../components/StatusBadge";
import type { AssetRecord, ItemRecord } from "../types";

interface MaintenanceRow {
  id: string;
  recordNumber: string;
  category: "SERVICE_CARE" | "GARAGE_MAINTENANCE" | "REPAIR" | "INSPECTION";
  status: "RECEIVED" | "IN_REPAIR" | "FIXED" | "RETURNED" | "CANCELLED";
  vehicleOrUnitLabel: string | null;
  odometerOrHours: string | null;
  responsiblePersonName: string | null;
  intakeDate: string | null;
  returnedAt: string | null;
  returnedToName: string | null;
  issueDescription: string;
  actionTaken: string | null;
  cost: number;
  performedByName: string | null;
  serviceDate: string;
  nextServiceDate: string | null;
  item: { id: string; sku: string; name: string } | null;
  asset: { id: string; assetTag: string; serialNumber: string; status: string } | null;
  loggedBy: { fullName: string };
}

export default function MaintenancePage() {
  const { user } = useAuth();
  const toast = useToast();
  const canEdit = ["ADMIN", "STORE_KEEPER", "PROCUREMENT"].includes(user?.role ?? "");

  const [records, setRecords] = useState<MaintenanceRow[]>([]);
  const [items, setItems] = useState<ItemRecord[]>([]);
  const [assets, setAssets] = useState<AssetRecord[]>([]);
  const [statusFilter, setStatusFilter] = useState("");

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
      toast.success("Maintenance & service record logged.");
      setIssueDescription("");
      setActionDefaults();
      await loadAll();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to save record");
    }
  };

  const setActionDefaults = () => {
    setVehicleOrUnitLabel("");
    setOdometerOrHours("");
    setResponsiblePersonName("");
    setIntakeDate(new Date().toISOString().slice(0, 10));
    setPerformedByName("");
    setCost("0");
    setNextServiceDate("");
  };

  // Step through RECEIVED -> IN_REPAIR -> FIXED -> RETURNED
  const updateStatus = async (row: MaintenanceRow, status: MaintenanceRow["status"]) => {
    let actionTaken: string | undefined;
    let returnedToName: string | undefined;
    let restoreAssetAvailable = false;

    if (status === "FIXED") {
      actionTaken =
        window.prompt("Work / repair completed summary:", row.actionTaken || "Repaired and tested") ??
        undefined;
      if (row.asset?.status === "MAINTENANCE") {
        restoreAssetAvailable = window.confirm("Restore linked asset status back to AVAILABLE?");
      }
    } else if (status === "RETURNED") {
      const enteredName = window.prompt(
        "Returned to (recipient name):",
        row.responsiblePersonName || "Responsible Staff"
      );
      if (enteredName === null) return;
      returnedToName = enteredName.trim() || row.responsiblePersonName || "Responsible Staff";

      if (row.asset?.status === "MAINTENANCE") {
        restoreAssetAvailable = window.confirm("Restore linked asset status back to AVAILABLE?");
      }
    }

    try {
      await apiFetch(`/api/maintenance/${row.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status, actionTaken, returnedToName, restoreAssetAvailable }),
      });
      toast.success(`Updated ${row.recordNumber} → ${status}`);
      await loadAll();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Update failed");
    }
  };

  const totalCost = records.reduce((s, r) => s + r.cost, 0);

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <h2 style={{ margin: 0, display: "flex", alignItems: "center", gap: 8 }}>
          <Wrench size={20} color="#c2410c" /> Service Care & Garage Maintenance
        </h2>
        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <span style={{ fontSize: 13, color: "#475569" }}>
            Total Upkeep: <strong>{totalCost.toLocaleString()} ETB</strong>
          </span>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">All Statuses</option>
            <option value="RECEIVED">RECEIVED</option>
            <option value="IN_REPAIR">IN_REPAIR</option>
            <option value="FIXED">FIXED</option>
            <option value="RETURNED">RETURNED</option>
          </select>
        </div>
      </div>

      {canEdit && (
        <form onSubmit={createEntry} style={{ background: "#f8fafc", padding: 16, borderRadius: 10, border: "1px solid #e2e8f0", marginBottom: 22, display: "grid", gap: 10 }}>
          <div style={{ fontWeight: 600 }}>Log Service Care / Garage Maintenance</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10 }}>
            <select value={category} onChange={(e) => setCategory(e.target.value as MaintenanceRow["category"])}>
              <option value="SERVICE_CARE">Service Care</option>
              <option value="GARAGE_MAINTENANCE">Garage / Vehicle Maintenance</option>
              <option value="REPAIR">Equipment Repair</option>
              <option value="INSPECTION">Periodic Inspection</option>
            </select>

            <select value={itemId} onChange={(e) => setItemId(e.target.value)}>
              <option value="">-- Optional Linked Item --</option>
              {items.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
            </select>

            <select value={assetId} onChange={(e) => setAssetId(e.target.value)}>
              <option value="">-- Optional Asset Serial --</option>
              {assets.map((a) => <option key={a.id} value={a.id}>{a.assetTag} ({a.item.name})</option>)}
            </select>

            <input placeholder="Garage Vehicle / Unit (if not serialized)" value={vehicleOrUnitLabel} onChange={(e) => setVehicleOrUnitLabel(e.target.value)} />
            <input placeholder="Odometer / Runtime Hrs" value={odometerOrHours} onChange={(e) => setOdometerOrHours(e.target.value)} />
            <input placeholder="Responsible Person" value={responsiblePersonName} onChange={(e) => setResponsiblePersonName(e.target.value)} />
            <input type="date" value={intakeDate} onChange={(e) => setIntakeDate(e.target.value)} title="Intake Date" />
            <input placeholder="Technician / Garage Name" value={performedByName} onChange={(e) => setPerformedByName(e.target.value)} />
            <input type="number" min={0} step="0.01" placeholder="Cost (ETB)" value={cost} onChange={(e) => setCost(e.target.value)} />
            <input type="date" value={nextServiceDate} onChange={(e) => setNextServiceDate(e.target.value)} title="Next Service Due Date" />
          </div>

          <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            <input
              placeholder="Issue / service work needed..."
              value={issueDescription}
              onChange={(e) => setIssueDescription(e.target.value)}
              required
              style={{ flex: 1, minWidth: 260 }}
            />
            {assetId && (
              <label style={{ fontSize: 13, display: "inline-flex", alignItems: "center", gap: 6 }}>
                <input type="checkbox" checked={setAssetMaintenance} onChange={(e) => setSetAssetMaintenance(e.target.checked)} />
                Mark Asset as MAINTENANCE
              </label>
            )}
            <button type="submit" style={{ background: "#c2410c", color: "#fff", border: "none", padding: "9px 16px" }}>
              + Log Service Entry
            </button>
          </div>
        </form>
      )}

      <table>
        <thead>
          <tr>
            <th>Record #</th>
            <th>Type</th>
            <th>Item / Garage Unit</th>
            <th>Responsible & Intake</th>
            <th>Issue & Action</th>
            <th>Cost</th>
            <th>Next Service</th>
            <th>Status</th>
            {canEdit && <th>Actions</th>}
          </tr>
        </thead>
        <tbody>
          {records.map((r) => (
            <tr key={r.id}>
              <td style={{ fontWeight: 700 }}>{r.recordNumber}</td>
              <td><code>{r.category}</code></td>
              <td>
                {r.asset ? `${r.asset.assetTag} (${r.item?.name})` : r.item?.name || r.vehicleOrUnitLabel}
                {r.odometerOrHours && <div style={{ fontSize: 12, color: "#64748b" }}>{r.odometerOrHours}</div>}
              </td>
              <td>
                <div>{r.responsiblePersonName || "-"}</div>
                <div style={{ fontSize: 12, color: "#64748b" }}>
                  In: {r.intakeDate ? new Date(r.intakeDate).toLocaleDateString() : new Date(r.serviceDate).toLocaleDateString()}
                </div>
                {r.returnedToName && (
                  <div style={{ fontSize: 12, color: "#0f766e" }}>
                    Returned to: {r.returnedToName}
                    {r.returnedAt ? ` (${new Date(r.returnedAt).toLocaleDateString()})` : ""}
                  </div>
                )}
              </td>
              <td>
                <div>{r.issueDescription}</div>
                {r.actionTaken && <div style={{ fontSize: 12, color: "#15803d" }}>Done: {r.actionTaken}</div>}
              </td>
              <td>{r.cost.toLocaleString()} ETB</td>
              <td>{r.nextServiceDate ? new Date(r.nextServiceDate).toLocaleDateString() : "-"}</td>
              <td><StatusBadge status={r.status} /></td>
              {canEdit && (
                <td style={{ display: "flex", gap: 6 }}>
                  {r.status === "RECEIVED" && (
                    <button onClick={() => updateStatus(r, "IN_REPAIR")}>Start Repair</button>
                  )}
                  {r.status === "IN_REPAIR" && (
                    <button
                      onClick={() => updateStatus(r, "FIXED")}
                      style={{ background: "#15803d", color: "#fff", border: "none" }}
                    >
                      Mark Fixed
                    </button>
                  )}
                  {r.status === "FIXED" && (
                    <button
                      onClick={() => updateStatus(r, "RETURNED")}
                      style={{ background: "#0f766e", color: "#fff", border: "none" }}
                    >
                      Return
                    </button>
                  )}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}