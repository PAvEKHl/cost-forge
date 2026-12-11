'use client';

export function StatCard({
  label,
  value,
  sub,
  accent = 'neon',
}: {
  label: string;
  value: string;
  sub?: string;
  accent?: 'neon' | 'acid' | 'magenta' | 'danger';
}) {
  const colorVar = `var(--${accent})`;
  return (
    <div className="cyber-panel p-4 relative overflow-hidden min-w-0">
      <div
        className="absolute top-0 left-0 right-0 h-px"
        style={{ background: `linear-gradient(90deg, transparent, ${colorVar}, transparent)` }}
      />
      <div className="absolute -right-3 -bottom-3 font-display text-6xl font-black opacity-[0.06] select-none">
        {label.slice(0, 1)}
      </div>
      <div className="cyber-title">{label}</div>
      <div
        className="font-display text-xl sm:text-2xl md:text-[28px] mt-2 neon-text truncate tabular-nums"
        style={{ color: colorVar }}
        title={value}
      >
        {value}
      </div>
      {sub && (
        <div className="font-mono text-[11px] text-muted mt-1 truncate tabular-nums" title={sub}>
          {sub}
        </div>
      )}
    </div>
  );
}
