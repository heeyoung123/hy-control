import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, type Container } from '../api';
import { Badge, Button, LogOutput, Panel, QueryState, Row, Stack, Table, Tabs, Td, Text, Tr } from '../ui';
import { ActivityPanel, DiskPanel } from './Maintenance';

type Action = 'start' | 'stop' | 'restart';
const ACTION_LABEL: Record<Action, string> = { start: '시작', stop: '정지', restart: '재시작' };

export const Containers = () => {
  const qc = useQueryClient();
  const [logsOf, setLogsOf] = useState<string | null>(null);
  const { data, error, isLoading } = useQuery({
    queryKey: ['containers'],
    queryFn: () => api<Container[]>('/containers'),
    refetchInterval: 5000,
  });
  const act = useMutation({
    mutationFn: ({ name, action }: { name: string; action: Action }) => api(`/containers/${name}/${action}`, 'POST'),
    onSettled: () => qc.invalidateQueries({ queryKey: ['containers'] }),
    onError: (e) => alert(e.message),
  });

  const run = (name: string, action: Action) => {
    if (action !== 'start' && !confirm(`${name} 을(를) ${ACTION_LABEL[action]}할까요?\n실서버에 바로 적용됩니다.`))
      return;
    act.mutate({ name, action });
  };

  return (
    <Stack>
      <Panel
        title="컨테이너"
        aside={
          act.isPending && (
            <Text mono size="xs" tone="accent">
              처리 중…
            </Text>
          )
        }
      >
        <QueryState error={error} loading={isLoading} />
        {data && (
          <Table head={['상태', '이름', '포트', '이미지', '']}>
            {data.map((c) => {
              const running = c.state === 'running';
              const busy = act.isPending && act.variables?.name === c.name;
              return (
                <Tr key={c.id} selected={logsOf === c.name}>
                  <Td width="status">
                    <Badge tone={running ? 'ok' : 'off'}>{running ? 'running' : c.state}</Badge>
                    <Text as="div" mono size="xs" tone="faint">
                      {c.status}
                    </Text>
                  </Td>
                  <Td weight="medium">{c.name}</Td>
                  <Td mono size="xs" tone="muted">
                    {c.ports.join(', ') || '—'}
                  </Td>
                  <Td truncate="image" mono size="xs" tone="faint" title={c.image}>
                    {c.image}
                  </Td>
                  <Td>
                    <Row justify="end" gap="xs">
                      {running ? (
                        <>
                          <Button disabled={busy} onClick={() => run(c.name, 'restart')}>
                            재시작
                          </Button>
                          <Button variant="danger" disabled={busy} onClick={() => run(c.name, 'stop')}>
                            정지
                          </Button>
                        </>
                      ) : (
                        <Button variant="primary" disabled={busy} onClick={() => run(c.name, 'start')}>
                          시작
                        </Button>
                      )}
                      <Button
                        variant={logsOf === c.name ? 'primary' : 'ghost'}
                        onClick={() => setLogsOf(logsOf === c.name ? null : c.name)}
                      >
                        로그
                      </Button>
                    </Row>
                  </Td>
                </Tr>
              );
            })}
          </Table>
        )}
      </Panel>
      {logsOf && <Logs key={logsOf} name={logsOf} onClose={() => setLogsOf(null)} />}
      <ActivityPanel />
      <DiskPanel />
    </Stack>
  );
};

const TAILS = [100, 300, 1000, 5000] as const;

const Logs = ({ name, onClose }: { name: string; onClose: () => void }) => {
  const [tail, setTail] = useState<(typeof TAILS)[number]>(300);
  const [follow, setFollow] = useState(true);
  const pre = useRef<HTMLPreElement>(null);
  const { data, error, isLoading } = useQuery({
    queryKey: ['logs', name, tail],
    queryFn: () => api<string>(`/containers/${name}/logs?tail=${tail}`),
    refetchInterval: follow ? 3000 : false,
  });

  // 따라가기 켜져 있으면 새 로그 올 때 맨 아래로
  useEffect(() => {
    if (follow && pre.current) pre.current.scrollTop = pre.current.scrollHeight;
  }, [data, follow]);

  return (
    <Panel
      title={`로그 · ${name}`}
      aside={
        <>
          <Tabs items={TAILS} value={tail} onChange={setTail} render={(n) => `${n}줄`} />
          <Button variant={follow ? 'primary' : 'default'} onClick={() => setFollow(!follow)}>
            {follow ? '● 따라가기' : '○ 멈춤'}
          </Button>
          <Button variant="ghost" onClick={onClose} aria-label="로그 닫기">
            ✕
          </Button>
        </>
      }
    >
      <QueryState error={error} loading={isLoading} />
      <LogOutput ref={pre}>{data}</LogOutput>
    </Panel>
  );
};
