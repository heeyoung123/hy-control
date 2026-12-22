import { test } from 'node:test';
import assert from 'node:assert/strict';
import { demuxLogs } from './docker/demux.ts';
import { parseSites } from './nginx/parse.ts';
import { staleRecords } from './ip/alert.ts';
import { parseStats } from './docker/stats.ts';

test('demuxLogs: docker 프레임 헤더를 벗긴다', () => {
  const frame = (stream: number, s: string) => {
    const head = Buffer.alloc(8);
    head[0] = stream;
    head.writeUInt32BE(Buffer.byteLength(s), 4);
    return Buffer.concat([head, Buffer.from(s)]);
  };
  assert.equal(demuxLogs(Buffer.concat([frame(1, 'out\n'), frame(2, '에러\n')])), 'out\n에러\n');
  assert.equal(demuxLogs(Buffer.from('tty 로그 원문\n')), 'tty 로그 원문\n');
});

test('parseSites: 실제 서버 설정 형태', () => {
  const conf = `
server {
    listen 80;
    server_name example.com www.example.com;
    location / { return 308 https://example.com$request_uri; }
}
server {
    listen 443 ssl; # managed by Certbot
    server_name example.com;
    location / { proxy_pass http://127.0.0.1:3100; }
}
# server_name commented.out;`;
  assert.deepEqual(parseSites(conf), [
    { names: ['example.com', 'www.example.com'], ssl: false, upstream: null, redirect: '308 https://example.com$request_uri' },
    { names: ['example.com'], ssl: true, upstream: 'http://127.0.0.1:3100', redirect: null },
  ]);
});

test('IP 감시: 조회 실패는 틀림으로 안 봄', () => {
  const recs = (ip: string | null) => [{ name: 'example.com', ip }, { name: 'api.example.org', ip }];
  assert.deepEqual(staleRecords('198.51.100.1', recs(null)), []);
  assert.deepEqual(staleRecords('198.51.100.2', recs('198.51.100.1')), ['example.com', 'api.example.org']);
});

test('parseStats: docker stats 와 같은 CPU%/메모리 계산', () => {
  const s = parseStats({
    cpu_stats: { cpu_usage: { total_usage: 2_000 }, system_cpu_usage: 100_000, online_cpus: 8 },
    precpu_stats: { cpu_usage: { total_usage: 1_000 }, system_cpu_usage: 90_000 },
    memory_stats: { usage: 100_986_880, limit: 7_583_772_672, stats: { inactive_file: 8_351_744 } },
  });
  assert.equal(s.cpu, 80); // 1000/10000 * 8코어 * 100
  assert.equal(s.mem, 92_635_136);
  assert.equal(parseStats({ cpu_stats: { cpu_usage: { total_usage: 5 }, system_cpu_usage: 0 }, precpu_stats: { cpu_usage: { total_usage: 5 } }, memory_stats: {} }).cpu, 0);
});

import { parseAccessLine, parseF2bLine, isScanner } from './security/parse.ts';
import { summarize } from './security/summary.ts';
import { buildChecks } from './metrics/checks.ts';

test('nginx 로그 한 줄 + 털기 주소 판별 (실제 로그 형태)', () => {
  const e = parseAccessLine('203.0.113.7 - - [19/Dec/2026:01:52:23 +0900] "GET /home/.env HTTP/1.1" 200 65565 "-" "curl/8.6.0"')!;
  assert.equal(e.ip, '203.0.113.7');
  assert.equal(e.at, Date.parse('2026-12-18T16:52:23Z'));
  assert.equal(e.status, 200);
  assert.ok(isScanner(e));
  // UA 에 .php 가 있어도 경로가 정상이면 스캐너 아님 (페이스북 미리보기 오탐 방지)
  const fb = parseAccessLine('198.51.100.19 - - [19/Dec/2026:02:00:00 +0900] "GET /robots.txt HTTP/1.1" 200 67 "-" "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)"')!;
  assert.ok(!isScanner(fb));
  assert.ok(isScanner({ ...fb, path: '/community/write?experience=http://0x7f000001/.env' }));
  assert.ok(isScanner({ ...fb, path: '/wp-login.php' }));
  assert.ok(!isScanner({ ...fb, path: '/_next/static/chunks/app.js' }));
  assert.equal(parseAccessLine('garbage'), null);
});

