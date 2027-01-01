import { useEffect, useRef } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Html5QrcodeScanner } from "html5-qrcode";
import { Printer } from "lucide-react";
import AppModal from "./AppModal";

/** Printable QR sticker card for laptops, medical instruments & lab tools */
export function QrAssetSticker({
  assetTag,
  serialNumber,
  itemName,
  size = 112,
}: {
  assetTag: string;
  serialNumber: string;
  itemName: string;
  size?: number;
}) {
  const payload = JSON.stringify({ tag: assetTag, sn: serialNumber });
  return (
    <div
      style={{
        border: "1px dashed #94A3B8",
        borderRadius: 10,
        padding: 12,
        textAlign: "center",
        background: "#FFFFFF",
        display: "grid",
        justifyItems: "center",
        gap: 6,
      }}
    >
      <div style={{ fontSize: 11, fontWeight: 700, color: "#0D1B2A" }}>{itemName}</div>
      <QRCodeSVG value={payload} size={size} level="M" includeMargin />
      <code className="mono-id" style={{ fontSize: 11, fontWeight: 700 }}>{assetTag}</code>
      <div style={{ fontSize: 10, color: "#6B7280", fontFamily: "var(--font-mono)" }}>S/N: {serialNumber}</div>
    </div>
  );
}

/** Live phone/webcam QR scanner modal for instant asset check-in/check-out */
export function QrScannerModal({
  onScan,
  onClose,
}: {
  onScan: (decodedTag: string) => void;
  onClose: () => void;
}) {
  const containerId = "edu-qr-reader";
  const scannedRef = useRef(false);

  useEffect(() => {
    const scanner = new Html5QrcodeScanner(
      containerId,
      { fps: 10, qrbox: { width: 230, height: 230 } },
      false
    );

    scanner.render(
      (decodedText) => {
        if (scannedRef.current) return;
        scannedRef.current = true;
        let tag = decodedText.trim();
        try {
          const parsed = JSON.parse(decodedText) as { tag?: string };
          if (parsed.tag) tag = parsed.tag;
        } catch {
          // Plain text QR value
        }
        scanner.clear().catch(() => {});
        onScan(tag);
      },
      () => {
        // Ignore frame-level scan misses
      }
    );

    return () => {
      scanner.clear().catch(() => {});
    };
  }, [onScan]);

  return (
    <AppModal
      title="Scan Asset QR Code"
      subtitle="Point your phone camera or webcam at an EDU asset sticker"
      wide={false}
      accent="#1ABC9C"
      onClose={onClose}
    >
      <div id={containerId} style={{ width: "100%", borderRadius: 8, overflow: "hidden" }} />
      <p style={{ fontSize: 12, color: "#6B7280", marginBottom: 0, textAlign: "center" }}>
        Tip: HTTPS (Caddy) is required on mobile browsers for live camera access over campus Wi-Fi.
      </p>
    </AppModal>
  );
}

/** Printable sheet wrapper for multiple QR stickers */
export function QrStickerSheet({
  assets,
}: {
  assets: Array<{ id: string; assetTag: string; serialNumber: string; item: { name: string } }>;
}) {
  return (
    <div>
      <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 12 }}>
        <button onClick={() => window.print()} style={{ background: "#0D1B2A", color: "#fff", border: "none", display: "inline-flex", alignItems: "center", gap: 6 }}>
          <Printer size={14} /> Print QR Sticker Sheet
        </button>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(185px, 1fr))", gap: 12 }}>
        {assets.map((a) => (
          <QrAssetSticker
            key={a.id}
            assetTag={a.assetTag}
            serialNumber={a.serialNumber}
            itemName={a.item.name}
          />
        ))}
      </div>
    </div>
  );
}