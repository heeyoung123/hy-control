import type { Edge, Node, NodeProps } from '@xyflow/react';
import { uptimeText } from '../api';
import {
  CARD,
  type TopoNode,
  type FlowEdgeData,
  type ContainerData,
  type DomainRow,
  type HostData,
  type InternetData,
  type NetworkData,
  type NginxData,
  type Tone,
} from '../topology';
import {
  Badge,
  Chip,
  DiagramCanvas,
  DiagramPort,
  FlowEdge,
  Frame,
  Heading,
  Icon,
  Led,
  List,
  ListItem,
  ProgressBar,
  QueryState,
  Row,
  Stack,
  Text,
} from '../ui';

const toneLabel: Record<Tone, string> = { ok: '정상', warn: '주의', bad: '장애', off: '정지' };
const mb = (bytes: number) =>
  bytes >= 1024 ** 3 ? `${(bytes / 1024 ** 3).toFixed(1)}GB` : `${Math.round(bytes / 1024 ** 2)}MB`;

const MiniMeter = ({ label, value, max, text }: { label: string; value: number; max: number; text: string }) => {
  const ratio = max > 0 ? Math.min(value / max, 1) : 0;
  return (
    <Row>
      <Text mono size="micro" tone="faint">
        {label}
      </Text>
      <Stack grow gap="none">
        <ProgressBar
          value={ratio}
          tone={ratio > 0.9 ? 'bad' : ratio > 0.75 ? 'warn' : 'ok'}
          size="regular"
          minimum={0.02}
          label={label}
        />
      </Stack>
      <Text mono size="micro" tone="muted">
        {text}
      </Text>
    </Row>
  );
};

const InternetNode = ({ data }: NodeProps<Node<InternetData, 'internet'>>) => (
  <Frame variant="endpoint" tone={data.tone === 'bad' ? 'bad' : 'default'}>
    <Row>
      <Text tone="accent">
        <Icon name="globe" />
      </Text>
      <Text size="xs" weight="medium">
        인터넷 · 가비아 DNS
      </Text>
      <Row push>
        <Badge tone={data.tone}>
          {data.tone === 'bad' ? 'DNS 불일치' : data.tone === 'ok' ? 'DNS 일치' : toneLabel[data.tone]}
        </Badge>
      </Row>
    </Row>
    <Text as="div" mt="md" mono size="stat" weight="medium" tone={data.tone === 'bad' ? 'bad' : 'default'}>
      {data.ip ?? '—'}
    </Text>
    {data.stale.length > 0 && (
      <Text as="div" mt="xs" size="caption" tone="bad">
        고칠 레코드: {data.stale.join(', ')}
      </Text>
    )}
    <DiagramPort direction="source" />
  </Frame>
);

const DomainLine = ({ domain }: { domain: DomainRow }) => (
  <ListItem variant="domain">
    <Led tone={domain.tone} size="regular" />
    <Text truncate mono size="xs">
      {domain.name}
    </Text>
    {domain.redirectTo ? (
      <Text push truncate mono size="micro" tone="faint">
        ↪ {domain.redirectTo}
      </Text>
    ) : (
      <Row push gap="sm">
        <Text mono size="micro" tone={domain.http == null || domain.http >= 500 ? 'bad' : 'muted'}>
          {domain.http ?? '—'}
        </Text>
        <Text mono size="micro" tone={domain.tlsDays != null && domain.tlsDays < 14 ? 'bad' : 'faint'}>
          TLS {domain.tlsDays ?? '—'}d
        </Text>
      </Row>
    )}
  </ListItem>
);

const NginxNode = ({ data }: NodeProps<Node<NginxData, 'nginx'>>) => (
  <Frame variant="proxy" tone={data.tone === 'bad' ? 'bad' : 'default'}>
    <DiagramPort direction="target" />
    <Frame variant="proxyHeader">
      <Text tone="ok">
        <Icon name="shield" />
      </Text>
      <Text weight="medium">nginx</Text>
      <Text size="caption" tone="faint">
        reverse proxy
      </Text>
      <Row push gap="xs">
        <Chip>:80</Chip>
        <Chip>:443</Chip>
      </Row>
    </Frame>
    <Frame variant="domainList">
      <List gap="none">
        {data.domains.map((domain) => (
          <DomainLine key={domain.name} domain={domain} />
        ))}
      </List>
    </Frame>
    <DiagramPort direction="source" />
  </Frame>
);

