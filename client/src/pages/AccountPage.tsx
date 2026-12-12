import { useState, type ChangeEvent, type FormEvent } from "react";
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

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");

  const handleAvatarChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadImageFile("profiles", file);
      setAvatarUrl(url);
      // Persist avatar immediately and refresh auth context so app-wide headers/avatars update without reload
      await apiFetch("/api/auth/profile", {
        method: "PATCH",
        body: JSON.stringify({ fullName, email, phone, jobTitle, avatarUrl: url }),
      });
      await refreshUser();
      toast.success("Profile picture updated.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Upload failed");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const saveProfile = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch("/api/auth/profile", {
        method: "PATCH",
        body: JSON.stringify({ fullName, email, phone, jobTitle, avatarUrl }),
      });
      await refreshUser();
      toast.success("Profile updated successfully.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to save profile");
    }
  };

  const handlePasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{ message: string }>("/api/auth/change-password", {
        method: "POST",
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      toast.success(res.message);
      setCurrentPassword("");
      setNewPassword("");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to update password");
    }
  };
 
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 28 }}>
      <form onSubmit={saveProfile} style={{ display: "grid", gap: 12, background: "#f8fafc", padding: 20, borderRadius: 12, border: "1px solid #e2e8f0" }}>
        <h2 style={{ margin: 0 }}>My Profile</h2>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <UserAvatar fullName={fullName || user?.fullName || "User"} avatarUrl={avatarUrl} size={64} />
          <div style={{ display: "grid", gap: 6 }}>
            {/* Labeled upload control for changing the user profile picture */}
            <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
              Upload / Change Profile Picture
              <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleAvatarChange} disabled={uploading} /> 
            </label>
            {avatarUrl && (
              <button type="button" onClick={() => setAvatarUrl(null)} style={{ width: "fit-content", fontSize: 12 }}>
                Remove Picture
              </button>
            )}
          </div>
        </div>

        <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
          Full Name
          <input value={fullName} onChange={(e) => setFullName(e.target.value)} required />
        </label>
        <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
          Job Title
          <input placeholder="e.g., Senior Lab Technician" value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} />
        </label>
        <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
          Email
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
          Phone
          <input value={phone} onChange={(e) => setPhone(e.target.value)} />
        </label>

        <button type="submit" disabled={uploading} style={{ background: "#1d4ed8", color: "#fff", border: "none", padding: "9px 14px" }}>
          Save Profile
        </button>
      </form>
 
      <form onSubmit={handlePasswordSubmit} style={{ display: "grid", gap: 12, alignContent: "start", background: "#f8fafc", padding: 20, borderRadius: 12, border: "1px solid #e2e8f0" }}>
        <h2 style={{ margin: 0 }}>Security & Password</h2>
        <p style={{ margin: 0, fontSize: 13, color: "#475569" }}>
          Username: <code>{user?.username}</code> • Role: <code>{user?.role}</code>
        </p>
        <input type="password" placeholder="Current Password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} required />
        <input type="password" placeholder="New Password (min 8 chars)" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required />
        <button type="submit">Update Password</button>
      </form>
    </div>
  );
}