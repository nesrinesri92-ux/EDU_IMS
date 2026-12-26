import { useState, type ChangeEvent, type FormEvent } from "react";
import { Check, Eye, EyeOff, Lock, ShieldCheck, UserCircle, X } from "lucide-react";
import { apiFetch, uploadImageFile } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import UserAvatar from "../components/UserAvatar";

export default function AccountPage() {
  const { user, refreshUser } = useAuth();
  const toast = useToast();

  const [fullName, setFullName] = useState(user?.fullName ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [jobTitle, setJobTitle] = useState(user?.jobTitle ?? "");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(user?.avatarUrl ?? null);
  const [uploading, setUploading] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  // Password management state
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [savingPw, setSavingPw] = useState(false);

  const rules = [
    { label: "At least 8 characters", met: newPassword.length >= 8 },
    { label: "Contains uppercase letter (A–Z)", met: /[A-Z]/.test(newPassword) },
    { label: "Contains lowercase letter (a–z)", met: /[a-z]/.test(newPassword) },
    { label: "Contains a number (0–9)", met: /[0-9]/.test(newPassword) },
    { label: "Contains special character (!@#$...)", met: /[^A-Za-z0-9]/.test(newPassword) },
  ];
  const score = rules.filter((r) => r.met).length;
  const strengthLabel =
    score <= 2 ? "Weak" : score === 3 ? "Fair" : score === 4 ? "Good" : "Strong";
  const strengthColor =
    score <= 2 ? "#E74C3C" : score === 3 ? "#E67E22" : score === 4 ? "#1A73E8" : "#1E8449";
  const passwordsMatch = newPassword.length > 0 && newPassword === confirmPassword;

  const handleAvatarChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadImageFile("profiles", file);
      setAvatarUrl(url);
      await apiFetch("/api/auth/profile", {
        method: "PATCH",
        body: JSON.stringify({ fullName, email, phone, jobTitle, avatarUrl: url }),
      });
      await refreshUser();
      toast.success("Profile picture updated immediately.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Upload failed");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const removeAvatar = async () => {
    try {
      setAvatarUrl(null);
      await apiFetch("/api/auth/profile", {
        method: "PATCH",
        body: JSON.stringify({ fullName, email, phone, jobTitle, avatarUrl: null }),
      });
      await refreshUser();
      toast.success("Profile picture removed.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to remove picture");
    }
  };

  const saveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await apiFetch("/api/auth/profile", {
        method: "PATCH",
        body: JSON.stringify({ fullName, email, phone, jobTitle, avatarUrl }),
      });
      await refreshUser();
      toast.success("Profile information saved.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to save profile");
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!passwordsMatch) {
      toast.error("New password and confirmation do not match.");
      return;
    }
    setSavingPw(true);
    try {
      const res = await apiFetch<{ message: string }>("/api/auth/change-password", {
        method: "POST",
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      toast.success(res.message);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to update password");
    } finally {
      setSavingPw(false);
    }
  };

  const scopeText = user?.supplier
    ? `External Supplier • ${user.supplier.name}`
    : user?.department
    ? `${user.college?.code} • ${user.department.name}`
    : user?.college
    ? user.college.name
    : "Central University Administration";

  return (
    <div style={{ display: "grid", gap: 20 }}>
      {/* Account Summary Banner */}
      <div
        style={{
          background: "linear-gradient(125deg, #0D1B2A 0%, #1A73E8 100%)",
          color: "#FFFFFF",
          borderRadius: 12,
          padding: "18px 22px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 14,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <UserAvatar fullName={fullName || user?.fullName || "User"} avatarUrl={avatarUrl} size={64} />
          <div>
            <div style={{ fontSize: 18, fontWeight: 700 }}>{user?.fullName}</div>
            <div style={{ fontSize: 13, color: "#E5E7EB", marginTop: 2 }}>
              <code style={{ background: "rgba(255,255,255,0.16)", color: "#fff", border: "none" }}>{user?.username}</code>{" "}
              • <strong>{user?.role}</strong> • {scopeText}
            </div>
            <div style={{ fontSize: 12, color: "#CBD5E1", marginTop: 4, fontFamily: "var(--font-mono)" }}>
              Last Sign-In: {user?.lastLoginAt ? new Date(user.lastLoginAt).toLocaleString() : "Current session"}
            </div>
          </div>
        </div>

        <span style={{ display: "inline-flex", alignItems: "center", gap: 6, background: "rgba(46, 204, 113, 0.2)", border: "1px solid #2ECC71", color: "#DCFCE7", padding: "6px 12px", borderRadius: 999, fontSize: 12, fontWeight: 600 }}>
          <ShieldCheck size={15} /> Account Active & Secured
        </span>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(330px, 1fr))", gap: 22 }}>
        {/* Left Card: Profile Information & Picture */}
        <form onSubmit={saveProfile} className="hover-card" style={{ display: "grid", gap: 13, alignContent: "start", background: "#FFFFFF", padding: 22, borderRadius: 12, border: "1px solid #E5E7EB" }}>
          <h3 style={{ margin: 0, display: "flex", alignItems: "center", gap: 8, color: "#0D1B2A" }}>
            <UserCircle size={19} color="#1A73E8" /> Personal Profile & Avatar
          </h3>

          <div style={{ display: "flex", alignItems: "center", gap: 14, padding: 12, background: "#F9FAFB", borderRadius: 10, border: "1px solid #E5E7EB" }}>
            <UserAvatar fullName={fullName || user?.fullName || "User"} avatarUrl={avatarUrl} size={62} />
            <div style={{ display: "grid", gap: 6 }}>
              <label style={{ fontSize: 13, fontWeight: 600, color: "#1A73E8", cursor: "pointer" }}>
                Upload / Change Profile Picture
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleAvatarChange}
                  disabled={uploading}
                  style={{ display: "block", marginTop: 4, fontSize: 12, padding: 4 }}
                />
              </label>
              <span style={{ fontSize: 11, color: "#6B7280" }}>JPG, PNG or WebP • Max 2 MB</span>
              {avatarUrl && (
                <button type="button" onClick={removeAvatar} style={{ width: "fit-content", fontSize: 12, padding: "4px 10px", color: "#E74C3C" }}>
                  Remove Picture
                </button>
              )}
            </div>
          </div>

          <label style={{ display: "grid", gap: 4, fontSize: 13, fontWeight: 600 }}>
            Full Name
            <input value={fullName} onChange={(e) => setFullName(e.target.value)} required minLength={2} />
          </label>
          <label style={{ display: "grid", gap: 4, fontSize: 13, fontWeight: 600 }}>
            Job Title / Position
            <input placeholder="e.g., Senior Lab Technician" value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} />
          </label>
          <label style={{ display: "grid", gap: 4, fontSize: 13, fontWeight: 600 }}>
            Email Address
            <input type="email" placeholder="name@edu.edu.et" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label style={{ display: "grid", gap: 4, fontSize: 13, fontWeight: 600 }}>
            Phone Number
            <input placeholder="+251-9..." value={phone} onChange={(e) => setPhone(e.target.value)} />
          </label>

          <button type="submit" disabled={uploading || savingProfile} style={{ background: "#1A73E8", color: "#fff", border: "none", padding: "10px 16px", fontWeight: 600 }}>
            {savingProfile ? "Saving..." : "Save Profile Changes"}
          </button>
        </form>

        {/* Right Card: Advanced Password Management */}
        <form onSubmit={handlePasswordSubmit} className="hover-card" style={{ display: "grid", gap: 13, alignContent: "start", background: "#FFFFFF", padding: 22, borderRadius: 12, border: "1px solid #E5E7EB" }}>
          <h3 style={{ margin: 0, display: "flex", alignItems: "center", gap: 8, color: "#0D1B2A" }}>
            <Lock size={19} color="#1E8449" /> Password & Account Security
          </h3>

          <label style={{ display: "grid", gap: 4, fontSize: 13, fontWeight: 600 }}>
            Current Password
            <div style={{ display: "flex", alignItems: "center", border: "1px solid #D1D5DB", borderRadius: 8, background: "#fff", paddingRight: 6 }}>
              <input
                type={showCurrent ? "text" : "password"}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
                style={{ border: "none", boxShadow: "none", flex: 1 }}
              />
              <button type="button" onClick={() => setShowCurrent((s) => !s)} style={{ border: "none", background: "transparent", padding: 4 }} aria-label="Toggle current password">
                {showCurrent ? <EyeOff size={16} color="#6B7280" /> : <Eye size={16} color="#6B7280" />}
              </button>
            </div>
          </label>

          <label style={{ display: "grid", gap: 4, fontSize: 13, fontWeight: 600 }}>
            New Password
            <div style={{ display: "flex", alignItems: "center", border: "1px solid #D1D5DB", borderRadius: 8, background: "#fff", paddingRight: 6 }}>
              <input
                type={showNew ? "text" : "password"}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                minLength={8}
                style={{ border: "none", boxShadow: "none", flex: 1 }}
              />
              <button type="button" onClick={() => setShowNew((s) => !s)} style={{ border: "none", background: "transparent", padding: 4 }} aria-label="Toggle new password">
                {showNew ? <EyeOff size={16} color="#6B7280" /> : <Eye size={16} color="#6B7280" />}
              </button>
            </div>
          </label>

          {newPassword.length > 0 && (
            <div style={{ background: "#F9FAFB", padding: 12, borderRadius: 8, border: "1px solid #E5E7EB", display: "grid", gap: 8 }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12 }}>
                <span style={{ fontWeight: 600 }}>Password Strength:</span>
                <strong style={{ color: strengthColor }}>{strengthLabel}</strong>
              </div>
              <div style={{ height: 6, background: "#E5E7EB", borderRadius: 999, overflow: "hidden" }}>
                <div style={{ width: `${(score / 5) * 100}%`, height: "100%", background: strengthColor, transition: "width 0.25s ease" }} />
              </div>
              <div style={{ display: "grid", gap: 4, fontSize: 12 }}>
                {rules.map((r) => (
                  <div key={r.label} style={{ display: "flex", alignItems: "center", gap: 6, color: r.met ? "#1E8449" : "#6B7280" }}>
                    {r.met ? <Check size={13} /> : <X size={13} />}
                    <span>{r.label}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <label style={{ display: "grid", gap: 4, fontSize: 13, fontWeight: 600 }}>
            Confirm New Password
            <div style={{ display: "flex", alignItems: "center", border: "1px solid #D1D5DB", borderRadius: 8, background: "#fff", paddingRight: 6 }}>
              <input
                type={showConfirm ? "text" : "password"}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                style={{ border: "none", boxShadow: "none", flex: 1 }}
              />
              <button type="button" onClick={() => setShowConfirm((s) => !s)} style={{ border: "none", background: "transparent", padding: 4 }} aria-label="Toggle confirm password">
                {showConfirm ? <EyeOff size={16} color="#6B7280" /> : <Eye size={16} color="#6B7280" />}
              </button>
            </div>
            {confirmPassword.length > 0 && !passwordsMatch && (
              <span style={{ fontSize: 12, color: "#E74C3C" }}>Passwords do not match.</span>
            )}
          </label>

          <button
            type="submit"
            disabled={savingPw || !passwordsMatch || score < 4}
            style={{ background: "#0D1B2A", color: "#fff", border: "none", padding: "10px 16px", fontWeight: 600 }}
          >
            {savingPw ? "Updating..." : "Update Password"}
          </button>

          <div style={{ background: "#F9FAFB", border: "1px solid #E5E7EB", borderRadius: 8, padding: 12, fontSize: 12, color: "#4F5B67", lineHeight: 1.5 }}>
            <strong>Security Protections Active:</strong>
            <div>• Passwords are salted & hashed using Node <code>scrypt</code></div>
            <div>• Account locks for 5 minutes after 5 failed attempts</div>
            <div>• Session automatically locks after 15 minutes of inactivity</div>
          </div>
        </form>
      </div>
    </div>
  );
}