test('fail2ban 로그 + 요약: 1분 N번, 몇 초 만에 차단', () => {
  const ban = parseF2bLine('2026-12-20 16:20:03,123 fail2ban.actions        [812]: NOTICE  [hy-control-scanner] Ban 203.0.113.9')!;
  assert.deepEqual(ban, { at: Date.parse('2026-12-20T07:20:03Z'), jail: 'hy-control-scanner', action: 'Ban', ip: '203.0.113.9' });
  assert.equal(parseF2bLine('2026-12-20 16:20:03,123 fail2ban.filter [812]: INFO [hy-control-scanner] Found 203.0.113.9'), null);

  const t0 = Date.parse('2026-12-20T07:20:00Z');
  const hit = (ip: string, s: number, path = '/.env', status = 404) => ({ ip, at: t0 + s * 1000, method: 'GET', path, status, bytes: 0, agent: 'curl' });
  const entries = [
    ...Array.from({ length: 584 }, (_, i) => hit('203.0.113.9', i * 0.1)), // 58초 동안 584번
    hit('198.51.100.1', 0, '/', 200),
    { ...hit('198.51.100.2', 1, '/', 200), agent: 'SentryUptimeBot/1.0' },
    hit('198.51.100.3', 2, '/home/.env', 200),
  ];
  const s = summarize(entries, [ban], t0 + 3_600_000, (ip) => (ip.startsWith('203.') ? 'NL' : null));
  assert.equal(s.total, 587);
  assert.equal(s.scannerHits, 585);
  assert.equal(s.scanners[0].maxPerMin, 584);
  assert.equal(s.scanners[0].secondsToBan, 3);
  assert.deepEqual(s.countries[0], { code: 'NL', hits: 584, ips: 1, banned: 1 });
  assert.equal(s.countries.at(-1)!.code, null, '모르는 나라는 null 묶음');
  assert.deepEqual(s.headline, { ip: '203.0.113.9', maxPerMin: 584, secondsToBan: 3 });
  assert.deepEqual(s.bans.active, [{ ip: '203.0.113.9', at: ban.at }]);
  assert.deepEqual(s.bots, [{ name: 'Sentry 가동 확인', hits: 1 }]);
  assert.equal(s.suspicious[0].ip, '198.51.100.3');
  // 집 안(공유기) 주소는 털기로 안 셈
  const home = summarize([hit('192.168.1.1', 5, '/home/.env', 200)], [], t0 + 60_000);
  assert.equal(home.scannerHits, 0);
  assert.equal(home.suspicious.length, 0);

  const unban = { ...ban, at: ban.at + 86_400_000, action: 'Unban' as const };
  assert.deepEqual(summarize(entries, [ban, unban], t0 + 90_000_000).bans.active, []);
  // fail2ban 재시작: 전부 Unban 후 Restore Ban. 차단은 그대로, 새 차단으로 세지 않음, 시각은 처음 Ban
  const restore = parseF2bLine('2026-12-20 17:00:00,001 fail2ban.actions        [900]: NOTICE  [hy-control-scanner] Restore Ban 203.0.113.9')!;
  assert.equal(restore.action, 'Restore');
  const restarted = summarize(entries, [ban, { ...unban, at: restore.at - 1000 }, restore], t0 + 3_600_000).bans;
  assert.deepEqual(restarted.active, [{ ip: '203.0.113.9', at: ban.at }]);
  assert.equal(restarted.last24h, 1);
});

