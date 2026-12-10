import { useState, type FormEvent } from "react";
import { Lock, LogIn } from "lucide-react";
import { useAuth } from "../context/AuthContext";

const DEMO_USERS = [
  "admin",
  "storekeeper",
  "procurement",
  "univ_approver",
  "cci_approver",
  "cs_head",
  "staff_cs",
];

export default function LoginPage() {
  const { login, logoutReason } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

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
    <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", background: "#f1f5f9", fontFamily: "system-ui, sans-serif", padding: 16 }}>
      <div style={{ width: "100%", maxWidth: 420, background: "#fff", borderRadius: 12, padding: 28, boxShadow: "0 4px 20px rgba(0,0,0,0.08)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 6 }}>
          <Lock size={22} color="#1d4ed8" />
          <h1 style={{ fontSize: 20, margin: 0 }}>University Inventory System</h1>
        </div>
        <p style={{ color: "#64748b", fontSize: 14, marginTop: 0, marginBottom: 20 }}>
          Sign in with your assigned university inventory account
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
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              autoFocus
              style={{ padding: "10px 12px", borderRadius: 8, border: "1px solid #cbd5e1", fontSize: 14 }}
            />
          </label>

          <label style={{ display: "grid", gap: 6, fontSize: 14, fontWeight: 500 }}>
            Password
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              style={{ padding: "10px 12px", borderRadius: 8, border: "1px solid #cbd5e1", fontSize: 14 }}
            />
          </label>

          <button
            type="submit"
            disabled={submitting}
            style={{
              padding: "10px 16px",
              borderRadius: 8,
              border: "none",
              background: "#1d4ed8",
              color: "#fff",
              fontWeight: 600,
              cursor: "pointer",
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
          <p style={{ fontSize: 12, color: "#64748b", margin: "0 0 8px" }}>
            Demo accounts (click to fill, password: <code>Inventory@2026</code>):
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {DEMO_USERS.map((u) => (
              <button
                key={u}
                type="button"
                onClick={() => {
                  setUsername(u);
                  setPassword("Inventory@2026");
                }}
                style={{ fontSize: 12, padding: "4px 8px", borderRadius: 6, border: "1px solid #cbd5e1", background: "#f8fafc", cursor: "pointer" }}
              >
                {u}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}