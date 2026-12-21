import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, daysLeft, gb, time, type Container, type IpStatus, type Runner, type Site, type SiteUptime, type SystemInfo } from '../api';
import {
  Badge,
  Button,
  ButtonLink,
  Grid,
  Inset,
  Led,
  List,
  ListItem,
  Meter,
  Notice,
  Panel,
  Paragraph,
  QueryState,
  RecordStatus,
  Row,
  Stack,
  Strong,
  Text,
} from '../ui';

export const Dashboard = () => (
  <Grid columns="dashboard">
    <IpPanel />
    <SystemPanel />
    <SitesPanel />
    <ContainersPanel />
    <DeployPanel />
  </Grid>
);

const IpPanel = () => {
  const qc = useQueryClient();
  const [copied, setCopied] = useState(false);
  const { data: ip, error, isLoading } = useQuery({ queryKey: ['ip'], queryFn: () => api<IpStatus>('/ip') });
  const recheck = useMutation({
    mutationFn: () => api<IpStatus>('/ip/check', 'POST'),
    onSuccess: (data) => qc.setQueryData(['ip'], data),
  });
  const broken = !!ip?.stale.length;
  const copy = async () => {
    await navigator.clipboard.writeText(ip!.publicIp!);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  return (
    <Panel
      title="공인 IP · 가비아 DNS"
      alert={broken}
      span="wide"
      aside={
        ip &&
        (broken ? (
          <Badge tone="bad">불일치</Badge>
        ) : ip.error ? (
          <Badge tone="warn">확인 실패</Badge>
        ) : (
          <Badge tone="ok">일치</Badge>
        ))
      }
    >
      <QueryState error={error} loading={isLoading} />
      {ip && (
        <>
          <Row wrap align="end" gap="md">
            <Stack gap="sm">
              <Text mono size="caption" tone="faint">
                wan.ipv4
              </Text>
              <Text mono size="address" weight="medium" tone={broken ? 'bad' : 'default'}>
                {ip.publicIp ?? '---.---.---.---'}
              </Text>
            </Stack>
            {ip.publicIp && <Button onClick={copy}>{copied ? '복사됨' : '복사'}</Button>}
          </Row>
          <List variant="records" mt="xl">
            {ip.records.map((r) => {
              const tone = r.ip === null ? 'off' : r.ip === ip.publicIp ? 'ok' : 'bad';
              return (
                <ListItem key={r.name} variant="record">
                  <Led tone={tone} />
                  <Text weight="medium">{r.name}</Text>
                  <Text push mono size="xs" tone="muted">
                    {r.ip ?? '조회 실패'}
                  </Text>
                  <RecordStatus bad={tone === 'bad'}>
                    {tone === 'ok' ? 'A ✓' : tone === 'bad' ? 'A ✗' : 'A ?'}
                  </RecordStatus>
                </ListItem>
              );
            })}
          </List>
          {broken && (
            <Inset mt="lg">
              <Notice>
                <Paragraph grow>
                  <Strong tone="bad">DNS 불일치 · </Strong>
                  <Strong>{ip.stale.join(', ')}</Strong> 의 A 레코드를 <Strong mono>{ip.publicIp}</Strong> 로 바꾸세요.
                </Paragraph>
                <ButtonLink href="https://dns.gabia.com" target="_blank" rel="noreferrer" variant="primary">
                  가비아 DNS 열기 ↗
                </ButtonLink>
              </Notice>
            </Inset>
          )}
          {ip.error && (
            <Paragraph mt="md" mono size="xs" tone="warn">
              확인 실패 · {ip.error}
            </Paragraph>
          )}
          <Row gap="md" mt="lg">
            <Text mono size="xs" tone="faint">
              마지막 확인 {ip.checkedAt ? time(ip.checkedAt) : '—'} · 1분 간격
            </Text>
            <Button variant="ghost" push onClick={() => recheck.mutate()} disabled={recheck.isPending}>
              {recheck.isPending ? '확인 중…' : '↻ 지금 확인'}
            </Button>
          </Row>
          {ip.history.length > 0 && (
            <List ordered variant="history" gap="xs" mt="md">
              {ip.history.map((h) => (
                <ListItem key={h.at}>
                  {new Date(h.at).toLocaleString('ko-KR', { hour12: false })} · {h.from} →{' '}
                  <Text mono size="xs">
                    {h.to}
                  </Text>
                </ListItem>
              ))}
            </List>
          )}
        </>
      )}
    </Panel>
  );
};

const SystemPanel = () => {
  const {
    data: s,
    error,
    isLoading,
  } = useQuery({ queryKey: ['system'], queryFn: () => api<SystemInfo>('/system'), refetchInterval: 5000 });
  return (
    <Panel title="리소스" span="narrow">
      <QueryState error={error} loading={isLoading} />
      {s?.local && (
        <Paragraph tone="faint">맥에서 실행 중이라 서버 리소스를 볼 수 없어요. 서버에 배포하면 보여요.</Paragraph>
      )}
      {s && !s.local && (
        <Stack gap="2xl">
          <Meter
            label="CPU"
            value={s.cpu / 100}
            detail={`load ${s.load.map((l) => l.toFixed(2)).join(' / ')} · ${s.cpus} cores`}
          />
          <Meter
            label="메모리"
            value={1 - s.mem.free / s.mem.total}
            detail={`${gb(s.mem.total - s.mem.free)} / ${gb(s.mem.total)}`}
          />
          <Meter
            label="디스크"
            value={1 - s.disk.free / s.disk.total}
            detail={`${gb(s.disk.total - s.disk.free)} / ${gb(s.disk.total)} · 여유 ${gb(s.disk.free)}`}
          />
        </Stack>
      )}
    </Panel>
  );
};

const SitesPanel = () => {
  const { data, error, isLoading } = useQuery({
    queryKey: ['sites'],
    queryFn: () => api<Site[]>('/sites'),
    refetchInterval: 60_000,
  });
  const uptime = useQuery({ queryKey: ['uptime'], queryFn: () => api<SiteUptime[]>('/uptime'), refetchInterval: 60_000 });
  const live = data?.filter((s) => s.ssl && s.upstream) ?? [];
  return (
    <Panel title="사이트 응답" span="wide">
      <QueryState error={error} loading={isLoading} />
      <List columns="sites">
        {live.map((s) => {
          const up = s.httpStatus != null && s.httpStatus < 500;
          const days = s.certExpires ? daysLeft(s.certExpires) : null;
          return (
            <ListItem key={s.file + s.names[0]} variant="card">
              <Row>
                <Led tone={up ? 'ok' : 'bad'} />
                <Text truncate mono size="xs" weight="medium">
                  {s.names[0]}
                </Text>
              </Row>
              <Row mt="sm" align="baseline" justify="between">
                <Text mono size="xs" tone="muted">
                  HTTP {s.httpStatus ?? '—'}
                </Text>
                <Text mono size="xs" tone={days !== null && days < 14 ? 'bad' : 'muted'}>
                  {days !== null ? `TLS ${days}d` : 'TLS —'}
                </Text>
              </Row>
              <Uptime u={uptime.data?.find((u) => u.name === s.names[0])} />
            </ListItem>
          );
        })}
      </List>
    </Panel>
  );
};

// 99.999 가 100 으로 반올림돼 보이지 않게 내림
const pct = (v: number) => (v >= 100 ? '100%' : `${Math.floor(v * 100) / 100}%`);
const WINDOWS = [
  { key: '24h', ms: 86_400_000, label: '24시간' },
  { key: '7d', ms: 7 * 86_400_000, label: '7일' },
  { key: '30d', ms: 30 * 86_400_000, label: '30일' },
] as const;

/**
 * 사이트 카드 아래 가동률. 잰 지 얼마 안 됐으면 긴 창은 앞 창과 같은 값이라 숨기고,
 * 창보다 짧게 잰 건 실제로 잰 기간으로 적는다 (3일 잰 걸 '7일'이라 하지 않게)
 */
const Uptime = ({ u }: { u?: SiteUptime }) => {
  if (!u) return null;
  const measured = Date.now() - u.since;
  const span = (ms: number) =>
    ms < 3_600_000 ? `${Math.max(1, Math.round(ms / 60_000))}분` : ms < 86_400_000 ? `${Math.round(ms / 3_600_000)}시간` : `${Math.round(ms / 86_400_000)}일`;
  return (
    <Stack gap="xs" mt="sm">
      {WINDOWS.filter((w, i) => i === 0 || measured > WINDOWS[i - 1].ms).map((w) => {
        const v = u.windows[w.key];
        if (!v) return null;
        return (
          <Row key={w.key} justify="between">
            <Text mono size="xs" tone="faint">
              가동 {measured >= w.ms ? w.label : span(measured)}
            </Text>
            <Text mono size="xs" tone={v.pct >= 99.9 ? 'ok' : v.pct >= 99 ? 'warn' : 'bad'}>
              {pct(v.pct)}
              {v.downMinutes > 0 && ` · ${v.downMinutes}분 멈춤`}
            </Text>
          </Row>
        );
      })}
    </Stack>
  );
};

const ContainersPanel = () => {
  const { data, error, isLoading } = useQuery({
    queryKey: ['containers'],
    queryFn: () => api<Container[]>('/containers'),
    refetchInterval: 5000,
  });
  const running = data?.filter((c) => c.state === 'running').length ?? 0;
  return (
    <Panel
      title="컨테이너"
      span="narrow"
      aside={
        data && (
          <Text mono size="xs" tone="muted">
            {running}/{data.length} 실행 중
          </Text>
        )
      }
    >
      <QueryState error={error} loading={isLoading} />
      <List gap="sm">
        {data?.map((c) => (
          <ListItem key={c.id} variant="row">
            <Led tone={c.state === 'running' ? 'ok' : 'off'} />
            <Text tone={c.state === 'running' ? 'default' : 'faint'}>{c.name}</Text>
            <Text push mono size="xs" tone="faint">
              {c.status}
            </Text>
          </ListItem>
        ))}
      </List>
    </Panel>
  );
};

const RESULT: Record<string, { tone: 'ok' | 'bad' | 'warn' | 'off'; word: string }> = {
  Succeeded: { tone: 'ok', word: '성공' },
  Failed: { tone: 'bad', word: '실패' },
  Canceled: { tone: 'off', word: '취소' },
  Lost: { tone: 'warn', word: '끊김' },
};
const ago = (at: number) => {
  const m = Math.round((Date.now() - at) / 60_000);
  return m < 60 ? `${m}분 전` : m < 1440 ? `${Math.round(m / 60)}시간 전` : `${Math.round(m / 1440)}일 전`;
};

/** push → 집 서버 runner 가 배포. runner 가 죽으면 배포가 조용히 멈춰서 여기와 점검표에 띄운다 */
const DeployPanel = () => {
  const { data, error, isLoading } = useQuery({ queryKey: ['runners'], queryFn: () => api<Runner[]>('/runners'), refetchInterval: 30_000 });
  if (data && !data.length) return null;
  return (
    <Panel title="배포" span="all" alert={data?.some((r) => !r.alive)}>
      <QueryState error={error} loading={isLoading} />
      <Grid columns="charts" gap="lg">
        {data?.map((r) => (
          <Stack key={r.name} gap="sm">
            <Row gap="sm">
              <Led tone={r.alive ? 'ok' : 'bad'} />
              <Text weight="medium">{r.repo ?? r.name}</Text>
              <Text push mono size="xs" tone={r.alive ? 'faint' : 'bad'}>
                {r.alive ? r.name : `${r.name} 멈춤 · push 해도 배포 안 됨`}
              </Text>
            </Row>
            <List gap="xs">
              {r.jobs.slice(0, 5).map((j) => {
                const res = j.endedAt == null ? { tone: 'warn' as const, word: '배포 중' } : (RESULT[j.result ?? ''] ?? { tone: 'off' as const, word: j.result ?? '?' });
                return (
                  <ListItem key={j.startedAt} variant="row">
                    <Badge tone={res.tone}>{res.word}</Badge>
                    <Text size="xs">{j.job}</Text>
                    <Text push mono size="xs" tone="faint">
                      {ago(j.startedAt)}
                      {j.endedAt != null && ` · ${Math.round((j.endedAt - j.startedAt) / 1000)}초`}
                    </Text>
                  </ListItem>
                );
              })}
              {!r.jobs.length && (
                <Text size="xs" tone="faint">
                  아직 기록 없음
                </Text>
              )}
            </List>
          </Stack>
        ))}
      </Grid>
    </Panel>
  );
};
