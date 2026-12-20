import { useState, type ReactNode } from 'react';
import { CENTERS, WORLD, WORLD_PATH } from '../../world-map.generated';
import { PlotArea, PlotTooltip } from './Plot';
import { dataColor, type DataTone } from '../tokens';

interface MapPoint<T> {
  code: string | null;
  weight: number;
  label: string;
  data: T;
}

/** 국가별 원 넓이로 수치를 비교하는 공통 지도. 업무 데이터와 툴팁 내용은 호출자가 제공. */
export const WorldMap = <T,>({
  points,
  label,
  tone = 'normal',
  renderTooltip,
}: {
  points: MapPoint<T>[];
  label: string;
  tone?: DataTone;
  renderTooltip: (data: T) => ReactNode;
}) => {
  const [hoveredCode, setHoveredCode] = useState<string | null>(null);
  const known = points.filter((point) => point.code && CENTERS[point.code]);
  const max = Math.max(...known.map((point) => point.weight), 1);
  const radius = (weight: number) => 3 + Math.sqrt(Math.max(weight, 0) / max) * 16;
  const hovered = known.find((point) => point.code === hoveredCode);

  return (
    <PlotArea>
      <svg viewBox={`0 0 ${WORLD.width} ${WORLD.height}`} className="block w-full" role="group" aria-label={label}>
        <path d={WORLD_PATH} fill="var(--color-sunken)" stroke="var(--color-line)" strokeWidth={0.4} />
        {[...known]
          .sort((a, b) => b.weight - a.weight)
          .map((point) => {
            const [x, y] = CENTERS[point.code!];
            return (
              <circle
                key={point.code}
                cx={x}
                cy={y}
                r={radius(point.weight)}
                fill={dataColor[tone]}
                fillOpacity={hovered && hovered.code !== point.code ? 0.2 : 0.6}
                stroke="var(--color-panel)"
                strokeWidth={1.5}
                tabIndex={0}
                role="img"
                aria-label={point.label}
                onFocus={() => setHoveredCode(point.code)}
                onBlur={() => setHoveredCode(null)}
                onPointerEnter={() => setHoveredCode(point.code)}
                onPointerLeave={() => setHoveredCode(null)}
              />
            );
          })}
      </svg>
      {hovered?.code && (
        <PlotTooltip
          x={(CENTERS[hovered.code][0] / WORLD.width) * 100}
          y={((CENTERS[hovered.code][1] - radius(hovered.weight)) / WORLD.height) * 100}
        >
          {renderTooltip(hovered.data)}
        </PlotTooltip>
      )}
    </PlotArea>
  );
};
