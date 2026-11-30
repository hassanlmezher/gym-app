/**
 * StrengthLog mark: one sleeve of a competition barbell loaded the way meets load it —
 * red 25, blue 20, yellow 15, green 10 from the collar out. Read left to right, the plates rise: progress.
 * Master files live in brand/logo/.
 */
const PLATES = [
  { x: 51.5, w: 22, h: 72, fill: "#3FB36B", kg: 10 },
  { x: 81.5, w: 24, h: 112, fill: "#F2B632", kg: 15 },
  { x: 113.5, w: 26, h: 156, fill: "#2F63D6", kg: 20 },
  { x: 147.5, w: 30, h: 200, fill: "#E0262F", kg: 25 },
];
const CY = 126;

export function LogoMark({ size = 32, className = "", mono }: { size?: number; className?: string; mono?: string }) {
  const bar = mono ?? "var(--chalk)";
  return (
    <svg width={size} height={size} viewBox="0 0 256 256" className={className} role="img" aria-label="StrengthLog">
      <rect data-logo-bar x="17.5" y={CY - 8} width="221" height="16" rx="8" fill={bar} />
      {PLATES.map((p) => (
        <rect key={p.kg} data-logo-plate={p.kg} x={p.x} y={CY - p.h / 2} width={p.w} height={p.h} rx="6" fill={mono ?? p.fill} />
      ))}
      <rect data-logo-collar x="185.5" y={CY - 28} width="14" height="56" rx="4" fill={bar} />
    </svg>
  );
}

/** Mark + wordmark, set in the app's display face. */
export function Logo({ size = 28, className = "" }: { size?: number; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <LogoMark size={size} />
      <span className="font-display leading-none font-extrabold tracking-[-0.01em] uppercase italic" style={{ fontSize: size * 0.72 }}>
        Strength<span className="text-red">Log</span>
      </span>
    </span>
  );
}
