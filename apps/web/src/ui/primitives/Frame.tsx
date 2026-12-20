import type { HTMLAttributes, ReactNode } from 'react';
import { columnSpan, frameTone, frameVariants, space, type Space } from '../tokens';

export const Frame = ({
  as: Tag = 'div',
  variant = 'plain',
  tone,
  span = 'auto',
  mt,
  push,
  dimensions,
  children,
  ...props
}: Omit<HTMLAttributes<HTMLElement>, 'className' | 'style'> & {
  as?: 'div' | 'section' | 'header' | 'main' | 'nav' | 'span';
  variant?: keyof typeof frameVariants;
  tone?: keyof typeof frameTone;
  span?: keyof typeof columnSpan;
  mt?: Space;
  push?: boolean;
  children?: ReactNode;
  dimensions?: { width: number; height: number };
}) => (
  <Tag
    {...props}
    className={`${frameVariants[variant]} ${tone ? frameTone[tone] : ''} ${columnSpan[span]}`}
    style={{
      width: dimensions?.width,
      height: dimensions?.height,
      marginTop: mt && space[mt],
      marginLeft: push ? 'auto' : undefined,
    }}
  >
    {children}
  </Tag>
);

export const Heading = ({
  level = 2,
  tone = 'default',
  children,
}: {
  level?: 1 | 2;
  tone?: 'default' | 'bad';
  children: ReactNode;
}) => {
  const Tag = level === 1 ? 'h1' : 'h2';
  return (
    <Tag
      className={`${level === 1 ? 'font-display text-2xl font-medium tracking-tight sm:text-3xl' : 'text-sm font-medium'} ${tone === 'bad' ? 'text-bad' : 'text-ink'}`}
    >
      {children}
    </Tag>
  );
};

export const Divider = () => <span aria-hidden="true" className="mx-2 h-3 border-l border-line" />;
