import { Row } from './primitives/Layout';
import { Text } from './primitives/Text';
import { Frame as Box } from './primitives/Frame';
import { PlotArea, PlotFigure, ChartTooltip, PlotEmpty, ColorKey } from './primitives/Plot';
import { Svg, SvgGroup, SvgLine, SvgText, SvgPath, SvgCircle, SvgRect } from './primitives/Svg';
import { dataColor } from './tokens';
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';

// ponytail: 차트 라이브러리 없이 SVG. 선 차트 + 쌓은 막대 두 가지만 필요해서.
// 색: dataviz 기본 팔레트 어두운 모드 1·2번 (파랑, 주황). #191d20 위에서 검증 통과 (CVD ΔE 27.5)
export const SERIES = [dataColor.normal, dataColor.scanner] as const;

export interface Series {
  key: string;
  label: string;
  color: string;
}

type Point = { t: number } & Record<string, number | null>;

const PAD = { l: 36, r: 12, t: 10, b: 22 };

const useWidth = () => {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(600);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
};

const niceMax = (v: number) => {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  return [1, 2, 2.5, 5, 10].map((m) => m * p).find((m) => m >= v)!;
};

const timeLabel = (t: number, span: number) =>
  new Date(t).toLocaleString(
    'ko-KR',
    span > 86_400_000
      ? { month: 'numeric', day: 'numeric', hour: '2-digit', hour12: false }
      : { hour: '2-digit', minute: '2-digit', hour12: false },
  );

const Legend = ({ series }: { series: Series[] }) => {
  if (series.length < 2) return null;
  return (
    <Row gap="md">
      {series.map((series) => (
        <Row key={series.key}>
          <ColorKey color={series.color} shape="line" />
          <Text size="caption" tone="muted">
            {series.label}
          </Text>
        </Row>
      ))}
    </Row>
  );
};

const Frame = ({
  title,
  value,
  series,
  children,
}: {
  title: string;
  value?: ReactNode;
  series: Series[];
  children: ReactNode;
}) => (
  <PlotFigure
    caption={
      <>
        <Text size="xs" tone="muted">
          {title}
        </Text>
        {value != null && <Text mono>{value}</Text>}
        <Box push>
          <Legend series={series} />
        </Box>
      </>
    }
  >
    {children}
  </PlotFigure>
);

