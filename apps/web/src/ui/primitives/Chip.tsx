import type { ReactNode } from 'react';

export const Chip = ({ children, accent }: { children: ReactNode; accent?: boolean }) => (
  <span
    className={`rounded-md border bg-paper/60 px-1.5 py-0.5 font-mono text-micro ${accent ? 'border-accent/30 text-accent' : 'border-line text-ink-muted'}`}
  >
    {children}
  </span>
);
