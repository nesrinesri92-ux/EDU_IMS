import { useCallback, useEffect, useState, type FormEvent } from "react";
import { LogIn } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { CampusCard, CoeEmblem, EduOfficialCrest } from "../components/EduEmblems";

interface DemoAccount {
  username: string;
  fullName: string;
  role: string;
  college: { code: string } | null;
  department: { name: string } | null;
  supplier: { name: string } | null;
}

export default function LoginPage() {
  const { login, logoutReason } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [demoAccounts, setDemoAccounts] = useState<DemoAccount[]>([]);
  const [demoLoadError, setDemoLoadError] = useState(false);
  const [universityName, setUniversityName] = useState("Ethiopian Defence University");
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadLoginInfo = useCallback(() => {
    setDemoLoadError(false);
    fetch("/api/auth/demo-accounts")
      .then((r) => {
        if (!r.ok) throw new Error("Failed");
        return r.json();
      })
      .then((d) => setDemoAccounts(d.accounts ?? []))
      .catch(() => setDemoLoadError(true));

    fetch("/api/auth/branding")
      .then((r) => r.json())
      .then((b) => {
        if (b.universityName && b.universityName !== "University Inventory System") {
          setUniversityName(b.universityName);
        }
        setLogoUrl(b.logoUrl || null);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadLoginInfo();
  }, [loadLoginInfo]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(username, password);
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
        background: "#0f172a",
      }}
    >
      {/* Left Hero Panel: EDU Brand & Campuses */}
      <div
        style={{
          background: "linear-gradient(155deg, #0f172a 0%, #1e3a8a 55%, #0f172a 100%)",
          color: "#fff",
          padding: "36px 40px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          gap: 24,
        }}
      >
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 16 }}>
            {logoUrl ? (
              <img
                src={logoUrl}
                alt={universityName}
                onError={() => setLogoUrl(null)}
                style={{ width: 56, height: 56, objectFit: "contain", borderRadius: 10, background: "#fff", padding: 4 }}
              />
            ) : (
              <EduOfficialCrest size={56} />
            )}
            <div>
              <div style={{ fontSize: 12, color: "#facc15", fontWeight: 700, letterSpacing: "0.06em" }}>
                የኢትዮጵያ መከላከያ ዩኒቨርሲቲ • EST. 2001
              </div>
              <h1 style={{ fontSize: 24, margin: "2px 0 0", color: "#fff" }}>{universityName}</h1>
            </div>
          </div>

          <p style={{ color: "#cbd5e1", fontSize: 14, lineHeight: 1.6, maxWidth: 540 }}>
            Integrated Requisition, Central Store Inventory, College Budget Control & Supplier Procurement Portal — Bishoftu & Addis Ababa Campuses.
          </p>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(155px, 1fr))", gap: 10, marginTop: 22 }}>
            <CampusCard imageSrc="/campus/main-campus.jpg" title="Main Campus" subtitle="Bishoftu Headquarters" accent="#2563eb" />
            <CampusCard imageSrc="/campus/coe-building.jpg" title="College of Engineering" subtitle="Technology & Labs" accent="#dc2626" />
            <CampusCard imageSrc="/campus/cbss-building.jpg" title="Business & Social" subtitle="Twin Academic Blocks" accent="#0d9488" />
            <CampusCard imageSrc="/campus/ird-campus.jpg" title="Research & Dev (IRD)" subtitle="Innovation Centers" accent="#eab308" />
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 12, paddingTop: 14, borderTop: "1px solid rgba(255,255,255,0.12)", fontSize: 12, color: "#94a3b8" }}>
          <CoeEmblem size={32} />
          <span>Role-Secured Offline System • Multi-Level Approval • Double-Entry Stock Ledger</span>
        </div>
      </div>

      {/* Right Panel: Sign In Card */}
      <div style={{ display: "grid", placeItems: "center", background: "#f1f5f9", padding: 24 }}>
        <div style={{ width: "100%", maxWidth: 460, background: "#fff", borderRadius: 14, padding: 28, boxShadow: "0 10px 30px rgba(15, 23, 42, 0.08)", border: "1px solid #e2e8f0" }}>
          <h2 style={{ margin: "0 0 4px", fontSize: 20 }}>Portal Sign In</h2>
          <p style={{ color: "#64748b", fontSize: 13, marginTop: 0, marginBottom: 18 }}>
            Enter your university staff, finance, storekeeper, or supplier credentials
          </p>

          {logoutReason && (
            <div style={{ background: "#fef3c7", color: "#92400e", padding: "10px 12px", borderRadius: 8, fontSize: 13, marginBottom: 14 }}>
              {logoutReason}
            </div>
          )}

          {error && (
            <div style={{ background: "#fee2e2", color: "#991b1b", padding: "10px 12px", borderRadius: 8, fontSize: 13, marginBottom: 14 }}>
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} style={{ display: "grid", gap: 14 }}>
            <label style={{ display: "grid", gap: 6, fontSize: 14, fontWeight: 500 }}>
              Username
              <input value={username} onChange={(e) => setUsername(e.target.value)} required autoFocus />
            </label>

            <label style={{ display: "grid", gap: 6, fontSize: 14, fontWeight: 500 }}>
              Password
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            </label>

            <button
              type="submit"
              disabled={submitting}
              style={{
                padding: "11px 16px",
                background: "#1e3a8a",
                color: "#fff",
                border: "none",
                fontWeight: 600,
                display: "inline-flex",
                justifyContent: "center",
                alignItems: "center",
                gap: 8,
              }}
            >
              <LogIn size={16} /> {submitting ? "Signing in..." : "Sign In"}
            </button>
          </form>

          <div style={{ marginTop: 20, paddingTop: 16, borderTop: "1px solid #e2e8f0" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
              <span style={{ fontSize: 12, color: "#64748b" }}>
                Demo accounts (password: <code>Inventory@2026</code>):
              </span>
              <button type="button" onClick={loadLoginInfo} style={{ fontSize: 11, padding: "2px 8px" }}>
                Refresh
              </button>
            </div>

            {demoLoadError ? (
              <div style={{ fontSize: 12, color: "#b91c1c", background: "#fef2f2", padding: 8, borderRadius: 6 }}>
                Cannot reach API server. Start the server and click Refresh.
              </div>
            ) : demoAccounts.length === 0 ? (
              <div style={{ fontSize: 12, color: "#64748b" }}>
                No demo accounts found. Run <code>npm --prefix server run db:seed</code>.
              </div>
            ) : (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {demoAccounts.map((acc) => (
                  <button
                    key={acc.username}
                    type="button"
                    title={`${acc.fullName} (${acc.role})`}
                    onClick={() => {
                      setUsername(acc.username);
                      setPassword("Inventory@2026");
                    }}
                    style={{ fontSize: 12, padding: "4px 9px" }}
                  >
                    <strong>{acc.username}</strong>{" "}
                    <span style={{ color: "#64748b" }}>({acc.role})</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}