test('점검표 15항목 기준', () => {
  const gb = 1024 ** 3;
  const base = {
    ip: { publicIp: '198.51.100.1', records: [], stale: [], checkedAt: null, error: null, history: [] },
    sites: [{ file: 'f', names: ['a.kr'], ssl: true, upstream: 'http://127.0.0.1:3100', redirect: null, httpStatus: 200, certExpires: '2027-03-18T00:00:00Z' }],
    containers: [{ id: 'x', name: 'web', image: 'i', state: 'running', status: 'Up', ports: [], publicPorts: [3100], networks: [] }],
    sys: { hostname: 'h', local: false, uptime: 1, load: [0.5, 0, 0], cpus: 8, cpu: 10, mem: { total: 8 * gb, free: 4 * gb }, disk: { total: 100 * gb, free: 80 * gb } },
    cpu5: 10, s5xx5: 0, temp: 40,
    power: { ac: true, battery: 84, charging: true },
    fail2ban: { installed: true, active: 2, last24h: 5 },
    now: Date.parse('2026-12-20T00:00:00Z'),
  };
  const disk = { passed: true, critical: 0, usedPct: 3, mediaErrors: 0, at: base.now - 600_000 };
  const updates = { total: 140, security: 0, reboot: false, rebootPkgs: [], autoAt: base.now - 3_600_000 };
  const runner = { name: 'web-home', repo: 'example/web', alive: true, jobs: [{ job: 'deploy', startedAt: base.now - 3_600_000, endedAt: base.now - 3_500_000, result: 'Succeeded' }] };
  const ok = buildChecks({ ...base, backup: { configured: true, lastOkAt: base.now - 3 * 3_600_000, lastError: null }, smart: disk, updates, runners: [runner] });
  assert.equal(ok.length, 15);
  assert.ok(ok.every((c) => c.tone === 'ok'), JSON.stringify(ok.filter((c) => c.tone !== 'ok')));

  const bad = buildChecks({
    ...base,
    containers: [{ ...base.containers[0], state: 'exited' }],
    power: { ac: false, battery: 15, charging: false },
    temp: 95,
    fail2ban: { installed: false, active: 0, last24h: 0 },
  });
  const tone = (k: string) => bad.find((c) => c.key === k)!.tone;
  assert.equal(tone('containers'), 'bad');
  assert.equal(tone('power'), 'bad');
  assert.equal(tone('temp'), 'bad');
  assert.equal(tone('guard'), 'warn');

  // DB 백업: 하루 넘게 밀리면 주의, 이틀 넘으면 장애, 마지막이 실패면 장애, 설정 안 했으면 정보 없음
  const bk = (backup: any) => buildChecks({ ...base, backup }).find((c) => c.key === 'backup')!;
  assert.equal(bk({ configured: true, lastOkAt: base.now - 30 * 3_600_000, lastError: null }).tone, 'warn');
  assert.equal(bk({ configured: true, lastOkAt: base.now - 60 * 3_600_000, lastError: null }).tone, 'bad');
  assert.equal(bk({ configured: true, lastOkAt: base.now - 1 * 3_600_000, lastError: 'connection refused' }).tone, 'bad');
  assert.equal(bk(undefined).tone, 'off');

  // 디스크 건강: 설치 전엔 정보 없음, 경고 비트는 장애, 수명 80%·측정 멈춤은 주의
  const sm = (smart: any) => buildChecks({ ...base, smart }).find((c) => c.key === 'smart')!.tone;
  assert.equal(sm(null), 'off');
  assert.equal(sm({ ...disk, critical: 4 }), 'bad');
  assert.equal(sm({ ...disk, passed: false }), 'bad');
  assert.equal(sm({ ...disk, usedPct: 85 }), 'warn');
  assert.equal(sm({ ...disk, at: base.now - 3 * 3_600_000 }), 'warn');

  // 업데이트: 재부팅 필요, 자동 설치가 멈춘 채 보안 업데이트가 남으면 주의. 막 나온 보안 업데이트는 괜찮음
  const upd = (u: any) => buildChecks({ ...base, updates: u }).find((c) => c.key === 'updates')!.tone;
  assert.equal(upd({ ...updates, reboot: true }), 'warn');
  assert.equal(upd({ ...updates, security: 3 }), 'ok');
  assert.equal(upd({ ...updates, security: 3, autoAt: base.now - 3 * 86_400_000 }), 'warn');
  assert.equal(upd({ ...updates, security: 3, autoAt: null }), 'warn');

  // 5xx: 1~2건은 알림 안 감
  const err = (n: number) => buildChecks({ ...base, s5xx5: n }).find((c) => c.key === '5xx')!.tone;
  assert.deepEqual([0, 2, 3, 11].map(err), ['ok', 'ok', 'warn', 'bad']);
  assert.equal(upd(null), 'off');

  // 배포 일꾼: 죽으면 장애, 마지막 배포 실패면 주의, 설정 안 했으면 정보 없음
  const run = (runners: any) => buildChecks({ ...base, runners }).find((c) => c.key === 'runners')!;
  assert.equal(run([{ ...runner, alive: false }]).tone, 'bad');
  assert.equal(run([{ ...runner, jobs: [{ ...runner.jobs[0], result: 'Failed' }] }]).tone, 'warn');
  assert.equal(run([{ ...runner, jobs: [{ ...runner.jobs[0], endedAt: null, result: null }] }]).value, '배포 중');
  assert.equal(run(undefined).tone, 'off');

  // IP 확인 자체가 실패하면 '일치' 가 아니라 실패 이유를 보여 준다
  const ipErr = buildChecks({ ...base, ip: { ...base.ip, error: 'timeout' } }).find((c) => c.key === 'dns')!;
  assert.equal(ipErr.tone, 'warn');
  assert.equal(ipErr.detail, 'IP 확인 실패: timeout');

  // 맥에서 개발 실행: 맥 메모리 99% 를 장애로 띄우지 않는다
  const local = buildChecks({ ...base, sys: { ...base.sys, local: true, mem: { total: 16 * gb, free: 0.1 * gb } } });
  assert.equal(local.find((c) => c.key === 'mem')!.tone, 'off');
  assert.equal(local.find((c) => c.key === 'dns')!.tone, 'ok');
});

