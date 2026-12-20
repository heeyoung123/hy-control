import type { AnchorHTMLAttributes } from 'react';
import { textClass, type TextProps } from './Text';

type LinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'className' | 'style' | 'color'> &
  Pick<TextProps, 'size' | 'tone'>;

export const Link = ({ size = 'caption', tone = 'faint', ...props }: LinkProps) => (
  <a {...props} className={`${textClass({ size, tone })} underline-offset-2 hover:underline`} />
);
