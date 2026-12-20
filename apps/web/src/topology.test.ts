import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildTopology } from './topology.ts';

const now = Date.parse('2026-12-20T00:00:00Z');
const site = (name: string, extra: object) => ({ file: 'f', names: [name], ssl: true, upstream: null, redirect: null, httpStatus: 200, certExpires: '2027-03-18T00:00:00Z', ...extra });
const ctr = (name: string, extra: object) => ({ id: name, name, image: 'i', state: 'running', status: 'Up', ports: [], publicPorts: [], networks: ['bridge'], ...extra });
const ip = { publicIp: '198.51.100.1', records: [], stale: [], checkedAt: null, error: null, history: [] };

const realServer = () => ({
  ip,
  sites: [
    site('example.com', { upstream: 'http://127.0.0.1:3100' }),
    site('www.example.com', { redirect: '308 https://example.com$request_uri', httpStatus: 308 }),
    site('api.example.org', { upstream: 'http://127.0.0.1:3000' }),
    { ...site('api.example.org', {}), ssl: false, redirect: '301 https://$host$request_uri' }, // 80 블록 무시
  ],
  containers: [
    ctr('web-prod', { publicPorts: [3100] }),
    ctr('api', { publicPorts: [3000], networks: ['appnet'] }),
    ctr('postgres', { networks: ['appnet'] }),
    ctr('api-previous', { state: 'exited', networks: ['appnet'] }),
  ],
});

test('실서버 형태: 서버 > 네트워크 > 컨테이너, nginx 가 도메인으로 연결', () => {
  const { nodes, edges, problems } = buildTopology(realServer(), now);
  const node = (id: string) => nodes.find((n) => n.id === id);
  const edge = (s: string, t: string) => edges.find((e) => e.source === s && e.target === t);

  assert.equal(problems, 0);
  // 컨테이너는 자기 도커 네트워크 박스 안, 네트워크 박스는 서버 박스 안
  assert.equal(node('c:api')?.parentId, 'net:appnet');
  assert.equal(node('c:postgres')?.parentId, 'net:appnet');
  assert.equal(node('c:web-prod')?.parentId, 'net:bridge');
  assert.equal(node('net:appnet')?.parentId, 'host');
  // 멈춘 이전 버전도 실제처럼 박스 안에 보임 (회색)
  assert.equal(node('c:api-previous')?.data.tone, 'off');
  // 부모가 자식보다 먼저 (React Flow 요구사항)
  const idx = (id: string) => nodes.findIndex((n) => n.id === id);
  assert.ok(idx('host') < idx('net:appnet') && idx('net:appnet') < idx('c:api'));

  assert.equal(edge('nginx', 'c:api')?.label, 'api.example.org');
  assert.equal(edge('nginx', 'c:web-prod')?.label, 'example.com');
  assert.ok(edge('c:api', 'c:postgres'), 'api → postgres (같은 네트워크)');
  assert.ok(!edge('c:api', 'c:api-previous'), '멈춘 컨테이너로는 연결 안 함');

  const www = (node('nginx')?.data as any).domains.find((d: any) => d.name === 'www.example.com');
  assert.equal(www.redirectTo, 'example.com');
  assert.equal(www.tlsDays, 88);
});

test('장애 표시: DNS 불일치, 사이트 컨테이너 다운', () => {
  const s = realServer();
  s.ip = { ...ip, stale: ['example.com'] };
  s.containers[0] = { ...s.containers[0], state: 'exited' };
  const { nodes, edges, problems } = buildTopology(s, now);
  const tone = (id: string) => (nodes.find((n) => n.id === id)?.data as any).tone;
  assert.equal(tone('internet'), 'bad');
  assert.equal(tone('c:web-prod'), 'bad');
  assert.equal(edges.find((e) => e.target === 'c:web-prod')?.data?.tone, 'bad');
  assert.ok(problems >= 2);
});
