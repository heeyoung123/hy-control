import { dataColor, type DataTone } from '../tokens';
import { toneBg, type Tone } from '../tone';

export const ProgressBar = ({
  value,
  tone = 'normal',
  size = 'thin',
  label,
  minimum = 0,
}: {
  value: number;
  tone?: DataTone | Tone;
  size?: 'thin' | 'regular';
  label?: string;
  minimum?: number;
}) => {
  const ratio = Math.max(0, Math.min(1, value));
  const color = tone in dataColor ? dataColor[tone as DataTone] : undefined;
  return (
    <div
      className={`${size === 'thin' ? 'h-1' : 'h-1.5'} overflow-hidden rounded-full bg-sunken`}
      role={label ? 'meter' : undefined}
      aria-label={label}
      aria-valuenow={label ? Math.round(ratio * 100) : undefined}
      aria-valuemin={label ? 0 : undefined}
      aria-valuemax={label ? 100 : undefined}
    >
      <div
        className={`h-full rounded-full transition-[width] duration-500 ${color ? '' : toneBg[tone as Tone]}`}
        style={{ width: `${Math.max(ratio, minimum) * 100}%`, background: color }}
      />
    </div>
  );
};
