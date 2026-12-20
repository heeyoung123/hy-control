import { AttackMap, countryName, flag } from '../components/AttackMap';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, time, type SecuritySummary } from '../api';
import {
  Badge,
  Button,
  Card,
  CopyCode,
  Grid,
  Inset,
  List,
  ListItem,
  Panel,
  Paragraph,
  QueryState,
  Row,
  SERIES,
  Stack,
  StackedBars,
  Stat,
  Strong,
  Table,
  Td,
  Text,
  Tr,
} from '../ui';

const INSTALL = 'sudo bash ~/hy-control/deploy/fail2ban/install.sh   # 서버에서';
const UNBAN = (ip: string) => `sudo fail2ban-client set hy-control-scanner unbanip ${ip}`;

export const Security = () => {
  const [all, setAll] = useState(false);
  const {
    data: s,
    error,
    isLoading,
  } = useQuery({
    queryKey: ['security'],
    queryFn: () => api<SecuritySummary & { fail2ban: boolean; geo: boolean }>('/security'),
    refetchInterval: 15_000,
  });

  return (
    <Stack>
      <QueryState error={error} loading={isLoading} />
      {s && !s.fail2ban && (
        <Panel title="자동 차단이 아직 꺼져 있어요" alert>
          <Paragraph tone="muted">
            지금은 <Strong>보기만</Strong> 해요. fail2ban 을 설치하면{' '}
            <Strong>10분 안에 털기 주소 3번 → 하루 동안 이 서버 접속 차단</Strong>이 켜져요. 집 안 주소(192.168.*)는
            세지도 막지도 않아요. 서버에서 한 번만 실행하세요 (sudo 비밀번호 필요):
          </Paragraph>
          <Inset mt="md">
            <CopyCode text={INSTALL} />
          </Inset>
        </Panel>
      )}

      {s && (
        <>
          {s.headline && (
            <Card tone="ok" padding="lg">
              <Text as="div" size="xs" tone="muted">
                최근 24시간 가장 큰 공격
              </Text>
              <Paragraph mt="xs" size="lg">
                1분에{' '}
                <Strong mono size="lg" tone="bad">
                  {s.headline.maxPerMin.toLocaleString()}번
                </Strong>{' '}
                두드린{' '}
                <Text mono size="lg">
                  {s.headline.ip}
                </Text>{' '}
                를{' '}
                <Strong mono size="lg" tone="ok">
                  {s.headline.secondsToBan}초
                </Strong>{' '}
                만에 차단
              </Paragraph>
            </Card>
          )}

          <Grid columns="stats" gap="sm">
            <Stat label="24시간 요청" value={s.total} />
            <Stat label="털기 요청" value={s.scannerHits} tone={s.scannerHits ? 'bad' : undefined} />
            <Stat label="털기 IP" value={s.scanners.length} />
            <Stat
              label="지금 차단 중"
              value={s.fail2ban ? s.bans.active.length : '—'}
              tone={s.fail2ban ? 'ok' : undefined}
            />
            <Stat label="24시간 새 차단" value={s.fail2ban ? s.bans.last24h : '—'} />
          </Grid>

          <Panel
            title="시간별 요청 (24시간)"
            aside={
              <Text size="xs" tone="faint">
                2xx {s.status['2xx'].toLocaleString()} · 3xx {s.status['3xx'].toLocaleString()} · 4xx{' '}
                {s.status['4xx'].toLocaleString()} · 5xx {s.status['5xx'].toLocaleString()}
              </Text>
            }
          >
            <StackedBars
              title="시간당 요청 수"
              points={s.hourly.map((h) => ({ t: h.at, normal: h.total - h.scanner, scanner: h.scanner }))}
              series={[
                { key: 'normal', label: '정상 요청', color: SERIES[0] },
                { key: 'scanner', label: '털기 요청', color: SERIES[1] },
              ]}
            />
          </Panel>

          {s.suspicious.length > 0 && (
            <Panel title="털기 주소에 200 으로 답한 요청 — 실제로 뭔가 나갔는지 확인" alert>
              <List gap="xs">
                {s.suspicious.map((x, i) => (
                  <ListItem key={i}>
                    <Row gap="md">
                      <Text mono size="xs" tone="faint">
                        {time(new Date(x.at).toISOString())}
                      </Text>
                      <Text mono size="xs">
                        {x.ip}
                      </Text>
                      <Text mono size="xs" grow truncate>
                        {x.path}
                      </Text>
                      <Text mono size="xs" tone="muted">
                        {x.status} · {x.bytes.toLocaleString()}B
                      </Text>
                    </Row>
                  </ListItem>
                ))}
              </List>
              <Paragraph mt="sm" size="caption" tone="faint">
                페이지(HTML)가 나간 거면 괜찮아요. 예: 포퐁의 /home/[주소] 페이지가 /home/.env 에 답한 경우
              </Paragraph>
            </Panel>
          )}

          <AttackMap countries={s.countries} ready={s.geo} />

          <Panel
            title="털기 IP (많이 두드린 순)"
            aside={
              <Text size="xs" tone="faint">
                기준: 10분 안에 3번 → 하루 차단
              </Text>
            }
          >
            {s.scanners.length === 0 ? (
              <Paragraph tone="faint">최근 24시간 털기 시도 없음</Paragraph>
            ) : (
              <Table head={['IP', '나라', '횟수', '1분 최대', '두드린 주소', '상태', '']}>
                {(all ? s.scanners : s.scanners.slice(0, 15)).map((x) => (
                  <Tr key={x.ip}>
                    <Td mono size="xs">
                      {x.ip}
                    </Td>
                    <Td nowrap size="xs" title={countryName(x.country)}>
                      {flag(x.country)} {x.country ?? '—'}
                    </Td>
                    <Td mono size="xs">
                      {x.hits.toLocaleString()}
                    </Td>
                    <Td mono size="xs">
                      {x.maxPerMin.toLocaleString()}
                    </Td>
                    <Td truncate="paths" mono size="caption" tone="muted" title={x.topPaths.join('\n')}>
                      {x.topPaths.join('  ')}
                    </Td>
                    <Td>
                      {x.bannedAt ? (
                        <Badge tone="ok">차단 중{x.secondsToBan != null ? ` · ${x.secondsToBan}초 만에` : ''}</Badge>
                      ) : x.secondsToBan != null ? (
                        <Badge tone="off">풀림</Badge>
                      ) : x.hits >= 3 && s.fail2ban ? (
                        <Badge tone="warn">기준 밖</Badge>
                      ) : (
                        <Badge tone="off">{s.fail2ban ? '기준 미달' : '보기만'}</Badge>
                      )}
                    </Td>
                    <Td>
                      {x.bannedAt && (
                        <Button variant="ghost" onClick={() => navigator.clipboard.writeText(UNBAN(x.ip))}>
                          풀기 명령 복사
                        </Button>
                      )}
                    </Td>
                  </Tr>
                ))}
              </Table>
            )}
            {s.scanners.length > 15 && (
              <Inset mt="md">
                <Button variant="ghost" onClick={() => setAll(!all)}>
                  {all ? '접기' : `더 보기 (${s.scanners.length - 15}개)`}
                </Button>
              </Inset>
            )}
          </Panel>

          <Panel title="받아 주는 봇 (감시 · 검색 · 미리보기)">
            <List columns="bots">
              {s.bots.map((b) => (
                <ListItem key={b.name} variant="bot">
                  {b.name}
                  <Text mono size="xs" tone="muted">
                    {b.hits.toLocaleString()}
                  </Text>
                </ListItem>
              ))}
            </List>
          </Panel>
        </>
      )}
    </Stack>
  );
};
