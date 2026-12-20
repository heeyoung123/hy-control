import type { HTMLAttributes, ReactNode } from 'react';
import { space, textColor, textSize, type Space, type TextColor, type TextSize } from '../tokens';

export interface TextProps extends Omit<HTMLAttributes<HTMLElement>, 'className' | 'style' | 'color'> {
  as?: 'span' | 'p' | 'div' | 'strong' | 'code';
  size?: TextSize;
  tone?: TextColor;
  mono?: boolean;
  weight?: 'normal' | 'medium' | 'bold';
  truncate?: boolean;
  nowrap?: boolean;
  push?: boolean;
  grow?: boolean;
  mt?: Space;
}

export const textClass = ({ size = 'sm', tone = 'default', mono, weight = 'normal', truncate, nowrap }: TextProps) =>
  `${textSize[size]} ${textColor[tone]} ${mono ? 'font-mono' : ''} ${{ normal: 'font-normal', medium: 'font-medium', bold: 'font-bold' }[weight]} ${truncate ? 'min-w-0 truncate' : ''} ${nowrap ? 'whitespace-nowrap' : ''}`;

export const Text = ({
  as: Tag = 'span',
  size,
  tone,
  mono,
  weight,
  truncate,
  nowrap,
  push,
  grow,
  mt,
  ...props
}: TextProps) => (
  <Tag
    {...props}
    className={textClass({ size, tone, mono, weight, truncate, nowrap })}
    style={{ marginLeft: push ? 'auto' : undefined, flex: grow ? '1 1 0%' : undefined, marginTop: mt && space[mt] }}
  />
);

export const Paragraph = (props: Omit<TextProps, 'as'>) => <Text {...props} as="p" />;
export const Strong = ({ weight = 'bold', ...props }: Omit<TextProps, 'as'>) => (
  <Text {...props} as="strong" weight={weight} />
);
export const Code = ({ mono = true, ...props }: Omit<TextProps, 'as'>) => <Text {...props} as="code" mono={mono} />;

export const RecordStatus = ({ bad, children }: { bad: boolean; children: ReactNode }) => (
  <span className={`w-10 text-right font-mono text-xs ${bad ? 'text-bad' : 'text-ink-faint'}`}>{children}</span>
);
