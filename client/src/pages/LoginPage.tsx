import { useEffect, useState, type FormEvent, type KeyboardEvent } from "react";
import { Eye, EyeOff, Lock, LogIn, ShieldCheck, TriangleAlert } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { CampusCard, CoeEmblem, EduOfficialCrest } from "../components/EduEmblems";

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
      .then((b) => setLogoUrl(b.logoUrl || null))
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
      {/* Left Hero Showcase */}
      <div
        style={{
          background: "linear-gradient(155deg, #0D1B2A 0%, #1A73E8 125%)",
          color: "#fff",
          padding: "40px 44px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          gap: 24,
        }}
      >
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 18 }}>
            {logoUrl ? (
              <img
                src={logoUrl}
                alt="EDU Logo"
                onError={() => setLogoUrl(null)}
                style={{ width: 60, height: 60, objectFit: "contain", borderRadius: 10, background: "#fff", padding: 4 }}
              />
            ) : (
              <EduOfficialCrest size={60} />
            )}
            <div>
              <div style={{ fontSize: 12, color: "#F1C40F", fontWeight: 700, letterSpacing: "0.06em" }}>
                EDU • BISHOFTU • EST. 2001
              </div>
              <h1 style={{ fontSize: 24, margin: "4px 0 0", color: "#fff" }}>
                EDU Inventory and Procurement Management System
              </h1>
            </div>
          </div>

          <p style={{ color: "#E5E7EB", fontSize: 14, lineHeight: 1.65, maxWidth: 540 }}>
            Ethiopian Defence University unified platform for departmental requisitions, multi-level approvals, central store inventory control, college budget governance, and supplier order management.
          </p>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(155px, 1fr))", gap: 10, marginTop: 24 }}>
            <CampusCard imageSrc="/campus/main-campus.jpg" title="Main Campus" subtitle="Bishoftu Headquarters" accent="#1A73E8" />
            <CampusCard imageSrc="/campus/coe-building.jpg" title="College of Engineering" subtitle="Technology & Labs" accent="#E74C3C" />
            <CampusCard imageSrc="/campus/cbss-building.jpg" title="Business & Social" subtitle="Twin Academic Blocks" accent="#1ABC9C" />
            <CampusCard imageSrc="/campus/ird-campus.jpg" title="Research & Dev (IRD)" subtitle="Innovation Centers" accent="#F1C40F" />
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 12, paddingTop: 16, borderTop: "1px solid rgba(255,255,255,0.16)", fontSize: 12, color: "#CBD5E1" }}>
          <CoeEmblem size={34} />
          <span>Role-Based Access Control • Double-Entry Ledger • Pay-On-Delivery Verification</span>
        </div>
      </div>

      {/* Right Sign-In Panel */}
      <div style={{ display: "grid", placeItems: "center", background: "#F9FAFB", padding: 24 }}>
        <div
          className="modal-card"
          style={{
            maxWidth: 440,
            padding: 32,
            boxShadow: "0 16px 40px rgba(13, 27, 42, 0.1)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 6 }}>
            <span style={{ width: 38, height: 38, borderRadius: 10, background: "#EFF6FF", color: "#1A73E8", display: "grid", placeItems: "center" }}>
              <Lock size={19} />
            </span>
            <div>
              <h2 style={{ margin: 0, fontSize: 20 }}>Authorized Portal Sign In</h2>
              <div style={{ fontSize: 12, color: "#6B7280" }}>EDU Inventory & Procurement System</div>
            </div>
          </div>

          <p style={{ color: "#4F5B67", fontSize: 13, marginTop: 12, marginBottom: 18 }}>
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
                padding: "11px 16px",
                background: "#1A73E8",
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
            <span>See README.md for credentials</span>
          </div>
        </div>
      </div>
    </div>
  );
}