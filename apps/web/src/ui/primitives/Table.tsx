import type { ReactNode, TdHTMLAttributes } from 'react';
import { textClass, type TextProps } from './Text';

export const Table = ({ head, children }: { head: string[]; children: ReactNode }) => (
  <div className="-mx-4 overflow-x-auto">
    <table className="w-full min-w-[640px] border-collapse text-left text-sm">
      <thead>
        <tr className="border-b border-line">
          {head.map((h, i) => (
            <th key={`${h}-${i}`} className="px-4 pb-2 text-xs font-medium text-ink-faint">
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="[&>tr]:border-b [&>tr]:border-line [&>tr:last-child]:border-0 [&>tr]:transition-colors [&>tr:hover]:bg-ok/5">
        {children}
      </tbody>
    </table>
  </div>
);

export const Tr = ({ children, selected = false }: { children: ReactNode; selected?: boolean }) => (
  <tr className={selected ? 'bg-sunken/60' : undefined}>{children}</tr>
);

type CellProps = Omit<TdHTMLAttributes<HTMLTableCellElement>, 'className' | 'style' | 'color'> &
  Pick<TextProps, 'size' | 'tone' | 'mono' | 'weight' | 'nowrap'> & {
    width?: 'status' | 'ip';
    truncate?: 'image' | 'paths';
  };
export const Td = ({ size = 'sm', tone, mono, weight, nowrap, width, truncate, ...props }: CellProps) => (
  <td
    {...props}
    className={`px-4 py-2.5 align-middle ${textClass({ size, tone, mono, weight, nowrap })} ${width === 'status' ? 'w-52' : width === 'ip' ? 'w-32' : ''} ${truncate === 'image' ? 'max-w-48 truncate' : truncate === 'paths' ? 'max-w-72 truncate' : ''}`}
  />
);
