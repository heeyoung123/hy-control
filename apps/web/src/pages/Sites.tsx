import { useQuery } from '@tanstack/react-query';
import { api, daysLeft, type Container, type Site } from '../api';
import { groupDomains, type DomainRow } from '../domains';
import { Badge, Panel, QueryState, Table, Td, Text, Tr } from '../ui';

const Target = ({ d }: { d: DomainRow }) =>
  d.kind === 'redirect' ? (
    <Text size="xs" tone="muted">
      → {d.redirectTo ?? '?'} 로 이동
    </Text>
  ) : (
    <Text mono size="xs">
      {d.container ?? '컨테이너 없음'}
      <Text mono size="xs" tone="faint">
        {d.port ? ` :${d.port}` : ''}
      </Text>
    </Text>
  );

const Https = ({ d }: { d: DomainRow }) =>
  d.kind === 'http-only' ? (
    <Badge tone="bad">https 없음</Badge>
  ) : d.httpsRedirect ? (
    <Badge tone="ok">http→https</Badge>
  ) : (
    <Badge tone="warn">http 도 열림</Badge>
  );

const Cert = ({ iso }: { iso: string | null }) => {
  if (!iso)
    return (
      <Text size="xs" tone="faint">
        —
      </Text>
    );
  const days = daysLeft(iso);
  return <Badge tone={days < 14 ? 'bad' : days < 30 ? 'warn' : 'ok'}>{days}일</Badge>;
};

export const Sites = () => {
  const sites = useQuery({ queryKey: ['sites'], queryFn: () => api<Site[]>('/sites'), refetchInterval: 60_000 });
  const containers = useQuery({ queryKey: ['containers'], queryFn: () => api<Container[]>('/containers'), refetchInterval: 5000 });
  const rows = sites.data ? groupDomains(sites.data, containers.data ?? []) : [];

  return (
    <Panel
      title="도메인"
      aside={
        sites.data && (
          <Text size="xs" tone="faint">
            nginx 설정 블록 {sites.data.length}개 → 도메인 {rows.length}개
          </Text>
        )
      }
    >
      <QueryState error={sites.error} loading={sites.isLoading} />
      {sites.data && (
        <Table head={['도메인', '연결', 'https', '응답', '인증서', '설정 파일']}>
          {rows.map((d) => (
            <Tr key={d.name}>
              <Td weight="medium">{d.name}</Td>
              <Td>
                <Target d={d} />
              </Td>
              <Td>
                <Https d={d} />
              </Td>
              <Td>
                {d.httpStatus == null ? (
                  <Badge tone="bad">응답 없음</Badge>
                ) : (
                  <Badge tone={d.httpStatus < 500 ? 'ok' : 'bad'}>{d.httpStatus}</Badge>
                )}
              </Td>
              <Td>
                <Cert iso={d.certExpires} />
              </Td>
              <Td mono size="xs" tone="faint">
                {d.files.join(', ')}
              </Td>
            </Tr>
          ))}
        </Table>
      )}
    </Panel>
  );
};
