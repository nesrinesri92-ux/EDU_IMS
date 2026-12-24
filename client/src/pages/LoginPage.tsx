import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Lock, LogIn } from "lucide-react";
import { useAuth } from "../context/AuthContext";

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
  const [universityName, setUniversityName] = useState("University Inventory System");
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
        if (b.universityName) setUniversityName(b.universityName);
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
    <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", background: "#f1f5f9", padding: 16 }}>
      <div style={{ width: "100%", maxWidth: 480, background: "#fff", borderRadius: 12, padding: 28, boxShadow: "0 4px 20px rgba(0,0,0,0.08)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 6 }}>
          {logoUrl ? (
            <img
              src={logoUrl}
              alt={universityName}
              onError={() => setLogoUrl(null)}
              style={{ width: 38, height: 38, objectFit: "contain", borderRadius: 6 }}
            />
          ) : (
            <Lock size={22} color="#1d4ed8" />
          )}
          <h1 style={{ fontSize: 20, margin: 0 }}>{universityName}</h1>
        </div>
        <p style={{ color: "#64748b", fontSize: 14, marginTop: 0, marginBottom: 20 }}>
          Sign in with your assigned university or supplier account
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
              padding: "10px 16px",
              background: "#1d4ed8",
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
              Demo accounts (click to fill, password: <code>Inventory@2026</code>):
            </span>
            <button type="button" onClick={loadLoginInfo} style={{ fontSize: 11, padding: "2px 8px" }}>
              Refresh
            </button>
          </div>

          {demoLoadError ? (
            <div style={{ fontSize: 12, color: "#b91c1c", background: "#fef2f2", padding: 8, borderRadius: 6 }}>
              Cannot reach API server to load demo accounts. Start the server and click Refresh.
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
  );
}