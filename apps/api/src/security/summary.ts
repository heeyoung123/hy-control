// 보안 탭 요약: 최근 24시간 접속 로그 + fail2ban 차단 기록 → 화면에 그릴 숫자. 순수 함수 (logic.test.ts)
import { type AccessEntry, type F2bEvent, isScanner, knownBot } from './parse.ts';

const HOUR = 3_600_000;
const MIN = 60_000;
// 우리 fail2ban jail 은 '<이름>-scanner' (deploy/fail2ban). 이름이 바뀌어도 기록이 이어지게 끝말로 본다
const isOurJail = (jail: string) => jail.endsWith('-scanner');

// 집 안·서버 안 주소는 세지 않는다 (fail2ban 의 ignoreip 와 같게). 공유기 사설 주소는
// 집에서 도메인으로 접속할 때(헤어핀 NAT) 찍히는 우리 자신이다.
const PRIVATE = /^(?:127\.|10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.|::1$|f[cd][0-9a-f]{2}:)/i;
export const isPrivate = (ip: string) => PRIVATE.test(ip);

export interface ScannerIp {
  ip: string;
  hits: number;
  firstSeen: number;
  lastSeen: number;
  /** 1분 안에 가장 많이 두드린 횟수 */
  maxPerMin: number;
  topPaths: string[];
  /** 지금 차단 중이면 차단 시각 */
  bannedAt: number | null;
  /** 처음 두드린 뒤 차단까지 걸린 초 */
  secondsToBan: number | null;
  /** ISO 두 글자. 위치 DB 가 없거나 모르면 null */
  country: string | null;
}

export interface SecuritySummary {
  since: number;
  total: number;
  scannerHits: number;
  status: Record<'2xx' | '3xx' | '4xx' | '5xx', number>;
  /** 최근 24시간, 시간별 [전체, 털기] */
  hourly: { at: number; total: number; scanner: number; s5xx: number }[];
  scanners: ScannerIp[];
  /** 털기 IP 를 나라별로 (지도·순위). 많이 두드린 순 */
  countries: { code: string | null; hits: number; ips: number; banned: number }[];
  bots: { name: string; hits: number }[];
  /** 털기 주소에 2xx 로 답한 것: 진짜로 뭔가 나갔을 수 있음 */
  suspicious: { ip: string; path: string; status: number; bytes: number; at: number }[];
  bans: { active: { ip: string; at: number }[]; last24h: number };
  /** "1분에 N번 두드린 주소를 M초 만에 차단" */
  headline: { ip: string; maxPerMin: number; secondsToBan: number } | null;
}

function maxPerMinute(times: number[]) {
  let best = 0;
  for (let i = 0, j = 0; j < times.length; j++) {
    while (times[j] - times[i] >= MIN) i++;
    best = Math.max(best, j - i + 1);
  }
  return best;
}

export function summarize(entries: AccessEntry[], f2b: F2bEvent[], now: number, countryOf: (ip: string) => string | null = () => null): SecuritySummary {
  const since = now - 24 * HOUR;
  const recent = entries.filter((e) => e.at >= since);

  // fail2ban: IP 별 마지막 상태
  const banState = new Map<string, number | null>();
  const lastBan = new Map<string, number>();
  let bans24 = 0;
  for (const ev of f2b.filter((e) => isOurJail(e.jail)).sort((a, b) => a.at - b.at)) {
    // 재시작하면 전부 Unban 찍고 Restore Ban 으로 다시 건다. 차단 시각은 처음 Ban 그대로
    banState.set(ev.ip, ev.action === 'Unban' ? null : ev.action === 'Restore' ? (lastBan.get(ev.ip) ?? ev.at) : ev.at);
    if (ev.action === 'Ban') lastBan.set(ev.ip, ev.at);
    if (ev.action === 'Ban' && ev.at >= since) bans24++;
  }
  const active = [...banState].filter((x): x is [string, number] => x[1] != null).map(([ip, at]) => ({ ip, at }));

  const status = { '2xx': 0, '3xx': 0, '4xx': 0, '5xx': 0 };
  const hourly = Array.from({ length: 24 }, (_, i) => ({ at: since + i * HOUR, total: 0, scanner: 0, s5xx: 0 }));
  const byIp = new Map<string, AccessEntry[]>();
  const bots = new Map<string, number>();
  const suspicious: SecuritySummary['suspicious'] = [];
  let scannerHits = 0;

  for (const e of recent) {
    const cls = `${Math.floor(e.status / 100)}xx` as keyof typeof status;
    if (cls in status) status[cls]++;
    const h = hourly[Math.min(Math.floor((e.at - since) / HOUR), 23)];
    h.total++;
    if (e.status >= 500) h.s5xx++;
    if (isScanner(e) && !isPrivate(e.ip)) {
      scannerHits++;
      h.scanner++;
      byIp.set(e.ip, [...(byIp.get(e.ip) ?? []), e]);
      if (e.status >= 200 && e.status < 300) suspicious.push({ ip: e.ip, path: e.path, status: e.status, bytes: e.bytes, at: e.at });
      continue;
    }
    const bot = knownBot(e.agent);
    if (bot) bots.set(bot, (bots.get(bot) ?? 0) + 1);
  }

  const scanners: ScannerIp[] = [...byIp].map(([ip, es]) => {
    const times = es.map((e) => e.at).sort((a, b) => a - b);
    const paths = new Map<string, number>();
    for (const e of es) paths.set(e.path.split('?')[0].slice(0, 80), (paths.get(e.path.split('?')[0].slice(0, 80)) ?? 0) + 1);
    // 이번 창 안의 Ban 기록 (지금은 풀렸어도 "몇 초 만에 막았나"는 보여준다)
    const banAt = f2b.find((ev) => isOurJail(ev.jail) && ev.action === 'Ban' && ev.ip === ip && ev.at >= times[0])?.at ?? null;
    return {
      ip,
      hits: es.length,
      firstSeen: times[0],
      lastSeen: times[times.length - 1],
      maxPerMin: maxPerMinute(times),
      topPaths: [...paths].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([p]) => p),
      bannedAt: banState.get(ip) ?? null,
      secondsToBan: banAt != null ? Math.max(0, Math.round((banAt - times[0]) / 1000)) : null,
      country: countryOf(ip),
    };
  });
  scanners.sort((a, b) => b.hits - a.hits);

  const byCountry = new Map<string | null, SecuritySummary['countries'][number]>();
  for (const sc of scanners) {
    const c = byCountry.get(sc.country) ?? { code: sc.country, hits: 0, ips: 0, banned: 0 };
    c.hits += sc.hits;
    c.ips++;
    if (sc.bannedAt) c.banned++;
    byCountry.set(sc.country, c);
  }

  const best = scanners.filter((s) => s.secondsToBan != null).sort((a, b) => b.maxPerMin - a.maxPerMin)[0];

  return {
    since,
    total: recent.length,
    scannerHits,
    status,
    hourly,
    scanners: scanners.slice(0, 50),
    countries: [...byCountry.values()].sort((a, b) => b.hits - a.hits),
    bots: [...bots].map(([name, hits]) => ({ name, hits })).sort((a, b) => b.hits - a.hits),
    suspicious: suspicious.slice(-20),
    bans: { active, last24h: bans24 },
    headline: best ? { ip: best.ip, maxPerMin: best.maxPerMin, secondsToBan: best.secondsToBan! } : null,
  };
}