/** 시계열 선 차트. y 축 하나 (같은 단위만 한 차트에) */
export const LineChart = ({
  title,
  points,
  series,
  unit = '',
  max,
  height = 140,
  format = (v: number) => `${Math.round(v)}${unit}`,
}: {
  title: string;
  points: Point[];
  series: Series[];
  unit?: string;
  /** 퍼센트처럼 상한이 정해진 값 */
  max?: number;
  height?: number;
  format?: (v: number) => string;
}) => {
  const [ref, w] = useWidth();
  const [hover, setHover] = useState<number | null>(null);
  const vals = points.flatMap((p) => series.map((s) => p[s.key])).filter((v): v is number => v != null);
  const yMax = max ?? niceMax(Math.max(...vals, 0) * 1.1);
  const t0 = points[0]?.t ?? 0;
  const t1 = points[points.length - 1]?.t ?? 1;
  const span = Math.max(t1 - t0, 1);
  const iw = Math.max(w - PAD.l - PAD.r, 10);
  const ih = height - PAD.t - PAD.b;
  const x = (t: number) => PAD.l + ((t - t0) / span) * iw;
  const y = (v: number) => PAD.t + ih - (Math.min(v, yMax) / yMax) * ih;
  const last = points[points.length - 1];

  // 칸 간격: 기록이 빠진 구간(서버가 꺼졌던 시간)은 행 자체가 없으니 간격으로 알아낸다
  let step = Infinity;
  for (let i = 1; i < points.length; i++) step = Math.min(step, points[i].t - points[i - 1].t);

  const path = (key: string) => {
    let d = '';
    let pen = false;
    let prevT = -Infinity;
    for (const p of points) {
      const v = p[key];
      if (v == null || p.t - prevT > step * 1.5) pen = false; // 빈 구간은 선을 끊는다
      prevT = p.t;
      if (v == null) continue;
      d += `${pen ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(v).toFixed(1)}`;
      pen = true;
    }
    return d;
  };

  // 면 채우기: 끊긴 조각마다 바닥까지 따로 닫는다
  const area = (key: string) =>
    path(key)
      .split('M')
      .filter(Boolean)
      .map((seg) => {
        const xs = seg.split('L').map((pt) => pt.split(',')[0]);
        return `M${xs[0]},${y(0)}L${seg}L${xs[xs.length - 1]},${y(0)}Z`;
      })
      .join('');

  const onMove = (e: React.PointerEvent<SVGRectElement>) => {
    if (points.length === 0) return;
    const px = e.nativeEvent.offsetX;
    const t = t0 + ((px - PAD.l) / iw) * span;
    let best = 0;
    for (let i = 1; i < points.length; i++) if (Math.abs(points[i].t - t) < Math.abs(points[best].t - t)) best = i;
    setHover(best);
  };

  const h = hover != null ? points[hover] : null;
  return (
    <Frame
      title={title}
      value={last && series.length === 1 && last[series[0].key] != null ? format(last[series[0].key]!) : undefined}
      series={series}
    >
      <PlotArea ref={ref}>
        {points.length === 0 ? (
          <PlotEmpty height={height}>아직 기록 없음 · 1분마다 쌓여요</PlotEmpty>
        ) : (
          <Svg width={w} height={height} role="img" aria-label={`${title} 그래프`} overflow>
            {[0, 0.5, 1].map((f) => (
              <SvgGroup key={f}>
                <SvgLine
                  x1={PAD.l}
                  x2={w - PAD.r}
                  y1={y(yMax * f)}
                  y2={y(yMax * f)}
                  stroke="var(--color-line)"
                  strokeDasharray={f ? '2 4' : undefined}
                />
                <SvgText x={PAD.l - 6} y={y(yMax * f) + 3} textAnchor="end">
                  {format(yMax * f)}
                </SvgText>
              </SvgGroup>
            ))}
            {[t0, (t0 + t1) / 2, t1].map((t, i) => (
              <SvgText key={i} x={x(t)} y={height - 6} textAnchor={i === 0 ? 'start' : i === 2 ? 'end' : 'middle'}>
                {timeLabel(t, span)}
              </SvgText>
            ))}
            {series.map((s) => (
              <SvgGroup key={s.key}>
                {series.length === 1 && <SvgPath d={area(s.key)} fill={s.color} opacity={0.12} />}
                <SvgPath
                  d={path(s.key)}
                  fill="none"
                  stroke={s.color}
                  strokeWidth={2}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              </SvgGroup>
            ))}
            {h && (
              <SvgGroup>
                <SvgLine
                  x1={x(h.t)}
                  x2={x(h.t)}
                  y1={PAD.t}
                  y2={PAD.t + ih}
                  stroke="var(--color-ink-faint)"
                  strokeDasharray="2 3"
                />
                {series.map((s) =>
                  h[s.key] != null ? (
                    <SvgCircle
                      key={s.key}
                      cx={x(h.t)}
                      cy={y(h[s.key]!)}
                      r={4}
                      fill={s.color}
                      stroke="var(--color-panel)"
                      strokeWidth={2}
                    />
                  ) : null,
                )}
              </SvgGroup>
            )}
            {/* 마우스 받는 판은 그래프보다 넓게 */}
            <SvgRect
              x={PAD.l}
              y={0}
              width={iw}
              height={height}
              fill="transparent"
              onPointerMove={onMove}
              onPointerLeave={() => setHover(null)}
            />
          </Svg>
        )}
        {h && (
          <ChartTooltip x={x(h.t)} width={w}>
            <Text as="div" size="caption" mono tone="muted">
              {new Date(h.t).toLocaleString('ko-KR', { hour12: false })}
            </Text>
            {series.map((s) => (
              <Row key={s.key}>
                <ColorKey color={s.color} />
                <Text mono size="caption">
                  {s.label} {h[s.key] == null ? '—' : format(h[s.key]!)}
                </Text>
              </Row>
            ))}
          </ChartTooltip>
        )}
      </PlotArea>
    </Frame>
  );
};

