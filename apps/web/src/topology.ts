// 구조도 데이터: ip / sites / containers / stats 응답을 React Flow 노드·엣지로 바꾼다.
//   인터넷 → nginx → [서버 박스 > 도커 네트워크 박스 > 컨테이너 카드]
// 화면 없는 순수 함수라 node --test 로 바로 검사한다 (topology.test.ts).
import type { Edge, Node } from '@xyflow/react';
import type { Container, ContainerStats, IpStatus, Site, SystemInfo } from '../../api/src/types';

export type Tone = 'ok' | 'warn' | 'bad' | 'off';

export interface DomainRow {
  name: string;
  tone: Tone;
  http: number | null;
  tlsDays: number | null;
  /** 리다이렉트면 대상 도메인 */
  redirectTo: string | null;
}

export type InternetData = { ip: string | null; tone: Tone; stale: string[] };
export type NginxData = { domains: DomainRow[]; tone: Tone };
export type HostData = { sys?: SystemInfo; containers: number; running: number };
export type NetworkData = { name: string };
export type ContainerData = { c: Container; tone: Tone; domains: DomainRow[]; stats?: ContainerStats };

export type TopoNode =
  | Node<InternetData, 'internet'>
  | Node<NginxData, 'nginx'>
  | Node<HostData, 'host'>
  | Node<NetworkData, 'network'>
  | Node<ContainerData, 'container'>;

// 레이아웃 (px). 카드 높이는 고정이라 노드 컴포넌트도 이 값을 쓴다.
export const CARD = { w: 260, h: 208 };
const EDGE_W = 300; // 인터넷/nginx 카드 폭
const PAD = 24;
const NET_HEAD = 40;
const HOST_HEAD = 64;
const NGINX_Y = 190;
const HOST_Y = 470;

const DAY = 86_400_000;
const DEFAULT_NETWORKS = new Set(['bridge', 'host', 'none']);

const portOf = (upstream: string) => Number(upstream.match(/:(\d+)\/?$/)?.[1]) || null;
const redirectHost = (r: string) => {
  const h = r.match(/https?:\/\/([^/$]+)/)?.[1];
  return h && !h.startsWith('$') ? h : null;
};

