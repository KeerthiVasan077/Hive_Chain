export function KpiSkeletonGrid() {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="glass-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="skeleton h-4 w-24" />
            <div className="skeleton h-10 w-10 rounded-full" />
          </div>
          <div className="skeleton h-8 w-20" />
          <div className="skeleton h-3 w-32" />
        </div>
      ))}
    </div>
  );
}

export function CardSkeleton({ height = 'h-64' }: { height?: string }) {
  return <div className={`skeleton w-full ${height} rounded-2xl border border-amber-500/10`} />;
}
