import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, type AuditRow, type ContainerActivity } from '../api';
import { Badge, Button, Grid, Panel, Paragraph, QueryState, Row, Stat, Table, Td, Text, Tr } from '../ui';
import type { Tone } from '../ui';

const gb = (b: number) => (b >= 1e9 ? `${(b / 1e9).toFixed(1)}GB` : `${Math.round(b / 1e6)}MB`);
const when = (at: number) => new Date(at).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });

type Disk = {
  images: { count: number; size: number };
  oldImages: { id: string; tag: string; size: number; created: number }[];
  buildCache: { total: number; deletable: number; keep: number; reclaimable: number };
  volumes: { name: string; size: number; inUse: boolean }[];
};

/** Docker 디스크 정리 (kscold docker-cleanup). 옛 버전 이미지 + 오래 안 쓴 빌드 캐시만 */
export const DiskPanel = () => {
  const qc = useQueryClient();
  const { data: d, error, isLoading } = useQuery({ queryKey: ['disk'], queryFn: () => api<Disk>('/docker/disk'), refetchInterval: 300_000 });
  const prune = useMutation({
    mutationFn: (what: 'images' | 'build-cache') => api<{ freed: number; removed: string[] }>(`/docker/prune/${what}`, 'POST'),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['disk'] });
      qc.invalidateQueries({ queryKey: ['activity'] });
    },
  });
  const oldSize = d?.oldImages.reduce((s, i) => s + i.size, 0) ?? 0;

  const run = (what: 'images' | 'build-cache') => {
    const msg =
      what === 'images'
        ? `옛 버전 이미지 ${d!.oldImages.length}개를 지울까요? (${gb(oldSize)})\n\n${d!.oldImages.map((i) => `· ${i.tag}`).join('\n')}\n\n지금 돌고 있는 이미지, 앱마다 직전 버전 하나(되돌리기용), node·playwright 같은 도구 이미지는 남겨요.`
        : `빌드 캐시를 최근 ${gb(d!.buildCache.keep)}만 남기고 지울까요? (${gb(d!.buildCache.reclaimable)} 비움)\n빌드 중간 결과물이라 데이터는 안 잃어요. 다음 빌드가 조금 느려질 수 있어요.`;
    if (confirm(msg)) prune.mutate(what);
  }

  return (
    <Panel title="디스크 정리 (Docker)">
      <QueryState error={error} loading={isLoading} />
      {d && (
        <>
          <Grid columns="stats">
            <Stat label="이미지" value={`${d.images.count}개 · ${gb(d.images.size)}`} />
            <Stat label="지워도 되는 옛 이미지 (직전 버전 빼고)" value={gb(oldSize)} tone={oldSize > 1e9 ? 'bad' : 'default'} />
            <Stat label="빌드 캐시" value={gb(d.buildCache.total)} />
            <Stat label={`정리 가능 (최근 ${gb(d.buildCache.keep)} 남김)`} value={gb(d.buildCache.reclaimable)} tone={d.buildCache.reclaimable > 5e9 ? 'bad' : 'default'} />
            <Stat label="볼륨 (데이터, 안 지움)" value={gb(d.volumes.reduce((s, v) => s + v.size, 0))} />
          </Grid>
          {d.oldImages.length > 0 && (
            <Table head={['옛 버전 이미지', '크기', '만든 날']}>
              {d.oldImages.map((i) => (
                <Tr key={i.id}>
                  <Td mono size="xs">{i.tag}</Td>
                  <Td mono size="xs">{gb(i.size)}</Td>
                  <Td size="xs" tone="muted" nowrap>{when(i.created)}</Td>
                </Tr>
              ))}
            </Table>
          )}
          <Row gap="sm" mt="md" wrap>
            <Button variant="danger" disabled={!d.oldImages.length || prune.isPending} onClick={() => run('images')}>
              옛 이미지 정리 ({gb(oldSize)})
            </Button>
            <Button disabled={!d.buildCache.reclaimable || prune.isPending} onClick={() => run('build-cache')}>
              빌드 캐시 정리 ({gb(d.buildCache.reclaimable)})
            </Button>
            {prune.isPending && <Text size="xs" tone="faint">정리 중…</Text>}
            {prune.data && <Text size="xs" tone="ok">{gb(prune.data.freed)} 비움{prune.data.removed.length ? ` · ${prune.data.removed.join(', ')}` : ''}</Text>}
            {prune.error && <Text size="xs" tone="bad">실패: {(prune.error as Error).message}</Text>}
          </Row>
          <Paragraph mt="sm" size="caption" tone="faint">
            멈춘 컨테이너(되돌리기용 api-previous 등)와 볼륨(DB 데이터)은 여기서 건드리지 않아요
          </Paragraph>
        </>
      )}
    </Panel>
  );
};

