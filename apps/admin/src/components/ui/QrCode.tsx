import qrcode from "qrcode-generator";
import { useMemo, type ReactNode } from "react";

/**
 * Renders a QR code locally from an otpauth URI. The URI is never sent to an
 * external image service, never stored, and exists only in this component's
 * render pass (ADR-0025). Quiet zone 4 modules; crisp edges for scanning.
 */
export function QrCode({ value, label }: { value: string; label: string }): ReactNode {
  const matrix = useMemo(() => {
    const code = qrcode(0, "M");
    code.addData(value);
    code.make();
    const count = code.getModuleCount();
    let path = "";
    for (let row = 0; row < count; row += 1) {
      for (let col = 0; col < count; col += 1) {
        if (code.isDark(row, col)) path += `M${col + 4} ${row + 4}h1v1h-1z`;
      }
    }
    return { size: count + 8, path };
  }, [value]);

  return (
    <svg
      className="enrol-qr"
      viewBox={`0 0 ${matrix.size} ${matrix.size}`}
      role="img"
      aria-label={label}
      shapeRendering="crispEdges"
    >
      <rect className="enrol-qr__bg" width={matrix.size} height={matrix.size} />
      <path className="enrol-qr__fg" d={matrix.path} />
    </svg>
  );
}
