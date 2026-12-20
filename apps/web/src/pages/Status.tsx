import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, type Check } from '../api';
import { BackupPanel } from './Backups';
import {
  CheckCard,
  Grid,
  GridItem,
  LineChart,
  List,
  ListItem,
  Panel,
  Paragraph,
  QueryState,
  SERIES,
  Stack,
  Tabs,
  Text,
} from '../ui';

const RANGES = ['1h', '6h', '24h', '7d'] as const;
const RANGE_LABEL = { '1h': '1시간', '6h': '6시간', '24h': '24시간', '7d': '7일' };
const TONE_WORD = { ok: '정상', warn: '주의', bad: '장애', off: '정보 없음' } as const;

type MetricPoint = {
  t: number;
  cpu: number | null;
  mem: number | null;
  disk: number | null;
  temp: number | null;
  req: number | null;
  s5xx: number | null;
  scan: number | null;
};

export const Status = () => {
  const [range, setRange] = useState<(typeof RANGES)[number]>('1h');
  const checks = useQuery({ queryKey: ['checks'], queryFn: () => api<Check[]>('/checks'), refetchInterval: 15_000 });
  const metrics = useQuery({
    queryKey: ['metrics', range],
    queryFn: () => api<{ bucket: number; points: MetricPoint[] }>(`/metrics?range=${range}`),
    refetchInterval: 60_000,
  });
  const bad = checks.data?.filter((c) => c.tone === 'bad').length ?? 0;
  const warn = checks.data?.filter((c) => c.tone === 'warn').length ?? 0;
  const pts = metrics.data?.points ?? [];
  const per = metrics.data ? (metrics.data.bucket === 60_000 ? '분당' : `${metrics.data.bucket / 60_000}분당`) : '';

  return (
    <Stack>
      <Panel
        title="점검표"
        alert={bad > 0}
        aside={
          checks.data && (
            <Text size="xs" tone={bad ? 'bad' : warn ? 'warn' : 'ok'}>
              {bad ? `장애 ${bad}` : warn ? `주의 ${warn}` : '모두 정상'} · 15초마다
            </Text>
          )
        }
      >
        <QueryState error={checks.error} loading={checks.isLoading} />
        <List columns="checks">
          {checks.data?.map((c) => (
            <ListItem key={c.key}>
              <CheckCard label={c.label} value={c.value} tone={c.tone} status={TONE_WORD[c.tone]} detail={c.detail} />
            </ListItem>
          ))}
        </List>
      </Panel>

      <BackupPanel />

      <Panel
        title="기록 (1분마다 · 7일 보관)"
        aside={<Tabs items={RANGES} value={range} onChange={setRange} render={(r) => RANGE_LABEL[r]} />}
      >
        <QueryState error={metrics.error} loading={metrics.isLoading} />
        <Grid columns="charts" gap="xl">
          <LineChart
            title="CPU"
            points={pts}
            series={[{ key: 'cpu', label: 'CPU', color: SERIES[0] }]}
            unit="%"
            max={100}
          />
          <LineChart
            title="메모리"
            points={pts}
            series={[{ key: 'mem', label: '메모리', color: SERIES[0] }]}
            unit="%"
            max={100}
          />
          <LineChart
            title="디스크"
            points={pts}
            series={[{ key: 'disk', label: '디스크', color: SERIES[0] }]}
            unit="%"
            max={100}
          />
          <LineChart
            title="CPU 온도"
            points={pts}
            series={[{ key: 'temp', label: '온도', color: SERIES[0] }]}
            unit="°C"
            max={100}
          />
          <GridItem span="full">
            <LineChart
              title={`요청 수 (${per})`}
              points={pts}
              series={[
                { key: 'req', label: '전체 요청', color: SERIES[0] },
                { key: 'scan', label: '털기 요청', color: SERIES[1] },
              ]}
              format={(v) => Math.round(v).toLocaleString()}
            />
          </GridItem>
        </Grid>
        <Paragraph mt="lg" size="caption" tone="faint">
          기록 {pts.length}칸 · 서버가 꺼져 있던 구간은 선이 끊겨요
        </Paragraph>
      </Panel>
    </Stack>
  );
};
