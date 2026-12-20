import type { SVGProps } from 'react';

type Props<T extends SVGElement> = Omit<SVGProps<T>, 'className' | 'style'>;

export const Svg = ({ overflow, ...props }: Omit<Props<SVGSVGElement>, 'overflow'> & { overflow?: boolean }) => (
  <svg {...props} className={`block ${overflow ? 'overflow-visible' : ''}`} />
);
export const SvgGroup = (props: Props<SVGGElement>) => <g {...props} />;
export const SvgLine = (props: Props<SVGLineElement>) => <line {...props} />;
export const SvgPath = (props: Props<SVGPathElement>) => <path {...props} />;
export const SvgCircle = (props: Props<SVGCircleElement>) => <circle {...props} />;
export const SvgRect = (props: Props<SVGRectElement>) => <rect {...props} />;
export const SvgText = (props: Props<SVGTextElement>) => (
  <text {...props} className="fill-ink-faint font-mono text-micro" />
);
