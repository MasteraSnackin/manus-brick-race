import { Link } from "wouter";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      className={className}
      role="img"
      aria-label="Manus Brick Race brick mark"
    >
      <rect x="1.5" y="1.5" width="61" height="61" rx="14" fill="#FAF5E9" stroke="#17171F" strokeWidth="3" />
      <rect x="10" y="27" width="44" height="25" rx="5" fill="#2447D8" stroke="#17171F" strokeWidth="3" />
      <rect x="14" y="18" width="14" height="12" rx="4" fill="#F5C242" stroke="#17171F" strokeWidth="3" />
      <rect x="36" y="18" width="14" height="12" rx="4" fill="#E23B34" stroke="#17171F" strokeWidth="3" />
      <circle cx="21" cy="18" r="5" fill="#F5C242" stroke="#17171F" strokeWidth="3" />
      <circle cx="43" cy="18" r="5" fill="#E23B34" stroke="#17171F" strokeWidth="3" />
      <path d="M18 38h10M18 45h20" stroke="#FAF5E9" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <Link href="/" className="group flex items-center gap-2.5" aria-label="Manus Brick Race home">
      <LogoMark className="h-10 w-10 shrink-0 transition-transform duration-200 group-hover:-rotate-6" />
      {!compact && (
        <span className="leading-none">
          <span className="block text-[9px] font-bold uppercase tracking-[0.34em] text-muted-ink">
            Manus
          </span>
          <span className="mt-0.5 block font-display text-[1.35rem] font-bold leading-none tracking-tight text-ink">
            BRICK<span className="text-cobalt">RACE</span>
            <span className="ml-0.5 inline-block h-2 w-2 rounded-[2px] bg-brick align-baseline" />
          </span>
        </span>
      )}
    </Link>
  );
}
