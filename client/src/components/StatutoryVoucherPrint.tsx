import { Printer } from "lucide-react";
import { EduLogoImage } from "./EduEmblems";

export interface VoucherLine {
  code: string;
  name: string;
  unit: string;
  quantity: number;
  unitCost?: number;
  voucherRef?: string | null;
}

export default function StatutoryVoucherPrint({
  model,
  voucherNumber,
  date,
  unitLabel,
  purpose,
  lines,
  requestedBy,
  approvedBy,
  issuedBy,
  receivedBy,
}: {
  model: "MODEL 19" | "MODEL 20" | "MODEL 21" | "MODEL 22";
  voucherNumber: string;
  date: string;
  unitLabel: string;
  purpose?: string;
  lines: VoucherLine[];
  requestedBy?: string;
  approvedBy?: string;
  issuedBy?: string;
  receivedBy?: string;
}) {
  const modelTitles: Record<string, string> = {
    "MODEL 19": "Goods Receiving Voucher (Model 19)",
    "MODEL 20": "Material Requisition Voucher (Model 20)",
    "MODEL 21": "Approval / Allocation Order (Model 21)",
    "MODEL 22": "Property Issue Voucher (Model 22)",
  };

  return (
    <div
      style={{
        position: "relative",
        background: "#FFFFFF",
        border: "2px solid #0D1B2A",
        borderRadius: 10,
        padding: 28,
        overflow: "hidden",
      }}
    >
      {/* Subtle diagonal EDU watermark */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          display: "grid",
          placeItems: "center",
          pointerEvents: "none",
          opacity: 0.045,
          transform: "rotate(-26deg)",
          fontSize: 42,
          fontWeight: 900,
          color: "#0D1B2A",
          letterSpacing: "0.08em",
          whiteSpace: "nowrap",
        }}
      >
        ETHIOPIAN DEFENCE UNIVERSITY
      </div>

      {/* Print button (hidden on paper) */}
      <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 10 }}>
        <button onClick={() => window.print()} style={{ background: "#0D1B2A", color: "#fff", border: "none", display: "inline-flex", alignItems: "center", gap: 6 }}>
          <Printer size={14} /> Print / Save Official PDF
        </button>
      </div>

      {/* Official Header */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", borderBottom: "2px solid #0D1B2A", paddingBottom: 14, marginBottom: 16 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <EduLogoImage size={56} />
          <div>
            <div style={{ fontSize: 12, fontWeight: 700, color: "#4F5B67" }}>የኢትዮጵያ መከላከያ ዩኒቨርሲቲ</div>
            <div style={{ fontSize: 19, fontWeight: 800, color: "#0D1B2A" }}>Ethiopian Defence University</div>
            <div style={{ fontSize: 13, fontWeight: 600, color: "#1A73E8" }}>{modelTitles[model]}</div>
          </div>
        </div>
        <div style={{ textAlign: "right", fontSize: 12, fontFamily: "var(--font-mono)" }}>
          <div><strong>NO:</strong> {voucherNumber}</div>
          <div><strong>DATE:</strong> {new Date(date).toLocaleDateString()}</div>
          <div><strong>UNIT:</strong> {unitLabel}</div>
        </div>
      </div>

      {purpose && (
        <div style={{ fontSize: 13, marginBottom: 12 }}>
          <strong>Purpose / Justification:</strong> {purpose}
        </div>
      )}

      {/* Item Table */}
      <table style={{ marginBottom: 24, border: "1px solid #0D1B2A" }}>
        <thead>
          <tr>
            <th>#</th>
            <th>Code / SKU</th>
            <th>Description</th>
            <th>Unit</th>
            <th>Quantity</th>
            <th>Unit Cost (ETB)</th>
            <th>Ref</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((l, idx) => (
            <tr key={`${l.code}-${idx}`}>
              <td>{idx + 1}</td>
              <td><code>{l.code}</code></td>
              <td>{l.name}</td>
              <td>{l.unit}</td>
              <td className="tabular-num" style={{ fontWeight: 700 }}>{l.quantity}</td>
              <td className="tabular-num">{l.unitCost !== undefined ? l.unitCost.toLocaleString() : "-"}</td>
              <td><code>{l.voucherRef || "-"}</code></td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* 4-Column Statutory Signature Block */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 16, marginTop: 30, fontSize: 12 }}>
        <SigBlock role="Requested By" name={requestedBy} />
        <SigBlock role="Approved By" name={approvedBy} />
        <SigBlock role="Issued By" name={issuedBy} />
        <SigBlock role="Received By" name={receivedBy} />
      </div>
    </div>
  );
}

function SigBlock({ role, name }: { role: string; name?: string }) {
  return (
    <div>
      <div style={{ fontWeight: 700, color: "#0D1B2A", marginBottom: 24 }}>{role}</div>
      <div style={{ borderBottom: "1px solid #0D1B2A", marginBottom: 4 }} />
      <div style={{ color: "#4F5B67" }}>{name || "Name & Signature"}</div>
      <div style={{ color: "#6B7280", fontSize: 11 }}>Date: ____/____/20__</div>
    </div>
  );
}