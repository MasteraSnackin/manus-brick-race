import {
  BRICK_PALETTE,
  BrickColor,
  BrickPart,
  colorHex,
} from "@shared/brick";

type Variant = "1x1" | "1x2" | "2x2";

const SIZES: Record<Variant, [number, number]> = {
  "1x1": [34, 34],
  "1x2": [66, 34],
  "2x2": [66, 66],
};

const STUDS: Record<Variant, Array<[number, number]>> = {
  "1x1": [[17, 17]],
  "1x2": [
    [17, 17],
    [49, 17],
  ],
  "2x2": [
    [17, 17],
    [49, 17],
    [17, 49],
    [49, 49],
  ],
};

export function BrickIcon({
  color,
  variant = "1x2",
  className,
  title,
}: {
  color: BrickColor;
  variant?: Variant;
  className?: string;
  title?: string;
}) {
  const [w, h] = SIZES[variant];
  const hex = colorHex(color);
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      className={className}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      {/* Body shadow */}
      <rect
        x="3"
        y="5"
        width={w - 4}
        height={h - 4}
        rx="7"
        fill="rgba(23,23,31,0.18)"
      />
      {/* Body */}
      <rect
        x="2"
        y="2"
        width={w - 4}
        height={h - 4}
        rx="7"
        fill={hex}
        stroke="#17171F"
        strokeWidth="2"
      />
      {/* Top-left sheen */}
      <path
        d={`M8 7 Q8 5 11 5 L${w - 12} 5`}
        stroke="rgba(255,255,255,0.55)"
        strokeWidth="2"
        strokeLinecap="round"
        fill="none"
      />
      {STUDS[variant].map(([cx, cy]) => (
        <g key={`${cx}-${cy}`}>
          <circle
            cx={cx}
            cy={cy}
            r="7.2"
            fill={hex}
            stroke="#17171F"
            strokeWidth="2"
          />
          <circle
            cx={cx - 1.6}
            cy={cy - 1.6}
            r="2.4"
            fill="rgba(255,255,255,0.45)"
          />
        </g>
      ))}
    </svg>
  );
}

/** Small stacked-brick illustration used on set cards. */
export function BrickStack({
  parts,
  accent,
  className,
}: {
  parts?: BrickPart[];
  accent: BrickColor;
  className?: string;
}) {
  const colors: BrickColor[] = [];
  for (const part of parts ?? []) {
    if (colors.length >= 3) break;
    if (part.color !== accent) colors.push(part.color);
  }
  while (colors.length < 3) {
    colors.push(
      (["yellow", "red", "blue"] as BrickColor[])[colors.length] ?? "yellow"
    );
  }
  return (
    <div className={`relative ${className ?? "h-28 w-32"}`} aria-hidden="true">
      <div className="absolute left-1 top-[62%] w-[88%] -rotate-2">
        <BrickIcon color={colors[0]} variant="1x2" className="w-full" />
      </div>
      <div className="absolute left-[12%] top-[36%] w-[74%] rotate-2">
        <BrickIcon color={colors[1]} variant="1x2" className="w-full" />
      </div>
      <div className="absolute left-[30%] top-[12%] w-[42%] -rotate-3">
        <BrickIcon color={accent} variant="1x1" className="w-full" />
      </div>
    </div>
  );
}

/** Row of colour dots for compact parts summaries. */
export function ColorDots({
  parts,
  limit = 6,
}: {
  parts: BrickPart[];
  limit?: number;
}) {
  return (
    <div className="flex items-center gap-1">
      {parts.slice(0, limit).map((part) => (
        <span
          key={part.color}
          className="inline-block h-3 w-3 rounded-full border border-ink/50"
          style={{ backgroundColor: BRICK_PALETTE[part.color].hex }}
          title={`${BRICK_PALETTE[part.color].label} × ${part.count}`}
        />
      ))}
      {parts.length > limit && (
        <span className="text-[10px] font-bold text-muted-ink">
          +{parts.length - limit}
        </span>
      )}
    </div>
  );
}
