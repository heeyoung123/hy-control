// nginx 접속 로그와 fail2ban 로그를 읽는 순수 함수. (logic.test.ts)

/**
 * 털기 주소: 우리 사이트(Next.js, NestJS)에 없는데 봇이 남의 서버 비밀을 찾으려 두드리는 경로.
 * ⚠️ deploy/fail2ban/filter.d/hy-control-scanner.conf 의 failregex 와 같은 목록을 유지할 것.
 */
export const SCANNER_RE =
  /(?:\.env|\.git\/|\/wp-|\.php\b|phpmyadmin|\/vendor\/|\/telescope|laravel|\/cgi-bin|\/actuator|\/boaform|\/\.aws|\/\.ssh|\.DS_Store|\/server-status|\/\.svn|\/HNAP1|\/owa\/|\/autodiscover|__vite)/i;

/** 일부러 받아 주는 봇 (감시, 검색, 미리보기). 털기 주소를 두드리면 그래도 스캐너로 센다 */
const KNOWN_BOTS: [string, RegExp][] = [
  ['Sentry 가동 확인', /SentryUptimeBot/],
  ['Google 가동 확인', /GoogleStackdriverMonitoring/],
  ['Googlebot', /Googlebot/],
  ['Bing', /bingbot/i],
  ['네이버', /Yeti\//],
  ['카카오 미리보기', /kakaotalk-scrap/i],
  ['Facebook 미리보기', /facebookexternalhit/],
];

export interface AccessEntry {
  ip: string;
  at: number;
  method: string;
  path: string;
  status: number;
  bytes: number;
  agent: string;
}

const MONTHS: Record<string, number> = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 };
// combined 형식: 203.0.113.4 - - [20/Dec/2026:16:16:20 +0900] "GET / HTTP/1.1" 200 93785 "-" "UA"
const LINE = /^(\S+) \S+ \S+ \[(\d{2})\/(\w{3})\/(\d{4}):(\d{2}):(\d{2}):(\d{2}) ([+-]\d{2})(\d{2})\] "(?:(\S+) (\S*)[^"]*|[^"]*)" (\d{3}) (\d+|-)(?: "[^"]*" "([^"]*)")?/;

export function parseAccessLine(line: string): AccessEntry | null {
  const m = LINE.exec(line);
  if (!m) return null;
  const [, ip, d, mon, y, hh, mm, ss, tzh, tzm, method = '', path = '', status, bytes, agent = ''] = m;
  const offset = (Number(tzh) * 60 + Math.sign(Number(tzh) || 1) * Number(tzm)) * 60_000;
  const at = Date.UTC(+y, MONTHS[mon] ?? 0, +d, +hh, +mm, +ss) - offset;
  return { ip, at, method, path, status: Number(status), bytes: bytes === '-' ? 0 : Number(bytes), agent };
}

export const isScanner = (e: AccessEntry) => SCANNER_RE.test(e.path);
export const knownBot = (agent: string) => KNOWN_BOTS.find(([, re]) => re.test(agent))?.[0] ?? null;

export interface F2bEvent {
  at: number;
  jail: string;
  /** Restore: fail2ban 재시작 때 기존 차단을 다시 거는 것 (새 차단 아님) */
  action: 'Ban' | 'Unban' | 'Restore';
  ip: string;
}

// 2026-12-20 16:20:01,234 fail2ban.actions        [812]: NOTICE  [hy-control-scanner] Ban 203.0.113.7
const F2B = /^(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}),\d+ fail2ban\.actions\s+\[\d+\]: NOTICE\s+\[([^\]]+)\] (Restore Ban|Ban|Unban) (\S+)/;

/** fail2ban 로그 시각은 서버 지역시간(KST). tzOffsetMin 으로 UTC 로 바꾼다 */
export function parseF2bLine(line: string, tzOffsetMin = 540): F2bEvent | null {
  const m = F2B.exec(line);
  if (!m) return null;
  const at = Date.parse(`${m[1].replace(' ', 'T')}Z`) - tzOffsetMin * 60_000;
  return { at, jail: m[2], action: (m[3] === 'Restore Ban' ? 'Restore' : m[3]) as F2bEvent['action'], ip: m[4] };
}