type Activity = {
  audit: AuditRow[];
  docker: ContainerActivity[];
  backups: { at: number; target: string; ok: number; ms: number; error: string | null }[];
};

type Line = { at: number; what: string; where: string; tone: Tone; result: string };

const ACTION_WORD = { start: '시작', stop: '정지', restart: '재시작' } as const;

const auditLine = (r: AuditRow): Line => {
  const m = r.path.match(/^\/api\/containers\/([^/]+)\/(start|stop|restart)$/);
  const file = r.path.match(/^\/api\/backups\/files\/(.+)$/)?.[1];
  const what = file
    ? `백업 내려받기: ${decodeURIComponent(file)}`
    : m
    ? `컨테이너 ${ACTION_WORD[m[2] as keyof typeof ACTION_WORD]}: ${m[1]}`
    : ({ '/api/backups/run': '지금 백업', '/api/docker/prune/images': '옛 이미지 정리', '/api/docker/prune/build-cache': '빌드 캐시 정리' } as Record<string, string>)[r.path] ?? `${r.method} ${r.path}`;
  const ok = r.status < 400;
  return { at: r.at, what, where: `컨트롤러 · ${r.who}`, tone: ok ? 'ok' : 'bad', result: ok ? '성공' : `실패 ${r.status}` };
}

const dockerLine = (e: ContainerActivity): Line => {
  const base = { at: e.at, where: 'Docker' };
  const code = e.exitCode;
  switch (e.kind) {
    case 'deploy':
      return { ...base, what: `${e.container} 새로 띄움 (배포)`, tone: 'ok', result: e.image };
    case 'run':
      return { ...base, what: `${e.container} 일회용 실행`, tone: code === 0 ? 'off' : 'warn', result: `${e.image}${code ? ` · 종료 ${code}` : ''}` };
    case 'restart':
      return { ...base, what: `${e.container} 재시작`, tone: 'ok', result: '' };
    case 'start':
      return { ...base, what: `${e.container} 시작`, tone: 'ok', result: '' };
    case 'stop':
      return { ...base, what: `${e.container} 멈춤`, tone: 'off', result: '정상 종료' };
    case 'killed':
      return { ...base, what: `${e.container} 멈춤`, tone: 'warn', result: '강제 종료 (137)' };
    case 'crash':
      return { ...base, what: `${e.container} 비정상 종료`, tone: 'bad', result: `종료 코드 ${code}` };
    case 'oom':
      return { ...base, what: `${e.container} 메모리 부족`, tone: 'bad', result: 'OOM' };
    default:
      return { ...base, what: `${e.container} 지움`, tone: 'off', result: '' };
  }
}

/** 작업 기록: 컨트롤러에서 누른 것 + Docker 가 기억하는 컨테이너 생애(배포·멈춤) + 자동 백업 */
export const ActivityPanel = () => {
  const { data, error, isLoading } = useQuery({ queryKey: ['activity'], queryFn: () => api<Activity>('/activity?days=7'), refetchInterval: 60_000 });
  const lines: Line[] = data
    ? [
        ...data.audit.map(auditLine),
        ...data.docker.map(dockerLine),
        ...data.backups.map((b) => ({ at: b.at, what: `백업: ${b.target}`, where: '자동', tone: (b.ok ? 'ok' : 'bad') as Tone, result: b.ok ? `${(b.ms / 1000).toFixed(1)}초` : `실패: ${b.error}` })),
      ]
        .sort((a, b) => b.at - a.at)
        .slice(0, 60)
    : [];

  return (
    <Panel title="작업 기록 (7일)" aside={<Text size="xs" tone="faint">누가 뭘 껐지? · 배포 · 비정상 종료</Text>}>
      <QueryState error={error} loading={isLoading} />
      {data && (
        <Table head={['시각', '무엇', '어디서', '결과']}>
          {lines.map((l, i) => (
            <Tr key={i}>
              <Td size="xs" tone="muted" nowrap>{when(l.at)}</Td>
              <Td size="sm">{l.what}</Td>
              <Td size="xs" tone="faint">{l.where}</Td>
              <Td>
                <Badge tone={l.tone}>{l.result || '—'}</Badge>
              </Td>
            </Tr>
          ))}
        </Table>
      )}
    </Panel>
  );
};