/** 쌓은 막대 (예: 시간별 정상 요청 + 털기 요청) */
export const StackedBars = ({
  title,
  points,
  series,
  height = 160,
}: {
  title: string;
  points: Point[];
  series: Series[];
  height?: number;
}) => {
  const [ref, w] = useWidth();
  const [hover, setHover] = useState<number | null>(null);
  const total = (p: Point) => series.reduce((s, x) => s + (p[x.key] ?? 0), 0);
  const yMax = niceMax(Math.max(...points.map(total), 0) * 1.05);
  const iw = Math.max(w - PAD.l - PAD.r, 10);
  const ih = height - PAD.t - PAD.b;
  const slot = iw / Math.max(points.length, 1);
  const bw = Math.max(slot - 2, 1); // 막대 사이 2px
  const y = (v: number) => PAD.t + ih - (v / yMax) * ih;
  const h = hover != null ? points[hover] : null;

  return (
    <Frame title={title} series={series}>
      <PlotArea ref={ref}>
        <Svg width={w} height={height} role="img" aria-label={`${title} 막대그래프`}>
          {[0, 0.5, 1].map((f) => (
            <SvgGroup key={f}>
              <SvgLine
                x1={PAD.l}
                x2={w - PAD.r}
                y1={y(yMax * f)}
                y2={y(yMax * f)}
                stroke="var(--color-line)"
                strokeDasharray={f ? '2 4' : undefined}
              />
              <SvgText x={PAD.l - 6} y={y(yMax * f) + 3} textAnchor="end">
                {Math.round(yMax * f).toLocaleString()}
              </SvgText>
            </SvgGroup>
          ))}
          {points.map((p, i) => {
            let acc = 0;
            const x0 = PAD.l + i * slot + 1;
            return (
              <SvgGroup key={p.t} opacity={hover == null || hover === i ? 1 : 0.45}>
                {series.map((s, si) => {
                  const v = p[s.key] ?? 0;
                  if (!v) return null;
                  const top = y(acc + v);
                  const bottom = y(acc);
                  acc += v;
                  const isTop = series.slice(si + 1).every((n) => !(p[n.key] ?? 0));
                  // 위쪽 끝만 둥글게, 조각 사이 2px 틈
                  return (
                    <SvgRect
                      key={s.key}
                      x={x0}
                      y={top}
                      width={bw}
                      height={Math.max(bottom - top - (si ? 2 : 0), 1)}
                      rx={isTop ? Math.min(3, bw / 2) : 0}
                      fill={s.color}
                    />
                  );
                })}
                <SvgRect
                  x={PAD.l + i * slot}
                  y={PAD.t}
                  width={slot}
                  height={ih}
                  fill="transparent"
                  onPointerEnter={() => setHover(i)}
                  onPointerLeave={() => setHover(null)}
                />
              </SvgGroup>
            );
          })}
          {points.length > 0 &&
            [0, Math.floor(points.length / 2), points.length - 1].map((i, k) => (
              <SvgText key={k} x={PAD.l + i * slot + slot / 2} y={height - 6} textAnchor="middle">
                {new Date(points[i].t).toLocaleTimeString('ko-KR', { hour: '2-digit', hour12: false })}
              </SvgText>
            ))}
        </Svg>
        {h && (
          <ChartTooltip x={PAD.l + hover! * slot + slot / 2} width={w}>
            <Text as="div" size="caption" mono tone="muted">
              {new Date(h.t).toLocaleString('ko-KR', {
                month: 'numeric',
                day: 'numeric',
                hour: '2-digit',
                hour12: false,
              })}
              시
            </Text>
            {series.map((s) => (
              <Row key={s.key}>
                <ColorKey color={s.color} />
                <Text mono size="caption">
                  {s.label} {(h[s.key] ?? 0).toLocaleString()}
                </Text>
              </Row>
            ))}
          </ChartTooltip>
        )}
      </PlotArea>
    </Frame>
  );
};