const HostNode = ({ data }: NodeProps<Node<HostData, 'host'>>) => {
  const system = data.sys;
  return (
    <Frame variant="host">
      <DiagramPort direction="target" />
      <Frame variant="hostHeader">
        <Frame as="span" variant="iconTile">
          <Icon name="server" />
        </Frame>
        <Stack gap="none">
          <Text weight="medium">{system?.hostname ?? 'hq'}</Text>
          <Text mono size="micro" tone="faint">
            docker · 컨테이너 {data.running}/{data.containers} 실행 중
          </Text>
        </Stack>
        {system?.local && (
          <Text push size="caption" tone="faint">
            맥에서 실행 중 · 리소스는 서버 배포 후
          </Text>
        )}
        {system && !system.local && (
          <Row push>
            <Chip>
              CPU {system.cpu}% · {system.cpus}코어
            </Chip>
            <Chip>
              MEM {mb(system.mem.total - system.mem.free)} / {mb(system.mem.total)}
            </Chip>
            <Chip>
              DISK {mb(system.disk.total - system.disk.free)} / {mb(system.disk.total)}
            </Chip>
            <Chip>UP {uptimeText(system.uptime)}</Chip>
          </Row>
        )}
      </Frame>
    </Frame>
  );
};

const NetworkNode = ({ data }: NodeProps<Node<NetworkData, 'network'>>) => (
  <Frame variant="network">
    <Frame variant="networkHeader">
      <Icon name="net" />
      <Text mono size="caption" tone="faint">
        network · {data.name}
      </Text>
    </Frame>
  </Frame>
);

const ContainerNode = ({ data }: NodeProps<Node<ContainerData, 'container'>>) => {
  const { c: container, tone, domains, stats } = data;
  const running = container.state === 'running';
  return (
    <Frame
      variant="container"
      dimensions={{ width: CARD.w, height: CARD.h }}
      tone={tone === 'bad' ? 'alert' : running ? 'running' : 'stopped'}
    >
      <DiagramPort direction="target" />
      <DiagramPort direction="target" side="horizontal" id="l" />
      <ProgressBar value={1} tone={tone} />
      <Frame variant="nodeHeader">
        <Text tone={tone}>
          <Icon name="box" />
        </Text>
        <Text grow truncate mono weight="medium" title={container.name}>
          {container.name}
        </Text>
        <Frame variant="statusPill">
          <Led tone={tone} pulse={running && tone === 'ok'} size="regular" />
          <Text size="micro" tone={tone}>
            {running ? 'running' : container.state}
          </Text>
        </Frame>
      </Frame>
      <Frame variant="nodeImage">
        <Text mono size="micro" tone="faint" title={container.image}>
          {container.image}
        </Text>
      </Frame>
      <Frame variant="nodeTags">
        {domains.map((domain) => (
          <Chip key={domain.name} accent>
            {domain.name}
          </Chip>
        ))}
        {container.ports.map((port) => (
          <Chip key={port}>{port.replace('127.0.0.1:', '')}</Chip>
        ))}
        {!domains.length && !container.ports.length && <Chip>내부 전용</Chip>}
      </Frame>
      <Frame variant="nodeFooter">
        {stats ? (
          <>
            <MiniMeter label="CPU" value={stats.cpu} max={100} text={`${stats.cpu}%`} />
            <MiniMeter label="MEM" value={stats.mem} max={stats.memLimit} text={mb(stats.mem)} />
          </>
        ) : (
          <Text as="div" mono size="micro" tone="faint">
            {running ? '측정 중…' : '리소스 사용 없음'}
          </Text>
        )}
        <Text as="div" truncate mono size="micro" tone="faint">
          {container.status}
        </Text>
      </Frame>
      <DiagramPort direction="source" />
      <DiagramPort direction="source" side="horizontal" id="r" />
    </Frame>
  );
};

const nodeTypes = {
  internet: InternetNode,
  nginx: NginxNode,
  host: HostNode,
  network: NetworkNode,
  container: ContainerNode,
};
const edgeTypes = { flow: FlowEdge };

export const TopologyGraph = ({
  nodes,
  edges,
  problems,
  ready,
  error,
}: {
  nodes: TopoNode[];
  edges: Edge<FlowEdgeData, 'flow'>[];
  problems: number;
  ready: boolean;
  error: unknown;
}) => (
  <Frame variant="wide">
    <Row wrap gap="md">
      <Heading>서버 구조도</Heading>
      {ready && (problems ? <Badge tone="bad">문제 {problems}곳</Badge> : <Badge tone="ok">모두 정상</Badge>)}
      <Row push gap="lg">
        {(['ok', 'bad', 'off'] as const).map((tone) => (
          <Row key={tone}>
            <Led tone={tone} size="regular" />
            <Text size="caption" tone="faint">
              {toneLabel[tone]}
            </Text>
          </Row>
        ))}
        <Text size="caption" tone="faint">
          드래그로 이동 · 휠로 확대
        </Text>
      </Row>
    </Row>
    <QueryState error={error} loading={!ready} />
    {ready && (
      <Frame mt="md">
        <DiagramCanvas nodes={nodes} edges={edges} nodeTypes={nodeTypes} edgeTypes={edgeTypes} />
      </Frame>
    )}
  </Frame>
);
