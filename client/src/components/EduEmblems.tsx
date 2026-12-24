import { useState } from "react";

/** Official Ethiopian Defence University Crest: Blue gear, yellow rays, open book, "2001" */
export function EduOfficialCrest({ size = 44 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label="Ethiopian Defence University Crest">
      <defs>
        <linearGradient id="eduGold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fde047" />
          <stop offset="100%" stopColor="#eab308" />
        </linearGradient>
      </defs>
      {/* Outer Blue Gear */}
      <circle cx="50" cy="50" r="44" fill="#1e3a8a" stroke="#facc15" strokeWidth="3" />
      {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => (
        <rect
          key={deg}
          x="46"
          y="2"
          width="8"
          height="10"
          rx="2"
          fill="#1e40af"
          stroke="#facc15"
          strokeWidth="1.2"
          transform={`rotate(${deg} 50 50)`}
        />
      ))}
      <circle cx="50" cy="50" r="36" fill="#0f172a" stroke="#60a5fa" strokeWidth="1.5" />
      {/* Yellow Rays */}
      {[-40, -20, 0, 20, 40].map((deg) => (
        <line
          key={deg}
          x1="50"
          y1="44"
          x2="50"
          y2="18"
          stroke="url(#eduGold)"
          strokeWidth="2.5"
          strokeLinecap="round"
          transform={`rotate(${deg} 50 44)`}
        />
      ))}
      {/* Open Book */}
      <path d="M26 54 Q38 48 50 54 Q62 48 74 54 L74 70 Q62 64 50 70 Q38 64 26 70 Z" fill="#ffffff" stroke="#93c5fd" strokeWidth="1.5" />
      <line x1="50" y1="54" x2="50" y2="70" stroke="#1e3a8a" strokeWidth="1.5" />
      {/* "2001" Ribbon */}
      <rect x="33" y="73" width="34" height="12" rx="4" fill="#facc15" />
      <text x="50" y="82" textAnchor="middle" fontSize="8.5" fontWeight="800" fill="#0f172a" fontFamily="system-ui">
        2001
      </text>
    </svg>
  );
}

/** College of Engineering Emblem: Red gear, atomic symbol, open book & torch */
export function CoeEmblem({ size = 38 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label="College of Engineering Emblem">
      <circle cx="50" cy="50" r="42" fill="#991b1b" stroke="#fca5a5" strokeWidth="3" />
      {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
        <rect
          key={deg}
          x="45"
          y="3"
          width="10"
          height="10"
          rx="2"
          fill="#b91c1c"
          transform={`rotate(${deg} 50 50)`}
        />
      ))}
      <circle cx="50" cy="50" r="32" fill="#fff" />
      {/* Atomic Orbits */}
      <ellipse cx="50" cy="46" rx="20" ry="8" fill="none" stroke="#b91c1c" strokeWidth="2" transform="rotate(30 50 46)" />
      <ellipse cx="50" cy="46" rx="20" ry="8" fill="none" stroke="#b91c1c" strokeWidth="2" transform="rotate(-30 50 46)" />
      <circle cx="50" cy="46" r="3.5" fill="#d97706" />
      {/* Torch Flame */}
      <path d="M50 18 Q56 26 50 34 Q44 26 50 18 Z" fill="#f59e0b" />
      {/* Book */}
      <path d="M30 62 Q40 57 50 62 Q60 57 70 62 L70 73 Q60 68 50 73 Q40 68 30 73 Z" fill="#1e293b" />
    </svg>
  );
}

/** Optional local campus photo card with automatic vector architectural fallback */
export function CampusCard({
  imageSrc,
  title,
  subtitle,
  accent,
}: {
  imageSrc: string;
  title: string;
  subtitle: string;
  accent: string;
}) {
  const [imgMissing, setImgMissing] = useState(false);

  return (
    <div
      style={{
        borderRadius: 10,
        overflow: "hidden",
        border: "1px solid rgba(255,255,255,0.16)",
        background: "rgba(15, 23, 42, 0.55)",
      }}
    >
      {!imgMissing ? (
        <img
          src={imageSrc}
          alt={title}
          onError={() => setImgMissing(true)}
          style={{ width: "100%", height: 78, objectFit: "cover", display: "block" }}
        />
      ) : (
        <div
          style={{
            height: 78,
            background: `linear-gradient(135deg, ${accent}33, #0f172a)`,
            borderBottom: `2px solid ${accent}`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 8,
            textAlign: "center",
            fontSize: 11,
            color: "#e2e8f0",
            fontWeight: 600,
          }}
        >
          {title}
        </div>
      )}
      <div style={{ padding: "8px 10px" }}>
        <div style={{ fontSize: 12, fontWeight: 700, color: "#fff" }}>{title}</div>
        <div style={{ fontSize: 11, color: "#cbd5e1", marginTop: 2 }}>{subtitle}</div>
      </div>
    </div>
  );
}