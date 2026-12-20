// DB 백업 규칙 (kscold backup 방식). 순수 함수 (logic.test.ts)

/** 그 시간대의 날짜(YYYY-MM-DD)와 시(0~23) */
export function localParts(at: number, timeZone: string): { date: string; hour: number } {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' });
  const p = Object.fromEntries(f.formatToParts(at).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) };
}

/**
 * 오늘 정한 시각이 지났는데 오늘 성공한 백업이 없으면 지금 뜬다.
 * 4시에 서버가 꺼져 있었으면 켜진 뒤 첫 확인 때 뜬다.
 */
export function isDue(now: number, lastOkAt: number | null, hour: number, timeZone: string): boolean {
  const n = localParts(now, timeZone);
  if (n.hour < hour) return false;
  return lastOkAt == null || localParts(lastOkAt, timeZone).date !== n.date;
}

/**
 * 지울 파일: keepDays 보다 오래된 것. 단 최신 minKeep 개는 아무리 오래돼도 남긴다
 * (백업이 멈춘 채 몇 주 지나도 마지막 백업까지 지워지지 않게).
 */
export function toPrune<T extends { at: number }>(files: T[], now: number, keepDays: number, minKeep = 7): T[] {
  const newest = [...files].sort((a, b) => b.at - a.at);
  return newest.slice(minKeep).filter((f) => now - f.at > keepDays * 86_400_000);
}

export interface BackupRun {
  at: number;
  target: string;
  ok: boolean | number;
  bytes: number;
  ms: number;
  file: string | null;
  error: string | null;
}

export interface BackupSummary {
  configured: boolean;
  lastOkAt: number | null;
  lastError: string | null;
  targets: string[];
  keepDays: number;
  schedule: string;
  running: boolean;
  files: { name: string; size: number; at: number }[];
  runs: BackupRun[];
}
