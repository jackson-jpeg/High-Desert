import { encode } from "uqr";

/**
 * The sync link as a QR code, drawn as one SVG path: black modules on white
 * with a 4-module quiet zone, whatever the look, because a phone's camera
 * reads contrast, not themes. Made in the browser; nothing is fetched.
 */

/** The dark modules as an SVG path, one unit per module, offset by the quiet zone. */
export function qrPath(text: string, quiet = 4): { d: string; size: number } {
  const { data, size } = encode(text, { ecc: "M", border: 0 });
  let d = "";
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) if (data[y][x]) d += `M${x + quiet} ${y + quiet}h1v1h-1z`;
  }
  return { d, size: size + quiet * 2 };
}

export function SyncQr({ text, label }: { text: string; label: string }) {
  const { d, size } = qrPath(text);
  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label={label}
      data-testid="sync-qr"
      className="w-[168px] h-[168px] shrink-0"
      shapeRendering="crispEdges"
    >
      <rect width={size} height={size} fill="var(--hd-chrome-lighter)" />
      <path d={d} fill="var(--hd-ink)" />
    </svg>
  );
}
