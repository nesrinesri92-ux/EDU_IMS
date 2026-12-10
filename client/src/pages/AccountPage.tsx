import { useState, type FormEvent } from "react";
import { apiFetch } from "../lib/api";
import { useAuth } from "../context/AuthContext";

export default function AccountPage() {
  const { user } = useAuth();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    try {
      const res = await apiFetch<{ message: string }>("/api/auth/change-password", {
        method: "POST",
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setMsg(res.message);
      setCurrentPassword("");
      setNewPassword("");
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Failed to update password");
    }
  };

  return (
    <div style={{ maxWidth: 460 }}>
      <h2 style={{ marginTop: 0 }}>My Account</h2>
      <p><strong>Name:</strong> {user?.fullName}</p>
      <p><strong>Username:</strong> {user?.username}</p>
      <p><strong>Role:</strong> <code>{user?.role}</code></p>
      <p><strong>Scope:</strong> {user?.department ? `${user.college?.name} / ${user.department.name}` : user?.college?.name ?? "University-wide"}</p>

      <h3>Change Password</h3>
      {msg && <p style={{ color: "#15803d" }}>{msg}</p>}
      {err && <p style={{ color: "#991b1b" }}>{err}</p>}
      <form onSubmit={handleSubmit} style={{ display: "grid", gap: 10 }}>
        <input type="password" placeholder="Current Password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} required style={{ padding: 8 }} />
        <input type="password" placeholder="New Password (min 8 chars)" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required style={{ padding: 8 }} />
        <button type="submit" style={{ padding: "8px 14px", background: "#1d4ed8", color: "#fff", border: "none", borderRadius: 6, cursor: "pointer" }}>
          Update Password
        </button>
      </form>
    </div>
  );
}