import { countryOf, parseGeoCsv } from './security/geo.ts';

test('IP → 나라 (DB-IP CSV, 이진 탐색)', () => {
  const t = parseGeoCsv(['192.0.2.0,192.0.2.15,ZZ', '192.0.2.16,192.0.2.255,AU', '198.51.100.0,198.51.100.127,CN', '2001:db8::,2001:db8:ffff:ffff:ffff:ffff:ffff:ffff,JP', '203.0.113.0,203.0.113.255,KR', ''].join('\n'));
  assert.equal(t.codes.length, 3, 'ZZ 와 IPv6 줄은 건너뜀');
  assert.equal(countryOf(t, '192.0.2.20'), 'AU');
  assert.equal(countryOf(t, '198.51.100.99'), 'CN');
  assert.equal(countryOf(t, '203.0.113.9'), 'KR');
  assert.equal(countryOf(t, '::ffff:203.0.113.9'), 'KR');
  assert.equal(countryOf(t, '198.51.100.200'), null, '범위 사이 빈 곳');
  assert.equal(countryOf(t, '192.0.2.3'), null, 'ZZ(미배정)는 모름');
  assert.equal(countryOf(t, '2001:db8::1'), null, 'IPv6 는 아직 모름');
  assert.equal(countryOf(t, 'garbage'), null);
});

import { emptyTrack, message, step } from './alerts/policy.ts';

test('알림 규칙: 연속 2번이면 확정, 바뀔 때만, 처음 정상은 조용히', () => {
  const run = (tones: string[]) => {
    let t = emptyTrack();
    return tones.map((tone) => {
      const r = step(t, tone as any);
      t = r.track;
      return r.notify;
    });
  };
  assert.deepEqual(run(['ok', 'ok', 'ok']), [null, null, null], '처음부터 정상은 알림 없음');
  assert.deepEqual(run(['ok', 'ok', 'bad', 'ok', 'ok']), [null, null, null, null, null], '한 번 튄 건 무시');
  assert.deepEqual(run(['ok', 'ok', 'bad', 'bad', 'bad', 'ok', 'ok']), [null, null, null, 'bad', null, null, 'ok'], '장애 한 번, 복구 한 번');
  assert.deepEqual(run(['bad', 'bad']), [null, 'bad'], '켜자마자 장애면 알림');
  assert.deepEqual(run(['ok', 'ok', 'off', 'off', 'ok']), [null, null, null, null, null], '정보 없음은 판단 안 함');
  assert.deepEqual(run(['ok', 'ok', 'warn', 'warn', 'bad', 'bad']), [null, null, null, 'warn', null, 'bad'], '주의 → 장애로 나빠지면 또 알림');

  const msg = message('hq', [{ check: { key: 'dns', label: '공인 IP · DNS', tone: 'bad', value: '203.0.113.7', detail: '가비아 고칠 것: example.com' }, level: 'bad' }]);
  assert.match(msg, /🔴 \*\*공인 IP · DNS\*\* 장애: 203\.0\.113\.7 — 가비아 고칠 것: example\.com/);
  assert.match(msg, /dns\.gabia\.com/);
});

import { demux } from './docker/demux.ts';
import { isDue, localParts, toPrune } from './backup/policy.ts';

test('demux: exec 이진 출력을 stdout/stderr 로 (pg_dump 용)', () => {
  const frame = (stream: number, b: Buffer) => {
    const h = Buffer.alloc(8);
    h[0] = stream;
    h.writeUInt32BE(b.length, 4);
    return Buffer.concat([h, b]);
  };
  const bin = Buffer.from([0x50, 0x47, 0x44, 0x4d, 0x50, 0x00, 0xff, 0x0a]); // 'PGDMP' + 이진
  const r = demux(Buffer.concat([frame(1, bin.subarray(0, 5)), frame(2, Buffer.from('경고\n')), frame(1, bin.subarray(5))]));
  assert.deepEqual(r.stdout, bin);
  assert.equal(r.stderr.toString(), '경고\n');
});

