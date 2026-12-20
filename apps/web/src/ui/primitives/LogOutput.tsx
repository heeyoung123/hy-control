import type { ReactNode, Ref } from 'react';

export const LogOutput = ({ ref, children }: { ref?: Ref<HTMLPreElement>; children: ReactNode }) => (
  <pre
    ref={ref}
    className="h-[60vh] overflow-auto whitespace-pre-wrap break-all border border-line bg-screen p-4 font-mono text-xs leading-relaxed text-screen-ink"
  >
    {children}
  </pre>
);
