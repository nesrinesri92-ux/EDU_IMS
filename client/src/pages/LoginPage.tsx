import { useEffect, useState, type FormEvent, type KeyboardEvent } from "react";
import {
  Clock,
  Eye,
  EyeOff,
  Globe,
  Lock,
  LogIn,
  Mail,
  MapPin,
  ShieldCheck,
  TriangleAlert,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
 
import { EduLogoImage } from "../components/EduEmblems";
 
export default function LoginPage() {
  const { login, logoutReason } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  useEffect(() => {
    fetch("/api/auth/branding")
      .then((r) => r.json())
      .then((b) => {
        if (b.logoUrl) setLogoUrl(b.logoUrl);
      })
      .catch(() => {});
  }, []);

  const checkCaps = (e: KeyboardEvent<HTMLInputElement>) => {
    if (typeof e.getModifierState === "function") {
      setCapsLockOn(e.getModifierState("CapsLock"));
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(username.trim(), password);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(360px, 1fr))",
        background: "#0D1B2A",
      }}
    >
      {/* Left Hero Panel: Harmonized Navy, Sky-Blue, White & Gold Defence Theme */}
      <div
        style={{
          background: "linear-gradient(155deg, #0D1B2A 0%, #1E3A8A 62%, #0284C7 130%)",
          color: "#FFFFFF",
          padding: "36px 42px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          gap: 20,
        }}
      >
        <div style={{ display: "grid", gap: 18 }}>
          {/* Official White University Header Card */}
          <div
            style={{
              background: "#FFFFFF",
              borderRadius: 14,
              padding: "14px 18px",
              display: "flex",
              alignItems: "center",
              gap: 16,
              borderBottom: "4px solid #F1C40F",
              boxShadow: "0 12px 28px rgba(0, 0, 0, 0.25)",
            }}
          >
           < EduLogoImage size={66} customUrl={logoUrl} />
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 15, fontWeight: 700, color: "#0D1B2A", lineHeight: 1.2 }}>
                የኢትዮጵያ መከላከያ ዩኒቨርሲቲ
              </div>
              <div
                style={{
                  fontSize: 21,
                  fontWeight: 800,
                  marginTop: 2,
                  background: "linear-gradient(90deg, #1E3A8A 0%, #1A73E8 65%, #785A46 100%)",
                  WebkitBackgroundClip: "text",
                  WebkitTextFillColor: "transparent",
                }}
              >
                Ethiopian Defence University
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 4 }}>
                <span style={{ width: 26, height: 2, background: "#E67E22" }} />
                <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: "0.07em", color: "#4F5B67" }}>
                  KNOWLEDGE, LIFE TO OUR MOTHERLAND
                </span>
              </div>
            </div>
          </div>

          {/* Gate Monument Visual Frame (uses /campus/edu-gate.jpg if saved locally, else clean styled monument) */}
          <div
            style={{
              borderRadius: 14,
              overflow: "hidden",
              border: "2px solid rgba(255, 255, 255, 0.24)",
              boxShadow: "0 12px 30px rgba(13, 27, 42, 0.35)",
              background: "linear-gradient(180deg, #38BDF8 0%, #BAE6FD 55%, #1E8449 100%)",
              position: "relative",
            }}
          >
            
          </div>

          {/* System Heading */}
          <div>
             
            <h1 style={{ fontSize: 23, margin: 0, color: "#FFFFFF", lineHeight: 1.25 }}>
              EDU Inventory and Procurement Management System
            </h1>
          </div>

          {/* Official Intro & Contact Strip */}
          <div
            style={{
              background: "rgba(13, 27, 42, 0.55)",
              border: "1px solid rgba(255, 255, 255, 0.16)",
              borderRadius: 12,
              padding: "14px 18px",
              display: "grid",
              gap: 8,
              fontSize: 13,
              color: "#E5E7EB",
            }}
          >
            <div style={{ fontSize: 12, fontWeight: 700, color: "#F1C40F" }}>
              Established in 1993 (Initial Name: College of Engineering)
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "8px 18px", fontSize: 12.5 }}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                <MapPin size={14} color="#7DD3FC" /> Bishoftu, Ethiopia
              </span>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                <Mail size={14} color="#7DD3FC" /> office@etdu.edu.et
              </span>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                <Globe size={14} color="#7DD3FC" /> etdu.edu.et
              </span>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6, color: "#2ECC71", fontWeight: 600 }}>
                <Clock size={14} /> Always open
              </span>
            </div>
          </div>
        </div>

        <div style={{ paddingTop: 12, borderTop: "1px solid rgba(255,255,255,0.16)", fontSize: 12, color: "#CBD5E1" }}>
          Role-Based Access Control • Double-Entry Stock Ledger • Pay-On-Delivery Workflow
        </div>
      </div>

      {/* Right Panel: Clean High-Contrast Sign-In Card */}
      <div
        style={{
          display: "grid",
          placeItems: "center",
          background: "linear-gradient(180deg, #EFF6FF 0%, #F9FAFB 100%)",
          padding: 24,
        }}
      >
        <div
          className="modal-card"
          style={{
            maxWidth: 440,
            padding: 32,
            borderTop: "4px solid #1A73E8",
            boxShadow: "0 18px 44px rgba(13, 27, 42, 0.12)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 8 }}>
            <span style={{ width: 42, height: 42, borderRadius: 10, background: "#0D1B2A", color: "#F1C40F", display: "grid", placeItems: "center" }}>
              <Lock size={20} />
            </span>
            <div>
              <h2 style={{ margin: 0, fontSize: 20, color: "#0D1B2A" }}>Authorized Portal Sign In</h2>
              <div style={{ fontSize: 12, color: "#4F5B67" }}>EDU Inventory & Procurement System</div>
            </div>
          </div>

          <p style={{ color: "#4F5B67", fontSize: 13, marginTop: 10, marginBottom: 18 }}>
            Sign in with your assigned university or registered supplier credentials.
          </p>

          {logoutReason && (
            <div style={{ background: "#FEF9C3", color: "#713F12", border: "1px solid #F1C40F", padding: "10px 12px", borderRadius: 8, fontSize: 13, marginBottom: 14 }}>
              {logoutReason}
            </div>
          )}

          {error && (
            <div className="error-shake" style={{ background: "#FEE2E2", color: "#7F1D1D", border: "1px solid #E74C3C", padding: "10px 12px", borderRadius: 8, fontSize: 13, marginBottom: 14 }}>
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} style={{ display: "grid", gap: 15 }}>
            <label style={{ display: "grid", gap: 6, fontSize: 13, fontWeight: 600 }}>
              Username
              <input
                placeholder="Enter your username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                autoFocus
                autoComplete="username"
              />
            </label>

            <label style={{ display: "grid", gap: 6, fontSize: 13, fontWeight: 600 }}>
              Password
              <div style={{ display: "flex", alignItems: "center", border: "1px solid #D1D5DB", borderRadius: 8, background: "#fff", paddingRight: 6 }}>
                <input
                  type={showPassword ? "text" : "password"}
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onKeyUp={checkCaps}
                  required
                  autoComplete="current-password"
                  style={{ border: "none", boxShadow: "none", flex: 1 }}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  style={{ border: "none", background: "transparent", padding: 4 }}
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <EyeOff size={16} color="#6B7280" /> : <Eye size={16} color="#6B7280" />}
                </button>
              </div>
              {capsLockOn && (
                <span style={{ fontSize: 11, color: "#E67E22", display: "inline-flex", alignItems: "center", gap: 4 }}>
                  <TriangleAlert size={12} /> Caps Lock is ON
                </span>
              )}
            </label>

            <button
              type="submit"
              disabled={submitting}
              style={{
                padding: "12px 16px",
                background: "linear-gradient(90deg, #0D1B2A 0%, #1A73E8 100%)",
                color: "#fff",
                border: "none",
                fontWeight: 600,
                display: "inline-flex",
                justifyContent: "center",
                alignItems: "center",
                gap: 8,
              }}
            >
              <LogIn size={16} /> {submitting ? "Verifying..." : "Sign In"}
            </button>
          </form>

          <div style={{ marginTop: 20, paddingTop: 14, borderTop: "1px solid #E5E7EB", display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 11, color: "#6B7280" }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
              <ShieldCheck size={14} color="#1E8449" /> HttpOnly Session & 5-Attempt Lockout
            </span>
            
          </div>
        </div>
      </div>
    </div>
  );
}