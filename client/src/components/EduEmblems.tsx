import { useEffect, useState } from "react";
/** Official Ethiopian Defence University Crest matching the official banner */
export function EduOfficialCrest({ size = 56 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" role="img" aria-label="Ethiopian Defence University Crest">
      {/* White circular badge */}
      <circle cx="60" cy="60" r="57" fill="#FFFFFF" stroke="#E5E7EB" strokeWidth="2" />

      {/* Golden Sun Rays */}
      {[-75, -60, -45, -30, -15, 0, 15, 30, 45, 60, 75].map((deg) => (
        <polygon
          key={deg}
          points="58,54 62,54 60,12"
          fill="#E67E22"
          opacity="0.9"
          transform={`rotate(${deg} 60 56)`}
        />
      ))}

      {/* Blue Half-Gear Arch */}
      <path
        d="M 28 60 A 32 32 0 0 1 92 60"
        fill="none"
        stroke="#1E3A8A"
        strokeWidth="9"
      />
      {[-75, -50, -25, 0, 25, 50, 75].map((deg) => (
        <rect
          key={deg}
          x="56.5"
          y="20"
          width="7"
          height="8"
          rx="1.5"
          fill="#1E3A8A"
          transform={`rotate(${deg} 60 60)`}
        />
      ))}
      <circle cx="60" cy="60" r="24" fill="#FFFFFF" />

      {/* Crossed Swords */}
      <line x1="40" y1="74" x2="80" y2="38" stroke="#64748B" strokeWidth="2.4" strokeLinecap="round" />
      <line x1="80" y1="74" x2="40" y2="38" stroke="#64748B" strokeWidth="2.4" strokeLinecap="round" />

      {/* Center Golden Medallion */}
      <circle cx="60" cy="56" r="14" fill="#F59E0B" stroke="#92400E" strokeWidth="1.5" />
      <ellipse cx="60" cy="56" rx="9" ry="3.8" fill="none" stroke="#FFFBEB" strokeWidth="1.2" transform="rotate(30 60 56)" />
      <ellipse cx="60" cy="56" rx="9" ry="3.8" fill="none" stroke="#FFFBEB" strokeWidth="1.2" transform="rotate(-30 60 56)" />

      {/* Open Blue Book + 2001 */}
      <path d="M 16 74 Q 38 66 60 76 Q 82 66 104 74 L 96 89 Q 78 82 60 90 Q 42 82 24 89 Z" fill="#1D4ED8" />
      <path d="M 22 76 Q 41 70 60 78 Q 79 70 98 76 L 93 86 Q 77 80 60 87 Q 43 80 27 86 Z" fill="#3B82F6" />
      <text x="80" y="81" textAnchor="middle" fontSize="6.5" fontWeight="800" fill="#FFFFFF" fontFamily="var(--font-mono)">
        2001
      </text>

      {/* Bottom Star Seal */}
      <circle cx="60" cy="91" r="6.5" fill="#0EA5E9" stroke="#FFFFFF" strokeWidth="1.2" />
      <circle cx="60" cy="91" r="2.5" fill="#FACC15" />
    </svg>
  );
}

/** College of Engineering Emblem: Red gear, atomic symbol, open book & torch */
export function CoeEmblem({ size = 38 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label="College of Engineering Emblem">
      <circle cx="50" cy="50" r="42" fill="#991B1B" stroke="#FCA5A5" strokeWidth="3" />
      {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
        <rect
          key={deg}
          x="45"
          y="3"
          width="10"
          height="10"
          rx="2"
          fill="#B91C1C"
          transform={`rotate(${deg} 50 50)`}
        />
      ))}
      <circle cx="50" cy="50" r="32" fill="#FFFFFF" />
      <ellipse cx="50" cy="46" rx="20" ry="8" fill="none" stroke="#B91C1C" strokeWidth="2" transform="rotate(30 50 46)" />
      <ellipse cx="50" cy="46" rx="20" ry="8" fill="none" stroke="#B91C1C" strokeWidth="2" transform="rotate(-30 50 46)" />
      <circle cx="50" cy="46" r="3.5" fill="#D97706" />
      <path d="M50 18 Q56 26 50 34 Q44 26 50 18 Z" fill="#F59E0B" />
      <path d="M30 62 Q40 57 50 62 Q60 57 70 62 L70 73 Q60 68 50 73 Q40 68 30 73 Z" fill="#1E293B" />
    </svg>
  );
}
 

export function EduLogoImage({
  size = 48,
  customUrl,
}: {
  size?: number;
  customUrl?: string | null;
}) {
  const candidates = [
    ...(customUrl ? [customUrl] : []),
    "/campus/logo.png",
    "/campus/logo.jpg",
    "/campus/edu-logo.png",
    "/campus/edu-logo.jpg",
    "/campus/edu-gate.jpg",
  ];

  const [idx, setIdx] = useState(0);

  useEffect(() => {
    setIdx(0);
  }, [customUrl]);

  const currentSrc = candidates[idx];
  if (!currentSrc) {
    return <EduOfficialCrest size={size} />;
  }

  return (
    <img
      src={currentSrc}
      alt="EDU Logo"
      onError={() => setIdx((prev) => prev + 1)}
      style={{
        width: size,
        height: size,
        objectFit: "cover",
        borderRadius: "50%",
        background: "#FFFFFF",
        border: "2px solid #E5E7EB",
        flexShrink: 0,
      }}
    />
  );
}