import type { ReactNode, Ref } from 'react';

// 도표 위에 좌표로 배치하는 요소만 실제 위치 값을 받음.
export const PlotArea = ({ children, ref }: { children: ReactNode; ref?: Ref<HTMLDivElement> }) => (
  <div ref={ref} className="relative min-w-0">
    {children}
  </div>
);

export const PlotTooltip = ({ x, y, children }: { x: number; y: number; children: ReactNode }) => (
  <div
    role="tooltip"
    className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-md border border-line bg-paper/95 px-2.5 py-1.5 text-caption shadow-lg"
    style={{ left: `${x}%`, top: `${y}%` }}
  >
    {children}
  </div>
);

export const PlotFigure = ({ caption, children }: { caption: ReactNode; children: ReactNode }) => (
  <figure className="min-w-0">
    <figcaption className="mb-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">{caption}</figcaption>
    {children}
  </figure>
);

export const ChartTooltip = ({ x, width, children }: { x: number; width: number; children: ReactNode }) => (
  <div
    className="pointer-events-none absolute top-1 z-10 rounded-md border border-line bg-paper/95 px-2.5 py-1.5 font-mono text-caption text-ink shadow-lg"
    style={x > width - 150 ? { right: width - x + 10 } : { left: x + 10 }}
  >
    {children}
  </div>
);

export const PlotEmpty = ({ height, children }: { height: number; children: ReactNode }) => (
  <div
    className="grid place-items-center rounded-lg border border-dashed border-line text-xs text-ink-faint"
    style={{ height }}
  >
    {children}
  </div>
);

export const ColorKey = ({ color, shape = 'dot' }: { color: string; shape?: 'dot' | 'line' }) => (
  <span
    aria-hidden="true"
    className={`${shape === 'dot' ? 'size-2' : 'h-0.5 w-3'} shrink-0 rounded-full`}
    style={{ background: color }}
  />
);