test('백업 일정: 매일 4시(서울), 놓치면 켜진 뒤 바로, 하루 한 번', () => {
  const at = (iso: string) => Date.parse(iso);
  const TZ = 'Asia/Seoul';
  assert.deepEqual(localParts(at('2026-12-20T19:30:00Z'), TZ), { date: '2026-12-21', hour: 4 });
  assert.equal(isDue(at('2026-12-20T18:59:00Z'), null, 4, TZ), false, '서울 3:59 는 아직');
  assert.equal(isDue(at('2026-12-20T19:00:00Z'), at('2026-12-19T19:00:00Z'), 4, TZ), true, '서울 4:00, 어제 것만 있음');
  assert.equal(isDue(at('2026-12-20T19:01:00Z'), at('2026-12-20T19:00:10Z'), 4, TZ), false, '오늘 이미 뜸');
  assert.equal(isDue(at('2026-12-21T02:00:00Z'), at('2026-12-19T19:00:00Z'), 4, TZ), true, '4시에 꺼져 있었으면 11시에라도');
});

test('백업 보관: 30일 넘은 것 지움, 최신 7개는 끝까지 남김', () => {
  const now = Date.parse('2026-12-31T00:00:00Z');
  const day = 86_400_000;
  const daily = Array.from({ length: 40 }, (_, i) => ({ name: `d${i}`, at: now - i * day }));
  assert.deepEqual(toPrune(daily, now, 30).map((f) => f.name), ['d31', 'd32', 'd33', 'd34', 'd35', 'd36', 'd37', 'd38', 'd39']);
  const stale = Array.from({ length: 9 }, (_, i) => ({ name: `s${i}`, at: now - (60 + i) * day })); // 두 달째 백업이 멈춤
  assert.deepEqual(toPrune(stale, now, 30).map((f) => f.name), ['s7', 's8'], '그래도 7개는 남김');
});

import { cacheSizes, groupEvents, oldVersions, parseEvents } from './docker/cleanup.ts';

test('Docker 정리: 직전 버전 하나는 남기고 더 옛날 것만, 도구 이미지는 남김 (실서버 모양)', () => {
  const img = (tag: string | null, containers: number, created = 0) => ({ Id: tag ?? 'x', RepoTags: tag ? [tag] : null, Size: 1, Containers: containers, Created: created });
  const images = [
    img('hy-control:latest', 1, 9), img('hy-control:prev', 0, 8),
    img('web-dev:fe2d', 1, 9), img('web-dev:65de', 0, 8), img('web-dev:11aa', 0, 7), // 직전(65de) 남기고 그 전(11aa) 지움
    img('web-prod:38f3', 1, 9), img('web-prod:5e85', 0, 8),
    img('api:latest', 1), img('postgres:17', 1),
    img('node:24-alpine', 0), img('mcr.microsoft.com/playwright:v1.65.1-noble', 0), img('nginx:latest', 0),
    img(null, 0),
  ];
  assert.deepEqual(oldVersions(images).map((i) => i.Id), ['web-dev:11aa', 'x']);
  // 레지스트리 포트가 있는 이름도 저장소를 바르게 자름
  assert.deepEqual(oldVersions([img('reg.example.com:5000/app:3', 1, 3), img('reg.example.com:5000/app:2', 0, 2), img('reg.example.com:5000/app:1', 0, 1)]).map((i) => i.Id), ['reg.example.com:5000/app:1']);
});

test('빌드 캐시: 이미지와 같이 쓰는 것·쓰는 중인 것 빼고, 최근 2GB 남긴 나머지가 정리 대상', () => {
  const c = (size: number, extra = {}) => ({ Size: size, InUse: false, Shared: false, CreatedAt: '2026-12-01', ...extra });
  const G = 1024 ** 3;
  assert.equal(cacheSizes([c(10 * G), c(3 * G)]).reclaimable, 11 * G);
  assert.equal(cacheSizes([c(1 * G)]).reclaimable, 0, '2GB 안쪽이면 정리할 것 없음');
  assert.equal(cacheSizes([c(6 * G), c(3 * G, { Shared: true }), c(1 * G, { InUse: true })]).reclaimable, 4 * G, '실서버처럼: 공유 3GB 는 못 지움');
});

