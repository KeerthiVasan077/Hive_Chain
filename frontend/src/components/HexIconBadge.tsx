import type { LucideIcon } from 'lucide-react';

interface HexIconBadgeProps {
  icon: LucideIcon;
  tone?: 'amber' | 'emerald' | 'crimson' | 'cyan';
  size?: 'sm' | 'md' | 'lg';
}

const toneClasses: Record<NonNullable<HexIconBadgeProps['tone']>, string> = {
  amber: 'bg-amber-500/15 text-amber-400 border-amber-400/30',
  emerald: 'bg-emerald-500/15 text-emerald-400 border-emerald-400/30',
  crimson: 'bg-red-500/15 text-red-400 border-red-400/30',
  cyan: 'bg-cyan-500/15 text-cyan-300 border-cyan-400/30',
};

const sizeMap = {
  sm: { box: 'h-9 w-9', icon: 'h-4 w-4' },
  md: { box: 'h-11 w-11', icon: 'h-5 w-5' },
  lg: { box: 'h-14 w-14', icon: 'h-6 w-6' },
};

export function HexIconBadge({
  icon: Icon,
  tone = 'amber',
  size = 'md',
}: HexIconBadgeProps) {
  const s = sizeMap[size];
  return (
    <div
      className={`hex-clip relative flex shrink-0 items-center justify-center border ${s.box} ${toneClasses[tone]}`}
    >
      <Icon className={s.icon} />
    </div>
  );
}
