import { BaseEdge, getBezierPath, type Edge, type EdgeProps } from '@xyflow/react';
import type { Tone } from '../tone';
type FlowEdgeData = { tone: Tone };

const reducedMotion = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const PACKETS = 3;

export const FlowEdge = (props: EdgeProps<Edge<FlowEdgeData, 'flow'>>) => {
  const { id, data, label, sourceX, sourceY, targetX, targetY } = props;
  const [path, labelX, labelY] = getBezierPath(props);
  const tone = data?.tone ?? 'ok';
  const color = `var(--color-${tone === 'off' ? 'ink-faint' : tone})`;
  // 길이에 비례한 속도 (긴 선은 천천히): 대략 초당 160px
  const dur = Math.min(Math.max(Math.hypot(targetX - sourceX, targetY - sourceY) / 160, 1.4), 4);

  return (
    <>
      {/* 바닥 빛 번짐 */}
      <path
        d={path}
        fill="none"
        stroke={color}
        strokeWidth={tone === 'bad' ? 10 : 7}
        strokeLinecap="round"
        opacity={tone === 'bad' ? 0.18 : 0.08}
        style={{ filter: 'blur(3px)' }}
      />
      <BaseEdge
        id={id}
        path={path}
        labelX={labelX}
        labelY={labelY}
        label={label}
        labelStyle={{
          fill: tone === 'bad' ? 'var(--color-bad)' : 'var(--color-ink-muted)',
          fontSize: 11,
          fontFamily: 'var(--font-mono)',
        }}
        labelBgStyle={{
          fill: 'var(--color-panel)',
          stroke: tone === 'bad' ? 'var(--color-bad)' : 'var(--color-line)',
          strokeWidth: 1,
        }}
        labelBgPadding={[8, 4]}
        labelBgBorderRadius={10}
        style={{
          stroke: color,
          strokeWidth: tone === 'bad' ? 2 : 1.25,
          opacity: tone === 'off' ? 0.35 : tone === 'bad' ? 1 : 0.45,
        }}
      />
      {/* 장애: 맥박처럼 깜빡이는 빨간 선, 패킷 없음 = 안 흐름 */}
      {tone === 'bad' && !reducedMotion && (
        <path d={path} fill="none" stroke={color} strokeWidth={2}>
          <animate attributeName="opacity" values="0.9;0.15;0.9" dur="1.4s" repeatCount="indefinite" />
        </path>
      )}
      {tone === 'ok' &&
        !reducedMotion &&
        Array.from({ length: PACKETS }, (_, i) => (
          <circle
            key={i}
            r={3.2}
            fill={color}
            stroke="var(--color-ink)"
            strokeOpacity={0.6}
            strokeWidth={0.8}
            style={{ filter: `drop-shadow(0 0 3px ${color}) drop-shadow(0 0 10px ${color})` }}
          >
            <animateMotion
              dur={`${dur}s`}
              begin={`${(-dur * i) / PACKETS}s`}
              repeatCount="indefinite"
              path={path}
              keyPoints="0;1"
              keyTimes="0;1"
              calcMode="spline"
              keySplines="0.4 0 0.6 1"
            />
          </circle>
        ))}
    </>
  );
};
