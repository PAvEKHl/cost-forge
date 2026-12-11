'use client';

import { ReactNode } from 'react';

export function Panel({
  title,
  right,
  children,
  className = '',
}: {
  title?: string;
  right?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`cyber-panel cyber-panel-glow p-4 min-w-0 ${className}`}>
      {(title || right) && (
        <div className="flex items-center justify-between gap-2 mb-4">
          <h2 className="cyber-title">{title}</h2>
          {right}
        </div>
      )}
      {children}
    </section>
  );
}