test('Docker 기록: 컨테이너 생애만, 백업 exec·kill 은 뺌', () => {
  const ev = (Action: string, name: string, extra = {}) => JSON.stringify({ Type: 'container', Action, time: 1797766706, Actor: { Attributes: { name, image: 'img', ...extra } } });
  const out = parseEvents([ev('exec_create: pg_dump -U x', 'postgres'), ev('kill', 'web'), ev('die', 'web', { exitCode: '137' }), ev('start', 'web'), ''].join('\n'));
  assert.deepEqual(out.map((e) => [e.action, e.container, e.exitCode]), [['die', 'web', 137], ['start', 'web', null]]);
  assert.equal(out[0].at, 1797766706000);
});

test('작업 기록 묶기: 배포 4줄 → 1줄, 일회용 실행, 비정상 종료 (실서버 모양)', () => {
  let t = 0;
  const e = (action: any, container: string, exitCode: number | null = null, image = 'img') => ({ at: (t += 1000), container, action, image, exitCode });
  const out = groupEvents([
    // compose 로 바꿔 끼움: 임시 이름으로 만들고, 옛 것 멈추고 지우고, 새 것 시작
    e('create', '11f376d87eb5_hq-app', null, 'hq-app:latest'), e('die', 'hq-app', 137), e('destroy', 'hq-app'), e('start', 'hq-app'),
    // E2E 같은 docker run --rm
    e('create', 'flamboyant_turing', null, 'node:24-alpine'), e('start', 'flamboyant_turing'), e('die', 'flamboyant_turing', 0), e('destroy', 'flamboyant_turing'),
  ]);
  t += 600_000;
  const later = groupEvents([e('die', 'web', 1), e('die', 'db', 143), e('die', 'api', 137), e('oom', 'cache'), e('die', 'hq-app', 143), e('start', 'hq-app')]);
  assert.deepEqual(out.map((a) => [a.kind, a.container, a.image]), [['run', 'flamboyant_turing', 'node:24-alpine'], ['deploy', 'hq-app', 'hq-app:latest']]);
  assert.deepEqual(later.map((a) => [a.kind, a.container]), [['restart', 'hq-app'], ['oom', 'cache'], ['killed', 'api'], ['stop', 'db'], ['crash', 'web']]);
});

import { parseRunnerLog, repoOf } from './runners/parse.ts';
import { parseUpdates } from './metrics/checks.ts';

test('배포 runner 로그 → 배포 기록', () => {
  const log = [
    '[2026-12-18 09:05:56Z INFO Terminal] WRITE LINE: 2026-12-18 09:05:56Z: Running job: deploy',
    '[2026-12-18 09:06:00Z INFO JobDispatcher] noise',
    '[2026-12-18 09:06:27Z INFO Terminal] WRITE LINE: 2026-12-18 09:06:27Z: Job deploy completed with result: Succeeded',
    '[2026-12-18 10:00:00Z INFO Terminal] WRITE LINE: 2026-12-18 10:00:00Z: Running job: deploy',
    // 끝 줄 없이 다음 일이 시작 = runner 가 도중에 꺼짐
    '[2026-12-18 11:00:00Z INFO Terminal] WRITE LINE: 2026-12-18 11:00:00Z: Running job: deploy',
    '[2026-12-18 11:02:00Z INFO Terminal] WRITE LINE: 2026-12-18 11:02:00Z: Job deploy completed with result: Failed',
    '[2026-12-18 12:00:00Z INFO Terminal] WRITE LINE: 2026-12-18 12:00:00Z: Running job: deploy',
  ].join('\n');
  const jobs = parseRunnerLog(log);
  assert.deepEqual(jobs.map((j) => j.result), [null, 'Failed', 'Lost', 'Succeeded'], '최근 것부터');
  assert.equal(jobs[3].endedAt! - jobs[3].startedAt, 31_000);
  assert.equal(repoOf('https://github.com/example/web'), 'example/web');
});

test('우분투 업데이트 알림 파일 (한국어·영어)', () => {
  const ko = '\nApplications를 위한 확장된 보안 유지보수 비활성화됨.\n\n140개의 업데이트가 즉시 적용 가능합니다.\n이 중 2개는 표준 보안 업데이트입니다.\nESM Apps로 5개의 추가 보안 업데이트를 적용할 수 있습니다.\n';
  assert.deepEqual(parseUpdates(ko), { total: 140, security: 2 });
  const en = '12 updates can be applied immediately.\n3 of these updates are standard security updates.\n10 additional security updates can be applied with ESM Apps.\n';
  assert.deepEqual(parseUpdates(en), { total: 12, security: 3 });
});
