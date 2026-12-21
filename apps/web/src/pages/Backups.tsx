import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, type BackupSummary } from '../api';
import { Badge, Button, Link, Panel, Paragraph, QueryState, Row, Table, Td, Text, Tr } from '../ui';

const kb = (b: number) => (b >= 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)}MB` : `${Math.max(1, Math.round(b / 1024))}KB`);
const when = (at: number) => new Date(at).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });

/** 백업: 매일 새벽 pg_dump + 설정 파일 tgz, 30일 보관 (서버상태 탭) */
export const BackupPanel = () => {
  const qc = useQueryClient();
  const { data: b, error, isLoading } = useQuery({ queryKey: ['backups'], queryFn: () => api<BackupSummary>('/backups'), refetchInterval: 60_000 });
  const run = useMutation({
    mutationFn: () => api<{ ok: boolean }>('/backups/run', 'POST'),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['backups'] });
      qc.invalidateQueries({ queryKey: ['checks'] });
    },
  });
  const lastRun = b?.runs[0];

  return (
    <Panel
      title="백업"
      alert={!!b?.lastError}
      aside={
        b?.configured && (
          <Row gap="sm">
            <Text size="xs" tone="faint">
              {b.schedule} · {b.keepDays}일 보관 · {b.files.length}개
            </Text>
            <Button variant="primary" onClick={() => run.mutate()} disabled={run.isPending || b.running}>
              {run.isPending || b.running ? '백업 중…' : '지금 백업'}
            </Button>
          </Row>
        )
      }
    >
      <QueryState error={error} loading={isLoading} />
      {b && !b.configured && (
        <Paragraph size="sm" tone="faint">
          서버 .env 에 BACKUP_PG_CONTAINERS (postgres 컨테이너 이름) 를 넣으면 켜져요.
        </Paragraph>
      )}
      {b?.configured && (
        <>
          {lastRun && !lastRun.ok && (
            <Paragraph size="sm" tone="bad">
              마지막 백업 실패 ({when(lastRun.at)}): {lastRun.error}
            </Paragraph>
          )}
          <Table head={['파일', '대상', '크기', '시각']}>
            {b.files.slice(0, 10).map((f) => (
              <Tr key={f.name}>
                <Td mono size="xs">
                  <Link href={`/api/backups/files/${encodeURIComponent(f.name)}`} download size="xs" tone="default">
                    ↓ {f.name}
                  </Link>
                </Td>
                <Td size="xs" tone="muted">{f.name.split('-')[0]}</Td>
                <Td mono size="xs">{kb(f.size)}</Td>
                <Td size="xs" tone="muted" nowrap>{when(f.at)}</Td>
              </Tr>
            ))}
          </Table>
          {b.files.length === 0 && (
            <Paragraph size="sm" tone="faint">
              아직 백업 없음 · 매일 새벽에 떠요. 지금 뜨려면 '지금 백업'
            </Paragraph>
          )}
          {b.files.length > 10 && (
            <Paragraph mt="sm" size="caption" tone="faint">
              최근 10개만 보여요 (전체 {b.files.length}개)
            </Paragraph>
          )}
          <Row gap="sm" mt="md" wrap>
            <Text size="caption" tone="faint">
              최근 실행
            </Text>
            {b.runs.slice(0, 7).map((r) => (
              <Badge key={r.at} tone={r.ok ? 'ok' : 'bad'}>
                {when(r.at)} {r.ok ? `${(r.ms / 1000).toFixed(1)}초` : '실패'}
              </Badge>
            ))}
          </Row>
        </>
      )}
    </Panel>
  );
};
