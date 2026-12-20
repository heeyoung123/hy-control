import type { AnchorHTMLAttributes, ButtonHTMLAttributes } from 'react';

type Variant = 'default' | 'primary' | 'danger' | 'ghost';

const variants: Record<Variant, string> = {
  default: 'border-line bg-sunken/40 text-ink-muted hover:border-ink-faint hover:text-ink',
  primary: 'border-accent/40 bg-accent/10 text-accent hover:bg-accent/20',
  danger: 'border-bad/40 text-bad hover:bg-bad/10',
  ghost: 'border-transparent text-ink-faint hover:bg-sunken hover:text-ink',
};

export const buttonClass = (variant: Variant = 'default') =>
  `inline-flex h-8 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded border px-3 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-30 ${variants[variant]}`;

export const Button = ({
  variant,
  push,
  ...props
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className' | 'style'> & { variant?: Variant; push?: boolean }) => (
  <button type="button" {...props} className={`${buttonClass(variant)} ${push ? 'ml-auto' : ''}`} />
);

export const ButtonLink = ({
  variant,
  ...props
}: Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'className' | 'style'> & { variant?: Variant }) => (
  <a {...props} className={buttonClass(variant)} />
);
