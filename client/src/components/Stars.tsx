import { Star } from "lucide-react";

const SIZES = {
  sm: "h-3.5 w-3.5",
  md: "h-5 w-5",
  lg: "h-8 w-8",
  xl: "h-11 w-11",
};

export function Stars({
  value,
  size = "md",
  animate = false,
  className = "",
}: {
  value: number;
  size?: keyof typeof SIZES;
  animate?: boolean;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-0.5 ${className}`}
      aria-label={`${value} of 3 accuracy stars`}
      role="img"
    >
      {[1, 2, 3].map((index) => (
        <Star
          key={index}
          className={`${SIZES[size]} ${
            index <= value ? "fill-sun text-ink" : "fill-transparent text-ink/20"
          } ${animate && index <= value ? "animate-star" : ""}`}
          style={animate ? { animationDelay: `${index * 120}ms` } : undefined}
          strokeWidth={1.8}
        />
      ))}
    </span>
  );
}
