import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { X } from "lucide-react";

export type ModalTone = "primary" | "success" | "warning" | "danger";

export interface ModalField {
  name: string;
  label: string;
  type?: "text" | "number" | "date" | "textarea" | "password";
  placeholder?: string;
  defaultValue?: string;
  required?: boolean;
  minLength?: number;
}

interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: ModalTone;
}

interface PromptOptions {
  title: string;
  message?: string;
  fields: ModalField[];
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: ModalTone;
}

interface ModalContextValue {
  confirm: (opts: ConfirmOptions) => Promise<boolean>;
  prompt: (opts: PromptOptions) => Promise<Record<string, string> | null>;
}

const ModalContext = createContext<ModalContextValue | null>(null);

const TONE_COLORS: Record<ModalTone, string> = {
  primary: "#1A73E8",
  success: "#1E8449",
  warning: "#E67E22",
  danger: "#E74C3C",
};

type ActiveModal =
  | { kind: "confirm"; opts: ConfirmOptions }
  | { kind: "prompt"; opts: PromptOptions };

export function ModalProvider({ children }: { children: ReactNode }) {
  const [active, setActive] = useState<ActiveModal | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [shake, setShake] = useState(false);
  const resolverRef = useRef<((result: unknown) => void) | null>(null);

  const closeWith = useCallback((result: unknown) => {
    const resolve = resolverRef.current;
    resolverRef.current = null;
    setActive(null);
    setShake(false);
    resolve?.(result);
  }, []);

  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        closeWith(active.kind === "confirm" ? false : null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, closeWith]);

  const confirm = useCallback((opts: ConfirmOptions) => {
    return new Promise<boolean>((resolve) => {
      resolverRef.current = resolve as (r: unknown) => void;
      setActive({ kind: "confirm", opts });
    });
  }, []);

  const prompt = useCallback((opts: PromptOptions) => {
    const initial: Record<string, string> = {};
    for (const f of opts.fields) {
      initial[f.name] = f.defaultValue ?? "";
    }
    setValues(initial);
    return new Promise<Record<string, string> | null>((resolve) => {
      resolverRef.current = resolve as (r: unknown) => void;
      setActive({ kind: "prompt", opts });
    });
  }, []);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!active) return;
    if (active.kind === "confirm") {
      closeWith(true);
    } else {
      closeWith(values);
    }
  };

  const triggerShake = () => {
    setShake(true);
    window.setTimeout(() => setShake(false), 320);
  };

  const toneColor = active ? TONE_COLORS[active.opts.tone ?? "primary"] : "#1A73E8";

  return (
    <ModalContext.Provider value={{ confirm, prompt }}>
      {children}
      {active && (
        <div
          className="modal-overlay"
          onClick={() => closeWith(active.kind === "confirm" ? false : null)}
        >
          <div
            className={`modal-card ${shake ? "error-shake" : ""}`}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                background: "#0D1B2A",
                color: "#FFFFFF",
                padding: "14px 18px",
                borderBottom: `3px solid ${toneColor}`,
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <strong className="stagger-title" style={{ fontSize: 16 }}>
                {active.opts.title}
              </strong>
              <button
                type="button"
                onClick={() => closeWith(active.kind === "confirm" ? false : null)}
                style={{ background: "transparent", border: "none", color: "#CBD5E1", padding: 4 }}
                aria-label="Close popup"
              >
                <X size={18} />
              </button>
            </div>

            <form
              onSubmit={handleSubmit}
              onInvalid={triggerShake}
              style={{ padding: 20, display: "grid", gap: 14 }}
            >
              {active.opts.message && (
                <p className="stagger-sub" style={{ margin: 0, fontSize: 14, color: "#374151", lineHeight: 1.5 }}>
                  {active.opts.message}
                </p>
              )}

              {active.kind === "prompt" && (
                <div className="stagger-body" style={{ display: "grid", gap: 12 }}>
                  {active.opts.fields.map((f, idx) => (
                    <label key={f.name} style={{ display: "grid", gap: 6, fontSize: 13, fontWeight: 600, color: "#1F2937" }}>
                      {f.label}
                      {f.type === "textarea" ? (
                        <textarea
                          rows={3}
                          autoFocus={idx === 0}
                          placeholder={f.placeholder}
                          required={f.required}
                          minLength={f.minLength}
                          value={values[f.name] ?? ""}
                          onChange={(e) => setValues((p) => ({ ...p, [f.name]: e.target.value }))}
                        />
                      ) : (
                        <input
                          type={f.type ?? "text"}
                          autoFocus={idx === 0}
                          placeholder={f.placeholder}
                          required={f.required}
                          minLength={f.minLength}
                          value={values[f.name] ?? ""}
                          onChange={(e) => setValues((p) => ({ ...p, [f.name]: e.target.value }))}
                        />
                      )}
                    </label>
                  ))}
                </div>
              )}

              <div className="stagger-actions" style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 4 }}>
                <button
                  type="button"
                  onClick={() => closeWith(active.kind === "confirm" ? false : null)}
                >
                  {active.opts.cancelLabel ?? "Cancel"}
                </button>
                <button
                  type="submit"
                  style={{
                    background: toneColor,
                    color: "#FFFFFF",
                    border: "none",
                    fontWeight: 600,
                    padding: "8px 18px",
                  }}
                >
                  {active.opts.confirmLabel ?? "Confirm"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </ModalContext.Provider>
  );
}

export function useModal() {
  const ctx = useContext(ModalContext);
  if (!ctx) throw new Error("useModal must be used inside ModalProvider");
  return ctx;
}