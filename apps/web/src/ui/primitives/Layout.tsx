import type { CSSProperties, HTMLAttributes, ReactNode } from 'react';
import { columns, columnSpan, space, type Space } from '../tokens';

type Common = Omit<HTMLAttributes<HTMLElement>, 'className' | 'style'> & {
  children?: ReactNode;
  gap?: Space;
  mt?: Space;
  push?: boolean;
  grow?: boolean;
};
const spacing = ({ gap, mt, push, grow }: Pick<Common, 'gap' | 'mt' | 'push' | 'grow'>): CSSProperties => ({
  gap: gap && space[gap],
  marginTop: mt && space[mt],
  marginLeft: push ? 'auto' : undefined,
  flex: grow ? '1 1 0%' : undefined,
});

export const Stack = ({ gap = 'lg', mt, push, grow, ...props }: Common) => (
  <div {...props} className="flex min-w-0 flex-col" style={spacing({ gap, mt, push, grow })} />
);

export const Row = ({
  gap = 'sm',
  mt,
  push,
  grow,
  wrap = false,
  align = 'center',
  justify = 'start',
  ...props
}: Common & {
  wrap?: boolean;
  align?: 'center' | 'end' | 'baseline' | 'start';
  justify?: 'start' | 'between' | 'end';
}) => (
  <div
    {...props}
    className={`flex min-w-0 ${wrap ? 'flex-wrap' : ''} ${{ center: 'items-center', end: 'items-end', baseline: 'items-baseline', start: 'items-start' }[align]} ${{ start: '', between: 'justify-between', end: 'justify-end' }[justify]}`}
    style={spacing({ gap, mt, push, grow })}
  />
);

export const Grid = ({
  columns: layout = 'one',
  gap = 'lg',
  mt,
  ...props
}: Common & { columns?: keyof typeof columns }) => (
  <div {...props} className={`grid min-w-0 ${columns[layout]}`} style={spacing({ gap, mt })} />
);

export const GridItem = ({ span = 'auto', children }: { span?: keyof typeof columnSpan; children: ReactNode }) => (
  <div className={`min-w-0 ${columnSpan[span]}`}>{children}</div>
);

export const Inset = ({ mt = 'none', children }: { mt?: Space; children: ReactNode }) => (
  <div style={{ marginTop: space[mt] }}>{children}</div>
);

export const Card = ({
  children,
  tone = 'default',
  padding = 'md',
}: {
  children: ReactNode;
  tone?: 'default' | 'bad' | 'ok';
  padding?: Space;
}) => (
  <div
    className={`min-w-0 rounded-panel border ${tone === 'bad' ? 'border-bad/60 bg-bad/5' : tone === 'ok' ? 'border-ok/40 bg-ok/5' : 'border-line bg-paper/30'}`}
    style={{ padding: space[padding] }}
  >
    {children}
  </div>
);

export const Notice = ({ children }: { children: ReactNode }) => (
  <div className="flex flex-wrap items-center gap-3 rounded border border-bad bg-bad/10 p-3 text-sm">{children}</div>
);

export const List = ({
  children,
  ordered,
  variant = 'plain',
  gap = 'sm',
  columns: layout,
  mt = 'none',
}: {
  children: ReactNode;
  ordered?: boolean;
  variant?: 'plain' | 'records' | 'history';
  gap?: Space;
  columns?: keyof typeof columns;
  mt?: Space;
}) => {
  const Tag = ordered ? 'ol' : 'ul';
  return (
    <Tag
      className={`${layout ? `grid ${columns[layout]}` : 'flex flex-col'} ${variant === 'records' ? 'divide-y divide-line/70 border-y border-line' : variant === 'history' ? 'border-t border-line pt-3 font-mono text-xs text-ink-muted' : ''}`}
      style={{ gap: variant === 'records' ? 0 : space[gap], marginTop: space[mt] }}
    >
      {children}
    </Tag>
  );
};

export const ListItem = ({
  children,
  variant = 'plain',
}: {
  children: ReactNode;
  variant?: 'plain' | 'record' | 'row' | 'card' | 'bot' | 'ranking' | 'domain';
}) => (
  <li
    className={
      {
        plain: 'min-w-0',
        ranking: 'grid min-w-0 grid-cols-[1.5rem_1fr_auto] items-center gap-2 text-sm',
        domain: 'flex items-center gap-2 py-1 text-xs',
        record: 'flex min-w-0 items-center gap-3 py-2 text-sm',
        row: 'flex min-w-0 items-center gap-2 text-sm',
        card: 'min-w-0 rounded border border-line bg-paper/30 p-3',
        bot: 'flex min-w-0 items-baseline justify-between rounded-panel border border-line bg-paper/30 px-3 py-2 text-sm',
      }[variant]
    }
  >
    {children}
  </li>
);

export const Inline = ({ gap = 'sm', children }: { gap?: Space; children: ReactNode }) => (
  <span className="inline-flex items-center" style={{ gap: space[gap] }}>
    {children}
  </span>
);
