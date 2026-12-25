import { CheckCircle2, Clock, FileText, ShieldCheck, Truck, XCircle } from "lucide-react";

export interface TimelineStep {
  id: string;
  level: string;
  decision: string;
  comment: string | null;
  createdAt: string;
  actor: { username: string; fullName: string; role: string } | null;
}

function getStepIcon(decision: string, level: string) {
  if (decision === "REJECTED" || decision === "CANCELLED") {
    return { icon: <XCircle size={15} />, bg: "#fee2e2", fg: "#b91c1c" };
  }
  if (level === "STORE_KEEPER" || level === "PAYMENT_DRIVER") {
    return { icon: <Truck size={15} />, bg: "#ccfbf1", fg: "#0f766e" };
  }
  if (level === "ADMIN" || level === "UNIVERSITY_APPROVER" || level === "COLLEGE_APPROVER") {
    return { icon: <ShieldCheck size={15} />, bg: "#dbeafe", fg: "#1d4ed8" };
  }
  if (decision === "SUBMITTED" || decision === "RESUBMITTED") {
    return { icon: <FileText size={15} />, bg: "#fef3c7", fg: "#92400e" };
  }
  if (decision === "APPROVED") {
    return { icon: <CheckCircle2 size={15} />, bg: "#dcfce7", fg: "#166534" };
  }
  return { icon: <Clock size={15} />, bg: "#f1f5f9", fg: "#475569" };
}

export default function VerticalTimeline({ steps }: { steps: TimelineStep[] }) {
  return (
    <div style={{ display: "grid", gap: 0, marginTop: 8 }}>
      {steps.map((s, idx) => {
        const badge = getStepIcon(s.decision, s.level);
        const isLast = idx === steps.length - 1;
        const delay = `${idx * 55}ms`;
        return (
          <div
            key={s.id}
            className="tl-item"
            style={{ display: "flex", gap: 12, animationDelay: delay }}
          >
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
              <span
                className="tl-icon"
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: "50%",
                  background: badge.bg,
                  color: badge.fg,
                  display: "grid",
                  placeItems: "center",
                  flexShrink: 0,
                  animationDelay: delay,
                }}
              >
                {badge.icon}
              </span>
              {!isLast && (
                <span
                  className="tl-line"
                  style={{
                    width: 2,
                    flex: 1,
                    minHeight: 18,
                    background: "#cbd5e1",
                    margin: "3px 0",
                    animationDelay: delay,
                  }}
                />
              )}
            </div>

            <div style={{ paddingBottom: isLast ? 0 : 14, flex: 1 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <strong style={{ fontSize: 13 }}>{s.level}</strong>
                <code>{s.decision}</code>
                <span style={{ fontSize: 12, color: "#64748b", fontFamily: "var(--font-mono)" }}>
                  {new Date(s.createdAt).toLocaleString()}
                </span>
              </div>
              <div style={{ fontSize: 12, color: "#475569", marginTop: 2 }}>
                Actor: {s.actor ? `${s.actor.fullName} (${s.actor.role})` : "System"}
              </div>
              {s.comment && (
                <div style={{ fontSize: 13, color: "#1e293b", background: "#fff", border: "1px solid #e2e8f0", borderRadius: 6, padding: "5px 9px", marginTop: 5 }}>
                  {s.comment}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}