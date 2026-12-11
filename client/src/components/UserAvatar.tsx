import { useState } from "react";

export default function UserAvatar({
  fullName,
  avatarUrl,
  size = 32,
}: {
  fullName: string;
  avatarUrl?: string | null;
  size?: number;
}) {
  const [imgError, setImgError] = useState(false);
  const initials = fullName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("") || "?";

  if (avatarUrl && !imgError) {
    return (
      <img
        src={avatarUrl}
        alt={fullName}
        onError={() => setImgError(true)}
        style={{
          width: size,
          height: size,
          borderRadius: "50%",
          objectFit: "cover",
          border: "1px solid #cbd5e1",
          flexShrink: 0,
        }}
      />
    );
  }

  return (
    <span
      style={{
        width: size,
        height: size,
        borderRadius: "50%",
        background: "#1d4ed8",
        color: "#fff",
        fontSize: Math.max(11, Math.round(size * 0.38)),
        fontWeight: 700,
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
      }}
    >
      {initials}
    </span>
  );
}