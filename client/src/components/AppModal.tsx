import { useEffect, type ReactNode } from "react";
import { X } from "lucide-react";

export default function AppModal({
  title,
  subtitle,
  wide = true,
  accent = "#1A73E8",
  onClose,
  children,
}: {
  title: string;
  subtitle?: string;
  wide?: boolean;
  accent?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className={`modal-card ${wide ? "modal-wide" : ""}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            background: "#0D1B2A",
            color: "#FFFFFF",
            padding: "14px 20px",
            borderBottom: `3px solid ${accent}`,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <div className="stagger-title">
            <strong style={{ fontSize: 16 }}>{title}</strong>
            {subtitle && (
              <div className="stagger-sub" style={{ fontSize: 12, color: "#CBD5E1", marginTop: 2 }}>
                {subtitle}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{ background: "transparent", border: "none", color: "#CBD5E1", padding: 4 }}
          >
            <X size={18} />
          </button>
        </div>
        <div className="stagger-body" style={{ padding: 20 }}>
          {children}
        </div>
      </div>
    </div>
  );
}