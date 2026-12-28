import type { LucideIcon } from 'lucide-react';
import { HexIconBadge } from '../components/HexIconBadge';

interface PlaceholderPageProps {
  title: string;
  phase: string;
  description: string;
  icon: LucideIcon;
}

export function PlaceholderPage({
  title,
  phase,
  description,
  icon,
}: PlaceholderPageProps) {
  return (
    <div className="space-y-6">
      <div className="relative">
        <p className="font-mono text-xs uppercase tracking-[0.18em] text-amber-400/80">
          Scheduled Module • {phase}
        </p>
        <h1 className="mt-1 font-display text-3xl sm:text-4xl font-bold tracking-tight text-amber-50">
          {title}
        </h1>
      </div>

      <div className="glass-card p-10 flex flex-col items-center justify-center text-center gap-4 border-dashed border-amber-500/25">
        <HexIconBadge icon={icon} tone="amber" size="lg" />
        <div className="max-w-md space-y-2">
          <h2 className="font-display text-xl font-semibold text-amber-50">
            Ready for {phase} Integration
          </h2>
          <p className="text-sm text-cream/65 leading-relaxed">{description}</p>
        </div>
        <span className="rounded-full border border-amber-500/25 bg-amber-500/10 px-3.5 py-1 font-mono text-[11px] uppercase tracking-wider text-amber-300">
          Backend API Live
        </span>
      </div>
    </div>
  );
}
