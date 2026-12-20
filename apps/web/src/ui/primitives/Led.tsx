import { type Tone, toneBg } from '../tone';

export const Led = ({
  tone,
  label,
  pulse,
  size = 'small',
}: {
  tone: Tone;
  label?: string;
  pulse?: boolean;
  size?: 'small' | 'regular';
}) => (
  <span
    role="img"
    aria-label={label ?? tone}
    className={`relative inline-flex shrink-0 ${size === 'small' ? 'size-1.5' : 'size-2'}`}
  >
    {pulse && (
      <span className={`absolute inline-flex size-full animate-ping rounded-full opacity-60 ${toneBg[tone]}`} />
    )}
    <span className={`relative inline-flex size-full rounded-full ${toneBg[tone]}`} />
  </span>
);
