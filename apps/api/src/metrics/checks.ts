// 점검표 15항목. 순수 함수 (logic.test.ts). 기준을 바꾸려면 여기만 고치면 된다.
import type { Container, IpStatus, Site, SystemInfo } from '../types';
import type { Runner } from '../runners/parse.ts';

export interface Power {
  /** 어댑터 연결. 데스크톱처럼 전원 정보가 없으면 null */
  ac: boolean | null;
  battery: number | null;
  charging: boolean | null;
}

/** smartctl 요약 (hardware.ts diskHealth) */
export interface DiskHealth {
  /** SMART 전체 판정. 못 읽었으면 null */
  passed: boolean | null;
  /** NVMe critical_warning 비트. 0 이 정상 */
  critical: number;
  /** 제조사 기준 수명 사용 % (NVMe) */
  usedPct: number | null;
  mediaErrors: number;
  /** 측정 시각 ms */
  at: number;
}

/** 서버 패키지 업데이트 (hardware.ts hostUpdates) */
export interface HostUpdates {
  total: number;
  security: number;
  reboot: boolean;
  /** 재부팅이 필요한 이유가 된 패키지 */
  rebootPkgs: string[];
  /** 자동 보안 업데이트(unattended-upgrades)가 마지막으로 돈 시각 ms. 로그 파일 수정 시각 */
  autoAt: number | null;
}

/**
 * 우분투 update-notifier 가 남기는 updates-available 파일. 서버 언어(한국어/영어) 둘 다.
 * ESM(유료 확장) 줄의 숫자는 설치할 수 없는 것이라 뺀다
 */
export function parseUpdates(text: string): { total: number; security: number } {
  let total = 0;
  let security = 0;
  for (const line of text.split('\n')) {
    const n = line.match(/\d+/);
    if (!n || /ESM/i.test(line)) continue;
    if (/보안|security/i.test(line)) security = Number(n[0]);
    else if (/즉시|immediately|can be applied/i.test(line)) total = Number(n[0]);
  }
  return { total, security };
}

export type CheckTone = 'ok' | 'warn' | 'bad' | 'off';
export interface Check {
  key: string;
  label: string;
  tone: CheckTone;
  value: string;
  detail?: string;
}

export interface CheckInput {
  ip?: IpStatus;
  sites: Site[];
  containers: Container[];
  sys: SystemInfo;
  /** 최근 5분 평균 CPU % (집계가 아직 없으면 지금 값) */
  cpu5: number;
  s5xx5: number;
  temp: number | null;
  power: Power;
  fail2ban: { installed: boolean; active: number; last24h: number };
  backup?: { configured: boolean; lastOkAt: number | null; lastError: string | null };
  smart?: DiskHealth | null;
  updates?: HostUpdates | null;
  /** 설정 안 했으면 undefined */
  runners?: Runner[];
  now: number;
}

const pct = (used: number, total: number) => (total ? Math.round((used / total) * 100) : 0);
const level = (v: number, warn: number, bad: number): CheckTone => (v >= bad ? 'bad' : v >= warn ? 'warn' : 'ok');

