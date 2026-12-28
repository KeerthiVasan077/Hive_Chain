interface HexLogoProps {
  collapsed?: boolean;
}

export function HexLogo({ collapsed = false }: HexLogoProps) {
  return (
    <div className="flex items-center gap-3 select-none">
      <div className="relative flex h-10 w-10 shrink-0 items-center justify-center">
        {/* Outer subtle glow */}
        <div className="absolute inset-0 rounded-full bg-amber-500/20 blur-md animate-pulse-amber" />
        <svg
          viewBox="0 0 40 40"
          className="relative h-10 w-10"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M20 2.5L35.15 11.25V28.75L20 37.5L4.85 28.75V11.25L20 2.5Z"
            fill="#121620"
            stroke="url(#honeyHexStroke)"
            strokeWidth="2"
          />
          <path
            d="M20 9L29.52 14.5V25.5L20 31L10.48 25.5V14.5L20 9Z"
            fill="rgba(245, 158, 11, 0.14)"
            stroke="rgba(251, 191, 36, 0.45)"
            strokeWidth="1.2"
          />
          <circle
            cx="20"
            cy="20"
            r="4.2"
            fill="url(#honeyCore)"
            className="animate-pulse-amber"
          />
          <defs>
            <linearGradient
              id="honeyHexStroke"
              x1="4"
              y1="2"
              x2="36"
              y2="38"
              gradientUnits="userSpaceOnUse"
            >
              <stop stopColor="#FBBF24" />
              <stop offset="1" stopColor="#B45309" />
            </linearGradient>
            <radialGradient id="honeyCore" cx="0" cy="0" r="1">
              <stop stopColor="#FEF3C7" />
              <stop offset="0.5" stopColor="#FBBF24" />
              <stop offset="1" stopColor="#D97706" />
            </radialGradient>
          </defs>
        </svg>
      </div>
      {!collapsed && (
        <div className="min-w-0">
          <div className="font-display text-lg font-bold tracking-tight text-amber-50 leading-none">
            Hive<span className="text-amber-400">Chain</span>
          </div>
          <div className="mt-1 font-mono text-[10px] uppercase tracking-[0.18em] text-amber-200/60">
            Honey Ledger v1
          </div>
        </div>
      )}
    </div>
  );
}
