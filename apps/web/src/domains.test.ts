import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groupDomains } from './domains.ts';

const block = (names: string[], extra: object) => ({ file: 'f', names, ssl: false, upstream: null, redirect: null, httpStatus: null, certExpires: null, ...extra });
const ctr = (name: string, publicPorts: number[]) => ({ id: name, name, image: 'i', state: 'running', status: 'Up', ports: [], publicPorts, networks: [] });

test('블록 7개 → 도메인 4줄 (실서버 모양)', () => {
  const sites = [
    block(['dev.example.com'], { file: 'dev', redirect: '301 https://$host$request_uri' }),
    block(['dev.example.com'], { file: 'dev', ssl: true, upstream: 'http://127.0.0.1:3101', httpStatus: 200, certExpires: 'c' }),
    block(['example.com', 'www.example.com'], { file: 'prod', redirect: '308 https://example.com$request_uri' }),
    block(['www.example.com'], { file: 'prod', ssl: true, redirect: '308 https://example.com$request_uri', httpStatus: 308, certExpires: 'c' }),
    block(['example.com'], { file: 'prod', ssl: true, upstream: 'http://127.0.0.1:3100', httpStatus: 200, certExpires: 'c' }),
    block(['api.example.org'], { file: 'api', ssl: true, upstream: 'http://127.0.0.1:3000', httpStatus: 200, certExpires: 'c' }),
    block(['api.example.org'], { file: 'api', redirect: '301 https://$host$request_uri' }),
  ];
  const rows = groupDomains(sites, [ctr('web-prod', [3100]), ctr('web-dev', [3101]), ctr('api', [3000])]);
  assert.deepEqual(
    rows.map((r) => [r.name, r.kind, r.container ?? r.redirectTo, r.httpsRedirect]),
    [
      ['api.example.org', 'site', 'api', true],
      ['dev.example.com', 'site', 'web-dev', true],
      ['example.com', 'site', 'web-prod', true],
      ['www.example.com', 'redirect', 'example.com', true],
    ],
  );
});

test('443 없이 80 만 열린 도메인은 따로 표시', () => {
  const rows = groupDomains([block(['old.example.com'], { upstream: 'http://127.0.0.1:8080' })], []);
  assert.equal(rows[0].kind, 'http-only');
  assert.equal(rows[0].httpsRedirect, false);
});