export const buildTopology = (
  input: {
    ip?: IpStatus;
    sites: Site[];
    containers: Container[];
    stats?: Record<string, ContainerStats>;
    sys?: SystemInfo;
  },
  now = Date.now(),
): { nodes: TopoNode[]; edges: Edge<FlowEdgeData, 'flow'>[]; problems: number } => {
  const { ip, sites, containers, stats = {}, sys } = input;

  // 도메인 (443 server 블록만; 80 블록은 https 로 넘기는 것뿐)
  const domains: (DomainRow & { port: number | null })[] = [];
  for (const s of sites.filter((s) => s.ssl && (s.upstream || s.redirect))) {
    const name = s.names[0];
    if (domains.some((d) => d.name === name)) continue;
    const tlsDays = s.certExpires ? Math.floor((Date.parse(s.certExpires) - now) / DAY) : null;
    const up = s.httpStatus != null && s.httpStatus < 500;
    const dnsBad = ip?.stale.includes(name) ?? false;
    domains.push({
      name,
      http: s.httpStatus ?? null,
      tlsDays,
      redirectTo: s.redirect ? redirectHost(s.redirect) : null,
      port: s.upstream ? portOf(s.upstream) : null,
      tone: !up || dnsBad ? 'bad' : tlsDays != null && tlsDays < 14 ? 'warn' : 'ok',
    });
  }

  // 컨테이너 ← 도메인 (nginx upstream 포트 = 컨테이너 공개 포트)
  const domainsOf = (c: Container) => domains.filter((d) => d.port != null && c.publicPorts.includes(d.port));
  const toneOf = (c: Container): Tone => {
    if (c.state !== 'running') return domainsOf(c).length ? 'bad' : 'off'; // 사이트가 물린 컨테이너가 죽으면 장애
    return domainsOf(c).some((d) => d.tone === 'bad') ? 'bad' : 'ok';
  };

  // 네트워크별로 묶기. 사이트가 붙은 컨테이너가 있는 네트워크를 왼쪽에.
  // 네트워크 안 순서: 사이트 붙은 것 → 실행 중 → 멈춘 것 (연결선이 멈춘 카드를 가로지르지 않게)
  const netOf = (c: Container) => c.networks.find((n) => !DEFAULT_NETWORKS.has(n)) ?? c.networks[0] ?? 'none';
  const groups = new Map<string, Container[]>();
  for (const c of [...containers].sort(
    (a, b) =>
      domainsOf(b).length - domainsOf(a).length ||
      +(b.state === 'running') - +(a.state === 'running') ||
      a.name.localeCompare(b.name),
  )) {
    const n = netOf(c);
    groups.set(n, [...(groups.get(n) ?? []), c]);
  }
  const nets = [...groups.entries()].sort(
    (a, b) => b[1].filter((c) => domainsOf(c).length).length - a[1].filter((c) => domainsOf(c).length).length,
  );

  // 크기 계산
  const netW = (n: number) => n * CARD.w + (n + 1) * PAD;
  const netH = NET_HEAD + CARD.h + PAD;
  const hostW = Math.max(
    nets.reduce((w, [, cs]) => w + netW(cs.length), 0) + (nets.length + 1) * PAD,
    EDGE_W + 2 * PAD,
  );
  const hostH = HOST_HEAD + netH + PAD;
  const centerX = hostW / 2 - EDGE_W / 2;

  const nodes: TopoNode[] = [];
  const edges: Edge<FlowEdgeData, 'flow'>[] = [];

  const internetTone: Tone = !ip ? 'off' : ip.stale.length ? 'bad' : ip.error ? 'warn' : 'ok';
  nodes.push({
    id: 'internet',
    type: 'internet',
    position: { x: centerX, y: 0 },
    data: { ip: ip?.publicIp ?? null, tone: internetTone, stale: ip?.stale ?? [] },
  });

  const nginxTone: Tone =
    domains.length === 0
      ? 'off'
      : domains.some((d) => d.tone === 'bad')
        ? 'bad'
        : domains.some((d) => d.tone === 'warn')
          ? 'warn'
          : 'ok';
  nodes.push({ id: 'nginx', type: 'nginx', position: { x: centerX, y: NGINX_Y }, data: { domains, tone: nginxTone } });
  edges.push(edge('internet', 'nginx', internetTone === 'bad' ? 'bad' : 'ok', ':80 :443'));

  nodes.push({
    id: 'host',
    type: 'host',
    position: { x: 0, y: HOST_Y },
    style: { width: hostW, height: hostH },
    data: { sys, containers: containers.length, running: containers.filter((c) => c.state === 'running').length },
  });

  let x = PAD;
  for (const [name, cs] of nets) {
    const netId = `net:${name}`;
    nodes.push({
      id: netId,
      type: 'network',
      parentId: 'host',
      extent: 'parent',
      position: { x, y: HOST_HEAD },
      style: { width: netW(cs.length), height: netH },
      data: { name },
    });
    cs.forEach((c, i) => {
      const id = `c:${c.name}`;
      const ds = domainsOf(c);
      const tone = toneOf(c);
      nodes.push({
        id,
        type: 'container',
        parentId: netId,
        extent: 'parent',
        position: { x: PAD + i * (CARD.w + PAD), y: NET_HEAD },
        data: { c, tone, domains: ds, stats: stats[c.name] },
      });
      if (ds.length)
        edges.push(
          edge('nginx', id, tone === 'bad' || nginxTone === 'off' ? 'bad' : 'ok', ds.map((d) => d.name).join(' · ')),
        );
    });
    // 같은 사용자 네트워크 안: 사이트 붙은 컨테이너 → 나머지 실행 중 컨테이너 (예: api → postgres)
    if (!DEFAULT_NETWORKS.has(name)) {
      const fronts = cs.filter((c) => domainsOf(c).length);
      const backs = cs.filter((c) => !domainsOf(c).length && c.state === 'running');
      for (const f of fronts)
        for (const b of backs)
          edges.push({ ...edge(`c:${f.name}`, `c:${b.name}`, 'ok'), sourceHandle: 'r', targetHandle: 'l' }); // 라벨 없음: 선이 짧고 네트워크 이름은 박스에 있음
    }
    x += netW(cs.length) + PAD;
  }

  const problems = nodes.filter((n) => 'tone' in n.data && n.data.tone === 'bad').length;
  return { nodes, edges, problems };
};

export type FlowEdgeData = { tone: Tone };

// 그리는 건 ui/primitives/FlowEdge.tsx 의 FlowEdge (빛나는 패킷이 흐르는 선)
const edge = (source: string, target: string, tone: Tone, label?: string): Edge<FlowEdgeData, 'flow'> => {
  return {
    id: `${source}>${target}`,
    source,
    target,
    label,
    type: 'flow',
    data: { tone },
    zIndex: 10, // 서버/네트워크 박스보다 위에 그려야 라벨이 안 가려짐
  };
};