export function buildChecks(i: CheckInput): Check[] {
  const https = i.sites.filter((s) => s.ssl && s.upstream);
  const down = https.filter((s) => s.httpStatus == null || s.httpStatus >= 500);
  const days = i.sites.map((s) => (s.certExpires ? Math.floor((Date.parse(s.certExpires) - i.now) / 86_400_000) : null)).filter((d): d is number => d != null);
  const minDays = days.length ? Math.min(...days) : null;
  const ports = new Set(https.map((s) => Number(s.upstream!.match(/:(\d+)/)?.[1])));
  const serving = i.containers.filter((c) => c.publicPorts.some((p) => ports.has(p)));
  const dead = serving.filter((c) => c.state !== 'running');
  const mem = pct(i.sys.mem.total - i.sys.mem.free, i.sys.mem.total);
  const disk = pct(i.sys.disk.total - i.sys.disk.free, i.sys.disk.total);
  const p = i.power;
  const b = i.backup;
  const backupHours = b?.lastOkAt != null ? (i.now - b.lastOkAt) / 3_600_000 : null;
  const sm = i.smart;
  // 30분마다 적히니 2시간 넘게 그대로면 cron 이 멈춘 것
  const smartStale = sm != null && i.now - sm.at > 2 * 3_600_000;
  const up = i.updates;
  const autoStuck = !!up?.security && (up.autoAt == null || i.now - up.autoAt > 48 * 3_600_000);
  const rs = i.runners;
  const deadRunners = rs?.filter((r) => !r.alive) ?? [];
  const failedRunners = rs?.filter((r) => r.jobs[0]?.result && r.jobs[0].result !== 'Succeeded') ?? [];
  const deploying = rs?.filter((r) => r.jobs[0] && r.jobs[0].endedAt == null) ?? [];

  const checks: Check[] = [
    {
      key: 'dns',
      label: '공인 IP · DNS',
      tone: !i.ip ? 'off' : i.ip.stale.length ? 'bad' : i.ip.error ? 'warn' : 'ok',
      value: i.ip?.publicIp ?? '—',
      detail: i.ip?.stale.length ? `가비아 고칠 것: ${i.ip.stale.join(', ')}` : i.ip?.error ? `IP 확인 실패: ${i.ip.error}` : '가비아 A 레코드 일치',
    },
    { key: 'sites', label: '사이트 응답', tone: down.length ? 'bad' : https.length ? 'ok' : 'off', value: `${https.length - down.length}/${https.length}`, detail: down.length ? `응답 없음: ${down.map((s) => s.names[0]).join(', ')}` : undefined },
    // 1~2건은 외부 탓이 흔함 (예: 이미지 최적화가 바깥 저장소에서 원본을 받다 끊김). 화면엔 건수 그대로 보이고 알림만 안 감
    { key: '5xx', label: '5xx 오류 (5분)', tone: i.s5xx5 <= 2 ? 'ok' : i.s5xx5 <= 10 ? 'warn' : 'bad', value: `${i.s5xx5}건` },
    { key: 'tls', label: '인증서', tone: minDays == null ? 'off' : minDays < 7 ? 'bad' : minDays < 14 ? 'warn' : 'ok', value: minDays == null ? '—' : `${minDays}일 남음`, detail: '가장 먼저 끝나는 것 기준' },
    { key: 'containers', label: '컨테이너', tone: dead.length ? 'bad' : 'ok', value: `${i.containers.filter((c) => c.state === 'running').length}/${i.containers.length} 실행`, detail: dead.length ? `사이트 컨테이너 멈춤: ${dead.map((c) => c.name).join(', ')}` : undefined },
    { key: 'cpu', label: 'CPU (5분 평균)', tone: level(i.cpu5, 70, 90), value: `${Math.round(i.cpu5)}%`, detail: `load ${i.sys.load[0].toFixed(2)}` },
    { key: 'mem', label: '메모리', tone: level(mem, 85, 95), value: `${mem}%` },
    { key: 'disk', label: '디스크', tone: level(disk, 80, 90), value: `${disk}%` },
    { key: 'temp', label: 'CPU 온도', tone: i.temp == null ? 'off' : level(i.temp, 75, 90), value: i.temp == null ? '—' : `${Math.round(i.temp)}°C` },
    {
      key: 'power',
      label: '전원',
      tone: p.ac == null ? 'off' : p.ac ? 'ok' : (p.battery ?? 0) < 20 ? 'bad' : 'warn',
      value: p.ac == null ? '—' : p.ac ? '어댑터' : '배터리',
      detail: p.battery != null ? `배터리 ${p.battery}%${p.charging ? ' 충전 중' : ''}` : undefined,
    },
    {
      key: 'guard',
      label: '봇 차단',
      tone: i.fail2ban.installed ? 'ok' : 'warn',
      value: i.fail2ban.installed ? `차단 중 ${i.fail2ban.active}` : '미설치',
      detail: i.fail2ban.installed ? `24시간 새로 차단 ${i.fail2ban.last24h}` : 'fail2ban 설치 필요 (deploy/fail2ban)',
    },
    {
      key: 'backup',
      label: '백업',
      // 하루 한 번이라 26시간까지는 정상, 이틀 넘게 밀리면 장애. 마지막 시도가 실패면 바로 장애
      tone: !b?.configured ? 'off' : b.lastError ? 'bad' : backupHours == null ? 'warn' : backupHours > 50 ? 'bad' : backupHours > 26 ? 'warn' : 'ok',
      value: !b?.configured ? '—' : backupHours == null ? '아직 없음' : backupHours < 1 ? '방금' : `${Math.round(backupHours)}시간 전`,
      detail: b?.lastError ? `실패: ${b.lastError}` : b?.configured ? '매일 새벽, 30일 보관' : 'BACKUP_PG_CONTAINERS 를 설정하면 켜짐',
    },
    {
      key: 'smart',
      label: '디스크 건강',
      // 디스크가 하나라 죽기 전에 알아야 한다. 판정 실패·경고 비트·읽기 오류는 장애, 수명 80% 넘으면 교체 준비
      tone: !sm ? 'off' : sm.passed === false || sm.critical ? 'bad' : sm.passed == null || smartStale || sm.mediaErrors || (sm.usedPct ?? 0) >= 80 ? 'warn' : 'ok',
      value: !sm ? '—' : sm.passed === false ? '고장 임박' : sm.usedPct != null ? `수명 ${sm.usedPct}% 씀` : sm.passed ? '정상' : '읽기 실패',
      detail: !sm
        ? 'deploy/disk-health 설치 필요'
        : smartStale
          ? '측정이 2시간 넘게 멈춤 (cron 확인)'
          : sm.critical
            ? `경고 비트 ${sm.critical}`
            : sm.mediaErrors
              ? `읽기·쓰기 오류 ${sm.mediaErrors}건`
              : undefined,
    },
    {
      key: 'updates',
      label: '업데이트',
      // 보안 업데이트는 하루 두 번 자동 설치(unattended-upgrades). 나온 뒤 설치까지 몇 시간은 정상이라,
      // 자동 설치가 이틀 넘게 안 돌았는데 보안 업데이트가 남아 있을 때만 주의. 재부팅 필요는 직접 판단
      tone: !up ? 'off' : up.reboot || autoStuck ? 'warn' : 'ok',
      value: !up ? '—' : up.reboot ? '재부팅 필요' : `${up.total}개 대기`,
      detail: !up
        ? undefined
        : up.reboot
          ? `재부팅해야 적용: ${up.rebootPkgs.slice(0, 3).join(', ') || '커널 등'}`
          : autoStuck
            ? `보안 업데이트 ${up.security}개, 자동 설치가 이틀 넘게 안 돎`
            : up.security
              ? `보안 업데이트 ${up.security}개는 곧 자동 설치`
              : '보안 업데이트는 자동 설치',
    },
    {
      key: 'runners',
      label: '배포 일꾼',
      // runner 가 죽으면 push 해도 배포가 조용히 안 됨. 마지막 배포 실패는 사이트는 이전 버전으로 살아 있어서 주의
      tone: !rs?.length ? 'off' : deadRunners.length ? 'bad' : failedRunners.length ? 'warn' : 'ok',
      value: !rs?.length ? '—' : deploying.length ? '배포 중' : `${rs.length - deadRunners.length}/${rs.length} 대기`,
      detail: !rs?.length
        ? 'RUNNER_DIRS 를 설정하면 켜짐'
        : deadRunners.length
          ? `멈춤: ${deadRunners.map((r) => r.name).join(', ')}`
          : failedRunners.length
            ? `마지막 배포 실패: ${failedRunners.map((r) => r.name).join(', ')}`
            : undefined,
    },
  ];
  if (!i.sys.local) return checks;
  // 맥에서 개발 실행 중: 이 값들은 맥 것이라 장애로 띄우면 거짓 경보
  const HOST = new Set(['cpu', 'mem', 'disk', 'temp', 'power', 'smart', 'updates']);
  return checks.map((c) => (HOST.has(c.key) ? { ...c, tone: 'off', value: '—', detail: '맥에서 실행 중 · 서버에 배포하면 보여요' } : c));
}
